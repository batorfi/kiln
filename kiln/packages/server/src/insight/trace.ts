// r36 T031 (FR-040, FR-041, FR-043, research R9): one trace per feature: the feature, its gates round by round, the steps that led to each, and the requests and tools of each step. PURE: what the record told goes in; it reads nothing.
// Its numbers are worked out from its place, never stored. So the same part has the same number each time it is asked for, and nothing has to be repaired when something is lost.
import { sha256Hex } from "#durable/canonical.ts";
import type { FeatureRecord, Request, StepLine } from "../records.ts";
import { joined, long, type Span } from "./journey.ts";
import type { ToolsKept } from "./tools-file.ts";

/** `place` names it for a reader and an address; `id` is its number for another program. `closed`: the entry after which it, and all above it that must be there first, is over. Null: it is not over. */
interface Part { place: string; id: string; from: number; /** Null: it goes on. */ to: number | null; closed: number | null }
export interface TraceRequest extends Part { no: number; role: string; model: string; where: string; ms: number | null; asked: number; answered: number; usd: number }
export interface TraceTool extends Part { no: number; tool: string; ms: number; failed: boolean }
export interface TraceStep extends Part { unit: number; name: string; /** Null: KILN itself. */ role: string | null; model: string | null; state: StepLine["state"]; entry: number | null; ran: Span[]; /** Between two runs, when KILN did not run. */ off: Span[]; worked: number; requests: TraceRequest[]; tools: TraceTool[] }
export interface TraceGate extends Part { key: string; name: string; round: number; /** When it was opened. Null: the work for it goes on, or it was given up before. */ opened: number | null; entry: number | null; worked: number; waited: number | null; steps: TraceStep[] }
export interface Trace extends Part {
  number: string; feature: string; name: string; over: boolean; now: number; gates: TraceGate[];
  /** Requests of which no step is known. */ loose: TraceRequest[]; /** Of these, those from before KILN noted the step. */ older: number;
  /** The tools were kept until then. */ goneAt: number | null; /** A step was taken up again after KILN had stopped. */ again: boolean;
}

export const traceNumber = (factory: string, feature: string, first: string): string => sha256Hex(JSON.stringify(["trace", factory, feature, first])).slice(0, 32);
const BUILD = "5-checkpoint";

