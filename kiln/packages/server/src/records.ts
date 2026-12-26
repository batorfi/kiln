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

/** Only where a record is: to look at one never begins one. */
/** Whether a factory has kept a record at this place. */
export const hasRecord = (store: string): boolean => existsSync(join(store, STORE_FILE));
const withReader: typeof readerOf = (store, use) => { if (!hasRecord(store)) return Promise.reject(new Error("there is no record at this place")); return readerOf(store, use); };

export type Outcome = "under way" | "waits" | "stopped" | "merged" | "given up" | "not admitted";
export interface FeatureLine {
  feature: string; name: string; outcome: Outcome; /** One line, in words. */ now: string; began: number; ended: number | null;
  /** Who decided how many gates. */ decided: { by: string; gates: number }[];
  steps: number; /** The gate that waits. */ gateId: string | null; archived: boolean;
}
interface Line extends Omit<FeatureLine, "name" | "decided" | "now"> { decided: Map<string, number>; running: Map<number, string>; open: Map<string, string>; last: string; reason: string }
interface Known { seq: number; lines: Map<string, Line> }

const at = (e: Event): number => Date.parse(e.time), runOf = (e: Event): string | null => { const r = e.correlation?.startsWith("run:") ? e.correlation.slice(4) : null; return r !== null && !r.includes(":") ? r : null; };
function foldLine(lines: Map<string, Line>, e: Event): void {
  const feature = runOf(e); if (feature === null || !/^(gate|unit|walk|feature)\./.test(e.type)) return;
  let l = lines.get(feature); if (!l) lines.set(feature, l = { feature, outcome: "under way", began: at(e), ended: null, decided: new Map(), steps: 0, gateId: null, archived: false, running: new Map(), open: new Map(), last: "", reason: "" });
  const d = e.data as Record<string, unknown>, unit = Number(d.unit), end = (o: Outcome): void => { l.outcome = o; l.ended = at(e); l.running.clear(); l.open.clear(); };
  switch (e.type) {
    case "gate.opened": l.open.set(e.subject, String(d.gateKey)); l.last = String(d.gateKey); break;
    case "gate.settled": { l.open.delete(e.subject); const by = String(d.decidedBy); l.decided.set(by, (l.decided.get(by) ?? 0) + 1); break; }
    case "gate.withdrawn": l.open.delete(e.subject); break;
    case "unit.started": l.steps += l.running.has(unit) ? 0 : 1; l.running.set(unit, String(d.label)); if (l.outcome === "stopped") { l.outcome = "under way"; l.ended = null; } break;
    case "unit.settled": case "unit.aborted": l.running.delete(unit); break;
    case "unit.failed": l.running.delete(unit); l.outcome = "stopped"; l.ended = at(e); l.last = String(d.label); l.reason = String(d.reason ?? ""); break;
    case "walk.completed": end("merged"); break;
    case "walk.left-lane": end("given up"); break;
    case "walk.not-admitted": end("not admitted"); break;
    case "feature.archived": l.archived = true; break;
    default: break;
  }
  l.gateId = [...l.open.keys()].at(-1) ?? null;
  if (l.ended === null) l.outcome = l.gateId ? "waits" : "under way";
}
const nowOf = (l: Line): string => l.outcome === "merged" ? "merged" : l.outcome === "given up" ? "went back to the roadmap" : l.outcome === "not admitted" ? "was not admitted" : l.outcome === "stopped" ? `stopped: ${inWords(l.last)} failed`
  : l.gateId ? `waits at ${gateName(l.open.get(l.gateId)!)}` : l.running.size > 0 ? [...l.running.values()].at(-1)!.replace(/^.*$/, (x) => inWords(x)) : "between two steps";

/** Of each store, what was read of it last. The record only grows, so the rest is read from there; a store that was replaced begins again. */
const known = new Map<string, Known>();
const NAMES = "kiln.roadmap-row";
export async function featuresOf(store: string, me?: string): Promise<FeatureLine[]> {
  return withReader(store, async (r) => {
    const src = fromReader(r), { next } = await headOf(src), old = known.get(store), k: Known = old && old.seq < next ? old : { seq: 0, lines: new Map() };
    const names = new Map((await r.docs<{ id?: string; short?: string }>(NAMES)).map((x) => [x.key, x.value.short]));
    if (k.seq < next - 1) { known.delete(store); for await (const e of readRecord(src, { from: k.seq + 1 })) { if (e.seq <= k.seq) continue; foldLine(k.lines, e); k.seq = e.seq; } } // while it is read, nobody else goes on from half of it
    known.set(store, k);
    return [...k.lines.values()].map((l) => ({ feature: l.feature, name: names.get(l.feature) || l.feature, outcome: l.outcome, now: nowOf(l), began: l.began, ended: l.ended, steps: l.steps, gateId: l.gateId, archived: l.archived, decided: [...l.decided].map(([by, gates]) => ({ by: whoIs(by, me), gates })) }))
      .sort((a, b) => Number(a.ended !== null) - Number(b.ended !== null) || (b.ended ?? b.began) - (a.ended ?? a.began));
  });
}

