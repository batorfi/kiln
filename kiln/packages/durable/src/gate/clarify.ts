// r65 T009 to T015 (FR-001 to FR-019, research R2 to R11): a person lets a model look for what is unclear in the specification that lies at the gate, and answers one question at a time.
// It is an offer: the gate waits for the person's decision as before, and a decision ends it. What the model says is only a proposal of parts and words; KILN writes. The work itself is in clarify-task.ts.
import type { AskedQuestion, PartChange } from "#contracts/documents/clarify.ts";
import { MOST_ASKED, takenBack } from "#contracts/documents/clarify.ts";
import { PartError, withWords } from "#contracts/documents/parts.ts";
import { isActor } from "#contracts/events/grammar.ts";
import { CLARIFIER, stepsAt } from "#contracts/flow/work.ts";
import type { GateKey } from "#contracts/moves.ts";
import { plain } from "../canonical.ts";
import { Refuse, runCommand } from "../commands.ts";
import { appendEvent } from "../record/append.ts";
import type { Services } from "../services.ts";
import { spendOf } from "../spend.ts";
import type { Tx } from "../store.ts";
import { refused, type ClarifierLook, type CommandOutcome, type FeatureCopy, type FeatureWorkDocData, type GateId, type JSON, type Key, type Move, type Refusal, type TaskId } from "../types.ts";
import type { GateDocumentDocData, GateFile } from "../walk/document-check.ts";
import { draftKey, ownWordsKey, type GateDraftDocData, type OwnWordsDocData } from "./answers.ts";
import { gateExists, type GateDocData, type MoveDocData } from "./documents.ts";
import { featureOfGateId, pinnedFlowOfGate } from "./flow.ts";

/** How often a person can start it in one round of the gate. */
export const MOST_RUNS = 3;
export const SPEC = "spec.md", SPEC_GATE: GateKey = "3-spec";
const MOST_ANSWER = 1000;
/** A change of words that the person wrote. It is theirs to take or not. */
export interface Proposal { part: string; title: string; mine: string; text: string; state: "open" | "taken" | "kept"; /** What the draft had for this part before it was taken. Null: nothing. */ had?: string | null }
export interface ClarifiedAnswer {
  n: number; run: number; name: string; asks: string; text: string; suggested: boolean; at: number; by: string;
  /** Null in `state`: KILN is working it in. */
  state: "writing" | "written" | "entry-only" | "taken-back"; parts: PartChange[]; proposals: Proposal[]; /** Why only the entry was written. */ why?: string;
}
export type ShownQuestion = AskedQuestion & { n: number };
export type ClarifyState = "looking" | "asking" | "writing" | "failed" | "ended";
/** `kiln.clarify`, by gate. */
export interface ClarifyDocData {
  gateId?: string; feature?: string; gate?: GateKey; round?: number; runs?: number; state?: ClarifyState; by?: string; model?: string; same?: boolean; at?: number;
  /** How many questions were shown in this run, and in this round. */
  shown?: number; count?: number;
  waiting?: AskedQuestion[]; now?: ShownQuestion | null; answers?: ClarifiedAnswer[];
  /** The number of the last change that this made in the document. A decision names it. */
  change?: number;
  /** The task that works. What any other says comes too late. */
  task?: TaskId | null;
  /** The file is being written: stopping waits for that. */
  busy?: boolean; stopping?: string | null;
  failed?: { reason: "model" | "limit" | "unreadable"; says: string; n: number | null } | null;
  open?: string[]; how?: "all" | "nothing" | "stopped" | "decided"; /** Where a taking back goes back to. */ before?: ClarifyState; /** Parts that stood in the way of the last taking back. */ inTheWay?: string[] | null;
}
/** `kiln.clarified`, by feature and gate: for the next rounds. */
export interface ClarifiedDocData { list?: { gateId: string; n: number; asks: string; answer: string; day: string; parts: string[] }[] }
export type ClarifyJob = { gateId: GateId; feature: string; gate: GateKey; round: number; by: string; model: string; roleVersion?: number } & ({ kind: "look" } | { kind: "answer"; n: number; entered: boolean } | { kind: "take-back"; n: number });
export type ClarifyDo = { do: "start"; model: string } | { do: "answer"; n: number; text?: string; suggested?: true } | { do: "stop" } | { do: "again" } | { do: "take-back"; n: number } | { do: "proposal"; n: number; part: string; take: boolean };
export interface ClarifyView {
  /** Null: it can be started now. */
  why: string | null; asks: { model: string; where: string; same: boolean } | null; /** What the feature may still spend, in dollars. Null: it has no limit. */ left: number | null; runsLeft: number; most: number;
  now: { state: ClarifyState; run: number; nth: number; question: ShownQuestion | null; answers: ClarifiedAnswer[]; change: number; failed: ClarifyDocData["failed"]; clear: string[]; open: string[]; how: ClarifyDocData["how"] | null; model: string; same: boolean; inTheWay: string[]; at: number } | null;
}
const active = (d: ClarifyDocData | undefined): boolean => d?.state !== undefined && d.state !== "ended", cents = (n: number): number => Math.max(0, Math.floor(n * 100) / 100);
const person = (by: unknown): boolean => typeof by === "string" && isActor(by) && /^human@/.test(by);
const no = (detail: string, reason: Refusal["reason"] = "invalid-move"): never => { throw new Refuse(refused(reason, { detail })); };

