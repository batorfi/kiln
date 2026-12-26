// r36 T015, T016 (FR-010 to FR-019, FR-021): what is counted, how, and what it does not say. PURE: facts go in, measures come out. Each measure is a list of cases in groups; its numbers are worked out from exactly these cases, so a number always leads to what it counts.
import { flowOf } from "#contracts/flow/index.ts";
import { gateName, kindOf, MOVED, placeWord } from "../in-words.ts";
import type { Request } from "../records.ts";
import { FULL_FROM, groupOf, someone, type Case, type Group, type Unit } from "./form.ts";
import type { Facts, FeatureFacts, GateFact, StepFact } from "./facts.ts";
import { joined, journeyOf, long, ranOf, without, type Journey, type Span } from "./journey.ts";

/** One factory, as it was read. */
export interface Source { id: string; name: string; facts: Facts; names: ReadonlyMap<string, string>; requests: readonly Request[]; /** Names of gates that only a flow of this factory has. */ gates?: ReadonlyMap<string, string>; /** False: nobody runs it now. */ running?: boolean }
export type Tab = "gates" | "time" | "models" | "judges";
export interface LeftOut { cases: number; why: string }
export interface Measure {
  id: string; tab: Tab; name: string; means: string; doesNotSay: string; kind: "share" | "value"; unit: Unit; /** What one of its cases is: "decision". */ of: string; /** Of a share: the cases that count, and the others. */ words?: [string, string];
  /** Null: from the first entry on. "none": it is recorded from now on, and nothing is there yet. */ since: number | null | "none"; leftOut: LeftOut[]; groups: Group[]; /** Something about all its cases. */ note?: string;
}
interface Made { measure: Measure; cases: Map<string, Case[]> }
export interface Compared { role: string; name: string; models: { key: string; model: string; place: string; steps: number; places: string[] }[]; differ: string | null }
export interface Used { key: string; role: string; model: string; place: string; requests: number; tokens: number; usd: number; features: number }
export interface Worked { all: Map<string, Made>; begun: { all: number; merged: number; givenUp: number; open: number }; decided: { all: number; people: number; delegation: number; other: number }; merged: Case[]; used: Used[]; usedCases: Map<string, Case[]>; compared: Compared[]; own: Group & { decided: number }; ownCases: Case[]; features: FewFeature[] }
export interface FewFeature { factory: string; factoryName: string; feature: string; name: string; from: number; ms: number | null; state: string; back: { gate: string; times: number }[]; usd: number }

/** What the measures of the concept would need and the record does not hold (FR-014). */
export const NOT_MEASURED: { name: string; why: string }[] = [
  { name: "Problems found after the merge", why: "The record does not say which feature a later problem came from." }, { name: "Findings that proved right", why: "The record does not say which finding led to which change." }, { name: "Time spent loading models", why: "A step does not tell loading and answering apart." },
  { name: "How long you read a brief", why: "KILN does not watch you read." }, { name: "How often knowledge helped", why: "Pages that a step was given are not linked to what came of it." },
];

const BACK = new Set(["revise", "reject", "restart", "split+revise"]), PERSON = /^human@/, KIND: Record<string, string> = { writes: "Writing", judges: "Judging", checks: "Checking", reviews: "Reviewing", repairs: "Repairing", verifies: "Verifying", builds: "Building", works: "Other steps" };
const ORDER = flowOf("v2").gates.map((g) => g.key as string), place = (key: string): number => { const i = ORDER.indexOf(key); return i < 0 ? ORDER.length : i; }, roleName = (r: string): string => r.charAt(0).toUpperCase() + r.slice(1).replaceAll("-", " ");
/** The gates that KILN repairs by itself before they open. */
const REPAIRS = new Set(flowOf("v2").gates.filter((g) => g.mitigationCap).map((g) => g.key as string));

