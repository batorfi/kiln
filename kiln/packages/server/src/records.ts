// r61 T019 (FR-025, research R5, R6): the features of a factory and one feature whole, read from the record when somebody asks. It needs no owner: a factory that is not running is read the same way, and nothing here writes.
// The words of a finished feature are in its archive file. When that is gone, everything that the record itself holds is still told, and what is missing is named.
import { existsSync } from "node:fs";
import { join } from "node:path";
import type { Event } from "#contracts/events/types.ts";
import type { FlowDefinition } from "#contracts/flow/types.ts";
import { ArchiveError, readArchive, verifyArchive } from "#durable/record/archive.ts";
import { fromReader, headOf, readRecord, readRun } from "#durable/record/read.ts";
import { refString } from "#contracts/events/grammar.ts";
import { resolveRef } from "#durable/record/refs.ts";
import { readEvents, type SimpleLogEvent } from "#durable/record/simple-log.ts";
import { STORE_FILE } from "#durable/library/open.ts";
import { verifyRecord, withReader as readerOf, type Verification } from "#durable/record/tools.ts";
import { gateName, inWords, MOVED, placeWord, whoIs } from "./in-words.ts";
import { joined, journeyOf, ranOf, without, type Journey, type Returned, type Span, type StepTold } from "./insight/journey.ts";

/** Only where a record is: to look at one never begins one. */
/** Whether a factory has kept a record at this place. */
export const hasRecord = (store: string): boolean => existsSync(join(store, STORE_FILE));
export const withReader: typeof readerOf = (store, use) => { if (!hasRecord(store)) return Promise.reject(new Error("there is no record at this place")); return readerOf(store, use); };

export type Outcome = "under way" | "waits" | "stopped" | "merged" | "given up" | "not admitted";
export interface FeatureLine {
  feature: string; name: string; outcome: Outcome; /** One line, in words. */ now: string; began: number; ended: number | null;
  /** Who decided how many gates. */ decided: { by: string; gates: number }[];
  steps: number; /** The gate that waits. */ gateId: string | null; archived: boolean;
}
export interface Line extends Omit<FeatureLine, "name" | "decided" | "now"> { decided: Map<string, number>; running: Map<number, string>; open: Map<string, string>; last: string; reason: string; /** r63: where it stands still until a person says how it goes on. */ halted?: { what: string; at: number } | null; /** r63: it was closed without merging. */ closed?: boolean; /** r63: approved at Merge, and not merged yet. */ sent?: { says: string; at: number } | null; /** Since when each step runs, and each gate waits. */ began_: Map<string, number>; lastAt: number }
/** `starts`: when KILN began to run again, with the last entry before that. */
interface Known { seq: number; lines: Map<string, Line>; /** A start was told, and no step got the lane since. */ fresh: boolean; starts: { at: number; before: number; seq: number }[]; lastAt: number }

