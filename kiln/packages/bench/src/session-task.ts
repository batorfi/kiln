// r34 T012 (research.md R2, R3): `kiln.bench` — one private session (research, takeaways, tending, a question to the notebook) as ONE durable task. The factory's store holds
// `{sessionId, kind}`, a round number and how it ended: never a question, an answer, a source or an error's text. Everything else is in the private store.
//
//   · one round — a model reply, or one tool call it asked for — is saved PRIVATELY first and then committed as a number. Killed between the two, the restart finds the saved
//     round and does not run it again; killed during a reply, only that reply is repeated (the bench's tools only read);
//   · the lane is asked for as background work, kept while nobody else waits, and given back after a round as soon as ordinary work does;
//   · whatever goes wrong inside a round becomes one of the fixed stop codes. An error's own text may quote the session, so it is stored privately and never thrown into the factory.
import { join } from "node:path";
import { setTimeout as sleep } from "node:timers/promises";
import { appendEvent, type EventDraft } from "#durable/record/append.ts";
import { actorFor } from "#contracts/events/grammar.ts";
import { runCommand } from "#durable/commands.ts";
import type { Services } from "#durable/services.ts";
import { defineKilnTask, type TaskKind, type Tx } from "#durable/store.ts";
import type { BenchAbout, BenchPort, Purse, SourceReader, TurnUsage, UnitCheckpoint } from "#durable/types.ts";
import { ROUND_LIMIT_RESULT } from "#workers/conversation.ts";
import type { BenchStore, Session, SessionKind, StopCode } from "./store.ts";

/** Named steps a test can hold or end the process at — between the private write and the factory's commit, and after it. */
export const BENCH_KILL_POINTS = ["bench.reply-received", "bench.round-saved", "bench.round-committed", "bench.finished-privately"] as const;

/** r35: the most tokens of one reply, thinking included, for every session that names no limit of its own. Without one the provider holds back the price of the longest reply the model could give, and a small credit is refused. */
export const LONGEST_REPLY = 16_000;

/** What a session runs with, worked out afresh from the private store each round. */
export interface SessionRun {
  role: string;
  model: string;
  brief: string;
  sources?: SourceReader;
  /** A person is waiting for it: it takes its turn like ordinary work, and does not wait until everything else is done. */
  waitedFor?: boolean;
  /** A small question with its material in it: a local model answers without thinking first. */
  unthinking?: boolean;
  /** r67: a small job: a paid model is asked to think little first. */
  thinksLittle?: boolean;
  /** r56: at most so many tokens in one reply, from a model beyond this machine. `LONGEST_REPLY` when a session names none. */
  longestReply?: number;
  /** r67: what the session pays from. A request that could go over what is left is not sent, and the session stops with `limit`. */
  purse?: Purse;
  /** r35: a spike's session. It may change files and ask to run commands, through `sources`. */
  acts?: { mostRounds: number; steerNext(): Promise<string | undefined> };
  /** The conversation as the model should see it — older results shortened to fit its context. The full text stays in the private store. */
  shorten?(checkpoint: UnitCheckpoint): UnitCheckpoint;
}
/** One kind of session: how it is prepared, and what is done — privately — with its answer. All of these may run again after a kill. */
export interface SessionHandler {
  /** r35: whether the next round may begin. "wait": it needs a person first. Asked again and again, without the lane. "ended": there is nothing left to work on. */
  ready?(session: Session, round: number, checkpoint: UnitCheckpoint): Promise<"go" | "wait" | "ended">;
  /** Null: nothing is left to ask, and the session is complete. `signal`: it was cancelled, or the factory closes. */
  prepare(session: Session, progress: Progress, round?: number, signal?: AbortSignal): SessionRun | null | Promise<SessionRun | null>;
  /** `"again"` asks for one more answer: the session goes on with what it has read, and `progress.answers` is one higher. */
  finish(session: Session, answer: string, progress: Progress, signal?: AbortSignal): void | "again" | Promise<void | "again">;
  /** The session ended without an answer: keep what was found so far, if anything. */
  stopped?(session: Session, code: StopCode | "cancelled"): void | Promise<void>;
}
/** Counted from the saved rounds, so it is the same after a restart. */
export interface Progress { answers: number; reads: number }
export type SessionEvent = { at: "started" | "complete" } | { at: "stopped"; code: StopCode | "cancelled" };
export interface BenchDeps {
  store: BenchStore;
  handlers: Partial<Record<SessionKind, SessionHandler>>;
  /** A cap that is already reached, checked before every request to a model. */
  capReached?(session: Session): "cap-time" | "cap-spend" | null;
  /** The factory's own events for this session — committed together with the task's state. Identifiers and numbers only. */
  events?(session: Session, what: SessionEvent): Pick<EventDraft, "type" | "data">[];
  /** Answers `bench.about`. */
  about?: Omit<BenchAbout, "factoryId">;
  /** r67: told once a session has ended and the factory knows it. */
  ended?(session: Session): void;
  /** Told about every model reply, for the workshop's own record of spending. */
  onUsage?(session: Session, usage: TurnUsage): void;
}

