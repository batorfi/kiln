// r43 T040 (FR-019, FR-020, FR-023, FR-025, research.md R8): a question about a space is a private session: the question, everything read for it and the answer are in the private store of the person who asked, and the space's own record holds
// its identifier only. The model proposes; `claims.ts` decides what is shown.
import { actorFor } from "#contracts/events/grammar.ts";
import { connect } from "#durable/channel/client.ts";
import { channelSocketPath } from "#durable/channel/path.ts";
import { shortenTo, whyStopped } from "#bench/research.ts";
import type { SessionHandler } from "#bench/session-task.ts";
import { BenchStore, sha256, type ExploreQuestion, type StopCode } from "#bench/store.ts";
import { withholdSecrets } from "#scan/secrets.ts";
import { checkReply, claimOf, parseReply, type Claim } from "./claims.ts";
import { ExploreError } from "./clone.ts";
import { lastScan, statusView } from "./look.ts";
import type { Session, ServeOptions } from "./serve.ts";
import { factoryIdOf, withSpace } from "./serve.ts";
import { correctionsFor, firstPlaces, materialOf, readerOf, type Material } from "./sources.ts";
import { findSpace, type Home, type Space } from "./space.ts";
import { checkTrace, firstSteps, outlineOf, startOf, titleOf, walkFrom, type Start, type Trace, type Walk } from "./trace.ts";

export const EXPLORER = "explorer";
/** After so many calls a small model goes in circles, and a person has waited long enough. */
const MOST_READS = 10;
/** What a reply to a question looks like. A trace has a form of its own. */
const FORM = `Answer with one JSON object and nothing else:

{"answer": "two or three plain sentences",
 "claims": [
   {"text": "one statement", "source": 3, "quote": "exact words from that text"},
   {"fact": {"kind": "calls", "from": "checkout", "to": "apply_discount"}}],
 "unknown": ["what the question asks that you could not find"]}`;
export interface Answer {
  /** The model's few sentences. Empty when nothing in it could be confirmed. */
  answer: string;
  claims: Claim[];
  unknown: string[];
  /** What was read for it, by name and lines. */
  read: string[];
  /** Parts that were not looked at, and why. */
  notLookedAt: string[];
  commit: string;
  model: string;
  /** Of a trace: where it began and stopped, and its drawing. The steps are the claims, in order. */
  trace?: Trace;
  /** The model gave no usable reply. */
  failed?: string;
}
export const confirmed = (a: Answer): Claim[] => a.claims.filter((c) => c.state === "confirmed");
export const digestOf = (question: string, a: Answer): string => sha256(JSON.stringify([question, a.commit, a.answer, a.claims, a.unknown])).slice(0, 16);

/** The private store, for its owner. */
export function openPrivate(hostDir: string, by: string): BenchStore {
  const store = new BenchStore(hostDir), owner = store.setting("owner");
  if (owner !== undefined && actorFor(owner) !== actorFor(by)) { store.close(); throw new ExploreError(`the private questions on this machine are ${owner}'s, and nobody else can ask or read here`); }
  if (owner === undefined) store.setSetting("owner", by);
  return store;
}

/** A question about how good a person is, or who did what how well. Asked of code, `who calls this?` is an ordinary question. */
export const aboutPeople = (question: string): boolean => {
  const people = /\b(who|whose|developers?|engineers?|programmers?|authors?|contributors?|colleagues?|teammates?|people|person|employees?|committers?)\b/i.test(question);
  return people && (/\b(best|worst|better|worse|good|bad|slow|slowest|fast|fastest|lazy|laziest|weak|weakest|strong|strongest|productive|competent|incompetent|careless|sloppy|performance|performing|to blame|fault)\b/i.test(question) || /\b(rank|rate|score|grade|compare|evaluate|judge)\b[^?]*\b(developers?|engineers?|programmers?|authors?|contributors?|people|colleagues?|committers?)\b/i.test(question) || /\bmost\b[^?]*\b(bugs|commits|lines|mistakes|errors)\b/i.test(question));
};

/** What an answer cannot know, in words. */
export async function notLookedAt(s: Space, m: Material): Promise<string[]> {
  const out: string[] = [], live = (await statusView(s)).scan;
  if (m.structure === null) out.push(live.state === "running" || live.state === "interrupted" ? `the scan of this commit has not finished (${live.phase ?? "starting"}), so names, calls and the pages about the modules are not known yet` : `this commit has not been scanned, so names, calls and pages are not known yet: kiln explore scan ${s.name}`);
  else {
    if (live.state === "running" || live.state === "interrupted") out.push("a newer scan has not finished; this is about the commit of the last finished one");
    for (const [language, n] of Object.entries(m.structure.notParsed ?? {}).sort((a, b) => b[1] - a[1])) out.push(`${n} file${n === 1 ? "" : "s"} in ${language} (not parsed)`);
  }
  if (s.exclude.length > 0) out.push(`${s.exclude.join(", ")} (left out)`);
  return out;
}