const at = (e: Event): number => Date.parse(e.time);
/** The feature that an entry belongs to. */
export const runOf = (e: Event): string | null => { const r = e.correlation?.startsWith("run:") ? e.correlation.slice(4) : null; return r !== null && !r.includes(":") ? r : null; };
export function foldLine(lines: Map<string, Line>, e: Event): void {
  const feature = runOf(e); if (feature === null || !/^(gate|unit|walk|feature)\.|^task\.(stopped|resumed)$|^request\.opened$/.test(e.type)) return;
  let l = lines.get(feature); if (!l) lines.set(feature, l = { feature, outcome: "under way", began: at(e), ended: null, decided: new Map(), steps: 0, gateId: null, archived: false, running: new Map(), open: new Map(), last: "", reason: "", began_: new Map(), lastAt: at(e) }); l.lastAt = at(e);
  const d = e.data as Record<string, unknown>, unit = Number(d.unit), end = (o: Outcome): void => { l.outcome = o; l.ended = at(e); l.running.clear(); l.open.clear(); };
  switch (e.type) {
    case "gate.opened": l.open.set(e.subject, String(d.gateKey)); l.began_.set(e.subject, at(e)); l.last = String(d.gateKey); l.halted = null; l.sent = null; break;
    case "gate.settled": { l.open.delete(e.subject); const by = String(d.decidedBy); l.decided.set(by, (l.decided.get(by) ?? 0) + 1); if (/:9-pr:/.test(e.subject) && d.move === "approve") l.sent = { says: "waits to be merged", at: at(e) }; break; }
    case "gate.withdrawn": l.open.delete(e.subject); break;
    case "walk.returned": l.halted = null; l.sent = null; break;
    case "request.opened": l.sent = { says: "its pull request is open", at: at(e) }; break;
    case "feature.closed": end("given up"); l.closed = true; break;
    case "unit.started": l.halted = null; l.steps += l.running.has(unit) ? 0 : 1; l.running.set(unit, String(d.label)); l.began_.set(`${unit}`, at(e)); if (l.outcome === "stopped") { l.outcome = "under way"; l.ended = null; } break;
    case "unit.settled": case "unit.aborted": l.running.delete(unit); break;
    case "unit.failed": l.running.delete(unit); if (l.open.size > 0) break; /* r65: something asked beside a gate failed, and the gate waits as before */ l.outcome = "stopped"; l.ended = at(e); l.last = String(d.label); l.reason = String(d.reason ?? ""); break;
    case "task.stopped": l.halted = { what: String(d.what ?? ""), at: at(e) }; l.ended = null; break;
    case "task.resumed": if (d.how === "end") { l.outcome = "stopped"; l.ended = at(e); } else l.halted = null; break;
    case "walk.completed": end("merged"); break;
    case "walk.left-lane": end("given up"); break;
    case "walk.not-admitted": end("not admitted"); break;
    case "feature.archived": l.archived = true; break;
    default: break;
  }
  l.gateId = [...l.open.keys()].at(-1) ?? null;
  if (l.ended === null) l.outcome = l.gateId ? "waits" : l.halted ? "stopped" : "under way";
}
/** Since when it is as `nowOf` says. */
export const sinceOf = (l: Line): number => l.ended ?? (l.gateId === null && l.halted ? l.halted.at : l.gateId === null && l.running.size === 0 && l.sent ? l.sent.at : undefined) ?? (l.gateId ? l.began_.get(l.gateId) : l.running.size > 0 ? l.began_.get(`${[...l.running.keys()].at(-1)}`) : undefined) ?? l.lastAt;
export const nowOf = (l: Line): string => l.outcome === "merged" ? "merged" : l.outcome === "given up" ? (l.closed ? "was closed without merging" : "went back to the roadmap") : l.outcome === "not admitted" ? "was not admitted" : l.outcome === "stopped" ? (l.halted ? (l.ended === null ? `stands still at “${l.halted.what}”` : `was ended at “${l.halted.what}”`) : `stopped: ${inWords(l.last)} failed`)
  : l.gateId ? `waits at ${gateName(l.open.get(l.gateId)!)}` : l.running.size > 0 ? [...l.running.values()].at(-1)!.replace(/^.*$/, (x) => inWords(x)) : l.sent ? l.sent.says : "between two steps";

