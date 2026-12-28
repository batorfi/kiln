// r63 T044 (FR-040 to FR-042, SC-006): where a feature is, whose turn it is, and in which words. It is decided here once, for Now, Factories and the terminal, so that they never say different things.
// Something moves on a page only where `moves` is true, and then a step of KILN runs. Each state has a word and a sign of its own, so nothing depends on colour or motion.
import type { FlowDefinition } from "#contracts/flow/types.ts";
import type { GateLine, StepLine } from "#server/records.ts";
import type { RailGate } from "./gate-words.ts";

export type TrackState = "works" | "judge" | "back" | "builds" | "waits" | "limit" | "stopped" | "host" | "held" | "idle";
export interface TrackView { gates: RailGate[]; at: { name: string; n: number; of: number } | null; is: TrackState; moves: boolean; /** Whose turn it is. */ word: string; line: string; more: string | null; since: number | null; /** Of the build. */ tasks: { done: number; all: number; states: string[] } | null }
export interface TrackOf {
  flow: FlowDefinition; rail: RailGate[]; at: string | null; gates: readonly GateLine[]; now: string;
  gate?: { gateKey: string; opened: number | null } | undefined;
  /** r66: the gate waits for another feature, in words. */ held?: { for: string; factory: string; since: number } | null;
  step?: { what: string; since: number | null; judge: boolean } | null;
  command?: boolean; limit?: { spentUsd: number; limitUsd: number; stopped?: { needsUsd: number } | null | undefined } | null;
  build?: { done: number; all: number; state: string; tasks: { state: string }[]; now: { n: number; title: string } | null } | null;
  stop?: { kind: string; what: string; at: number | null } | null; stopped?: { what: string | null } | null;
  merge?: { turn: string; says: string; asks: string } | null;
}
/** Said as the title of the page says it (code-gate.js). */
const HALT: Record<string, string> = { push: "The branch was not pushed", request: "The pull request was not opened", private: "Something in it must not go out" };
const up = (s: string): string => s.charAt(0).toUpperCase() + s.slice(1), end = (s: string): string => (/[.!?]$/.test(s) ? s : `${s}.`), usd = (n: number): string => `$${n.toFixed(2)}`;
/** "writes: Specification" is how a list of steps says it. Alone it is a sentence. */
const IS: Record<string, string> = { writes: "written", judges: "judged", checks: "checked", reviews: "reviewed", repairs: "repaired", verifies: "verified" };
const sentence = (what: string): string => { const m = /^([a-z]+): (.+)$/.exec(what), is = m ? IS[m[1]!] : undefined; return is ? `${m![2]} is being ${is}` : what; };
export function trackOf(o: TrackOf): TrackView {
  const i = o.flow.gates.findIndex((g) => g.key === o.at), def = o.flow.gates[i], b = o.build?.state === "building" ? o.build : null, tasks = b ? { done: b.done, all: b.all, states: b.tasks.map((t) => t.state) } : null;
  const say = (is: TrackState, word: string, line: string, more: string | null = null, since: number | null = null): TrackView => ({ gates: o.rail, at: def ? { name: def.name, n: i + 1, of: o.flow.gates.length } : null, is, moves: is === "works" || is === "judge" || is === "back" || is === "builds", word, line: end(up(line)), more, since, tasks });
  const kept = b ? `${b.done} of ${b.all} tasks ${b.done === 1 ? "is" : "are"} finished and committed.` : null;
  if (o.stop) return say("stopped", "Stopped", o.stop.kind === "tests" ? `“${o.stop.what}” does not pass its tests` : HALT[o.stop.kind] ?? "It stands still until you say how it goes on", kept ?? "Nothing unfinished was committed.", o.stop.at);
  if (o.stopped) return say("stopped", "Stopped", o.stopped.what ? `This step failed: ${o.stopped.what}` : "It has stopped");
  if (o.limit?.stopped) return say("limit", "Waits for you", `The next request could go over ${usd(o.limit.limitUsd)}`, `${usd(o.limit.spentUsd)} is spent.${kept ? ` ${kept}` : ""}`);
  if (o.command) return say("waits", "Waits for you", "A command waits for your word", null, o.step?.since ?? null);
  if (o.gate && o.held) return say("held", "Waits for a feature", `${def?.name ?? "This gate"} waits for ${o.held.for} in ${o.held.factory}`, null, o.held.since);
  if (o.gate) return say("waits", "Waits for you", o.flow.gates.find((g) => g.key === o.gate!.gateKey)?.question ?? "A gate waits", null, o.gate.opened);
  if (o.merge) return o.merge.turn === "you" ? say("waits", "Waits for you", o.merge.asks, o.merge.says === o.merge.asks ? null : o.merge.says) : o.merge.turn === "host" ? say("host", "On the code host", o.merge.asks, o.merge.says) : say("works", "KILN works", o.merge.asks, o.merge.says);
  if (b) return say("builds", "KILN builds", b.now ? `Task ${b.now.n} of ${b.all}: ${b.now.title}` : "The code is being built", kept, o.step?.since ?? null);
  if (o.step) {
    const last = o.gates.findLast((g) => g.gateKey === o.at), back = last?.state === "sent back" ? last : o.gates.findLast((g) => g.state === "sent back" && g.target === o.at && !o.gates.some((x) => x.entry > g.entry && x.gateKey === o.at));
    if (o.step.judge) return say("judge", "A judge reads", sentence(o.step.what), "Nobody can say something to a judge.", o.step.since);
    if (back) return say("back", back.by ? `Sent back by ${back.by}` : "Sent back", sentence(o.step.what), "It is made again.", o.step.since);
    return say("works", "KILN works", sentence(o.step.what), null, o.step.since);
  }
  return say("idle", "Nothing runs", o.now);
}
export interface Beat { text: string; state: "done" | "on" | "next"; since: number | null; ms: number | null }
/** What was done for this gate, what runs, and what comes before a person is asked. */
export function beatOf(flow: FlowDefinition, at: string | null, gates: readonly GateLine[], steps: readonly StepLine[]): Beat[] {
  const def = flow.gates.find((g) => g.key === at), from = Math.max(0, ...gates.map((g) => g.ended ?? 0)), of = steps.filter((s) => s.began !== null && s.began >= from), last = of.at(-1); if (!def || last?.state !== "runs") return [];
  const beats = of.slice(-6).map((s): Beat => ({ text: s.what, state: s.state === "runs" ? "on" : "done", since: s.began, ms: s.ended !== null && s.began !== null ? s.ended - s.began : null }));
  return [...beats, ...(def.judge && !/judges/.test(last.what) ? [{ text: "a judge reads it", state: "next", since: null, ms: null } as const] : []), { text: "the gate opens", state: "next", since: null, ms: null }];
}