export interface AskDeps { store: BenchStore; space(): Space; model: string; context: number }
export function exploreHandler(d: AskDeps): SessionHandler {
  let last: { key: string; material: Promise<Material> } | undefined;
  const material = (commit: string): Promise<Material> => {
    const s = d.space(), key = `${s.id} ${commit}`;
    if (last?.key !== key) last = { key, material: materialOf(s, commit) };
    return last.material.then((m) => { if (m.structure === null) last = undefined; return m; }, (e: unknown) => { last = undefined; throw e; }); // a scan that finishes meanwhile is seen
  };
  const asked = (id: string): ExploreQuestion => { const q = d.store.exploreQuestion(id); if (!q) throw new Error("the question is gone"); return q; };
  const chars = d.context * 3.5, calls = new Map<string, Map<string, number>>();
  /** Made anew for each use: checking adds to a walk. */
  const followed = async (m: Material, q: ExploreQuestion): Promise<{ start: Start; walk: Walk }> => { const start = await startOf(m, q.text); return { start, walk: await walkFrom(m, start) }; };
  return {
    async prepare(session, progress) {
      const q = asked(session.id), m = await material(q.commit), keeping = { store: d.store, sessionId: session.id };
      const parts = [`Task: ${q.mode === "trace" ? "trace" : "question"}`, ...(q.mode === "trace" ? [await (async () => { const { start, walk } = await followed(m, q); return firstSteps(m, keeping, start, walk, chars * 0.25); })()] : await (async () => { const places = await firstPlaces(m, keeping, q.text, chars * 0.35); return [`Question: ${withholdSecrets(q.text).text}`, places.length > 0 ? `What KILN found by the question's words:\n\n${places.join("\n\n")}` : "KILN found nothing by the question's words. Try search-sources with other words.", FORM]; })())];
      if (progress.reads >= 6) parts.push("You have read enough. Answer now with what you have, and say under `unknown` what is missing.");
      if (progress.answers > 0) parts.push("Your last answer could not be used: it was not the JSON object that was asked for, or none of its quotations stand in the texts. Copy each quotation exactly from the text whose number you give. If no text shows the answer, give no claims and say so. Answer with the JSON object only.");
      return { role: EXPLORER, model: d.model, brief: parts.join("\n\n"), sources: readerOf(m, keeping, { asked: calls.get(session.id) ?? calls.set(session.id, new Map()).get(session.id)!, over: progress.reads >= MOST_READS }), waitedFor: true, shorten: (c) => shortenTo(Math.max(2000, chars * 0.3), c) };
    },
    async finish(session, text, progress) {
      const q = asked(session.id), m = await material(q.commit), corrections = await m.corrections(), always = correctionsFor(corrections, q.text), read = d.store.sources(session.id), reply = parseReply(text);
      const at = q.mode === "trace" ? await followed(m, q) : undefined, traced = at && (await checkTrace(reply, at.start, at.walk, { material: m, read, corrections }));
      const claims = traced ? [...always.map(claimOf), ...traced.claims] : reply ? await checkReply(reply, { material: m, read, corrections, always }) : always.map(claimOf);
      const stands = claims.some((c) => c.state === "confirmed" && c.label !== "from a person" && !c.leads);
      if (progress.answers === 0 && (!reply || (reply.claims.length > 0 && !stands))) return "again";
      const answer: Answer = { answer: claims.some((c) => c.state === "confirmed") && stands ? reply!.answer : "", claims, unknown: reply?.unknown ?? [], read: read.map((r) => r.ref), notLookedAt: await notLookedAt(d.space(), m), commit: q.commit, model: d.model, ...(traced ? { trace: traced.trace } : {}), ...(reply ? {} : { failed: "the model's reply was not in the agreed form, twice" }) };
      d.store.setExploreAnswer(session.id, JSON.stringify(answer));
    },
  };
}

// ── from the side of the person who asks ─────────────────────────────────────────────────────────────────────

export const shown = (sessionId: string): string => `q-${sessionId.slice(2, 8)}`;
export interface Mine extends Omit<ExploreQuestion, "answer"> { id: string; state: string; stopCode: StopCode | null; answer: Answer | null }
const mine = (store: BenchStore, q: ExploreQuestion): Mine => { const s = store.session(q.sessionId)!; return { ...q, id: shown(q.sessionId), state: s.state, stopCode: s.stopCode, answer: q.answer === null ? null : (JSON.parse(q.answer) as Answer) }; };
export const questionsOf = (store: BenchStore, s: Space): Mine[] => store.exploreQuestions(s.id).map((q) => mine(store, q));
/** By the identifier that is shown, or a longer one. */
export function questionNamed(store: BenchStore, name: string): Mine {
  const id = name.replace(/^[qs]-/, ""), all = /^[0-9a-f]{4,}$/.test(id) ? store.sessions({ kind: "explore" }).filter((s) => s.id.startsWith(`s-${id}`)) : [];
  if (all.length > 1) throw new ExploreError(`"${name}" could be ${all.length} questions: give more of its letters`);
  const q = all.length === 1 ? store.exploreQuestion(all[0].id) : undefined;
  if (!q) throw new ExploreError(`you have no question "${name}". All of them: kiln explore questions`);
  return mine(store, q);
}