/** Of each store, what was read of it last. The record only grows, so the rest is read from there; a store that was replaced begins again. */
const known = new Map<string, Known>();
const NAMES = "kiln.roadmap-row";
/** The last act of a start that no entry of its own told, in records from before r36: the lane is taken from a step that a stop had left holding it. */
export const isStart = (e: Event): boolean => e.type === "server.started" || (e.type === "lane.released" && (e.data as { reason?: string }).reason === "owner-restart");
async function upTo(store: string, src: ReturnType<typeof fromReader>): Promise<Known> {
  const { next } = await headOf(src), old = known.get(store), k: Known = old && old.seq < next ? old : { seq: 0, lines: new Map(), fresh: false, starts: [], lastAt: 0 };
  if (k.seq < next - 1) { known.delete(store); for await (const e of readRecord(src, { from: k.seq + 1 })) { if (e.seq <= k.seq) continue; foldLine(k.lines, e); if (isStart(e) && k.seq > 0 && !(k.fresh && e.type !== "server.started")) k.starts.push({ at: at(e), before: k.lastAt, seq: e.seq }); if (isStart(e)) k.fresh = true; else if (e.type === "lane.acquired") k.fresh = false; k.seq = e.seq; k.lastAt = at(e); } } // while it is read, nobody else goes on from half of it
  known.set(store, k); return k;
}
/** The starts of KILN over the whole record. */
export const startsOf = (store: string): Promise<Known["starts"]> => withReader(store, async (r) => (await upTo(store, fromReader(r))).starts);
/** `to` (r36): as it was after this entry. */
export async function featuresOf(store: string, me?: string, to?: number): Promise<FeatureLine[]> {
  return withReader(store, async (r) => {
    const src = fromReader(r); let k: Pick<Known, "lines">; if (to === undefined) k = await upTo(store, src); else { k = { lines: new Map() }; for await (const e of readRecord(src, { to })) foldLine(k.lines, e); }
    const names = new Map((await r.docs<{ id?: string; short?: string }>(NAMES)).map((x) => [x.key, x.value.short]));
    // r63: the factory's own Roadmap gate has a line of its own, by the name of the factory. It counts while the gate waits; once it is decided there is no feature of that name under way
    const own = new Set((await r.tasks({ kind: "kiln.roadmap" })).map((x) => (x.input as { factory?: string } | null)?.factory)); for (const id of own) if (id !== undefined && (await r.snapshot<{ status?: string }>("kiln.walk", id))?.status !== undefined) own.delete(id);
    return [...k.lines.values()].filter((l) => !(own.has(l.feature) && l.outcome === "under way")).map((l) => ({ feature: l.feature, name: names.get(l.feature) || l.feature, outcome: l.outcome, now: nowOf(l), began: l.began, ended: l.ended, steps: l.steps, gateId: l.gateId, archived: l.archived, decided: [...l.decided].map(([by, gates]) => ({ by: whoIs(by, me), gates })) }))
      .sort((a, b) => Number(a.ended !== null) - Number(b.ended !== null) || (b.ended ?? b.began) - (a.ended ?? a.began));
  });
}

// ── what models did for it ──
export interface Request { at: number; feature: string; role: string; model: string; place: string; /** It left this machine. */ left: boolean; tokens: number; /** Of these, what was asked. */ asked: number; usd: number; /** Of requests since r36: the step that made it, and how long it took. */ unit: number | null; ms: number | null }
const requestOf = (e: SimpleLogEvent): Request & { factory: string } => {
  const d = e.data as Record<string, any>, n = (x: unknown): number => (typeof x === "number" && Number.isFinite(x) ? x : 0);
  return { at: Date.parse(e.time), unit: Number.isInteger(d.unit) ? Number(d.unit) : null, ms: Number.isInteger(d.ms) ? Number(d.ms) : null, factory: String(d.factory), feature: String(d.row), role: String(d.role), model: String(d.servedModel), place: placeWord(d.locality), left: d.locality !== "local", asked: n(d.tokens?.input), tokens: n(d.tokens?.input) + n(d.tokens?.output), usd: n(d.costUsd) };
};
/** The requests to models that this workshop noted for a factory. */
export const requestsOf = (hostDir: string, factory: string, of: { feature?: string; since?: number } = {}): Request[] =>
  readEvents(join(hostDir, "events.jsonl")).filter((e) => e.type === "model.request-settled").map(requestOf).filter((r) => r.factory === factory && (of.feature === undefined || r.feature === of.feature) && (of.since === undefined || r.at >= of.since));