/** Which model would ask, looked up anew each time. */
async function asker(s: Services, feature: string): Promise<{ copy: FeatureCopy; look: ClarifierLook }> {
  const doc = await s.store.snapshot<FeatureWorkDocData>("kiln.feature-work", feature); if (!s.work?.clarifier || !s.work.read || !s.work.write || !doc?.place) return { copy: doc as FeatureCopy, look: { missing: "KILN does not build this feature itself" } };
  // the model that really wrote it: a person may have let another one go on where the step stood still
  const wrote = (await s.store.tasks({ kind: "kiln.unit" })).filter((t) => { const i = t.input as { feature?: string; role?: string }; return i.feature === feature && i.role === "spec-writer"; }).at(-1)?.input as { model?: string } | undefined;
  try { return { copy: doc as FeatureCopy, look: await s.work.clarifier(doc as FeatureCopy, wrote?.model ?? doc.roles?.["spec-writer"]?.model ?? null) }; } catch (e) { return { copy: doc as FeatureCopy, look: { missing: (e as Error).message.slice(0, 300) } }; }
}
const roundOf = (gateId: string): number => Number(gateId.split(":")[3]);

/** For the page and the terminal. Null: this gate has no such offer. */
export async function clarifyOf(s: Services, gateId: GateId): Promise<ClarifyView | null> {
  const feature = featureOfGateId(gateId), g = await s.store.snapshot<GateDocData>("kiln.gate", gateId); if (!feature || !gateExists(g) || g.gateKey !== SPEC_GATE) return null;
  const paper = await s.store.snapshot<GateDocumentDocData>("kiln.gate-document", gateId); if (!s.work?.clarifier || !paper?.files?.some((f) => f.name === SPEC)) return null;
  const d = await s.store.snapshot<ClarifyDocData>("kiln.clarify", gateId), m = await s.store.snapshot<MoveDocData>("kiln.move", gateId), { look } = await asker(s, feature), spend = await spendOf(s, feature), left = spend === null ? null : cents(spend.limitUsd - spend.spentUsd), runsLeft = MOST_RUNS - (d?.runs ?? 0);
  const why = m?.record || m?.withdrawn ? "this gate is decided" : active(d) ? "a clarification is running" : runsLeft <= 0 ? `it was started ${MOST_RUNS} times in this round` : "missing" in look ? look.missing : null;
  const answers = plain(d?.answers ?? []);
  return { why, asks: "missing" in look ? null : { model: look.model, where: look.where, same: look.same }, left, runsLeft, most: MOST_ASKED, now: d?.state === undefined ? null : {
    state: d.state, run: d.runs!, nth: d.shown ?? 0, question: d.now ?? null, answers, change: d.change ?? 0, failed: d.failed ?? null, clear: answers.filter((a) => a.state !== "taken-back").map((a) => a.name), open: d.open ?? [], how: d.how ?? null, model: d.model!, same: d.same === true, inTheWay: d.inTheWay ?? [], at: d.at! } };
}

