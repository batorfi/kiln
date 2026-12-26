// r36 T035 (FR-043, FR-050 to FR-052, design 6): whether the traces of a factory go to a program beside KILN, and how long the tools of a step are kept. The page Models & policy and the terminal say and do the same here.
import { featuresOf, featureRecord, hasRecord, headSeq } from "#server/records.ts";
import { lasting } from "#server/in-words.ts";
import { addressOf, addressSaid, Exporter, sendingOf, type Place, type Sending } from "#server/insight/export.ts";
import { ageOut, toolsOf } from "#server/insight/tools-file.ts";
import { goodDays, MOST_DAYS, setTraces, traceSettings, type Host } from "#server/insight/trace-settings.ts";
import { partsOf, traceOf, type Flat, type TraceGate, type TraceRequest, type TraceStep, type TraceTool } from "#server/insight/trace.ts";
import { Fault, twice, type ToConfirm } from "./confirm.ts";

export interface Traces { on: boolean; address: string; by: string | null; at: number | null; keepDays: number; sending: Sending | null }
export interface TracesAt extends Place { hostDir: string; name: string; me: string }
const ELSEWHERE = "KILN sends traces only to a program on this machine. Use 127.0.0.1 and its port";
export const SENT = ["✓ Names of features, gates, steps, roles, models and tools, with times, tokens and cost.", "– No questions, answers, files, notes, or names of people.", "What that program does with it, KILN cannot see. It may send it on."];

export function tracesOf(hostDir: string, own: string, me: string): Traces { const s = traceSettings(hostDir, own); return { on: s.on, address: addressOf(s), by: s.by === null ? null : s.by === me ? "you" : s.by.replace(/^human@/, ""), at: s.at, keepDays: s.keepDays, sending: s.on ? sendingOf(hostDir, own, s) : null }; }
/** What would go, shown with a part of each kind: those of the last feature that made a request. */
async function example(o: TracesAt): Promise<string[]> {
  const line = (kind: string, name: string, took = "", more = ""): string => `${kind.padEnd(9)}${name.padEnd(30)} ${took.padEnd(12)} ${more}`.trimEnd(), short = (ms: number): string => (ms < 60_000 ? `${(ms / 1000).toFixed(1)} s` : lasting(ms));
  if (hasRecord(o.store)) for (const l of (await featuresOf(o.store)).slice(0, 5)) {
    const r = await featureRecord({ store: o.store, feature: l.feature, factory: o.own, hostDir: o.hostDir }); if (!r) continue; const all = partsOf(traceOf(r, toolsOf(o.hostDir, o.own, l.feature), o.own, Date.now())), up = (p: Flat | undefined): Flat | undefined => p && all.find((x) => x.id === p.parent), q = all.find((p) => p.kind === "request" && all.some((t) => t.kind === "tool" && t.parent === p.parent)) ?? all.find((p) => p.kind === "request"), step = up(q), gate = up(step); if (!q || !step || !gate) continue;
    const x = q.of as TraceRequest, tool = all.find((p) => p.kind === "tool" && p.parent === step.id)?.of as TraceTool | undefined; return [line("feature", `${o.own} / ${l.feature}`), line("gate", `${(gate.of as TraceGate).name}, round ${(gate.of as TraceGate).round}`, lasting((gate.of as TraceGate).worked)), line("step", (step.of as TraceStep).name, lasting((step.of as TraceStep).worked)), line("request", `${x.role}, ${x.model}`, short(x.ms ?? 0), `${x.asked} in, ${x.answered} out`), ...(tool ? [line("tool", tool.tool, short(tool.ms))] : [])];
  }
  return ["For example:", line("feature", `${o.own} / a feature`), line("gate", "Code review, round 1", "1 h 41"), line("step", "builds the code", "46 min"), line("request", "worker, the model’s name", "6 min", "18400 in, 5120 out"), line("tool", "read-file", "0.1 s")];
}
export type Done = { done: string; traces: Traces } | ToConfirm;
/** From now on, or no more. Turning it off needs no second yes: nothing is lost by it. */
export async function send(o: TracesAt, a: { address?: string; off?: boolean; confirmed?: unknown }): Promise<Done> {
  const was = traceSettings(o.hostDir, o.own), after = (done: string): Done => ({ done, traces: tracesOf(o.hostDir, o.own, o.me) });
  if (a.off) { if (!was.on) throw new Fault(422, "it is off already"); setTraces(o.hostDir, o.own, { on: false }, o.me); return after("off"); }
  const to = addressSaid(a.address ?? ""); if (!to) throw new Fault(400, ELSEWHERE, { field: "address" }); if (was.on && was.host === to.host && was.port === to.port) throw new Fault(422, "it goes there already");
  if (!hasRecord(o.store)) throw new Fault(409, "this factory has no record yet, so it has no trace");
  const seen = { title: `From now on, KILN sends this to ${addressOf(to)}:`, example: await example(o), says: SENT, no: "Leave it off" };
  return twice(a, seen, ["traces", o.own, to.host, to.port, was.on, was.at], async () => { setTraces(o.hostDir, o.own, { on: true, host: to.host as Host, port: to.port, from: await headSeq(o.store) }, o.me); return after("on"); });
}
/** Asks the program again now, without waiting for the next look. */
export async function again(o: TracesAt, x = new Exporter({ hostDir: o.hostDir, factories: () => [] })): Promise<Done> {
  if (!traceSettings(o.hostDir, o.own).on) throw new Fault(422, "traces of this factory go nowhere: it is off"); await x.sendNow(o); return { done: "again", traces: tracesOf(o.hostDir, o.own, o.me) };
}
/** Fewer days take away what is older, and that cannot be taken back: it is asked twice. */
export async function keep(o: TracesAt, a: { days?: unknown; confirmed?: unknown }): Promise<Done> {
  const days = a.days, was = traceSettings(o.hostDir, o.own).keepDays; if (!goodDays(days)) throw new Fault(400, `say how many days, from 1 to ${MOST_DAYS}`, { field: "days" }); if (days === was) throw new Fault(422, "this is how it is already: nothing would change");
  const go = async (): Promise<Done> => { setTraces(o.hostDir, o.own, { keepDays: days }, o.me); ageOut(o.hostDir, o.own); return { done: "keep", traces: tracesOf(o.hostDir, o.own, o.me) }; }; if (days > was) return go();
  return twice(a, { title: `Keep the tools of each step for ${days} ${days === 1 ? "day" : "days"}, not ${was}?`, says: ["What is older goes now, and cannot be brought back: when each step used which tool.", "Gates, steps and requests stay for good, and nothing else reads the tools."] }, ["keep", o.own, was, days], go);
}
/** For Health: one line for each factory whose traces go somewhere. */
export function traceChecks(hostDir: string, factories: readonly { own: string; name: string; id?: string }[]): { what: string; kind: "ok" | "wait"; word: string; since: number | null; to?: string }[] {
  return factories.flatMap((f) => { const s = traceSettings(hostDir, f.own); if (!s.on) return []; const x = sendingOf(hostDir, f.own, s), what = `Traces of ${f.name} to the program at ${addressOf(s)}`;
    return [x.failing ? { what, kind: "wait" as const, word: "do not arrive", since: x.failing.since } : x.refused > 0 ? { what, kind: "wait" as const, word: `${x.refused} refused`, since: x.last ?? s.at } : { what, kind: "ok" as const, word: x.last === null ? "nothing to send yet" : "arrive", since: x.last ?? s.at }]; });
}