export function measure(sources: readonly Source[], window: { from: number; to: number }, me: string): Worked {
  const inside = (t: number | null): t is number => t !== null && t >= window.from && t <= window.to, all = new Map<string, Made>();
  const define = (m: Omit<Measure, "groups" | "leftOut" | "since"> & { since?: Measure["since"] }): { add(key: string, c: Case, flow?: string): void; leave(why: string, n?: number): void; done(nameOf: (key: string) => string, sort?: "big" | "gate", note?: string): void } => {
    const cases = new Map<string, Case[]>(), flows = new Map<string, Set<string>>(), left = new Map<string, number>();
    return {
      add: (key, c, flow) => { const l = cases.get(key); if (l) l.push(c); else cases.set(key, [c]); if (flow) flows.set(key, (flows.get(key) ?? new Set()).add(flow)); }, leave: (why, n = 1) => { left.set(why, (left.get(why) ?? 0) + n); },
      done: (nameOf, sort = "big", note) => {
        const size = (g: Group): number => ("percent" in g ? g.hits / g.cases : "middle" in g ? g.middle : -1), groups = [...cases].map(([k, c]) => groupOf(m.kind, k, nameOf(k), c, flows.get(k)?.size ?? 1)).sort((a, b) => (sort === "gate" ? place(a.key) - place(b.key) : size(b) - size(a)) || b.cases - a.cases || a.name.localeCompare(b.name));
        all.set(m.id, { cases, measure: { ...m, means: m.means + (m.kind === "value" ? " The number is the middle of all cases." : ""), since: m.since ?? null, leftOut: [...left].map(([why, n]) => ({ why, cases: n })), groups, ...(note ? { note } : {}) } });
      },
    };
  };
  const rolesFrom = sources.map((s) => s.facts.rolesSince).filter((x) => x !== null), since: Measure["since"] = rolesFrom.length ? Math.min(...rolesFrom) : "none", names = new Map<string, string>(), gateOf = (g: { key: string; roadmap?: boolean }): string => (g.roadmap ? "roadmap" : g.key), nameGate = (k: string): string => names.get(k) ?? gateName(k);
  for (const s of sources) for (const [k, n] of s.gates ?? []) names.set(k, n);

  const wait = define({ id: "gate-wait", tab: "gates", kind: "value", unit: "ms", of: "decision", name: "How long a gate waits", means: "From when its brief was ready until a person decided. Delegated gates are not in it.", doesNotSay: "Not how long somebody read, and not who was slow. Nights and weekends are in it. Waiting never decides anything." });
  const back = define({ id: "gate-back", tab: "gates", kind: "share", unit: "count", of: "decision", words: ["sent back", "approved"], name: "How often a gate sends work back", means: "Each decision of a person at the gate is one case. It counts as sent back when it was a revision, a rejection, a restart or a split.", doesNotSay: "Not whether sending back was right, and not who writes or decides well. A gate that never sends back may be a gate nobody reads." });
  const again = define({ id: "gate-again", tab: "gates", kind: "share", unit: "count", of: "feature", words: ["opened again", "opened once"], name: "How often a gate opens again", means: "Each feature that reached the gate is one case. It counts when the gate opened more than once for it, also because a later gate sent the work back.", doesNotSay: "Not at which gate the reason was." });
  const passed = define({ id: "delegated", tab: "gates", kind: "share", unit: "count", of: "gate", words: ["passed by delegation", "decided otherwise"], name: "Gates that KILN approved in your name", means: "All gates that were decided. Those that a delegation passed count.", doesNotSay: "Not whether a person would have decided the same." });
  const objected = define({ id: "delegation-ended", tab: "gates", kind: "share", unit: "count", of: "delegation", words: ["ended by an objection", "not ended by one"], name: "Delegations that an objection ended", means: "Each feature that was handed over is one case. It counts when a judge objected and KILN asked you again.", doesNotSay: "Not whether the objection was right." });
  const applied = define({ id: "gate-applied", tab: "gates", kind: "share", unit: "count", of: "feature", words: ["applied", "did not apply"], name: "How often a gate with a condition applied", means: "Each admitted feature is one case for each gate that its flow has only under a condition.", doesNotSay: "Not whether the condition is well chosen." });
  const whole = define({ id: "admission-merge", tab: "gates", kind: "value", unit: "ms", of: "merged feature", name: "From admission to merge", means: "Each merged feature is one case. Features that were given up are not here.", doesNotSay: "Not how much work it was: waiting is in it." });
  const work = define({ id: "gate-work", tab: "time", kind: "value", unit: "ms", of: "feature", name: "How long KILN works towards a gate", means: "For each feature that ended: all steps on the way to this gate, in all its rounds. Steps at the same time count once. Waiting is not in it.", doesNotSay: "Not how hard the work was. The model and the machine are in it." });
  const most = define({ id: "gate-most", tab: "time", kind: "share", unit: "count", of: "merged feature", words: ["took the most", "took less"], name: "Which gate takes the most time", means: "Each merged feature counts for the one gate with which most of its time went, work and waiting together.", doesNotSay: "Not whether that was work or waiting. The journey of each feature says so." });
  const kinds = define({ id: "step-time", tab: "time", kind: "value", unit: "ms", of: "step", name: "How long a step takes", means: "Each finished step is one case, by what it does. Only the time in which it had its turn counts.", doesNotSay: "Not how good its work was." });
  const spent = define({ id: "spent", tab: "models", kind: "value", unit: "usd", of: "feature", name: "Spent per feature", means: "What providers charged, for features that used a model elsewhere. Models on this machine cost nothing here.", doesNotSay: "Not what electricity or this machine cost." });
  const failed = define({ id: "step-failed", tab: "models", kind: "share", unit: "count", of: "step", words: ["failed", "finished"], name: "Steps that failed", means: "Each step that ended by itself is one case.", doesNotSay: "Not why. The step says it in the record of its feature." });
  const judged = (id: string, what: string): ReturnType<typeof define>[] => [
    define({ id: `judge-objected${id}`, tab: "judges", kind: "share", unit: "count", of: "verdict", words: ["objected", "approved"], since, name: `How often a judge objects${what}`, means: "Each verdict of a judge is one case.", doesNotSay: "Not whether the objection was right." }),
    define({ id: `judge-back${id}`, tab: "judges", kind: "share", unit: "count", of: "objection", words: ["work went back", "it was approved"], since, name: `How often work went back after an objection${what}`, means: "Each objection is one case. It counts when KILN repaired, or a person sent the work back, at the next decision.", doesNotSay: "Not that the objection was the reason." }),
    define({ id: `judge-despite${id}`, tab: "judges", kind: "share", unit: "count", of: "objection", words: ["approved in spite of it", "work went back"], since, name: `How often a person approved in spite of an objection${what}`, means: "Each objection is one case. It counts when the next decision was an approval.", doesNotSay: "Not who was right." }),
    define({ id: `judge-findings${id}`, tab: "judges", kind: "value", unit: "count", of: "verdict", since, name: `Findings per verdict${what}`, means: "How many findings a judge named with its verdict.", doesNotSay: "Not whether they were right, and not how grave they were." }),
  ], byRole = judged("", ""), byModel = judged("-model", ", by model");
  const time = define({ id: "step-time-model", tab: "models", kind: "value", unit: "ms", of: "step", since, name: "Time per step, by role and model", means: "Each finished step is one case. Only the time in which it had its turn counts.", doesNotSay: "Not how good its work was." });
  const cost = define({ id: "step-cost-model", tab: "models", kind: "value", unit: "usd", of: "step", since, name: "Cost per step, by role and model", means: "What the requests of a finished step cost.", doesNotSay: "Not what electricity or this machine cost." });
  const rounds = define({ id: "fix-rounds", tab: "judges", kind: "value", unit: "count", of: "time that the gate opened", name: "How many repairs a gate needed", means: "How often KILN repaired by itself before the gate opened for a person. None counts as 0.", doesNotSay: "Not what was wrong." });
  const inTime = define({ id: "fix-passed", tab: "judges", kind: "share", unit: "count", of: "time that KILN repaired", words: ["passed before the limit", "used all its repairs"], name: "How often repairs passed before the limit", means: "Each time that KILN repaired by itself is one case. It counts when it needed fewer repairs than it was allowed.", doesNotSay: "Not whether the last allowed repair helped: the record does not hold the check after it. It counts as the limit." });

  const begun = { all: 0, merged: 0, givenUp: 0, open: 0 }, decided = { all: 0, people: 0, delegation: 0, other: 0 }, ownCases: Case[] = [], few: FewFeature[] = [], models = new Map<string, { role: string; model: string; places: Set<string>; factories: Set<string>; gates: Set<string>; steps: number }>(); let upAgain = 0;
  for (const s of sources) {
    const asked = [...s.requests].sort((a, b) => a.at - b.at), signs = asked.map((r) => r.at), off = offOf(s, signs, window.to), byUnit = new Map<number, Request[]>(), byFeature = new Map<string, Request[]>(), push = <K>(m: Map<K, Request[]>, k: K, r: Request): void => { const l = m.get(k); if (l) l.push(r); else m.set(k, [r]); };
    for (const r of asked) { if (r.unit !== null) push(byUnit, r.unit, r); push(byFeature, r.feature, r); }
    for (const f of s.facts.features.values()) {
      const base = { factory: s.id, factoryName: s.name, feature: f.feature, name: s.names.get(f.feature) || f.feature }, journey = f.admitted === null ? null : journeyFor(f, off, window.to, nameGate);
      // people and gates
      const reached = new Map<string, GateFact[]>(), backAt = new Map<string, number>();
      for (const g of f.gates) {
        const key = gateOf(g); if (!g.roadmap) reached.set(key, [...(reached.get(key) ?? []), g]); if (!inside(g.ended)) continue;
        const c: Case = { ...base, at: g.ended, seq: g.endedSeq, round: g.round, gate: nameGate(key), by: someone(g.by, me), what: g.withdrawn ? "the feature was sent elsewhere" : MOVED[g.move!] ?? g.move! }, person = PERSON.test(g.by);
        if (g.withdrawn) back.leave("the whole feature was sent elsewhere while the gate waited"); else {
          decided.all++; if (person) decided.people++; else if (g.delegated) decided.delegation++; else decided.other++; passed.add("all", { ...c, hit: g.delegated });
          if (person) { const hit = BACK.has(g.move!); back.add(key, { ...c, hit }, g.flow); if (hit) backAt.set(c.gate!, (backAt.get(c.gate!) ?? 0) + 1); } else if (!g.delegated) { wait.leave("a script decided, and no person"); back.leave("a script decided, and no person"); }
        }
        if (person) { if (g.clock) wait.leave("the clock of this machine was set back while it waited"); else { const v = { ...c, value: g.ended - g.opened }; wait.add(key, v, g.flow); if (g.by === me && !g.withdrawn) ownCases.push(v); } }
      }
      for (const [key, all] of reached) { const last = all.at(-1)!; if (inside(last.opened)) again.add(key, { ...base, at: last.opened, seq: last.openedSeq, gate: nameGate(key), hit: all.length > 1, what: all.length > 1 ? `opened ${all.length} times` : "opened once" }, last.flow); }
      for (const a of f.armed) if (inside(a.at)) objected.add("all", { ...base, at: a.endedAt ?? a.at, seq: a.endedSeq || a.seq, by: someone(a.by, me), hit: a.endedBy === "objection", what: a.endedBy === "objection" ? "ended by an objection" : a.endedBy === "disarmed" ? "ended by a person" : f.ended !== null ? "went to the end" : "goes on" });
      if (inside(f.admitted)) {
        begun.all++; if (f.outcome === "merged") begun.merged++; else if (f.outcome === "given up") begun.givenUp++; else begun.open++;
        for (const [k, yes] of Object.entries(f.applies)) applied.add(k, { ...base, at: f.admitted, seq: f.admittedSeq, gate: nameGate(k), hit: yes, what: yes ? "applied" : "did not apply" }, f.flow);
        few.push({ ...base, from: f.admitted, ms: f.outcome === "merged" ? f.ended! - f.admitted : null, state: f.outcome ?? (f.stopped ? "stopped" : "under way"), usd: (byFeature.get(f.feature) ?? []).reduce((n, r) => n + r.usd, 0), back: [...backAt].map(([gate, times]) => ({ gate, times })) });
      }
      // time
      if (journey && inside(f.ended) && (f.outcome === "merged" || f.outcome === "given up")) {
        const at = { ...base, at: f.ended, seq: f.endedSeq }, long_ = journey.stops.filter((x) => x.times).map((x) => ({ x, all: x.times!.worked + x.times!.waited + x.times!.neither }));
        for (const { x } of long_) if (x.rounds.length > 0) work.add(x.key, { ...at, gate: x.name, value: x.times!.worked, what: x.rounds.length > 1 ? `${x.rounds.length} rounds` : "one round" }, f.flow);
        if (f.outcome === "merged") {
          if (journey.clock > 0) { whole.leave("the clock of this machine was set back while a gate waited"); most.leave("the clock of this machine was set back while a gate waited"); } else {
            whole.add("all", { ...at, value: f.ended - f.admitted!, what: "merged" }); const top = long_.reduce<(typeof long_)[number] | null>((a, b) => (a === null || b.all > a.all ? b : a), null);
            for (const { x, all } of long_) most.add(x.key, { ...at, gate: x.name, value: all, hit: x === top?.x, what: x === top?.x ? "took the most" : "took less" }, f.flow);
          }
        }
      }
      { const own = (byFeature.get(f.feature) ?? []).filter((r) => inside(r.at)); if (own.some((r) => r.left)) spent.add("all", { ...base, at: own.at(-1)!.at, seq: null, value: own.reduce((n, r) => n + r.usd, 0), what: `${own.filter((r) => r.left).length} of ${own.length} requests left this machine` }); }
      // steps
      for (const x of f.steps.values()) {
        if (!inside(x.ended) || x.result === null) continue; const what = kindOf(x.label), k = /^[a-z]+:([^:]+)/.exec(x.label)?.[1], gate = k === undefined ? undefined : nameGate(k), c: Case = { ...base, at: x.ended, seq: x.endedSeq, ...(gate ? { gate } : {}), what };
        if (x.result === "ended") { failed.leave("it was ended from outside"); continue; }
        failed.add("all", { ...c, hit: x.result === "failed", what: `${what}, ${x.result === "failed" ? "failed" : "finished"}` }); if (x.result === "failed") { kinds.leave("the step failed"); continue; }
        if (x.again > 0) upAgain++; const ms = long(without(joined(ranOf(x, x.ended)), off)); kinds.add(what, { ...c, value: ms });
        const judge = /^judge\b/.test(x.label); if (x.role === null) { if (judge && since !== "none") for (const m of byRole) m.leave("the step ended before KILN recorded this"); continue; }
        const model = x.model ?? "a model that is not named", both = `${x.role} ${model}`, req = (byUnit.get(x.unit) ?? []).filter((r) => r.feature === f.feature), m = models.get(both) ?? { role: x.role, model, places: new Set(), factories: new Set(), gates: new Set(), steps: 0 }; models.set(both, m); m.steps++; m.factories.add(s.name); if (gate) m.gates.add(gate); for (const r of req) m.places.add(r.place);
        time.add(both, { ...c, value: ms }); if (req.length > 0) cost.add(both, { ...c, value: req.reduce((n, r) => n + r.usd, 0), what: `${req.length} ${req.length === 1 ? "request" : "requests"}` }); else cost.leave("no request was noted for the step");
        if (x.verdict === null) continue; const next = x.verdict === "objection" ? after(f, x, k) : null;
        for (const [set, key] of [[byRole, x.role], [byModel, both]] as const) {
          const [ob, ba, de, fi] = set as [typeof back, typeof back, typeof back, typeof back]; ob.add(key, { ...c, hit: x.verdict === "objection", what: x.verdict === "objection" ? "objected" : "approved" }); if (x.findings !== null) fi.add(key, { ...c, value: x.findings, what: x.verdict === "objection" ? "objected" : "approved" }); else fi.leave("the judge did not count its findings");
          if (next === "back" || next === "approved") { ba.add(key, { ...c, hit: next === "back", what: next === "back" ? "work went back" : "it was approved" }); de.add(key, { ...c, hit: next === "approved", what: next === "approved" ? "approved in spite of it" : "work went back" }); } else if (next === "open") { ba.leave("nobody has decided since"); de.leave("nobody has decided since"); }
        }
      }
      // repairs
      for (const g of f.gates) { if (!REPAIRS.has(g.key) || !inside(g.opened)) continue; const own = f.fixes.filter((x) => x.pass === g.round), c = { ...base, at: g.opened, seq: g.openedSeq, gate: nameGate(g.key), round: g.round }; rounds.add(g.key, { ...c, value: own.length, what: own.length === 0 ? "no repair" : own.length === 1 ? "one repair" : `${own.length} repairs` }, g.flow); const last = own.at(-1); if (last) inTime.add(g.key, { ...c, hit: last.n < last.cap, what: last.n < last.cap ? `passed after ${own.length} of ${last.cap}` : `used all ${last.cap}` }, g.flow); }
    }
  }
  const one = (): string => "All", split = (k: string): string => k.split(" ").slice(1).join(" ");
  wait.done(nameGate); back.done(nameGate); again.done(nameGate); passed.done(one); objected.done(one); applied.done(nameGate); whole.done(one); work.done(nameGate); most.done(nameGate); kinds.done((k) => KIND[k] ?? k); spent.done(one);
  failed.done(one, "big", upAgain > 0 ? `${upAgain} ${upAgain === 1 ? "step was" : "steps were"} taken up again after a stop, and finished.` : undefined); for (const m of byRole) m.done(roleName); for (const m of [...byModel, time, cost]) m.done(split); rounds.done(nameGate); inTime.done(nameGate);

  // what models were used for. These are sums, and no rates
  const used = new Map<string, Used & { of: Set<string> }>(), usedCases = new Map<string, Case[]>();
  for (const s of sources) for (const r of s.requests) if (inside(r.at)) { const key = `${r.role} ${r.model} ${r.place}`, u = used.get(key) ?? { key, role: roleName(r.role), model: r.model, place: r.place, requests: 0, tokens: 0, usd: 0, features: 0, of: new Set() }; used.set(key, u); u.requests++; u.tokens += r.tokens; u.usd += r.usd; u.of.add(`${s.id} ${r.feature}`); const l = usedCases.get(key); const c: Case = { factory: s.id, factoryName: s.name, feature: r.feature, name: s.names.get(r.feature) || r.feature, at: r.at, seq: null, value: r.usd, what: `${r.tokens} tokens` }; if (l) l.push(c); else usedCases.set(key, [c]); }
  const roles = new Map<string, { key: string; m: { role: string; model: string; places: Set<string>; factories: Set<string>; gates: Set<string>; steps: number } }[]>(); for (const [key, m] of models) roles.set(m.role, [...(roles.get(m.role) ?? []), { key, m }]);
  const compared = [...roles].filter(([, l]) => l.length > 1).map(([role, l]): Compared => ({ role, name: roleName(role), models: l.sort((a, b) => b.m.steps - a.m.steps || a.m.model.localeCompare(b.m.model)).map(({ key, m }) => ({ key, model: m.model, steps: m.steps, places: [...m.places], place: m.places.size === 0 ? placeWord(null) : [...m.places].sort().join(" and ") })), differ: differOf(l.map((x) => x.m)) })).sort((a, b) => a.name.localeCompare(b.name));
  const own = { ...groupOf("value", "own", "Your own decisions", ownCases), decided: sources.reduce((n, s) => n + [...s.facts.features.values()].reduce((k, f) => k + f.gates.filter((g) => g.by === me && !g.withdrawn && inside(g.ended)).length, 0), 0) };
  return { all, begun, decided, merged: all.get("admission-merge")!.cases.get("all") ?? [], used: [...used.values()].map(({ of, ...u }) => ({ ...u, features: of.size })).sort((a, b) => b.usd - a.usd || b.requests - a.requests), usedCases, compared, own, ownCases, features: few.sort((a, b) => b.from - a.from) };
}