/** What a person does with it. Every act is one commit, and the work that follows is a task. */
export async function clarify(s: Services, gateId: GateId, key: Key, by: string, act: ClarifyDo): Promise<CommandOutcome<{ state: ClarifyState; change: number }>> {
  if (!person(by)) return refused("not-authorized", { detail: "only a person lets the specification be clarified" });
  if (typeof act !== "object" || act === null) return refused("invalid-move", { detail: "say what to do" });
  const feature = featureOfGateId(gateId), g = await s.store.snapshot<GateDocData>("kiln.gate", gateId), paper = await s.store.snapshot<GateDocumentDocData>("kiln.gate-document", gateId); if (!feature || !gateExists(g)) return refused("unknown-gate");
  if (g.gateKey !== SPEC_GATE || !paper?.files?.some((f) => f.name === SPEC) || !s.work?.clarifier) return refused("invalid-move", { detail: "only a specification that lies at its gate can be clarified" });
  const known = (await s.store.snapshot<{ requestHash?: string }>("kiln.command", key))?.requestHash !== undefined, flow = await pinnedFlowOfGate(s, g, gateId); if (!flow || !stepsAt(flow, SPEC_GATE)) return refused("invalid-move", { detail: "this flow has no specification that KILN writes" });
  let look: ClarifierLook | null = null, inTheWay: string[] | null = null;
  if (!known && (act.do === "start" || act.do === "again")) {
    if (s.health?.shouldHold(feature)) return refused("invalid-move", { detail: "this feature is held just now, by a budget that is used up or a rule in health.yaml: `kiln needs` says which" });
    look = (await asker(s, feature)).look; if ("missing" in look) return refused("invalid-move", { detail: look.missing });
    if (act.do === "start" && act.model !== look.model) return refused("stale", { detail: `now ${look.model} would ask, and not ${String(act.model).slice(0, 80)}; look again and start it then` });
  }
  if (!known && act.do === "take-back") {
    const d = await s.store.snapshot<ClarifyDocData>("kiln.clarify", gateId), a = d?.answers?.find((x) => x.n === act.n), copy = (await s.store.snapshot<FeatureWorkDocData>("kiln.feature-work", feature)) as FeatureCopy, [file] = await s.work.read!(copy, [paper.files.find((f) => f.name === SPEC)!.path]);
    if (a && a.state !== "taken-back" && a.state !== "writing") inTheWay = blocked(file?.text ?? "", a, await s.store.snapshot<GateDraftDocData>("kiln.gate-draft", draftKey(gateId, by)));
  }
  const done = await runCommand(s, key, "gate.clarify", { gateId, by, ...act } as unknown as JSON, async (tx) => {
    const m = await tx.doc<MoveDocData>("kiln.move", gateId, { record: null }); if (m.record || m.withdrawn) no("this gate is decided", "stale");
    const d = await tx.doc<ClarifyDocData>("kiln.clarify", gateId, {}), at = s.now(), round = roundOf(gateId);
    const task = async (job: Pick<ClarifyJob, "kind"> & Partial<{ n: number; entered: boolean }>, who: { model: string; roleVersion?: number }): Promise<void> => { d.task = await tx.createTask("kiln.clarify", plain({ gateId, feature, gate: SPEC_GATE, round, by, model: who.model, ...(who.roleVersion !== undefined ? { roleVersion: who.roleVersion } : {}), ...job }) as unknown as JSON, { kind: "factory" }); };
    const answerOf = (n: number): ClarifiedAnswer => d.answers?.find((x) => x.n === n) ?? no("there is no such answer");
    switch (act.do) {
      case "start": {
        if (active(d)) no("a clarification is running already"); if ((d.runs ?? 0) >= MOST_RUNS) no(`it was started ${MOST_RUNS} times in this round; decide, or send the work back`);
        const l = look as Exclude<ClarifierLook, { missing: string }>;
        Object.assign(d, { gateId, feature, gate: SPEC_GATE, round, runs: (d.runs ?? 0) + 1, state: "looking", by, model: l.model, same: l.same, at, shown: 0, count: d.count ?? 0, waiting: [], now: null, answers: d.answers ?? [], change: d.change ?? 0, busy: false, stopping: null, failed: null, open: [], inTheWay: null }); delete d.how;
        await appendEvent(tx, { type: "gate.clarify-started", subject: gateId, at, actor: by, cause: key, data: { feature, gate: SPEC_GATE, round, run: d.runs!, model: l.model, same: l.same } });
        await task({ kind: "look" }, l); break;
      }
      case "answer": {
        const had = d.answers?.find((x) => x.n === act.n); if (had) no(`this question is answered already: “${had.text}”`, "stale"); if (d.state !== "asking" || !d.now) no("no question is open"); const q = plain(d.now!); if (q.n !== act.n) no("another question is open now; read it first", "stale");
        const suggested = act.suggested === true, text = suggested ? q.options[q.suggested]! : typeof act.text === "string" ? act.text.replace(/[\x00-\x1f\x7f\s]+/g, " ").trim() : ""; if (text === "") no("write an answer, or take the suggested one"); if (text.length > MOST_ANSWER) no(`an answer can have at most ${MOST_ANSWER} letters`);
        d.answers = [...plain(d.answers ?? []), { n: q.n, run: d.runs!, name: q.name, asks: q.asks, text, suggested: suggested || text === q.options[q.suggested], at, by, state: "writing", parts: [], proposals: [] }]; Object.assign(d, { now: null, state: "writing", inTheWay: null });
        await task({ kind: "answer", n: q.n, entered: false }, { model: d.model! }); break;
      }
      case "stop": {
        if (!active(d)) no("no clarification is running", "stale"); if (d.before !== undefined) no("an answer is being taken back; that takes a moment");
        const a = d.answers?.find((x) => x.state === "writing"); // the entry comes first, also when somebody stops in this moment
        if (d.state === "writing" && (d.busy || !a || !(await entered(tx, d, a)))) d.stopping = by; else await endClarify(tx, d, { how: "stopped", by, cause: key, at }); break;
      }
      case "again": {
        if (d.state !== "failed") no("nothing failed", "stale"); const l = look as Exclude<ClarifierLook, { missing: string }>, n = d.failed!.n; Object.assign(d, { state: n === null ? "looking" : "writing", failed: null, model: l.model, same: l.same });
        await task(n === null ? { kind: "look" } : { kind: "answer", n, entered: true }, l); break;
      }
      case "take-back": {
        const a = answerOf(act.n); if (a.state === "taken-back") no("this answer is taken back already", "stale"); if (d.state === "looking" || d.state === "writing") no("KILN is working at the document just now; wait, or stop the clarification first"); if (d.state === "failed" && d.failed?.n === a.n) no("this answer is not worked in yet; go on or stop first");
        if (inTheWay?.length) no(`${inTheWay.join(", ")} ${inTheWay.length === 1 ? "has" : "have"} changed since, so nothing was taken back; change ${inTheWay.length === 1 ? "it" : "them"} yourself`);
        Object.assign(d, { before: d.state, state: "writing", inTheWay: null }); await task({ kind: "take-back", n: a.n }, { model: d.model! }); break;
      }
      case "proposal": {
        const a = answerOf(act.n), p = a.proposals.find((x) => x.part === act.part) ?? no("there is no such proposal"); if (typeof act.take !== "boolean") no("say whether to take it"); if (p.state !== "open") no("this is decided already", "stale"); if (d.state === "writing") no("KILN is working at the document just now; wait a moment");
        if (act.take) { p.had = await wordsTaken(tx, gateId, by, p.part, p.text, at); p.state = "taken"; } else p.state = "kept"; break;
      }
      default: no("start, answer, stop, again, take-back or proposal");
    }
    return { state: d.state!, change: d.change ?? 0 };
  }, by);
  if (done.status === "applied") s.watch.notify(feature); return done;
}