// ── what models did for it ──
export interface Request { at: number; feature: string; role: string; model: string; place: string; /** It left this machine. */ left: boolean; tokens: number; usd: number }
const requestOf = (e: SimpleLogEvent): Request & { factory: string } => {
  const d = e.data as Record<string, any>, n = (x: unknown): number => (typeof x === "number" && Number.isFinite(x) ? x : 0);
  return { at: Date.parse(e.time), factory: String(d.factory), feature: String(d.row), role: String(d.role), model: String(d.servedModel), place: placeWord(d.locality), left: d.locality !== "local", tokens: n(d.tokens?.input) + n(d.tokens?.output), usd: n(d.costUsd) };
};
/** The requests to models that this workshop noted for a factory. */
export const requestsOf = (hostDir: string, factory: string, of: { feature?: string; since?: number } = {}): Request[] =>
  readEvents(join(hostDir, "events.jsonl")).filter((e) => e.type === "model.request-settled").map(requestOf).filter((r) => r.factory === factory && (of.feature === undefined || r.feature === of.feature) && (of.since === undefined || r.at >= of.since));

// ── one feature ──
export interface GateLine { gateId: string; gateKey: string; name: string; round: number; state: "waits" | "decided" | "sent back" | "does not apply" | "left out"; opened: number | null; ended: number | null; /** For a reader. */ by?: string; delegated?: true; move?: string; target?: string; note?: string; why?: string }
export interface StepLine { unit: number; what: string; state: "waits its turn" | "runs" | "done" | "failed" | "ended"; role: string | null; model: string | null; began: number | null; ended: number | null; /** How often it was begun again after KILN had stopped. */ again: number; reason?: string }
export interface FeatureRecord {
  feature: string; name: string; line: FeatureLine; gates: GateLine[]; steps: StepLine[]; requests: Request[]; usd: number; workedMs: number; waitedMs: number;
  delegation: { by: string; at: number; ended: { at: number; why: string } | null } | null;
  /** Null: it is not archived. */ archive: { name: string; at: number; bytes: number; /** Null: the file is there and is what the record says. */ trouble: string | null } | null;
  /** The last event that is told here. */ seq: number;
}
/** Null: this record has no such feature. */
export async function featureRecord(o: { store: string; feature: string; /** The name under which its requests to models were noted. */ factory: string; hostDir: string; me?: string; flow?: FlowDefinition }): Promise<FeatureRecord | null> {
  return withReader(o.store, async (r) => {
    const lines = new Map<string, Line>(), gates: GateLine[] = [], steps = new Map<number, StepLine>(), notes = new Map<string, string>(), src = fromReader(r); let delegation: FeatureRecord["delegation"] = null, archive: FeatureRecord["archive"] = null, seq = 0;
    const moves: { gate: GateLine; ref: unknown }[] = [], say = (k: string): string => gateName(k, o.flow);
    for await (const e of readRun(src, o.feature)) {
      foldLine(lines, e); seq = e.seq; const d = e.data as Record<string, any>, mine = gates.findLast((g) => g.gateId === e.subject);
      switch (e.type) {
        case "gate.opened": gates.push({ gateId: e.subject, gateKey: String(d.gateKey), name: say(String(d.gateKey)), round: /^cmd:roadmap-gate:/.test(e.causation ?? "") ? 1 : Number(e.subject.split(":").at(-1)) || 1, state: "waits", opened: at(e), ended: null }); break;
        case "walk.returned": { // where a decision sent the work. A move of the whole feature has no gate of its own: it ended the one that was open
          const g = d.scope === "feature" ? gates.findLast((x) => x.state !== "does not apply" && x.state !== "left out") : gates.findLast((x) => x.gateKey === d.from && x.round === d.round); if (g) { g.target = say(String(d.target)); if (d.scope === "feature") moves.push({ gate: g, ref: d.noteRef }); } break; }
        case "gate.settled": if (mine) Object.assign(mine, { state: "decided", ended: at(e), move: MOVED[String(d.move)] ?? String(d.move), by: whoIs(String(d.decidedBy), o.me), ...(String(d.decidedBy).startsWith("delegation:") ? { delegated: true } : {}) }), moves.push({ gate: mine, ref: refString({ kind: "move", gateId: mine.gateId }) }); break;
        case "gate.withdrawn": if (mine) { Object.assign(mine, { state: "sent back", ended: at(e), target: say(String(d.target)), by: whoIs(e.actor, o.me) }); } break;
        case "gate.not-applicable": gates.push({ gateId: e.subject, gateKey: String(d.gate), name: say(String(d.gate)), round: 1, state: "does not apply", opened: null, ended: at(e), why: "none of the paths, labels or journeys that this gate looks at is part of it" }); break;
        case "gate.skipped": { const g: GateLine = { gateId: e.subject, gateKey: String(d.gate), name: say(String(d.gate)), round: 1, state: "left out", opened: null, ended: at(e) }; gates.push(g); moves.push({ gate: g, ref: d.reasoningRef }); break; }
        case "delegation.armed": delegation = { by: whoIs(String(d.by), o.me), at: at(e), ended: null }; break;
        case "delegation.ended": if (delegation) delegation.ended = { at: at(e), why: d.reason === "disarmed" ? `${whoIs(String(d.by), o.me)} ended it` : `there was an objection at ${say(String(d.by))}` }; break;
        case "feature.archived": archive = { name: String(d.archive), at: at(e), bytes: Number(d.bytes), trouble: null }; if (d.sha256) try { await verifyArchive(o.store, { name: archive.name, sha256: String(d.sha256), bytes: archive.bytes }); } catch (x) { archive.trouble = x instanceof ArchiveError && x.code === "archive-missing" ? "its archive file is gone. The notes and the models of the steps were in it" : "its archive file is not the one that was written. KILN does not read it"; } break;
        default: break;
      }
      if (e.type.startsWith("unit.") && Number.isInteger(d.unit)) {
        const u = Number(d.unit), s = steps.get(u) ?? { unit: u, what: "", state: "waits its turn", role: null, model: null, began: null, ended: null, again: 0 } as StepLine; steps.set(u, s);
        if (typeof d.label === "string") s.what = inWords(d.label, o.flow);
        if (e.type === "unit.started") { if (s.began !== null) s.again++; s.began ??= at(e); s.state = "runs"; }
        else if (e.type !== "unit.queued" && e.type !== "unit.steered") { s.state = e.type === "unit.settled" ? "done" : e.type === "unit.failed" ? "failed" : "ended"; s.ended = at(e); if (d.reason) s.reason = String(d.reason); }
      }
    }
    const line = lines.get(o.feature); if (!line) return null;
    const gone: { tasks: { id: number; input: any }[]; texts: { ref: string; text: string }[] } = { tasks: [], texts: [] };
    if (archive && !archive.trouble) try { const a = readArchive(o.store, archive.name); gone.tasks = a.tasks; gone.texts = a.texts; for (const x of a.docs) if (x.name === "kiln.move" && x.value?.record?.move?.note) gone.texts.push({ ref: refString({ kind: "move", gateId: x.key }), text: x.value.record.move.note }); } catch { archive.trouble = "its archive file cannot be read"; }
    for (const t of archive ? gone.tasks : await r.tasks({ kind: "kiln.unit" })) { const s = steps.get(t.id), i = t.input as { role?: string; model?: string } | null; if (s && i) { s.role = i.role ?? null; s.model = i.model ?? null; } }
    for (const t of gone.texts) notes.set(t.ref, t.text);
    for (const { gate, ref } of moves) if (typeof ref === "string") { const text = notes.get(ref) ?? await resolveRef(r, ref); if (text) { if (gate.state === "left out") gate.why = text; else gate.note = text; } }
    const row = await r.snapshot<{ short?: string }>(NAMES, o.feature), name = row?.short || o.feature, all = [...steps.values()], requests = requestsOf(o.hostDir, o.factory, { feature: o.feature }), sum = (x: number[]): number => x.reduce((a, b) => a + b, 0);
    return {
      feature: o.feature, name, gates, steps: all, requests, delegation, archive, seq, usd: sum(requests.map((q) => q.usd)),
      line: { feature: line.feature, name, outcome: line.outcome, now: nowOf(line), began: line.began, ended: line.ended, steps: line.steps, gateId: line.gateId, archived: line.archived, decided: [...line.decided].map(([by, n]) => ({ by: whoIs(by, o.me), gates: n })) },
      workedMs: sum(all.map((s) => (s.began !== null && s.ended !== null ? s.ended - s.began : 0))), waitedMs: sum(gates.map((g) => (g.opened !== null && !g.delegated ? (g.ended ?? Date.now()) - g.opened : 0))),
    };
  });
}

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