/** When nobody ran this factory: from its last sign of life to the next start. */
function offOf(s: Source, signs: readonly number[], to: number): Span[] {
  const alive = (before: number, until: number): number => { let lo = 0, hi = signs.length; while (lo < hi) { const m = (lo + hi) >> 1; if (signs[m]! <= until) lo = m + 1; else hi = m; } return Math.max(before, lo > 0 ? signs[lo - 1]! : 0); };
  const off = s.facts.starts.map((x): Span => [alive(x.before, x.at), x.at]); if (s.running === false) off.push([alive(s.facts.lastAt, to), to]); return joined(off);
}
export const journeyFor = (f: FeatureFacts, off: readonly Span[], now: number, nameOf: (k: string) => string): Journey | null => journeyOf({
  admitted: f.admitted, to: f.ended ?? now, over: f.outcome !== null, steps: [...f.steps.values()], returned: f.returned, applies: f.applies, fixes: {}, off, nameOf,
  gates: [...f.gates.map((g) => ({ gateId: g.gateId, gateKey: g.key, name: nameOf(g.key), round: g.round, state: g.ended === null ? "waits" as const : g.withdrawn ? "sent back" as const : "decided" as const, opened: g.opened, ended: g.ended, ...(g.move ? { move: MOVED[g.move] ?? g.move } : {}), ...(g.delegated ? { delegated: true as const } : {}), ...(g.clock ? { clock: true as const } : {}) })), ...f.asides.map((a) => ({ gateId: a.key, gateKey: a.key, name: nameOf(a.key), round: 1, state: a.state, opened: null, ended: a.at }))],
});
/** What came after an objection: KILN repaired or a person sent it back, a person approved, or nothing yet. Null: something else, that is neither. */
function after(f: FeatureFacts, x: StepFact, gate: string | undefined): "back" | "approved" | "open" | null {
  const fix = f.fixes.find((y) => y.seq > x.endedSeq), g = f.gates.find((y) => y.openedSeq > x.endedSeq && (gate === undefined || y.key === gate)); if (fix && (!g || fix.seq < g.openedSeq)) return "back";
  if (!g || g.ended === null) return f.outcome === null ? "open" : null; if (g.withdrawn) return "back"; return !PERSON.test(g.by) ? null : BACK.has(g.move!) ? "back" : g.move === "approve" ? "approved" : null;
}
/** How the cases of two models differ, as far as the record says: other factories, other gates. */
function differOf(l: { model: string; factories: Set<string>; gates: Set<string> }[]): string | null {
  const said: string[] = []; for (const [what, of] of [["factories", (m: (typeof l)[number]) => m.factories], ["gates", (m: (typeof l)[number]) => m.gates]] as const) { const every = new Set(l.flatMap((m) => [...of(m)])); for (const m of l) if (of(m).size < every.size) said.push(`${m.model} worked only ${what === "factories" ? "in" : "at"} ${[...of(m)].sort().join(", ") || "no gate"}`); }
  return said.length ? `The cases differ: ${said.join("; ")}.` : null;
}
/** The points of a picture, only where there are enough cases for one. */
export const dotsOf = (cases: readonly Case[]): Case[] | null => (cases.length < FULL_FROM ? null : [...cases].sort((a, b) => a.at - b.at));
