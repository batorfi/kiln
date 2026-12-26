// r36 T006 to T008 (FR-001 to FR-003, research R3 to R5): whose time it was. PURE: what the record told goes in, the journey comes out; it reads nothing and knows no clock.
// From the admission to the end, each moment is exactly one of three: somebody was asked (a gate, or a command that wants a yes), KILN worked, or neither. Being asked wins over a step that runs beside it, and steps at the same time count once. So the three always add up to the whole.
import type { FlowDefinition } from "#contracts/flow/types.ts";
import { flowOf } from "#contracts/flow/index.ts";

export type Span = readonly [number, number];
export interface Times { worked: number; waited: number; neither: number; /** Of `neither`: KILN did not run. */ off: number; /** Of `neither`: a step waited until the model was free. */ turn: number }
export interface GateTold { gateId: string; gateKey: string; name: string; round: number; state: "waits" | "decided" | "sent back" | "does not apply" | "left out"; opened: number | null; ended: number | null; by?: string; delegated?: true; move?: string; target?: string; note?: string; why?: string; /** The clock of this machine was set back while it waited. */ clock?: true }
export interface StepTold { unit: number; label: string; /** A real step asks for the lane before its model works. */ real: boolean; began: number[]; ended: number | null; /** While it held the lane. */ held: [number, number | null][]; /** While a command of it waited for a person's word. */ asked: [number, number | null][] }
export interface Returned { at: number; from: string; round: number | null; target: string; /** The gates that must be passed again. */ recross: string[] }
export interface Told {
  flow?: FlowDefinition; admitted: number | null; /** The last moment to tell: the end of the feature, or now. */ to: number; over: boolean; /** A step of it failed, and nothing goes on until a person does something. */ stopped?: string;
  gates: readonly GateTold[]; steps: readonly StepTold[]; returned: readonly Returned[]; /** What the admission, or a later look at what was built, said of gates with a condition. */ applies: Readonly<Record<string, boolean>>; fixes: Readonly<Record<string, number>>;
  /** When KILN did not run. */ off: readonly Span[];
  nameOf(key: string): string;
}

export interface Round { round: number; gateId: string; state: GateTold["state"]; opened: number; at: number | null; move?: string; by?: string; delegated?: true; target?: string; note?: string; worked: number; /** Null: it is not known, because the clock was set back. */ waited: number | null }
export interface Stop { key: string; name: string; state: "passed" | "waits" | "works" | /** A step for it failed. */ "stopped" | "sent back" | "ended here" | "ahead" | "does not apply" | "left out"; /** Ahead, and only if it applies. */ maybe?: true; /** It was passed, and must be passed again. */ again?: true; why?: string; by?: string; at?: number; rounds: Round[]; /** Null: none of the feature's time was spent on it. */ times: Times | null; /** How often KILN repaired by itself here. */ fixes?: number }
export interface Back { from: string; round: number; to: string; by: string; note?: string; at: number; /** Gates that had been passed and came again because of it. */ again: string[] }
export interface Journey { from: number; to: number; over: boolean; whole: Times; stops: Stop[]; back: Back[]; /** The few waits that are most of the time, when there are such. */ mostly: { name: string; round: number; ms: number }[]; /** When KILN did not run, and nobody was asked. */ off: Span[]; clock: number }

// ── spans: always sorted, never touching ──
export const joined = (all: readonly Span[]): Span[] => { const out: [number, number][] = []; for (const [a, b] of all.filter(([a, b]) => b > a).sort((x, y) => x[0] - y[0])) { const last = out.at(-1); if (last && a <= last[1]) last[1] = Math.max(last[1], b); else out.push([a, b]); } return out; };
const within = (all: readonly Span[], [from, to]: Span): Span[] => all.map(([a, b]): Span => [Math.max(a, from), Math.min(b, to)]).filter(([a, b]) => b > a);
const both = (a: readonly Span[], b: readonly Span[]): Span[] => a.flatMap((x) => within(b, x));
export const without = (all: readonly Span[], gone: readonly Span[]): Span[] => { let left = [...all]; for (const [from, to] of gone) left = left.flatMap(([a, b]): Span[] => [[a, Math.min(b, from)], [Math.max(a, to), b]] as Span[]).filter(([a, b]) => b > a); return left; };
export const long = (all: readonly Span[]): number => all.reduce((n, [a, b]) => n + b - a, 0);