/** How often a session that waits for a person looks whether they answered. */
const LOOK_MS = 300;
interface Input { sessionId: string; kind: SessionKind }
type Checkpoint = { phase: "work"; round: number };
interface Result { sessionId: string; status: "complete" | "cancelled" | "stopped"; stopCode?: StopCode }

const CODES: Record<string, StopCode> = { EgressBlockedError: "egress-blocked", GenerationTimeoutError: "timeout", ModelUnavailableError: "model-unavailable", CapabilityRefused: "model-unavailable", RemoteModelNotCataloguedError: "model-unavailable", LaneError: "model-unavailable", ResidencyBudgetError: "model-unavailable", SpendStoppedError: "limit" };
export const codeOf = (e: unknown): StopCode => (e instanceof Error ? CODES[e.name] ?? (e.name === "TypeError" && e.message === "fetch failed" ? "model-unavailable" : undefined) : undefined) ?? "internal"; // Node's own words when nothing answers at an address
class Stop extends Error {
  readonly code: StopCode;
  constructor(code: StopCode) { super(code); this.code = code; }
}

export interface BenchModule {
  /** Hand it to `openFactory` as `bench`. */
  port: BenchPort;
  /** Add these to `openFactory`'s `tasks`. */
  kinds(services: Services): TaskKind<any, any, any>[];
}

/** Whether some step holds the lane now. */
export const modelInUse = async (sv: Services): Promise<boolean> => Boolean((await sv.store.snapshot<{ lease?: unknown }>("kiln.lane", "main"))?.lease);

/** For a session that is given all it needs in its question, such as drafting takeaways. */
const NOTHING: SourceReader = { call: async () => ({ content: "nothing more can be read in this step: answer with what you were given", isError: true }) };

