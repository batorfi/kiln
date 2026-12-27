// Every state that a feature can be in, made by KILN's own function, for the words and for the pictures.
import { v2 } from "#contracts/flow/v2.ts";
import type { GateLine } from "#server/records.ts";
import { railOf } from "../../src/gate-words.ts";
import { trackOf, type TrackOf, type TrackView } from "../../src/track-view.ts";

export function states(now: number): Record<string, TrackView> {
  const to = (at: string, more: Partial<TrackOf>, extra: GateLine[] = []): TrackView => {
    const i = v2.gates.findIndex((g) => g.key === at), gates = [...v2.gates.slice(0, i).map((g, n) => ({ gateId: `g${n}`, gateKey: g.key, name: g.name, round: 1, state: "decided", move: "approved", by: "you", opened: 1, ended: 2, entry: n, closed: n }) as GateLine), ...extra];
    return trackOf({ flow: v2, rail: railOf(v2, gates, at), at, gates, now: "it goes on by itself", ...more });
  };
  const step = (what: string, judge = false): TrackOf["step"] => ({ what, since: now - 130_000, judge }), build = { done: 4, all: 11, state: "building", tasks: Array.from({ length: 11 }, (_, i) => ({ state: i < 4 ? "committed" : i === 4 ? "running" : "waiting" })), now: { n: 5, title: "ask the bank for the last result" } };
  return {
    works: to("3-spec", { step: step("writes: Specification") }), judge: to("2-architecture", { step: step("judges: Architecture", true) }), waits: to("3-spec", { gate: { gateKey: "3-spec", opened: now - 600_000 } }),
    back: to("3-spec", { step: step("writes: Specification") }, [{ gateKey: "3-spec", name: "Specification", round: 1, state: "sent back", by: "you", entry: 90 } as GateLine]), builds: to("6-review", { build, step: step("builds a task of the plan") }),
    stopped: to("6-review", { build: { ...build, tasks: build.tasks.map((t) => (t.state === "running" ? { state: "stopped" } : t)) }, stop: { kind: "tests", what: "Ask the bank for the last result", at: now - 60_000 } }), limit: to("6-review", { build, limit: { spentUsd: 4.93, limitUsd: 5, stopped: { needsUsd: 0.2 } } }), command: to("6-review", { command: true, step: step("builds a task of the plan") }),
    merge: to("9-pr", { merge: { turn: "you", asks: "The pull request is open. Shall it be merged?", says: "Everything that GitHub requires is there." } }), host: to("9-pr", { merge: { turn: "host", asks: "The pull request is open", says: "One check still runs." } }), idle: to("3-spec", {}),
  };
}
