// r61 T035 (FR-029): the director's questions, asked about what a page shows and answered in words. The answers are those of `kiln director ask`: from the record alone, without a model, each with the entries behind it. A person names a feature, a time or an entry, never a gate or a number that they would have to look up.
import { answerQuestion } from "#director/questions.ts";
import { featuresNow } from "#director/roadmap/reshape.ts";
import { rowsInOrder } from "#director/roadmap/versions.ts";
import type { Event } from "#contracts/events/types.ts";
import { showRecord } from "#durable/record/tools.ts";
import { whoIs } from "#server/in-words.ts";
import { eventsSince, featuresOf, headSeq, type FeatureLine } from "#server/records.ts";
import { Fault } from "./confirm.ts";

/** An entry of the record, as a link to it. */
export interface Source { seq: number; what: string; at: number }
export interface Told { says: string[]; sources: Source[]; /** Entries that are not named one by one. */ more: number }
const MOST = 12;
const NAMED: Record<string, string> = {
  "gate.opened": "a gate opened", "gate.settled": "a gate was decided", "gate.withdrawn": "a gate was withdrawn", "move.committed": "a decision was written down", "unit.queued": "a step was planned", "unit.started": "a step began", "unit.settled": "a step ended", "unit.failed": "a step failed", "unit.aborted": "a step was ended",
  "walk.admitted": "a feature began", "feature.begun": "the copy of a feature was made", "branch.pushed": "a branch was pushed", "request.opened": "a pull request was opened", "main.brought": "the newest main was brought in", "merge.asked": "a person said how merging goes on", "private.cleared": "a person looked at places that seemed private", "remark.decided": "a person decided about a remark", "feature.merged": "a feature was merged", "feature.closed": "a feature was closed without merging", "feature.not-begun": "a feature could not begin", "step.told": "a step was told what it needs", "document.checked": "a document was checked", "gate.answered": "remarks were sent", "gate.clarify-started": "a person had the specification questioned", "gate.clarified": "the questions about the specification ended", "gate.clarify-taken-back": "an answer about the specification was taken back", "comments.replied": "the writer answered comments", "judge.answered": "a judge gave its judgment", "requirements.judged": "the requirements were checked", "criteria.looked": "a person looked at what no command can show", "task.committed": "a task was committed", "task.stopped": "KILN stopped at a task", "task.resumed": "a person said how it goes on", "commands.allowed": "commands were allowed", "commands.ran": "KILN ran a command", "judge.asked-again": "a judge was asked to look again", "judge.not-seen": "a person approved words that no judge had read", "objections.answered": "the writer answered a judge", "objection.accepted": "a person approved over an objection", "document.committed": "an approved document was committed", "step.not-made": "a step could not begin", "spend.stopped": "a feature reached its limit", "spend.raised": "a limit was raised", "walk.completed": "a feature was merged", "walk.left-lane": "a feature went back to the roadmap", "walk.not-admitted": "a feature was not admitted", "command.accepted": "an act was taken in", "roadmap.row-edited": "a planned feature was changed", "roadmap.row-moved": "a planned feature was moved", "roadmap.row-dropped": "a planned feature was dropped", "roadmap.row-put-back": "a dropped feature was put back", "roadmap.version-produced": "a new version of the roadmap", "roadmap.row-proposed": "a change was proposed", "roadmap.row-proposal-decided": "a proposal was decided",
  "roadmap.planner-asked": "the planner asked something", "roadmap.synthesis-answered": "a model answered a question", "roadmap.alternative-requested": "an alternative was asked for", "factory.started": "KILN started", "delegation.armed": "the rest of a feature was handed over",
};
/** KILN has more kinds of entries than it has words for. The rest keeps its own name, readable. */
export const eventSaid = (type: string): string => NAMED[type] ?? type.replace(/[.-]/g, " ");
const source = (e: Event): Source => ({ seq: e.seq, what: eventSaid(e.type), at: Date.parse(e.time) });
const seqOf = (x: string): number | null => { const m = /(\d+)$/.exec(x); return m ? Number(m[1]) : null; };
const at = async (store: string, seqs: (number | null)[]): Promise<Source[]> => (await Promise.all([...new Set(seqs.filter((n): n is number => n !== null && n > 0))].map(async (n) => (await showRecord(store, { from: n, to: n }))[0]))).flatMap((e) => (e ? [source(e)] : []));
const list = (names: string[]): string => names.length < 2 ? names.join("") : `${names.slice(0, -1).join(", ")} and ${names.at(-1)}`;