// ── one feature ──
export interface GateLine { gateId: string; gateKey: string; name: string; round: number; state: "waits" | "decided" | "sent back" | "does not apply" | "left out"; opened: number | null; ended: number | null; /** For a reader. */ by?: string; delegated?: true; move?: string; target?: string; note?: string; why?: string; /** The entries where it was opened and closed. */ entry: number; closed: number | null }
export interface StepLine { unit: number; what: string; /** r69: the gate that it works for, and what it was given, from the record. */ gate?: string; given?: { kind: string; name: string; version?: number }[]; stoppedBy?: string; state: "waits its turn" | "runs" | "done" | "failed" | "ended"; role: string | null; model: string | null; began: number | null; ended: number | null; /** How often it was begun again after KILN had stopped. */ again: number; reason?: string; /** The entries where it began and ended. */ entry: number | null; closed: number | null; /** When it worked. */ ran: Span[] }
export interface FeatureRecord {
  feature: string; name: string; line: FeatureLine; gates: GateLine[]; steps: StepLine[]; /** KILN's own names of the steps. The tries of one step have the same. A map, so it is in no answer to a page. */ labels: ReadonlyMap<number, string>; requests: Request[]; usd: number; /** Null: it was not admitted yet, or never. */ journey: Journey | null;
  delegation: { by: string; at: number; ended: { at: number; why: string } | null } | null;
  /** Null: it is not archived. */ archive: { name: string; at: number; bytes: number; /** Null: the file is there and is what the record says. */ trouble: string | null } | null;
  /** The number of its first event, which no other feature has. */ first: string; /** The entry that ended it. Null: it goes on. */ over: number | null; /** The last event that is told here. */ seq: number; /** Of the past: what is not from then. */ today?: string[];
}
/** A moment of a record: its entry, and the time, which can be later than the entry. */
export interface Moment { entry: number; at: number }
/** The times of a step: when it held the lane, and when a command of it waited for a person's word. */
export function foldTold(told: Map<number, StepTold & { again: number }>, e: Event): void {
  const d = e.data as Record<string, any>, id = e.type.startsWith("lane.") ? d.holder : d.unit, time = at(e); if (!Number.isInteger(id) || !/^(unit|lane|tool-approval)\./.test(e.type)) return;
  const s = told.get(id) ?? { unit: id, label: "", real: false, began: [], ended: null, held: [], asked: [], again: 0 }, close = (x: [number, number | null][]): void => { const last = x.at(-1); if (last && last[1] === null) last[1] = time; };
  switch (e.type) {
    case "unit.queued": break;
    case "unit.started": if (s.began.length > 0) s.again++; s.began.push(time); s.real = Number.isInteger(d.roleVersion); break;
    case "lane.acquired": close(s.asked); close(s.held); s.held.push([time, null]); break; // an answer from before r36 stands in another run: the step going on is the sign of it
    case "lane.released": close(s.held); if (d.reason === "owner-restart") s.again++; break;
    case "tool-approval.requested": s.asked.push([time, null]); break;
    case "tool-approval.decided": close(s.asked); break;
    case "unit.settled": case "unit.failed": case "unit.aborted": close(s.held); close(s.asked); s.ended = time; break;
    default: return;
  }
  if (typeof d.label === "string") s.label = d.label; told.set(id, s);
}
async function archiveOf(store: string, e: Event): Promise<NonNullable<FeatureRecord["archive"]>> {
  const d = e.data as Record<string, any>, a: NonNullable<FeatureRecord["archive"]> = { name: String(d.archive), at: at(e), bytes: Number(d.bytes), trouble: null };
  if (d.sha256) try { await verifyArchive(store, { name: a.name, sha256: String(d.sha256), bytes: a.bytes }); } catch (x) { a.trouble = x instanceof ArchiveError && x.code === "archive-missing" ? "its archive file is gone. The notes and the models of the steps were in it" : "its archive file is not the one that was written. KILN does not read it"; } return a;
}
/** Null: this record has no such feature. */
export async function featureRecord(o: { store: string; feature: string; /** The name under which its requests to models were noted. */ factory: string; hostDir: string; me?: string; flow?: FlowDefinition; /** False: nobody runs this factory now. */ running?: boolean; /** r36: as it was after this entry, at this time. */ then?: Moment; /** For tests. */ now?: number }): Promise<FeatureRecord | null> {
  return withReader(o.store, async (r) => {
    const lines = new Map<string, Line>(), gates: GateLine[] = [], steps = new Map<number, StepLine>(), labels = new Map<number, string>(), notes = new Map<string, string>(), src = fromReader(r); let delegation: FeatureRecord["delegation"] = null, archive: FeatureRecord["archive"] = null, later: FeatureRecord["archive"] = null, seq = 0, first = "", ends: number | null = null; const then = o.then;
    const flow = o.flow ?? (await r.snapshot<{ pinnedFlow?: FlowDefinition }>("kiln.walk", o.feature))?.pinnedFlow, told = new Map<number, StepTold & { again: number }>(), returned: Returned[] = [], applies: Record<string, boolean> = {}, fixes: Record<string, number> = {}, clocks = new Set<string>(); let admitted: number | null = null;
    const moves: { gate: GateLine; ref: unknown }[] = [], say = (k: string): string => gateName(k, flow);
    for await (const e of readRun(src, o.feature)) {
      if (then && e.seq > then.entry) { if (e.type === "feature.archived") later = await archiveOf(o.store, e); continue; } // what was written down since then is not told, but the words of then stand in it
      foldLine(lines, e); seq = e.seq; first ||= e.id; if ((lines.get(o.feature)?.ended ?? null) === null) ends = null; else ends ??= seq; foldTold(told, e); const d = e.data as Record<string, any>, mine = gates.findLast((g) => g.gateId === e.subject);
      switch (e.type) {
        case "gate.opened": gates.push({ gateId: e.subject, gateKey: String(d.gateKey), name: say(String(d.gateKey)), round: /^cmd:roadmap-gate:/.test(e.causation ?? "") ? 1 : Number(e.subject.split(":").at(-1)) || 1, state: "waits", opened: at(e), ended: null, entry: e.seq, closed: null }); break;
        case "walk.admitted": admitted ??= at(e); for (const [k, a] of Object.entries((d.applicability ?? {}) as Record<string, { applies: boolean }>)) applies[k] = a.applies; break;
        case "gate.became-applicable": applies[String(d.gate)] = true; break;
        case "walk.fix-round": { const k = [...told.values()].findLast((s) => /^judge:/.test(s.label))?.label.split(":")[1] ?? "7-verification"; fixes[k] = (fixes[k] ?? 0) + 1; break; }
        case "walk.returned": { // where a decision sent the work. A move of the whole feature has no gate of its own: it ended the one that was open
          const g = d.scope === "feature" ? gates.findLast((x) => x.state !== "does not apply" && x.state !== "left out") : gates.findLast((x) => x.gateKey === d.from && x.round === d.round); returned.push({ at: at(e), from: String(d.from), round: Number.isInteger(d.round) ? Number(d.round) : null, target: String(d.target), recross: (d.recross ?? []) as string[] }); if (g) { g.target = say(String(d.target)); if (d.scope === "feature") moves.push({ gate: g, ref: d.noteRef }); } break; }
        case "gate.settled": if (mine && /^human@/.test(String(d.decidedBy)) && at(e) === mine.opened) clocks.add(mine.gateId); if (mine) Object.assign(mine, { state: "decided", ended: at(e), closed: e.seq, move: MOVED[String(d.move)] ?? String(d.move), by: whoIs(String(d.decidedBy), o.me), ...(String(d.decidedBy).startsWith("delegation:") ? { delegated: true } : {}) }), moves.push({ gate: mine, ref: refString({ kind: "move", gateId: mine.gateId }) }); break;
        case "gate.withdrawn": if (mine) { if (/^human@/.test(e.actor) && at(e) === mine.opened) clocks.add(mine.gateId); Object.assign(mine, { state: "sent back", ended: at(e), closed: e.seq, target: say(String(d.target)), by: whoIs(e.actor, o.me) }); } break;
        case "gate.not-applicable": gates.push({ gateId: e.subject, gateKey: String(d.gate), name: say(String(d.gate)), round: 1, state: "does not apply", opened: null, ended: at(e), entry: e.seq, closed: e.seq, why: "none of the paths, labels or journeys that this gate looks at is part of it" }); break;
        case "gate.skipped": { const g: GateLine = { gateId: e.subject, gateKey: String(d.gate), name: say(String(d.gate)), round: 1, state: "left out", opened: null, ended: at(e), entry: e.seq, closed: e.seq }; gates.push(g); moves.push({ gate: g, ref: d.reasoningRef }); break; }
        case "delegation.armed": delegation = { by: whoIs(String(d.by), o.me), at: at(e), ended: null }; break;
        case "delegation.ended": if (delegation) delegation.ended = { at: at(e), why: d.reason === "disarmed" ? `${whoIs(String(d.by), o.me)} ended it` : `there was an objection at ${say(String(d.by))}` }; break;
        case "feature.archived": archive = await archiveOf(o.store, e); break;
        default: break;
      }
      if (e.type === "step.told" && steps.has(Number(d.unit))) Object.assign(steps.get(Number(d.unit))!, { gate: String(d.gate), given: (Array.isArray(d.given) ? d.given : []).map((g: any) => ({ kind: String(g.kind), name: String(g.name), ...(Number.isInteger(g.version) ? { version: Number(g.version) } : {}) })) });
      if (e.type.startsWith("unit.") && Number.isInteger(d.unit)) {
        const u = Number(d.unit), s = steps.get(u) ?? { unit: u, what: "", state: "waits its turn", role: null, model: null, began: null, ended: null, again: 0, entry: null, closed: null, ran: [] } as StepLine; steps.set(u, s);
        if (typeof d.label === "string") { s.what = inWords(d.label, flow); labels.set(u, d.label); }
        if (e.type === "unit.stop-asked") s.stoppedBy = whoIs(e.actor, o.me);
        if (e.type === "unit.started") { if (s.began !== null) s.again++; s.began ??= at(e); s.entry ??= e.seq; s.state = "runs"; }
        else if (/^unit\.(settled|failed|aborted)$/.test(e.type)) { s.state = e.type === "unit.settled" ? "done" : e.type === "unit.failed" ? "failed" : "ended"; s.ended = at(e); s.closed = e.seq; if (d.reason) s.reason = String(d.reason); }
      }
    }
    const line = lines.get(o.feature); if (!line) return null;
    for (const s of steps.values()) { const n = told.get(s.unit)?.again ?? 0; if (n > s.again) s.again = n; }
    const gone: { tasks: { id: number; input: any }[]; texts: { ref: string; text: string }[] } = { tasks: [], texts: [] };
    const kept = archive ?? later; if (kept && !kept.trouble) try { const a = readArchive(o.store, kept.name); gone.tasks = a.tasks; gone.texts = a.texts; for (const x of a.docs) if (x.name === "kiln.move" && x.value?.record?.move?.note) gone.texts.push({ ref: refString({ kind: "move", gateId: x.key }), text: x.value.record.move.note }); } catch { kept.trouble = "its archive file cannot be read"; }
    for (const t of kept ? gone.tasks : await r.tasks({ kind: "kiln.unit" })) { const s = steps.get(t.id), i = t.input as { role?: string; model?: string } | null; if (s && i) { s.role = i.role ?? null; s.model = i.model ?? null; } }
    for (const t of gone.texts) notes.set(t.ref, t.text);
    for (const { gate, ref } of moves) if (typeof ref === "string") { const text = notes.get(ref) ?? await resolveRef(r, ref); if (text) { if (gate.state === "left out") gate.why = text; else gate.note = text; } }
    const row = await r.snapshot<{ short?: string }>(NAMES, o.feature), name = row?.short || o.feature, all = [...steps.values()], asked = requestsOf(o.hostDir, o.factory).filter((q) => !then || q.at <= then.at), requests = asked.filter((q) => q.feature === o.feature), sum = (x: number[]): number => x.reduce((a, b) => a + b, 0);
    // When KILN did not run: from its last sign of life, an entry or an answer of a model, to the next start; and until now, when nobody runs it.
    const k = await upTo(o.store, src), now = then ? then.at : o.now ?? Date.now(), alive = (before: number, until: number): number => asked.reduce((n, q) => (q.at > n && q.at <= until ? q.at : n), before), off = k.starts.filter((s) => s.before <= now).map((s): Span => [alive(s.before, Math.min(s.at, now)), Math.min(s.at, now)]).filter((s) => s[1] > s[0]); if (o.running === false && !then) off.push([alive(k.lastAt, now), now]);
    for (const s of steps.values()) { const x = told.get(s.unit); if (x) s.ran = without(joined(ranOf(x, now)), off); }
    const over = line.outcome === "merged" || line.outcome === "given up" || line.outcome === "not admitted";
    const journey = journeyOf({ ...(flow ? { flow } : {}), admitted, to: line.ended ?? (then ? then.at : Math.max(now, k.lastAt)), over, ...(line.outcome === "stopped" ? { stopped: nowOf(line).replace(/^stopped: /, "") } : {}), gates: gates.map((g) => (clocks.has(g.gateId) ? { ...g, clock: true as const } : g)), steps: [...told.values()], returned, applies, fixes, off, nameOf: say });
    return {
      feature: o.feature, name, gates, steps: all, labels, requests, delegation, archive, first, over: ends, seq, usd: sum(requests.map((q) => q.usd)),
      line: { feature: line.feature, name, outcome: line.outcome, now: nowOf(line), began: line.began, ended: line.ended, steps: line.steps, gateId: line.gateId, archived: line.archived, decided: [...line.decided].map(([by, n]) => ({ by: whoIs(by, o.me), gates: n })) },
      journey, ...(then ? { today: ["Its name, and the roles and models of its steps, are read from today’s documents. The record does not keep older ones.", ...(kept?.trouble ? ["Its archive cannot be read any more, so its notes and models are not known."] : [])] } : {}),
    };
  });
}