/** Asks, and stays until there is an answer. The question itself never leaves the private store: the process that has the space open is told its identifier. */
export async function ask(home: Home, name: string, o: ServeOptions & { question: string; mode?: "ask" | "trace"; commit?: string; everyMs?: number; signal?: AbortSignal; /** r44: another agent asks. */ agent?: { elsewhere: boolean }; onWait?: () => void; /** Told once the question is in the private store and is being answered. */ onAsked?: (sessionId: string) => void }): Promise<Mine> {
  const question = o.question.trim();
  if (question === "") throw new ExploreError("say what you want to know");
  if (question.length > 2000) throw new ExploreError("a question can have at most 2,000 characters");
  if (o.mode !== "trace" && aboutPeople(question)) throw new ExploreError("KILN does not rate or compare people. Ask about the code: what it does, where it changes often, what it depends on");
  const store = openPrivate(home.hostDir, o.by);
  let id: string | undefined;
  try {
    return await withSpace(home, name, o, async (x: Session) => {
      if (x.factory && x.model === undefined) throw new ExploreError(`a question needs a model, and "${x.space.name}" has none that can be used here. What needs none: kiln explore map, hotspots, and the pages in ${x.space.knowledge}`);
      if (id === undefined) id = store.askExplore({ factoryId: factoryIdOf(x.space), space: x.space.id, mode: o.mode ?? "ask", text: question, commit: o.commit ?? (await lastScan(x.space))?.commit ?? x.space.commit, ...(o.agent ? { agent: o.agent } : {}) }).sessionId;
      try {
        await x.run({ do: "ask", session: id });
      } catch (e) {
        if (e instanceof ExploreError) store.forgetExplore(id); // it was never begun
        throw e;
      }
      o.onAsked?.(id);
      for (let waits = 0; ; waits++) {
        const q = mine(store, store.exploreQuestion(id) ?? (() => { throw new ExploreError("the question was deleted"); })());
        if (q.state === "complete") return q;
        if (q.state === "stopped") throw new ExploreError(`there is no answer: ${whyStopped(q.stopCode ?? "internal")}${q.stopCode === "timeout" ? ". Asking again can help, or asking for less at once" : ""}${q.stopCode === "egress-blocked" ? `. Allow it for questions too: kiln explore model ${x.space.name} ${o.modelId ?? "<id>"} --allow-remote` : ""}`);
        if (q.state === "cancelled") throw new ExploreError("the question was stopped");
        if (o.signal?.aborted) { await x.run({ do: "stop", session: id }); throw new ExploreError("the question was stopped"); }
        if (waits === 8 && q.state === "waiting") o.onWait?.();
        if (!x.factory) (await connect(channelSocketPath(x.space.store))).close(); // is the other process still there?
        await new Promise((r) => setTimeout(r, o.everyMs ?? 250));
      }
    });
  } finally {
    store.close();
  }
}

/** There is no trace, but KILN has followed the calls without the model. */
export class NoTrace extends ExploreError { override name = "NoTrace"; readonly outline: Trace; constructor(why: string, outline: Trace) { super(why); this.outline = outline; } }
/** Follows something from its entry point. Where it starts is settled first, without a model: when a name could be several, the person chooses. */
export async function trace(home: Home, name: string, o: ServeOptions & { from: string; everyMs?: number; signal?: AbortSignal; onWait?: () => void; onAsked?: (sessionId: string) => void }): Promise<Mine> {
  const { m } = await scannedMaterial(await findSpace(home, name)), start = await startOf(m, o.from);
  try {
    return await ask(home, name, { ...o, mode: "trace", question: titleOf(start), commit: m.commit });
  } catch (e) {
    if (!(e instanceof ExploreError) || o.signal?.aborted) throw e;
    throw new NoTrace(e.message, outlineOf(start, await walkFrom(m, start)));
  }
}
/** The commit of the last finished scan, for what needs one. */
export async function scannedMaterial(s: Space): Promise<{ m: Material }> {
  const commit = (await lastScan(s))?.commit, m = commit === undefined ? undefined : await materialOf(s, commit);
  if (m === undefined || m.structure === null) throw new ExploreError(`"${s.name}" has not been scanned, so KILN does not know what enters the program: kiln explore scan ${s.name}`);
  return { m };
}
