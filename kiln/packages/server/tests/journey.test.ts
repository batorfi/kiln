// r36 T006 to T008 (FR-001, FR-002, SC-001). Ten prepared features. Every number was worked out by hand from the minutes of its story, and stands beside the line that makes it.
import { test } from "node:test";
import assert from "node:assert/strict";
import type { Journey, Stop, Times } from "#server/insight/journey.ts";
import { ME, min, Story, T0, told } from "./support/made-record.ts";

const BEN = "human@ben", m = (t: Times | null): number[] | null => t && [t.worked, t.waited, t.neither].map((x) => x / min);
/** The three always add up: of the whole, and of the gates together. */
function sound(j: Journey | null): Journey {
  assert.ok(j); const parts = j.stops.map((s) => s.times).filter((t) => t !== null), add = (k: keyof Times): number => parts.reduce((n, t) => n + t[k], 0);
  assert.equal(j.whole.worked + j.whole.waited + j.whole.neither, j.to - j.from); for (const k of ["worked", "waited", "neither", "off", "turn"] as const) assert.equal(add(k), j.whole[k], k);
  assert.ok(Object.values(j.whole).every((x) => x >= 0)); assert.ok(j.whole.off + j.whole.turn <= j.whole.neither); return j;
}
const stop = (j: Journey, key: string): Stop => j.stops.find((s) => s.key === key)!;
const begun = (applies?: Record<string, boolean>): Story => new Story().gate(0, 30, "gate0").admit(30, applies);