/** The feature of a step, from the record. Null: there is no such step. */
export async function featureOfStep(store: string, unit: number): Promise<string | null> { return withReader(store, async (s) => { for await (const e of readRecord(fromReader(s), {})) if (e.type.startsWith("unit.") && Number((e.data as { unit?: unknown }).unit) === unit) { const run = runOf(e); if (run !== null) return run; } return null; }); }

// ── the record itself ──
export interface Entry { seq: number; at: number; type: string; what: string; by: string; feature: string | null; data: object }
const MOST = 100;
/** The entries one by one, the newest first. `before`: go on from there. */
export async function entriesOf(store: string, o: { feature?: string; before?: number; me?: string } = {}): Promise<{ entries: Entry[]; /** Null: that was the first one. */ older: number | null; last: number }> {
  return withReader(store, async (r) => {
    const src = fromReader(r), last = (await headOf(src)).next - 1, below = Math.min(o.before ?? last + 1, last + 1); let found: Event[] = [];
    if (o.feature !== undefined) { for await (const e of readRun(src, o.feature)) if (e.seq < below) found.push(e); }
    else for await (const e of readRecord(src, { from: Math.max(1, below - MOST), to: below - 1 })) found.push(e);
    const more = o.feature !== undefined ? found.length > MOST : below - MOST > 1; found = found.slice(-MOST).reverse();
    return { last, older: more && found.length > 0 ? found.at(-1)!.seq : null, entries: found.map((e) => ({ seq: e.seq, at: at(e), type: e.type, what: e.subject, by: whoIs(e.actor, o.me), feature: runOf(e), data: e.data as object })) };
  });
}
/** Whether nothing is missing and nothing was changed. */
export const isWhole = (store: string, feature?: string): Promise<Verification> => withReader(store, () => verifyRecord(store, feature));