const BUILD = "5-checkpoint";
/** Which gate a step works towards, by KILN's own name for the step. */
const gateOfStep = (label: string, keys: readonly string[]): string | undefined => { const k = /^[a-z]+:([^:]+)/.exec(label)?.[1]; return k !== undefined && keys.includes(k) ? k : /^build\b/.test(label) && keys.includes(BUILD) ? BUILD : undefined; };

/** When a step worked: while it held the lane, or from its last beginning. Begun twice without a word on the time between: that time is not known, and is not called work. */
export const ranOf = (s: StepTold, to: number): Span[] => s.held.length > 0 ? s.held.map((x): Span => [x[0], x[1] ?? to]) : s.real && s.ended === null ? [] : s.began.length > 0 ? [[s.began.at(-1)!, s.ended ?? to]] : [];

/** Null: it was never admitted, so none of its time was a feature's. */
export function journeyOf(t: Told): Journey | null {
  const flow = t.flow ?? flowOf("v2"), order = flow.gates.map((g) => g.key as string);
  const admission = t.gates.filter((g) => g.opened !== null && (t.admitted === null || g.opened < t.admitted)), passed = t.gates.filter((g) => g.opened !== null && t.admitted !== null && g.opened >= t.admitted).sort((a, b) => a.opened! - b.opened!);
  if (t.admitted === null) return null;
  const from = t.admitted, to = Math.max(from, t.to), whole: Span = [from, to], open = (x: readonly [number, number | null]): Span => [x[0], x[1] ?? to];

  // Each moment belongs to one of three.
  const off = joined(t.off), asked = joined([...passed.filter((g) => !g.delegated).map((g): Span => [g.opened!, g.ended ?? to]), ...t.steps.flatMap((s) => s.asked.map(open))]);
  const ran = t.steps.flatMap((s) => ranOf(s, to));
  const worked = without(without(joined(ran), asked), off), turned = without(without(without(joined(t.steps.filter((s) => s.held.length > 0 || (s.real && s.ended === null)).filter((s) => s.began.length > 0).map((s): Span => [s.began[0]!, s.ended ?? to])), asked), off), worked);
  const timesIn = (at: readonly Span[]): Times => { const w = long(both(at, worked)), a = long(both(at, asked)), all = long(at); return { worked: w, waited: a, neither: all - w - a, off: long(without(both(at, off), asked)), turn: long(both(at, turned)) }; };

  // A part of the time belongs to the gate that is reached with it.
  const parts = new Map<string, Span[]>(), give = (key: string, s: Span): void => { if (s[1] > s[0]) parts.set(key, [...(parts.get(key) ?? []), s]); }, rounds = new Map<string, Round[]>(); let at = from;
  for (const g of passed) {
    const end = Math.max(at, Math.min(g.ended ?? to, to)), part: Span = [at, end], mine = timesIn(end > at ? [part] : []); give(g.gateKey, part); at = end;
    rounds.set(g.gateKey, [...(rounds.get(g.gateKey) ?? []), { round: g.round, gateId: g.gateId, state: g.state, opened: g.opened!, at: g.ended, ...(g.move ? { move: g.move } : {}), ...(g.by ? { by: g.by } : {}), ...(g.delegated ? { delegated: true as const } : {}), ...(g.target ? { target: g.target } : {}), ...(g.note ? { note: g.note } : {}), worked: mine.worked, waited: g.clock ? null : mine.waited }]);
  }
  const last = passed.at(-1), lastReturn = t.returned.at(-1), waits = last?.state === "waits", after = (key: string | undefined): string | undefined => order.slice(key === undefined ? 0 : order.indexOf(key) + 1).find((k) => k !== "gate0" && t.applies[k] !== false && !t.gates.some((g) => g.gateKey === k && (g.state === "does not apply" || g.state === "left out")));
  const step = t.steps.filter((s) => s.began.length > 0 && s.began.at(-1)! >= (last?.ended ?? from)).map((s) => gateOfStep(s.label, order)).findLast((k) => k !== undefined), back = lastReturn && last && lastReturn.at >= (last.ended ?? 0) ? (lastReturn.target === "@build" ? BUILD : lastReturn.target) : undefined;
  const now = t.over ? undefined : waits ? last.gateKey : step ?? (back !== undefined && order.includes(back) ? back : after(last?.gateKey)); give(now ?? last?.gateKey ?? order.find((k) => k !== "gate0") ?? "gate0", [at, to]);

  const reached = new Set(rounds.keys()), due = new Set(lastReturn ? lastReturn.recross.filter((k) => !passed.some((g) => g.gateKey === k && g.opened! > lastReturn.at && g.state === "decided")) : []);
  const names = [...order, ...[...reached, ...parts.keys()].filter((k) => !order.includes(k))], stops = [...new Set(names)].map((key): Stop => {
    const own = rounds.get(key) ?? [], end = own.at(-1), aside = t.gates.findLast((g) => g.gateKey === key && (g.state === "does not apply" || g.state === "left out")), base = { key, name: t.gates.find((g) => g.gateKey === key)?.name ?? t.nameOf(key), rounds: own, times: parts.has(key) ? timesIn(parts.get(key)!) : null, ...(t.fixes[key] ? { fixes: t.fixes[key] } : {}) };
    if (key === "gate0") { const g = admission.at(-1); return { ...base, state: "passed", times: null, rounds: admission.map((a) => ({ round: a.round, gateId: a.gateId, state: a.state, opened: a.opened!, at: a.ended, ...(a.move ? { move: a.move } : {}), ...(a.by ? { by: a.by } : {}), ...(a.note ? { note: a.note } : {}), worked: 0, waited: a.clock ? null : (a.ended ?? from) - a.opened! })), ...(g?.by ? { by: g.by } : {}) }; }
    if (end && end.state === "waits" && !t.over) return { ...base, state: "waits" };
    if (key === now) return t.stopped === undefined ? { ...base, state: "works" } : { ...base, state: "stopped", why: t.stopped };
    if (!end && aside) return { ...base, state: aside.state as "does not apply" | "left out", ...(aside.why ? { why: aside.why } : {}), ...(aside.by ? { by: aside.by } : {}), ...(aside.ended !== null ? { at: aside.ended } : {}) };
    if (!end) return { ...base, state: t.over ? "does not apply" : "ahead", ...(!t.over && t.applies[key] !== true && flow.gates.find((g) => g.key === key)?.appliesWhen ? { maybe: true as const } : {}), ...(t.over ? { why: "the feature ended before it" } : {}) };
    if (!t.over && due.has(key)) return { ...base, state: "ahead", again: true };
    return { ...base, state: end.state === "decided" && end.move === "approved" ? "passed" : t.over && end === rounds.get(last!.gateKey)?.at(-1) && key === last!.gateKey ? "ended here" : "sent back" };
  }).filter((s) => s.key !== "gate0" || s.rounds.length > 0);

  const before = (key: string, time: number): boolean => passed.some((g) => g.gateKey === key && g.ended !== null && g.ended <= time && g.move === "approved");
  const backs = t.returned.flatMap((r): Back[] => { const g = passed.findLast((x) => x.gateKey === r.from && x.opened! <= r.at && (r.round === null || x.round === r.round)) ?? passed.findLast((x) => x.opened! <= r.at); if (!g || r.target === r.from) return []; return [{ from: t.nameOf(r.from), round: g.round, to: t.nameOf(r.target), by: g.by ?? "KILN", ...(g.note ? { note: g.note } : {}), at: r.at, again: r.recross.filter((k) => k !== r.from && before(k, r.at)).map(t.nameOf) }]; });
  const all = timesIn(to > from ? [whole] : []), waitsOf = [...rounds.values()].flat().filter((r) => (r.waited ?? 0) > 0).map((r) => ({ name: t.gates.find((g) => g.gateId === r.gateId)!.name, round: r.round, ms: r.waited! })).sort((a, b) => b.ms - a.ms); let sum = 0, few = 0;
  while (few < waitsOf.length && sum < all.waited * 0.7) sum += waitsOf[few++]!.ms;
  return { from, to, over: t.over, whole: all, stops, back: backs, mostly: few <= 3 && all.waited * 2 > to - from ? waitsOf.slice(0, few) : [], off: within(without(off, asked), whole), clock: passed.filter((g) => g.clock).length };
}
