// r36 T023 to T026 (FR-030 to FR-035, research R1, R2, R6): a factory as it was after any entry of its record, and what led to an entry. It is read again from the beginning with the code that shows now. Nothing is stored for it, and nothing here writes.
import type { Event } from "#contracts/events/types.ts";
import { fromReader, headOf, readRecord, readRun } from "#durable/record/read.ts";
import { entrySays, TELLS } from "./entry-words.ts";
import { inWords, whoIs } from "./in-words.ts";
import { foldLine, nowOf, runOf, sinceOf, startsOf, withReader, type Line, type Moment, type Outcome } from "./records.ts";

export class NoMoment extends RangeError {}
type Src = ReturnType<typeof fromReader>;
const at = (e: Event): number => Date.parse(e.time), one = async (src: Src, seq: number): Promise<Event> => { for await (const e of readRecord(src, { from: seq, to: seq })) return e; throw new Error("the record has no such entry"); };
export interface Asked { entry?: number; time?: number }
/** Which entry is meant. Of a time: the last one until then. The times of a record never go back, so it is looked for by halving. Null: the record had not begun. */
async function momentIn(src: Src, q: Asked): Promise<(Moment & { last: number; written: number }) | null> {
  const last = (await headOf(src)).next - 1; if (last < 1) return null;
  if (q.entry !== undefined) { if (!Number.isSafeInteger(q.entry) || q.entry < 1 || q.entry > last) throw new NoMoment(`this record has the entries 1 to ${last}`); const t = at(await one(src, q.entry)); return { entry: q.entry, at: t, written: t, last }; }
  const time = q.time!; if (!Number.isSafeInteger(time)) throw new NoMoment("say an entry or a time"); let lo = 0, hi = last; while (lo < hi) { const m = Math.ceil((lo + hi) / 2); if (at(await one(src, m)) <= time) lo = m; else hi = m - 1; }
  return lo === 0 ? null : { entry: lo, at: time, written: at(await one(src, lo)), last };
}
export const momentOf = (store: string, q: Asked): Promise<(Moment & { last: number; written: number }) | null> => withReader(store, (r) => momentIn(fromReader(r), q));

export interface Then { feature: string; name: string; outcome: Outcome; now: string; since: number }
export interface Told { seq: number; at: number; says: string; feature: string | null; name: string | null; by: string }
export interface FactoryThen {
  /** Null: the record had not begun. */ moment: Moment | null; /** When its entry was written. */ written: number; first: { seq: number; at: number } | null; last: { seq: number; at: number } | null;
  /** What was not finished. */ features: Then[]; finished: number; lane: { model: string | null; does: string; feature: string | null } | null; turn: { does: string; feature: string | null }[]; /** KILN wrote nothing after this entry until it was started again, and when that was. */ again: number | null;
  next: Told[]; more: boolean; decision: number | null; stop: number | null; today: string[];
}
const NEXT = 8;
/** A factory after an entry, or at a time. */
export async function factoryAt(store: string, q: Asked, me?: string): Promise<FactoryThen> {
  const starts = await startsOf(store).catch(() => []);
  return withReader(store, async (r) => {
    const src = fromReader(r), m = await momentIn(src, q), end = (await headOf(src)).next - 1, names = new Map((await r.docs<{ short?: string }>("kiln.roadmap-row")).flatMap((x) => (x.value.short ? [[x.key, x.value.short] as const] : []))), name = (f: string | null): string | null => (f === null ? null : names.get(f) ?? f);
    const edge = async (n: number): Promise<{ seq: number; at: number }> => ({ seq: n, at: at(await one(src, n)) }), out: FactoryThen = { moment: m ? { entry: m.entry, at: m.at } : null, written: m?.written ?? 0, first: end > 0 ? await edge(1) : null, last: end > 0 ? await edge(end) : null, features: [], finished: 0, lane: null, turn: [], again: null, next: [], more: false, decision: null, stop: null, today: ["Names of features are today’s. The record does not keep older names."] };
    if (!m) return out;
    const lines = new Map<string, Line>(), units = new Map<number, { label: string; feature: string | null }>(), turn = new Set<number>(), begun = new Set<number>(); let lane: { holder: number; model: string | null } | null = null;
    for await (const e of readRecord(src, { to: m.entry })) {
      foldLine(lines, e); const d = e.data as Record<string, any>, u = Number(d.unit);
      switch (e.type) {
        case "unit.queued": units.set(u, { label: String(d.label), feature: runOf(e) }); turn.add(u); break;
        case "unit.started": units.set(u, { label: String(d.label), feature: runOf(e) }); begun.add(u); if (!Number.isInteger(d.roleVersion)) turn.delete(u); else if (lane?.holder !== u) turn.add(u); break; // a step without a model needs no turn
        case "lane.acquired": lane = { holder: Number(d.holder), model: d.model ?? null }; turn.delete(Number(d.holder)); break;
        case "lane.released": if (lane?.holder === Number(d.holder)) lane = null; if (units.has(Number(d.holder)) && d.reason === "owner-restart") turn.add(Number(d.holder)); break;
        case "unit.settled": case "unit.failed": case "unit.aborted": turn.delete(u); break;
        default: break;
      }
    }
    const does = (u: number): { does: string; feature: string | null } => { const x = units.get(u); return { does: x ? inWords(x.label) : "works for KILN itself", feature: name(x?.feature ?? null) }; };
    for (const l of lines.values()) if (l.ended === null || l.outcome === "stopped") out.features.push({ feature: l.feature, name: name(l.feature)!, outcome: l.outcome, now: nowOf(l), since: sinceOf(l) }); else out.finished++;
    out.features.sort((a, b) => b.since - a.since); if (lane) out.lane = { model: lane.model, ...does(lane.holder) }; out.turn = [...turn].map(does); const next = starts.find((s) => s.seq > m.entry); if (next && next.seq === m.entry + 1) out.again = next.at;
    out.stop = starts.find((s) => s.seq - 1 > m.entry)?.seq ?? null; if (out.stop !== null) out.stop--;
    for await (const e of readRecord(src, { from: m.entry + 1 })) {
      if (e.seq <= m.entry) continue; if (out.decision === null && e.type === "gate.settled") out.decision = e.seq;
      if (TELLS.test(e.type) || starts.some((x) => x.seq === e.seq)) { if (out.next.length < NEXT) { const u = Number((e.data as { unit?: number }).unit), s = starts.find((x) => x.seq === e.seq); out.next.push({ seq: e.seq, at: at(e), says: s && e.type !== "server.started" ? "KILN started again." : entrySays(e, { ...(me ? { me } : {}), again: begun.has(u) }) + (s ? ` It had not run since entry ${e.seq - 1}.` : ""), feature: runOf(e), name: name(runOf(e)), by: whoIs(e.actor, me) }); if (e.type === "unit.started") begun.add(u); } else out.more = true; }
      if ((out.more && out.decision !== null)) break;
    }
    return out;
  });
}