export function traceOf(r: FeatureRecord, tools: ToolsKept, factory: string, now: number): Trace {
  const number = traceNumber(factory, r.feature, r.first), id = (place: string): string => sha256Hex(JSON.stringify([number, place])).slice(0, 16), over = r.line.ended !== null, last = r.line.ended;
  const part = (place: string, from: number, to: number | null, closed: number | null): Part => ({ place, id: id(place), from, to: to === null ? null : Math.max(from, to), closed });

  // The gates that were opened, one after the other. The way to a gate begins where the one before it ended.
  const opened = r.gates.filter((g) => g.opened !== null).sort((a, b) => a.opened! - b.opened! || a.entry - b.entry), gates: TraceGate[] = [], rounds = new Map((r.journey?.stops ?? []).flatMap((s) => s.rounds).map((x) => [x.gateId, x])); let from = r.line.began;
  for (const g of opened) {
    const x = rounds.get(g.gateId), start = Math.min(from, g.opened!), end = g.ended ?? (over ? last : null);
    gates.push({ ...part(`gate/${g.gateKey}/${g.round}`, start, end, g.closed ?? (r.over)), key: g.gateKey, name: g.name, round: g.round, opened: g.opened, entry: g.entry, worked: x?.worked ?? 0, waited: x ? x.waited : (g.ended ?? now) - g.opened!, steps: [] }); from = end ?? now;
  }
  // The work for a gate that was not opened yet.
  const begun = r.steps.filter((s) => s.began !== null).sort((a, b) => a.began! - b.began! || a.unit - b.unit), reached = gates.at(-1), rest = begun.filter((s) => !gates.some((g) => g.to === null || g.to > s.began!)), next = r.journey?.stops.find((s) => s.state === "works" || s.state === "stopped");
  if (rest.length > 0 ? next || !(over && reached) : next && !over) { const key = next?.key ?? BUILD, round = gates.filter((g) => g.key === key).length + 1; gates.push({ ...part(`gate/${key}/${round}`, from, last, r.over), key, name: next?.name ?? "On the way to the next gate", round, opened: null, entry: null, worked: 0, waited: 0, steps: [] }); }

  // Each step belongs to the gate that it led to.
  const steps = new Map<number, TraceStep>();
  for (const s of begun) {
    const g = gates.find((x) => x.to === null || x.to > s.began!) ?? gates.at(-1); if (!g) continue; const place = `step/${s.unit}`, between: Span[] = s.ran.slice(1).map((x, i): Span => [s.ran[i]![1], x[0]]);
    const step: TraceStep = { ...part(place, s.began!, s.ended, s.closed === null ? null : g.closed === null ? null : Math.max(s.closed, g.closed)), unit: s.unit, name: s.what, role: s.role, model: s.model, state: s.state, entry: s.entry, ran: s.ran, off: s.again > 0 ? between : [], worked: long(s.ran), requests: [], tools: [] };
    g.steps.push(step); steps.set(s.unit, step); if (g.opened === null || (over && g === gates.at(-1) && g.to !== null && s.began! >= g.to)) g.worked = long(joined(g.steps.flatMap((x) => x.ran)));
    if (g.to !== null && step.to !== null && step.to > g.to && s.began! >= g.to) g.to = step.to; // after the last gate: it stands with it
  }
  const requestOf = (q: Request, under: string, no: number, closed: number | null): TraceRequest => ({ ...part(`${under}/request/${no}`, q.at - (q.ms ?? 0), q.at, closed), no, role: q.role, model: q.model, where: q.place, ms: q.ms, asked: q.asked, answered: q.tokens - q.asked, usd: q.usd });
  const loose: TraceRequest[] = []; for (const q of r.requests) { const s = q.unit === null ? undefined : steps.get(q.unit); if (s) s.requests.push(requestOf(q, s.place, s.requests.length + 1, s.closed)); else loose.push(requestOf(q, "feature", loose.length + 1, r.over)); }
  for (const u of tools.uses) { const s = steps.get(u.unit); if (s) { const no = s.tools.length + 1; s.tools.push({ ...part(`${s.place}/tool/${no}`, u.at, u.at + u.ms, s.closed), no, tool: u.tool, ms: u.ms, failed: u.failed }); } }
  const end = gates.reduce((n, g) => Math.max(n, g.to ?? 0), last ?? 0);
  return { ...part("feature", Math.min(r.line.began, ...gates.map((g) => g.from)), over ? end : null, r.over), number, feature: r.feature, name: r.name, over, now, gates, loose, older: r.requests.filter((q) => q.unit === null).length, goneAt: tools.goneAt, again: r.steps.some((s) => s.again > 0) };
}

export type Kind = "feature" | "gate" | "step" | "request" | "tool";
export type Flat = Part & { kind: Kind; parent: string | null; of: Trace | TraceGate | TraceStep | TraceRequest | TraceTool };
/** Every part once, those above before those below. */
export function partsOf(t: Trace): Flat[] {
  const out: Flat[] = [], add = (kind: Kind, of: Flat["of"], parent: string | null): void => { out.push({ kind, parent, of, place: of.place, id: of.id, from: of.from, to: of.to, closed: of.closed }); };
  add("feature", t, null); for (const g of t.gates) { add("gate", g, t.id); for (const s of g.steps) { add("step", s, g.id); for (const q of s.requests) add("request", q, s.id); for (const u of s.tools) add("tool", u, s.id); } } for (const q of t.loose) add("request", q, t.id);
  return out;
}