test("1. work, waiting and what is neither, for each gate and for the whole; the wait before the admission is not the feature's", async () => {
  const j = sound((await told(begun().step(31, 51, "author:1-concept:1").gate(53, 93, "1-concept").step(93, 103, "author:2-architecture:1").step(103, 108, "judge:2-architecture:1").gate(110, 170, "2-architecture", "approve", BEN).put(170, "walk.completed", { approved: [] }))).journey);
  assert.deepEqual(m(stop(j, "1-concept").times), [20, 40, 3]); // 31–51; 53–93; 30–31 and 51–53
  assert.deepEqual(m(stop(j, "2-architecture").times), [15, 60, 2]); // 93–108; 110–170; 108–110
  assert.deepEqual(m(j.whole), [35, 100, 5]); assert.deepEqual([j.from, j.to, j.over], [T0 + 30 * min, T0 + 170 * min, true]);
  assert.deepEqual(stop(j, "gate0").times, null); assert.equal(stop(j, "gate0").rounds[0]!.waited, 30 * min); assert.deepEqual(stop(j, "2-architecture").rounds.map((r) => [r.round, r.by, r.move, r.at]), [[1, "ben", "approved", T0 + 170 * min]]);
});
test("2. a restart and a revision: each round stands, the work in between counts for the round that is reached with it", async () => {
  const again = ["6-review", "7-verification"], j = sound((await told(begun().gate(30, 40, "5-checkpoint").step(40, 60, "judge:6-review:1").gate(60, 100, "6-review", "restart").back(100, "6-review", "@build", again, "restart")
    .step(100, 150, "workers:6-review:1").step(150, 160, "judge:6-review:2").gate(160, 400, "6-review", "revise").back(400, "6-review", "@build", again, "revise").step(401, 431, "workers:6-review:2").gate(431, 441, "6-review", "approve", BEN).put(441, "walk.completed", { approved: [] }))).journey);
  assert.deepEqual(m(stop(j, "6-review").times), [110, 290, 1]); // 20 + 60 + 30; 40 + 240 + 10; 400–401
  assert.deepEqual(stop(j, "6-review").rounds.map((r) => [r.round, r.move, r.by, r.worked / min, r.waited! / min]), [[1, "restarted", "you", 20, 40], [2, "asked for a revision", "you", 60, 240], [3, "approved", "ben", 30, 10]]);
  assert.deepEqual(j.back.map((b) => [b.from, b.round, b.to, b.by, b.again]), [["Code review", 1, "Building the code", "you", []], ["Code review", 2, "Building the code", "you", []]]);
  assert.deepEqual(j.mostly.map((x) => [x.name, x.round, x.ms / min]), [["Code review", 2, 240]]); // 240 of 300 is more than 70 in 100
});
test("3. sent back before gates that had been passed: they are named, and pass again", async () => {
  const j = sound((await told(begun().gate(30, 40, "1-concept").gate(40, 50, "2-architecture").gate(50, 60, "3-spec", "reject").back(60, "3-spec", "1-concept", ["1-concept", "2-architecture", "3-spec"]).gate(70, 80, "1-concept").step(80, 90, "author:2-architecture:2"))).journey);
  assert.deepEqual(j.back[0]!.again, ["Concept", "Architecture"]); assert.equal(j.back[0]!.to, "Concept");
  assert.equal(stop(j, "1-concept").state, "passed"); assert.equal(stop(j, "2-architecture").state, "works"); assert.deepEqual([stop(j, "3-spec").state, stop(j, "3-spec").again], ["ahead", true]); assert.deepEqual([stop(j, "4-plan").state, stop(j, "4-plan").again], ["ahead", undefined]);
  assert.deepEqual(m(stop(j, "1-concept").times), [0, 20, 10]); // 30–40 and 70–80; 60–70 before the second round
});
test("4. steps at the same time count once, and a gate that waits wins over a step beside it", async () => {
  const s = begun(), a = s.begin(30, "author:1-concept:1"), b = s.begin(40, "check:1-concept:1"); s.end(60, a, "author:1-concept:1").end(70, b, "check:1-concept:1"); s.open(80, "1-concept"); const c = s.begin(90, "judge:1-concept:9"); s.end(120, c, "judge:1-concept:9").settle(130, "1-concept").put(130, "walk.completed", { approved: [] });
  assert.deepEqual(m(sound((await told(s)).journey).whole), [40, 50, 10]); // 30–70; 80–130; 70–80
});
test("5. a gate passed by a delegation waits for nobody", async () => {
  const j = sound((await told(begun().step(30, 40, "author:8-docs:1").gate(41, 46, "8-docs", "approve", "delegation:human@anna").put(46, "walk.completed", { approved: [] }))).journey), g = stop(j, "8-docs");
  assert.deepEqual(m(g.times), [10, 0, 6]); assert.equal(g.rounds[0]!.delegated, true); assert.equal(g.rounds[0]!.waited, 0);
});
test("6. KILN did not run: neither work nor waiting, from the last sign of life, which can be a model's answer", async () => {
  const s = begun(), u = s.begin(30, "author:1-concept:1", true); s.lane(35, u, true).start(300).lane(300, u, false, "owner-restart").lane(301, u, true).lane(321, u, false).end(321, u, "author:1-concept:1").gate(321, 331, "1-concept").put(331, "walk.completed", { approved: [] });
  const r = await told(s, { requests: [55] }), j = sound(r.journey);
  assert.deepEqual(m(j.whole), [40, 10, 251]); // 35–55 and 301–321; 321–331; 30–35, 55–300, 300–301
  assert.equal(j.whole.off / min, 245); assert.equal(j.whole.turn / min, 6); assert.deepEqual(j.off, [[T0 + 55 * min, T0 + 300 * min]]); assert.equal(r.steps[0]!.again, 1);
});
test("7. a gate that waits while KILN does not run waits still; and an older record tells a start by the lane that was taken back", async () => {
  const s = begun(); s.open(40, "1-concept"); s.start(500).settle(600, "1-concept"); const u = s.begin(600, "author:2-architecture:1", true); s.lane(600, u, true).lane(900, u, false, "owner-restart").lane(900, u, true).lane(910, u, false).end(910, u, "author:2-architecture:1").put(910, "walk.completed", { approved: [] });
  const j = sound((await told(s)).journey); assert.deepEqual(m(j.whole), [10, 560, 310]); // 900–910; 40–600; 30–40 and 600–900
  assert.deepEqual(j.off, [[T0 + 600 * min, T0 + 900 * min]]);
});
test("8. begun twice, and nothing tells what was between: that time is not called work", async () => {
  const s = begun(), u = s.begin(30, "author:1-concept:1"); s.again(90, u, "author:1-concept:1"); s.end(100, u, "author:1-concept:1").gate(100, 101, "1-concept").put(101, "walk.completed", { approved: [] });
  const j = sound((await told(s)).journey); assert.deepEqual(m(j.whole), [10, 1, 60]); assert.equal(j.whole.off, 0);
});
test("9. a step that waits for its turn does not work; one whose command wants a yes waits for a person", async () => {
  const s = begun(), u = s.begin(30, "author:5-checkpoint:1", true); s.lane(50, u, true).put(60, "tool-approval.requested", { unit: u, tool: "run", callId: "c" }, { subject: `unit:${u}` }).lane(60, u, false).put(160, "tool-approval.decided", { unit: u, tool: "run", callId: "c", decision: "allow", decidedBy: ME }, { subject: `unit:${u}`, actor: ME }).lane(163, u, true).lane(173, u, false).end(173, u, "author:5-checkpoint:1").gate(173, 183, "5-checkpoint").put(183, "walk.completed", { approved: [] });
  const j = sound((await told(s)).journey); assert.deepEqual(m(j.whole), [20, 110, 23]); assert.equal(j.whole.turn / min, 23); // 50–60, 163–173; 60–160, 173–183; 30–50, 160–163
});
test("10. a clock that was set back: how long it waited is not known, and nothing is below zero", async () => {
  const s = begun().step(30, 40, "author:6-review:1"); s.open(40, "6-review"); s.settle(-60 + 100, "6-review").put(40, "walk.completed", { approved: [] }); // the record moves an earlier time up to that of the entry before
  const j = sound((await told(s)).journey); assert.equal(stop(j, "6-review").rounds[0]!.waited, null); assert.equal(j.clock, 1); assert.deepEqual(m(stop(j, "6-review").times), [10, 0, 0]);
});