export const headSeq = (store: string): Promise<number> => withReader(store, async (r) => (await headOf(fromReader(r))).next - 1);
/** Of the steps that began in these events, those that had begun before them already: a step that begins twice went on after KILN had stopped. Only features with a step whose beginning is not among the events are read. */
export async function startedBefore(store: string, events: readonly Event[]): Promise<Set<number>> {
  const first = events[0]?.seq ?? 0, queued = new Set<number>(), ask = new Set<string>(), out = new Set<number>();
  for (const e of events) { const u = Number((e.data as { unit?: unknown }).unit), run = runOf(e); if (e.type === "unit.queued") queued.add(u); else if (e.type === "unit.started" && !queued.has(u) && run !== null) ask.add(run); }
  if (ask.size > 0) await withReader(store, async (r) => { for (const f of ask) for await (const e of readRun(fromReader(r), f)) if (e.seq < first && e.type === "unit.started") out.add(Number((e.data as { unit?: unknown }).unit)); });
  return out;
}
/** The events after a number, or since a time. The record is read backwards in blocks for the second, so a long one costs no more than what is asked for. */
export async function eventsSince(store: string, from: { seq: number } | { time: number }): Promise<{ events: Event[]; last: number }> {
  return withReader(store, async (r) => {
    const src = fromReader(r), last = (await headOf(src)).next - 1, events: Event[] = [];
    if ("seq" in from) { for await (const e of readRecord(src, { from: from.seq + 1 })) events.push(e); return { events: events.filter((e) => e.seq > from.seq), last }; }
    for (let to = last; to >= 1; to -= 1024) {
      const block: Event[] = []; for await (const e of readRecord(src, { from: Math.max(1, to - 1023), to })) block.push(e);
      const inside = block.filter((e) => at(e) >= from.time); events.unshift(...inside); if (inside.length < block.length || block.length === 0) break;
    }
    return { events, last };
  });
}