/** Why a feature waits, or what it does. `id`: of a planned feature, or of one that began. */
export async function whyOf(store: string, id: string, me: string): Promise<Told> {
  const [rows, lines, begun] = [await rowsInOrder(store), await featuresOf(store, me), await featuresNow(store)], row = rows.find((r) => r.id === id), line = lines.find((l) => l.feature === id); if (!row && !line) throw new Fault(404, "there is no such feature in this factory");
  const name = row?.short || line?.name || id;
  if (line && (begun.has(id) || line.outcome !== "not admitted")) return beganSays(store, line, name, me);
  const lineOf = (d: string): FeatureLine | undefined => lines.find((l) => l.feature === d), nameOf = (d: string): string => rows.find((r) => r.id === d)?.short || lineOf(d)?.name || "a feature that is not planned any more", missing = (row!.deps ?? []).filter((d) => lineOf(d)?.outcome !== "merged");
  const record = await showRecord(store), last = (test: (e: Event) => boolean): Event[] => { const e = record.findLast(test); return e ? [e] : []; }, wrote = (d: string): Event[] => last((e) => e.type === "roadmap.row-edited" && (e.data as { rowId?: string }).rowId === d);
  const sources = [...wrote(id), ...missing.flatMap((d) => { const own = last((e) => e.correlation === `run:${d}`); return own.length ? own : wrote(d); })]; // what decides it, and nothing beside it
  return { says: missing.length ? [`${name} waits because ${list(missing.map(nameOf))} ${missing.length === 1 ? "is" : "are"} not merged.`, ...missing.flatMap((d) => { const l = lineOf(d); return l ? [`${nameOf(d)} ${l.now}.`] : [`${nameOf(d)} was not begun.`]; })] : [`${name} waits for you. It begins when you admit it at the Roadmap gate, and not before.${row!.deps?.length ? " All that it needs is merged." : " It needs no other feature."}`], sources: [...new Map(sources.map((e) => [e.seq, source(e)])).values()], more: 0 };
}
async function beganSays(store: string, l: FeatureLine, name: string, me: string): Promise<Told> {
  if (l.gateId) {
    const a = await answerQuestion(store, "order", { gate: l.gateId }), run = await showRecord(store, { run: l.feature }), opened = run.findLast((e) => e.type === "gate.opened" && e.subject === l.gateId), caused = opened?.causation.startsWith("evt:") ? await at(store, [seqOf(opened.causation)]) : []; if ("refused" in a) throw new Fault(404, "that gate does not wait any more");
    const cause = caused[0]; return { says: [`${name} ${l.now}, for a decision of yours.`, ...(cause ? [`The gate opened because ${cause.what}.`] : [])], sources: [...(opened ? [source(opened)] : []), ...caused], more: 0 };
  }
  const run = await showRecord(store, { run: l.feature }), e = l.outcome === "stopped" ? run.findLast((x) => x.type === "unit.failed") : l.ended !== null ? run.findLast((x) => /^walk\.(completed|left-lane|not-admitted)$/.test(x.type)) : run.findLast((x) => x.type === "unit.started" || x.type === "unit.settled");
  return { says: [l.outcome === "stopped" ? `${name} ${l.now}. It goes on when a person sends it back or KILN is started again.` : l.ended !== null ? `${name} does not wait. It ${/^was |^went /.test(l.now) ? "" : "was "}${l.now}.` : `${name} does not wait. Now: ${l.now}.`, ...(e?.actor?.startsWith("human@") ? [`Decided by ${whoIs(e.actor, me)}.`] : [])], sources: e ? [source(e)] : [], more: 0 };
}
/** What happened since a time. */
export async function sinceThen(store: string, time: number): Promise<Told> {
  const { events } = await eventsSince(store, { time }), from = (events[0]?.seq ?? (await headSeq(store)) + 1) - 1, a = await answerQuestion(store, "history", { since: String(from) }); if ("refused" in a) throw new Fault(422, "KILN cannot read that far back");
  const count = new Map<string, number>(); for (const e of events) if (e.type !== "command.accepted") count.set(e.type, (count.get(e.type) ?? 0) + 1); // of each act, the entry that says what it did is counted
  const told = [...count].sort((x, y) => y[1] - x[1]), newest = events.filter((e) => e.type !== "command.accepted").slice(-MOST).reverse().map(source);
  return { says: told.length === 0 ? ["Nothing happened since then."] : [`${a.sources.length} ${a.sources.length === 1 ? "entry" : "entries"} since then.`, ...told.slice(0, 8).map(([t, n]) => `${n} × ${eventSaid(t)}`), ...(told.length > 8 ? [`And ${told.length - 8} other kinds.`] : [])], sources: newest, more: Math.max(0, a.sources.length - newest.length) };
}
/** Why an entry is there. */
export async function causeOf(store: string, seq: number): Promise<Told> {
  const a = await answerQuestion(store, "cause", { event: String(seq) }); if ("refused" in a) throw new Fault(404, "there is no such entry in the record");
  const [e] = await showRecord(store, { from: seq, to: seq }), cause = e!.causation.startsWith("evt:") ? await at(store, [seqOf(e!.causation)]) : [];
  return { says: [cause[0] ? `Entry ${seq} (${eventSaid(e!.type)}) is there because of entry ${cause[0].seq} (${cause[0].what}).` : `Entry ${seq} (${eventSaid(e!.type)}) is there because of an act: nothing in the record came before it.`], sources: [source(e!), ...cause], more: 0 };
}
/** How much is known and under way. */
export async function stateNow(store: string, me: string): Promise<Told> {
  const a = await answerQuestion(store, "state", {}), lines = await featuresOf(store, me); if ("refused" in a) throw new Fault(422, "KILN cannot say it now"); const going = lines.filter((l) => l.ended === null || l.outcome === "stopped"), last = await at(store, [await headSeq(store)]);
  return { says: [going.length ? `${going.length} ${going.length === 1 ? "feature is" : "features are"} under way.` : "No feature is under way.", ...going.slice(0, 10).map((l) => `${l.name} ${l.now}.`), `${lines.filter((l) => l.outcome === "merged").length} merged so far. The record knows ${a.sources.length} pieces of work.`], sources: last, more: 0 };
}