/** Whether the entry of an answer stands in the document. */
async function entered(tx: Tx, d: ClarifyDocData, a: ClarifiedAnswer): Promise<boolean> { return ((await tx.doc<ClarifiedDocData>("kiln.clarified", ownWordsKey(d.feature!, d.gate!), {})).list ?? []).some((x) => x.gateId === d.gateId && x.n === a.n); }
/** Puts words into the person's draft, as if they had written them. The words that stood there come back. */
export async function wordsTaken(tx: Tx, gateId: string, by: string, part: string, text: string | null, at: number): Promise<string | null> {
  const g = await tx.doc<GateDocumentDocData>("kiln.gate-document", gateId, {}), w = await tx.doc<GateDraftDocData>("kiln.gate-draft", draftKey(gateId, by), {}), file = plain(g.files!).find((f) => f.name === SPEC)!, all = plain(w.words ?? []), had = all.find((x) => x.file === SPEC && x.part === part)?.text ?? null, rest = all.filter((x) => !(x.file === SPEC && x.part === part));
  if (text !== null) try { withWords(file.text, part, text); } catch (e) { if (e instanceof PartError) no(e.message); throw e; }
  Object.assign(w, { gateId, by, savedAt: at, words: text === null ? rest : [...rest, { file: SPEC, part, text, at }] }); return had;
}
/** The parts that say something else by now. Words of the person on a part are in the way as well, unless they came from this answer. */
export function blocked(text: string, a: ClarifiedAnswer, draft: GateDraftDocData | undefined): string[] {
  const words = new Map((draft?.words ?? []).filter((w) => w.file === SPEC).map((w) => [w.part, w.text])), r = takenBack(text, { asks: a.asks, answer: a.text, changes: a.parts });
  return [...new Set([...("inTheWay" in r ? r.inTheWay : []), ...a.parts.filter((p) => words.has(p.key)).map((p) => p.title), ...a.proposals.filter((p) => p.state === "taken" && words.get(p.part) !== p.text).map((p) => p.title)])];
}
/** What the person wrote themselves: at this gate, and in earlier rounds. */
export const wordsOf = (draft: GateDraftDocData | undefined, own: OwnWordsDocData | undefined): Set<string> => new Set([...(draft?.words ?? []).filter((w) => w.file === SPEC).map((w) => w.part), ...(own?.files?.[SPEC] ?? []).map((w) => w.key)]);

