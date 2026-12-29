// r63 T044 (FR-040 to FR-042, SC-006): in every state it is said in words whose turn it is, and something moves only while a step runs.
import { test } from "node:test";
import assert from "node:assert/strict";
import { v2 } from "#contracts/flow/v2.ts";
import type { GateLine, StepLine } from "#server/records.ts";
import { railOf } from "../src/gate-words.ts";
import { beatOf, trackOf, type TrackOf } from "../src/track-view.ts";
import { lasted, nowText } from "../src/now-commands.ts";
import { states } from "./support/track-states.ts";

test("every state has a word of its own, says what happens, and moves only while KILN works", () => {
  const all = states(1_000), says = Object.fromEntries(Object.entries(all).map(([k, t]) => [k, [t.is, t.word, t.moves]]));
  assert.deepEqual(says, { works: ["works", "KILN works", true], judge: ["judge", "A judge reads", true], waits: ["waits", "Waits for you", false], back: ["back", "Sent back by you", true], builds: ["builds", "KILN builds", true], stopped: ["stopped", "Stopped", false], limit: ["limit", "Waits for you", false], command: ["waits", "Waits for you", false], merge: ["waits", "Waits for you", false], host: ["host", "On the code host", false], idle: ["idle", "Nothing runs", false] });
  for (const [k, t] of Object.entries(all)) { assert.ok(t.line.length > 5 && /[.!?]$/.test(t.line), k); assert.equal(t.gates.length, 12); assert.equal(t.gates.filter((g) => g.state === "now").length, 1); assert.ok(t.at!.n > 0); assert.doesNotMatch(`${t.line} ${t.more ?? ""}`, /%|undefined|null|minutes left/, k); }
  assert.equal(all.works!.line, "Specification is being written."); assert.equal(all.waits!.line, "What exactly counts as done?"); assert.equal(all.builds!.more, "4 of 11 tasks are finished and committed."); assert.deepEqual(all.builds!.at, { name: "Code review", n: 8, of: 12 }); assert.match(all.limit!.line, /could go over \$5\.00/);
});
test("what stops it comes before what runs: a stop, then the limit, then a command, then a gate", () => {
  const o: TrackOf = { flow: v2, rail: railOf(v2, [], "3-spec"), at: "3-spec", gates: [], now: "x", step: { what: "writes: Specification", since: 1, judge: false }, gate: { gateKey: "3-spec", opened: 1 }, command: true, limit: { spentUsd: 1, limitUsd: 1, stopped: { needsUsd: 1 } }, stop: { kind: "tests", what: "Ask the bank", at: 1 } };
  assert.equal(trackOf(o).is, "stopped"); assert.equal(trackOf({ ...o, stop: null }).is, "limit"); assert.match(trackOf({ ...o, stop: null, limit: null }).line, /^A command waits/); assert.equal(trackOf({ ...o, stop: null, limit: null, command: false }).line, "What exactly counts as done?"); assert.equal(trackOf({ ...o, stop: null, limit: null, command: false, gate: undefined }).is, "works");
});
test("the steps for a gate stand in their order, with what comes before a person is asked, and without a guess how long", () => {
  const step = (what: string, state: StepLine["state"], began: number, ended: number | null): StepLine => ({ what, state, began, ended }) as StepLine, gate = { gateKey: "1-concept", state: "decided", ended: 50 } as GateLine;
  assert.deepEqual(beatOf(v2, "2-architecture", [gate], [step("writes: Concept", "done", 10, 40), step("writes: Architecture", "runs", 60, null)]).map((b) => [b.state, b.text]), [["on", "writes: Architecture"], ["next", "a judge reads it"], ["next", "the gate opens"]]);
  assert.deepEqual(beatOf(v2, "2-architecture", [gate], [step("writes: Architecture", "done", 60, 90), step("judges: Architecture", "runs", 91, null)]).map((b) => [b.state, b.ms]), [["done", 30], ["on", null], ["next", null]]); assert.deepEqual(beatOf(v2, "2-architecture", [gate], []), []);
});
test("kiln now says the same in words, and a factory that does not run says how it is started", () => {
  const now = 1_000_000, all = states(now), t = (k: string): string[] => nowText("Retry a payment", all[k]!, now);
  assert.deepEqual(t("works"), ["Retry a payment", "✓ Roadmap gate  ✓ Concept  ✓ Architecture  ✓ Experience design  ● Specification  ○ 7 more", "KILN works: Specification is being written. For 2 min 10.", "Nothing needs you."]);
  assert.deepEqual(t("waits").slice(1), ["✓ Roadmap gate  ✓ Concept  ✓ Architecture  ✓ Experience design  ! Specification  ○ 7 more", "Waits for you: What exactly counts as done? For 10 min 00."]); assert.equal(t("merge")[1]!.endsWith("! Merge"), true); assert.equal(lasted(3 * 3_600_000 + 5 * 60_000), "3 h 05");
  assert.ok(nowText("x", all.stopped!, now, "your key has reached its limit").includes("Why: your key has reached its limit.")); assert.ok(!nowText("x", all.works!, now, "an old fault").some((l) => l.startsWith("Why")), "only what stands still says why");
});