export interface Link extends Told { /** How KILN came to it from the one after it. Null: it is the entry that was asked about. */ how: "named" | "step" | "before" | null }
const MOST = 60;
/** What led to an entry, the first one first. KILN follows what an entry names. Of a step it goes to where the step was planned. Where nothing is named it takes the decision before it in the same feature, and says so. */
export async function whyOf(store: string, seq: number, me?: string): Promise<{ links: Link[]; /** It goes on further back than is told. */ more: boolean }> {
  return withReader(store, async (r) => {
    const src = fromReader(r), last = (await headOf(src)).next - 1; if (!Number.isSafeInteger(seq) || seq < 1 || seq > last) throw new NoMoment(`this record has the entries 1 to ${last}`);
    const start = await one(src, seq), feature = runOf(start), run: Event[] = [], short = feature === null ? null : (await r.snapshot<{ short?: string }>("kiln.roadmap-row", feature))?.short || feature; if (feature !== null) for await (const e of readRun(src, feature)) { if (e.seq > seq) break; run.push(e); }
    const before = (e: Event, test: (x: Event) => boolean): Event | undefined => run.findLast((x) => x.seq < e.seq && test(x)), unitOf = (e: Event): number => { const d = e.data as Record<string, unknown>, n = e.type.startsWith("lane.") ? d.holder : d.unit; return Number.isInteger(n) ? Number(n) : 0; };
    const led = async (e: Event): Promise<{ e: Event; how: "named" | "step" | "before" } | null> => {
      const named = Number(/^evt:([1-9]\d*)$/.exec(e.causation ?? "")?.[1] ?? 0); if (named > 0 && named < e.seq) return { e: await one(src, named), how: "named" };
      const u = unitOf(e), planned = u && e.type !== "unit.queued" ? before(e, (x) => x.type === "unit.queued" && unitOf(x) === u) : undefined; if (planned) return { e: planned, how: "step" };
      const d = before(e, (x) => x.type === "gate.settled" || x.type === "gate.withdrawn"); return d ? { e: d, how: "before" } : null;
    };
    const says = (e: Event): string => entrySays(e, { ...(me ? { me } : {}), again: e.type === "unit.started" && before(e, (x) => x.type === "unit.started" && unitOf(x) === unitOf(e)) !== undefined }), links: Link[] = []; let e: Event | null = start, how: Link["how"] = null;
    while (e && links.length < MOST) { links.push({ seq: e.seq, at: at(e), says: says(e), feature: runOf(e), name: runOf(e) === feature ? short : runOf(e), how, by: whoIs(e.actor, me) }); const p = await led(e); e = p?.e ?? null; how = p?.how ?? null; }
    return { links: links.reverse(), more: e !== null };
  });
}