/** The end, with what is still open. Only once for each run. */
export async function endClarify(tx: Tx, d: ClarifyDocData, o: { how: NonNullable<ClarifyDocData["how"]>; by: string; cause: string; at: number }): Promise<void> {
  const mine = (d.answers ?? []).filter((a) => a.run === d.runs), open = [...(d.now ? [d.now.name] : []), ...(d.waiting ?? []).map((q) => q.name)];
  for (const a of d.answers ?? []) if (a.state === "writing") { a.state = "entry-only"; a.why = o.how === "decided" ? "the gate was decided first" : "it was stopped first"; }
  Object.assign(d, { state: "ended", how: o.how, open: o.how === "all" || o.how === "nothing" ? [] : open, now: null, waiting: [], task: null, busy: false, stopping: null, failed: null }); delete d.before;
  await appendEvent(tx, { type: "gate.clarified", subject: d.gateId!, at: o.at, actor: o.by, cause: o.cause, data: { feature: d.feature!, gate: d.gate!, round: d.round!, run: d.runs!, asked: d.shown ?? 0, answered: mine.length, suggested: mine.filter((a) => a.suggested).length, entryOnly: mine.filter((a) => a.state === "entry-only").length, how: o.how } });
}

/** r65 (R6): a decision names the last change that was read. A gate without a clarification needs nothing. */
export function clarifiedFault(d: ClarifyDocData | undefined, move: Pick<Move, "clarified">): Refusal | null {
  if (d?.state === undefined) return move.clarified === undefined || move.clarified === 0 ? null : refused("invalid-move", { detail: "nothing was clarified at this gate" });
  if (d.state === "writing") return refused("invalid-move", { detail: "clarifying: your answer is being written into the document; wait for it, or stop the clarification" });
  return (move.clarified ?? 0) === (d.change ?? 0) ? null : refused("stale", { detail: "the document was clarified since you read it; read it again" });
}
/** In the commit of the decision, or of what withdraws the gate. */
export async function decided(tx: Tx, gateId: string, move: Move | null, o: { by: string; cause: string; at: number }): Promise<void> {
  const d = await tx.doc<ClarifyDocData>("kiln.clarify", gateId, {}), against = move && clarifiedFault(plain(d), move); if (against) throw new Error(against.detail);
  if (active(d)) await endClarify(tx, d, { how: "decided", ...o });
}
/** The document as it stands in the file, for whoever writes next. */
export const specIn = (files: readonly GateFile[]): GateFile => files.find((f) => f.name === SPEC)!;
export { CLARIFIER };
export interface ClarifyApi { of(gateId: string): Promise<ClarifyView | null>; act(gateId: string, key: Key, by: string, act: ClarifyDo): Promise<CommandOutcome<{ state: ClarifyState; change: number }>> }