export function createBench(deps: BenchDeps): BenchModule {
  const { store } = deps;
  let s: Services | undefined;
  const running = new Map<string, AbortController>(); // sessions this process is working on: how a cancel reaches a wait or a reply in progress
  const services = (): Services => {
    if (!s) throw new Error("the bench's task kinds were not registered with this factory (pass `kinds` in `tasks`)");
    return s;
  };

  const lastCheckpoint = (sessionId: string, n: number): UnitCheckpoint => {
    for (let k = n - 1; k >= 0; k--) {
      const turn = store.round(sessionId, k)?.turn;
      if (turn?.kind === "continue") return turn.checkpoint;
    }
    return { phase: "work", done: 0, results: [] };
  };
  const progressAt = (sessionId: string, n: number): Progress => {
    let answers = 0;
    for (let k = 0; k < n; k++) if (store.round(sessionId, k)?.turn.kind === "done") answers++;
    return { answers, reads: lastCheckpoint(sessionId, n).toolCalls?.length ?? 0 };
  };

  async function record(tx: Tx, session: Session, by: { actor: string; cause: string }, what: SessionEvent): Promise<void> {
    for (const e of deps.events?.(session, what) ?? []) await appendEvent(tx, { ...e, subject: `bench:${session.id}`, at: services().now(), ...by, correlation: null });
  }

  const kind = (sv: Services) => defineKilnTask<Input, Checkpoint, Result>({
    name: "kiln.bench",
    version: 1,
    initial: () => ({ phase: "work", round: 0 }),
    phases: {
      work: async (task, run) => {
        const { sessionId } = task.input;
        const n = task.checkpoint.round;
        const cancel = running.get(sessionId) ?? new AbortController();
        running.set(sessionId, cancel);
        const signal = AbortSignal.any([run.signal, cancel.signal]);
        const holds = (): boolean => sv.lane?.holds?.(task.id) === true;
        const release = async (): Promise<void> => { if (holds()) await sv.lane!.release(task.id); };

        // ── everything that touches private content: whatever it throws is turned into a code here ──
        let end: Result | null = null;
        try {
          let session = store.session(sessionId);
          if (!session) throw new Stop("internal");
          const handler = deps.handlers[session.kind];
          if (!handler) throw new Stop("internal");
          if (session.state === "complete" || session.state === "stopped") {
            end = { sessionId, status: session.state, ...(session.stopCode ? { stopCode: session.stopCode } : {}) }; // finished privately, killed before the factory heard
          } else if (session.state !== "cancelled") {
            if (session.state === "planned") session = store.setState(sessionId, "waiting");
            let saved = store.round(sessionId, n);
            if (!saved) {
              const before = lastCheckpoint(sessionId, n);
              if (handler.ready) {
                for (let at = await handler.ready(session, n, before); at !== "go"; at = await handler.ready(session, n, before)) {
                  if (at === "ended") { store.setState(sessionId, "cancelled"); throw new Error("what it worked on has ended"); }
                  if (store.session(sessionId)!.state !== "asking") store.setState(sessionId, "asking");
                  await release();
                  await sleep(LOOK_MS, undefined, { signal });
                  if (store.session(sessionId)!.state === "cancelled") throw new Error("cancelled");
                }
              }
              const noReply = handler.ready !== undefined && (before.awaitingDecision !== undefined || (before.pending?.length ?? 0) > 0); // a tool's turn: no model is needed, and a command may take long
              if (before.awaitingDecision) await release();
              const cap = noReply ? null : deps.capReached?.(session);
              if (cap) throw new Stop(cap);
              const use = await handler.prepare(session, progressAt(sessionId, n), n, signal);
              if (use && !holds() && !noReply) {
                store.setState(sessionId, "waiting");
                await sv.lane!.acquire(task.id, { model: use.model, ...(use.waitedFor ? {} : { background: true }), signal, cause: `task:${task.id}` });
              }
              session = store.setState(sessionId, "running");
              if (!use) {
                store.setState(sessionId, "complete");
                end = { sessionId, status: "complete" };
              } else {
                const usage: TurnUsage[] = [];
                const looking = handler.ready && setInterval(() => { if (store.session(sessionId)?.state === "cancelled") cancel.abort(); }, LOOK_MS); // it can be stopped from the terminal too
                try {
                  // a command is decided before its round begins, so `decisionFor` only says that the round may go on: `sources` runs it, or says what the person answered
                  let turn = await sv.workers!.runTurn({
                    unit: task.id, role: use.role, model: use.model, brief: use.brief, inputs: [], checkpoint: use.shorten?.(before) ?? before, signal,
                    workspace: join(store.dir, "no-workspace"), // these roles have no file tools; if one ever did, there is nothing here to reach
                    sources: use.sources ?? NOTHING, noFallback: true, ...(use.unthinking ? { unthinking: true } : {}), ...(use.thinksLittle ? { thinksLittle: true } : {}), ...(use.acts ? { acts: true, mostRounds: use.acts.mostRounds, steerNext: use.acts.steerNext, decisionFor: async () => (before.awaitingDecision ? "allow" as const : undefined) } : {}), longestReply: use.longestReply ?? LONGEST_REPLY, ...(use.purse ? { purse: use.purse } : {}), factoryId: sv.factoryId,
                    onUsage: (u) => { usage.push(u); deps.onUsage?.(session!, u); },
                  });
                  if (signal.aborted) throw new Error("aborted");
                  await sv.hooks.at("bench.reply-received");
                  if (run.signal.aborted) return;
                  if (turn.kind === "awaiting-approval") {
                    if (!use.acts) throw new Error("a private session asked for a tool that needs approval");
                    turn = { kind: "continue", checkpoint: { ...turn.checkpoint, awaitingDecision: turn.call } }; // the reply is saved and paid for; the next round begins with a person's answer
                  }
                  if (turn.kind === "continue") turn.checkpoint = { ...turn.checkpoint, toolCalls: [...(before.toolCalls ?? []), ...(turn.checkpoint.toolCalls ?? []).slice(before.toolCalls?.length ?? 0)] }; // the full results, not the shortened ones
                  store.answeredBy(sessionId, use.model);
                  store.saveRound(sessionId, n, turn, usage);
                  saved = { turn, usage };
                } catch (e) {
                  if (!store.round(sessionId, n)) store.addUsage(sessionId, usage); // a reply that failed was still paid for
                  throw e;
                } finally { clearInterval(looking); }
                await sv.hooks.at("bench.round-saved");
                if (run.signal.aborted) return;
              }
            }
            if (saved?.turn.kind === "done") {
              const answer = saved.turn.result.results.at(-1) ?? "";
              if (answer === ROUND_LIMIT_RESULT) throw new Stop("round-limit");
              if (store.session(sessionId)!.state === "waiting") store.setState(sessionId, "running"); // resumed after a kill: the answer is already here, no lane needed
              if ((await handler.finish(store.session(sessionId)!, answer, progressAt(sessionId, n), signal)) !== "again") {
                store.setState(sessionId, "complete");
                end = { sessionId, status: "complete" };
                await sv.hooks.at("bench.finished-privately");
              }
            }
          }
        } catch (e) {
          if (run.signal.aborted) return; // the factory is closing: nothing is committed, the round is done again
          if (store.session(sessionId)?.state !== "cancelled") {
            const code = e instanceof Stop ? e.code : codeOf(e);
            const session = store.session(sessionId);
            if (session) {
              try { await deps.handlers[session.kind]?.stopped?.(session, code); } catch { /* the session still ends, with the reason it stopped for */ }
              if (!["complete", "stopped"].includes(store.session(sessionId)!.state)) store.setState(sessionId, "stopped", { stopCode: code, ...(e instanceof Stop ? {} : { errorDetail: e instanceof Error ? (e.stack ?? e.message) : String(e) }) });
            }
            end = { sessionId, status: "stopped", stopCode: code };
          }
        }
        if (run.signal.aborted) return;
        if (!end && (store.session(sessionId)?.state === "cancelled" || cancel.signal.aborted)) end = { sessionId, status: "cancelled" };

        // ── the factory's side: numbers and codes only ──
        const result = end;
        if (!result) {
          await run.commit(() => ({ status: "running", checkpoint: { phase: "work", round: n + 1 } }));
          await sv.hooks.at("bench.round-committed");
          if (sv.lane?.contended?.(task.id)) {
            store.setState(sessionId, "waiting");
            await release();
          }
          return;
        }
        const session = store.session(sessionId);
        await run.commit(async (tx) => {
          if (session) await record(tx, session, { actor: `task:${task.id}`, cause: `task:${task.id}` }, result.status === "complete" ? { at: "complete" } : { at: "stopped", code: result.stopCode ?? "cancelled" });
          return { status: "terminal", outcome: { status: "completed", result } };
        });
        running.delete(sessionId);
        await release();
        if (session) deps.ended?.(session);
      },
    },
    abort: async (task, run) => {
      const session = store.session(task.input.sessionId);
      if (session && !["complete", "stopped", "cancelled"].includes(session.state)) store.setState(session.id, "cancelled");
      await run.commit(() => ({ status: "terminal", outcome: { status: "aborted" } }));
      running.delete(task.input.sessionId);
      if (sv.lane?.holds?.(task.id)) await sv.lane.release(task.id);
    },
  });

  const refuse = (detail: string) => ({ refused: "invalid-move", detail }) as const;
  /** Why a waiting session is not running yet, from what the lane has recorded. */
  async function waitingFor(): Promise<string> {
    const lane = await services().store.snapshot<{ hold?: boolean; lease?: { holder: string } | null }>("kiln.lane", "main");
    if (lane?.lease) return "another step is using the model";
    return lane?.hold ? "the model is held for a judge" : "it is about to start";
  }
  const port: BenchPort = {
    async about() {
      return deps.about ? { factoryId: services().factoryId, ...deps.about, modelInUse: await modelInUse(services()) } : refuse("this factory's bench was not told where it is");
    },
    async start(sessionId) {
      const sv = services();
      const session = store.session(sessionId);
      if (!session) return refuse(`no session ${sessionId} on this bench`);
      if (session.factoryId !== sv.factoryId) return refuse(`session ${sessionId} belongs to factory "${session.factoryId}"`);
      if (!deps.handlers[session.kind]) return refuse(`this factory cannot run a "${session.kind}" session`);
      if (!sv.lane || !sv.workers) return refuse("this factory has no model to run a session with");
      if (["complete", "stopped", "cancelled"].includes(session.state)) return refuse(`session ${sessionId} is ${session.state}`);
      if (session.kind === "research" && !(session.planId && store.plan(session.planId)?.confirmedAt)) return refuse(`session ${sessionId}'s plan is not confirmed`);
      const out = await runCommand<{ task: number }>(sv, `bench:${sessionId}`, "task.create", { kind: "kiln.bench", sessionId }, async (tx) => {
        const task = await tx.createTask("kiln.bench", { sessionId, kind: session.kind }, { kind: "factory" });
        await record(tx, session, { actor: actorFor(store.setting("owner") ?? "owner"), cause: `bench:${sessionId}` }, { at: "started" }); // only its owner can start one (FR-032)
        return { task };
      });
      if (out.status === "refused") return refuse(out.detail ?? out.reason);
      return { sessionId, status: out.status === "applied" ? "started" : "repeat" };
    },
    async cancel(sessionId) {
      const session = store.session(sessionId);
      if (!session) return refuse(`no session ${sessionId} on this bench`);
      if (session.state === "complete" || session.state === "stopped") return refuse(`session ${sessionId} is ${session.state}`);
      store.setState(sessionId, "cancelled"); // first: a task that wakes from here on finds it
      running.get(sessionId)?.abort();
      try { await deps.handlers[session.kind]?.stopped?.(session, "cancelled"); } catch { /* it is cancelled either way */ }
      return { sessionId, status: "cancelled" };
    },
    async status(sessionId) {
      const session = store.session(sessionId);
      if (!session) return refuse(`no session ${sessionId} on this bench`);
      return { sessionId, status: session.state, ...(session.stopCode ? { stopCode: session.stopCode } : {}), ...(session.state === "waiting" ? { waitingFor: await waitingFor() } : {}) };
    },
  };
  return { port, kinds: (sv) => { s = sv; return [kind(sv)]; } };
}
