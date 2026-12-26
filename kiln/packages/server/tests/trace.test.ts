// r36 T031 (SC-005, FR-040, FR-041, FR-043): each step, request and tool stands in the trace exactly once, under what it belongs to, also after a stop. Every time is worked out by hand, in minutes.
import { test } from "node:test";
import assert from "node:assert/strict";
import { partsOf, traceNumber, type Trace } from "#server/insight/trace.ts";
import { min, Story, T0, told } from "./support/made-record.ts";
import { traced } from "./support/traced.ts";

const at = (ms: number | null): number | null => ms === null ? null : (ms - T0) / min, shape = (t: Trace) => t.gates.map((g) => [g.name, g.round, at(g.from), at(g.to), g.worked / min, g.waited === null ? null : g.waited / min, g.steps.map((s) => [s.name, at(s.from), at(s.to), s.requests.length, s.tools.map((x) => x.tool)])]);
/** Admitted at 1; built 1 to 41; judged 41 to 51; sent back at 60; built again 60 to 70; approved at 100; merged. */
function twice(): { s: Story; build: number; judge: number; more: number } {
  const s = new Story().gate(0, 1, "gate0").admit(1), build = s.begin(1, "build:1"); s.end(41, build, "build:1"); const judge = s.begin(41, "judge:6-review:1"); s.end(51, judge, "judge:6-review:1").gate(51, 60, "6-review", "revise").back(60, "6-review", "@build", ["6-review"], "revise");
  const more = s.begin(60, "build:2"); s.end(70, more, "build:2").gate(70, 100, "6-review").gate(100, 110, "9-pr").put(110, "walk.completed", { approved: [] }); return { s, build, judge, more };
}