test("under way: what works now, what is ahead and what only may come, without a time for any of them", async () => {
  const now = (Date.now() - T0) / min, s = begun({ "2a-experience": false }).put(30, "gate.not-applicable", { gate: "2a-experience", reason: { rule: {}, evaluated: {}, verdict: false } }).gate(30, 40, "1-concept"); const u = s.begin(40, "author:2-architecture:1");
  const r = await told(s), j = sound(r.journey); assert.equal(j.over, false); assert.ok(u);
  assert.deepEqual(j.stops.map((x) => [x.key, x.state, x.maybe ?? false]), [["gate0", "passed", false], ["1-concept", "passed", false], ["2-architecture", "works", false], ["2a-experience", "does not apply", false], ["3-spec", "ahead", false], ["4-plan", "ahead", false], ["5-checkpoint", "ahead", false], ["6-review", "ahead", false], ["6a-ui-review", "ahead", true], ["7-verification", "ahead", false], ["8-docs", "ahead", false], ["9-pr", "ahead", false]]);
  assert.ok(Math.abs(j.whole.worked / min - (now - 40)) < 1); assert.ok(j.stops.filter((x) => x.state === "ahead").every((x) => x.times === null && x.rounds.length === 0));
  const stopped = sound((await told(s, { running: false })).journey); assert.equal(stopped.whole.worked, 0); assert.ok(stopped.whole.off > 0, "nobody runs it: nothing works");
});
test("a gate that waits now, one that was left out, given up, and never admitted", async () => {
  const w = begun(); w.open(40, "1-concept"); const j = sound((await told(w)).journey); assert.equal(stop(j, "1-concept").state, "waits"); assert.equal(stop(j, "1-concept").rounds[0]!.at, null); assert.ok(j.whole.waited > 0);
  const out = sound((await told(begun().put(30, "gate.skipped", { gate: "2-architecture", reasoningRef: "row:retry#triage.reasoning", reasoningDigest: "a".repeat(64) }).gate(30, 40, "1-concept").put(40, "walk.completed", { approved: [] }))).journey); assert.equal(stop(out, "2-architecture").state, "left out");
  const up = sound((await told(begun().gate(30, 40, "1-concept").gate(45, 55, "2-architecture", "reject").put(55, "walk.left-lane", { from: "2-architecture", round: 1, noteRef: "move:gate:retry:2-architecture:1#note", noteDigest: "a".repeat(64) }))).journey); assert.equal(stop(up, "2-architecture").state, "ended here"); assert.deepEqual([stop(up, "3-spec").state, stop(up, "3-spec").why], ["does not apply", "the feature ended before it"]); assert.equal(up.over, true);
  const no = await told(new Story().gate(0, 30, "gate0", "reject").put(30, "walk.not-admitted", { gate: "gate:retry:gate0:1", round: 1, noteRef: "move:gate:retry:gate0:1#note", noteDigest: "a".repeat(64) })); assert.equal(no.journey, null); assert.equal(no.line.outcome, "not admitted");
});
test("a person moves the whole feature while a gate waits: that round ends there, and the time after belongs to the gate that is reached", async () => {
  const s = begun().gate(30, 40, "1-concept"); const id = s.open(50, "2-architecture"); s.put(80, "gate.withdrawn", { target: "1-concept", noteRef: "walk:retry/moves/k#note", noteDigest: "a".repeat(64) }, { subject: id, actor: ME }).put(80, "walk.returned", { from: "2-architecture", kind: "reject", target: "1-concept", scope: "feature", recross: ["1-concept", "2-architecture"], noteRef: "walk:retry/moves/k#note", noteDigest: "a".repeat(64) }).step(80, 95, "author:1-concept:2");
  s.open(95, "1-concept"); const j = sound((await told(s)).journey); assert.deepEqual(m(stop(j, "2-architecture").times), [0, 30, 10]); assert.equal(stop(j, "1-concept").state, "waits"); assert.equal(stop(j, "1-concept").times!.worked / min, 15); assert.deepEqual(j.back.map((b) => [b.from, b.to, b.again]), [["Architecture", "Concept", ["Concept"]]]);
});