test("the feature, its gates round by round, the steps that led to each, and the requests and tools of each step", async () => {
  const { s, build, judge, more } = twice(), t = await traced(s, { requests: [{ at: 11, took: 6, unit: build, tokens: [18_400, 5120] }, { at: 20, unit: build }, { at: 45, unit: judge, role: "code-reviewer", place: "remote", usd: 0.4 }, { at: 65, unit: more }], tools: [{ at: 12, unit: build, tool: "read-file" }, { at: 13, unit: build, tool: "write-file", failed: true }, { at: 66, unit: more, tool: "read-file" }] });
  assert.deepEqual([at(t.from), at(t.to), t.over, t.older, t.goneAt], [0, 110, true, 0, null]);
  assert.deepEqual(shape(t).slice(1), [["Code review", 1, 1, 60, 50, 9, [["builds the code", 1, 41, 2, ["read-file", "write-file"]], ["judges: Code review", 41, 51, 1, []]]], ["Code review", 2, 60, 100, 10, 30, [["builds the code", 60, 70, 1, ["read-file"]]]], ["Merge", 1, 100, 110, 0, 10, []]]);
  const q = t.gates[1]!.steps[0]!.requests[0]!; assert.deepEqual([q.no, at(q.from), at(q.to), q.ms, q.asked, q.answered, q.role, q.model, q.where, q.place], [1, 5, 11, 6 * min, 18_400, 5120, "worker", "small", "on this machine", `step/${build}/request/1`]);
  const all = partsOf(t); assert.equal(all.length, 1 + 4 + 3 + 4 + 3); assert.equal(new Set(all.map((p) => p.id)).size, all.length); assert.ok(all.every((p) => /^[0-9a-f]{16}$/.test(p.id) && (p.parent === null) === (p.kind === "feature") && (p.parent === null || all.some((x) => x.id === p.parent)))); assert.match(t.number, /^[0-9a-f]{32}$/);
  const closed = (kind: string) => all.filter((p) => p.kind === kind).map((p) => p.closed!); assert.ok(all.every((p) => p.closed !== null && (p.parent === null || p.kind === "gate" || p.closed >= all.find((x) => x.id === p.parent)!.closed!)), "nothing is over before the gate that it stands under"); assert.ok(closed("feature")[0]! >= Math.max(...closed("tool")));
});
test("it is the same each time it is asked for, and another factory, feature or first entry has another number", async () => {
  const a = await traced(twice().s), b = await traced(twice().s); assert.deepEqual(partsOf(a).map((p) => [p.id, p.place]), partsOf(b).map((p) => [p.id, p.place])); assert.equal(a.number, b.number);
  const other = [traceNumber("shop", "retry", "e1"), traceNumber("shop", "retry", "e2"), traceNumber("shop", "retry2", "e1"), traceNumber("shop2", "retry", "e1")]; assert.equal(new Set(other).size, 4);
});
test("a stop in the middle: the step stands once, with the time that KILN did not run between its two runs", async () => {
  const s = new Story().gate(0, 1, "gate0").admit(1), u = s.begin(1, "verify:7-verification:1", true); s.lane(1, u, true); s.start(308).lane(308, u, false, "owner-restart").again(308, u, "verify:7-verification:1", true); s.lane(308, u, true).lane(322, u, false).end(322, u, "verify:7-verification:1").gate(322, 330, "7-verification");
  const t = await traced(s, { requests: [{ at: 4, unit: u, took: 2 }, { at: 315, unit: u, took: 3 }], tools: [{ at: 3, unit: u, tool: "read-file" }, { at: 316, unit: u, tool: "read-file" }], now: 340 }), steps = t.gates.flatMap((g) => g.steps); assert.equal(steps.length, 1); const [x] = steps;
  assert.deepEqual([x!.ran.map((r) => r.map(at)), x!.off.map((r) => r.map(at)), x!.worked / min, x!.requests.length, x!.tools.length, t.again], [[[1, 4], [308, 322]], [[4, 308]], 17, 2, 2, true]);
});
test("under way: what is not over has no end, and the work for a gate that was not opened yet stands under it", async () => {
  const s = new Story().gate(0, 1, "gate0").admit(1).gate(1, 5, "3-spec"), u = s.begin(5, "build:1"), t = await traced(s, { now: 17, requests: [{ at: 9, unit: u }] }); assert.deepEqual([t.to, t.closed, t.over], [null, null, false]);
  const g = t.gates.at(-1)!; assert.deepEqual([g.key, g.opened, at(g.from), g.to, g.worked / min, g.closed], ["5-checkpoint", null, 5, null, 12, null]); assert.deepEqual([g.steps[0]!.to, g.steps[0]!.requests[0]!.closed, at(g.steps[0]!.requests[0]!.to)], [null, null, 9]);
  s.end(20, u, "build:1").open(20, "5-checkpoint"); const w = await traced(s, { now: 50 }), last = w.gates.at(-1)!; assert.deepEqual([last.place, at(last.opened), last.waited! / min, last.steps[0]!.closed], [g.place, 20, 30, null], "the same place, and a step is not over for others before its gate is");
});
test("an older feature: requests of which no step is known stand below the feature, and each of them once", async () => {
  const { s, build } = twice(), t = await traced(s, { requests: [{ at: 11, unit: null }, { at: 12, unit: null }, { at: 13, unit: build }, { at: 14, unit: 99_999 }] }); assert.deepEqual([t.loose.length, t.older, t.loose[0]!.ms, t.loose[0]!.from === t.loose[0]!.to], [3, 2, null, true]); assert.equal(partsOf(t).filter((p) => p.kind === "request").length, 4);
});
test("aged out: the tools are gone and the rest is there, with the day until which they were kept", async () => {
  const { s, build } = twice(), t = await traced(s, { requests: [{ at: 11, unit: build }], tools: [{ at: 12, unit: build, tool: "read-file", ms: 0 }], now: 91 * 1440 + 12 }); assert.deepEqual([at(t.goneAt), partsOf(t).filter((p) => p.kind === "tool").length, partsOf(t).filter((p) => p.kind === "request").length], [90 * 1440 + 12, 0, 1]);
});
test("given up in the middle, never admitted, and a step beside a gate that waits", async () => {
  const s = new Story().gate(0, 1, "gate0").admit(1).gate(1, 5, "3-spec"), u = s.begin(5, "build:1"); s.put(9, "unit.aborted", { unit: u, label: "build:1", owner: "task:1" }, { subject: `unit:${u}` }).put(9, "walk.left-lane", { from: "3-spec", round: 1, noteRef: "x", noteDigest: "a".repeat(64) }); const t = await traced(s); assert.ok(t.over && partsOf(t).every((p) => p.to !== null && p.closed !== null && p.to! <= t.to!), JSON.stringify(shape(t))); assert.equal(partsOf(t).filter((p) => p.kind === "step").length, 1);
  const n = await traced(new Story("none").gate(0, 5, "gate0", "reject").put(5, "walk.not-admitted", { gate: "gate:none:gate0:1", round: 1, noteRef: "x", noteDigest: "a".repeat(64) })); assert.deepEqual([n.gates.length, at(n.to), n.gates[0]!.waited! / min], [1, 5, 5]);
  const b = new Story().gate(0, 1, "gate0").admit(1); b.open(1, "3-spec"); const v = b.begin(3, "check:3-spec:1"); b.settle(6, "3-spec").end(12, v, "check:3-spec:1").gate(12, 20, "4-plan"); const p = await traced(b); assert.deepEqual(shape(p)[1]!.at(-1), [["checks: Specification", 3, 12, 0, []]]); assert.ok(p.gates[1]!.steps[0]!.closed! > p.gates[1]!.closed!);
});
test("a step for the next gate failed: it stands under that gate and not under the one before, and nobody says that it is worked on", async () => {
  const s = new Story().gate(0, 1, "gate0").admit(1).gate(1, 5, "7-verification"), u = s.begin(5, "author:8-docs:1"); s.put(9, "unit.failed", { unit: u, label: "author:8-docs:1", owner: "task:1", reason: "the model did not answer" }, { subject: `unit:${u}` });
  const t = await traced(s); assert.deepEqual(shape(t).slice(1), [["Verification", 1, 1, 5, 0, 4, []], ["Documentation", 1, 5, 9, 4, 0, [["writes: Documentation", 5, 9, 0, []]]]]); assert.ok(partsOf(t).every((p) => p.closed !== null));
  const j = (await told(s)).journey!, docs = j.stops.find((x) => x.key === "8-docs")!; assert.deepEqual([docs.state, docs.why, docs.times!.worked / min], ["stopped", "writes: Documentation failed", 4]);
  // it goes on, and the gate opens: the work stands under the same part as before, so another program gets no second one
  const more = s.begin(20, "author:8-docs:1"); s.end(25, more, "author:8-docs:1").open(25, "8-docs"); const w = await traced(s); assert.deepEqual([w.gates.length, w.gates[2]!.id, w.gates[2]!.steps.length], [3, t.gates[2]!.id, 2]);
});
