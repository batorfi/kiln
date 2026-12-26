// r63 T035 (US5, FR-021): each requirement is proven, failed or not proven, with what shows it, and nobody approves over one that is not proven without a reason.
import { test } from "node:test";
import assert from "node:assert/strict";
import { join } from "node:path";
import { withReader } from "#durable/record/tools.ts";
import { look, type Objection, type ObjectionsDocData } from "#durable/walk/objections.ts";
import { judgedBy, requirementsOf, statesOf, type RequirementStateDocData } from "#durable/walk/requirements.ts";
import { moveHere } from "./support.ts";
import { begun, events, next, plan } from "./support-child/building.ts";
import { turnsIn } from "./support-child/feature-owner.ts";

const SPEC = "# Specification: Retry\n\n## Requirements\n\n- **FR-001**: It tries 3 times.\n- **FR-002**: The page says so.\n- **FR-010**: Nobody pays twice.\n\n## Success criteria\n\n- **SC-001**: It is quick.\n";
const run = (text: string, exit = 0): never => ({ kind: "check", text, commit: "c", exit, ms: 1, output: "", cut: false }) as never, P = (...r: never[]) => ({ runs: r }), at = { gate: "7-verification" as const, round: 1, by: "verifier" };
const say = (id: string, state: "proven" | "failed" | "not-proven", more: object = {}) => ({ id, state, shows: "The output says so.", ...more });

test("KILN takes the verifier's word only where something shows it that KILN has run; what is left out is not proven", () => {
  assert.deepEqual(requirementsOf(SPEC).map((r) => r.id), ["FR-001", "FR-002", "FR-010"]);
  const s = statesOf(SPEC, { verdict: "objection", requirements: [say("FR-1", "proven", { command: "npm test" }), say("FR-010", "proven", { command: "npm run magic" })], findings: [] }, P(run("npm test"), run("lint")));
  assert.deepEqual(s.map((x) => [x.id, x.state, x.byKiln ?? false, x.command]), [["FR-001", "proven", false, "npm test"], ["FR-002", "not-proven", true, undefined], ["FR-010", "not-proven", true, undefined]]); assert.match(s[2]!.shows, /did not run: npm run magic/); assert.equal(s[0]!.asks, "It tries 3 times.");
  assert.match(statesOf(SPEC, { requirements: [say("FR-001", "proven")] }, P())[0]!.shows, /ran no command/); assert.equal(statesOf(SPEC, { requirements: [say("FR-001", "proven")] }, P(run("npm test")))[0]!.command, "npm test", "with one command it is clear which");
  const o = statesOf(SPEC, { requirements: [say("FR-001", "proven")], findings: [{ text: "FR-001: no test would fail.", basis: ["specification"] }] }, P(run("npm test")))[0]!; assert.deepEqual([o.state, o.byKiln], ["not-proven", true]);
});
const FOUND: { text: string; basis: ("specification" | "constitution")[]; places?: { file: string; from: number; to: number }[] }[] = [{ text: "FR-010 fails after a restart.", basis: ["specification"], places: [{ file: "a.ts", from: 3, to: 3 }] }, { text: "The log has a card number.", basis: ["constitution"] }];
test("one objection for each requirement that is not proven; it is settled when it is proven, and a yes to 'not proven' does not cover that it fails", () => {
  const states = (two: "proven" | "failed" | "not-proven", ten: "proven" | "failed" | "not-proven" = "proven", findings: typeof FOUND = []) => statesOf(SPEC, { findings, requirements: [say("FR-001", "proven"), say("FR-002", two), say("FR-010", ten)] }, P(run("npm test"))), go = (before: Objection[], s: ReturnType<typeof states>, r: object = {}): Objection[] => look(before, at, judgedBy(s, before, at.gate, { verdict: "objection", ...r })).list, brief = (l: Objection[]) => l.map((o) => [o.n, o.requirement, o.state]);
  const one = go([], states("not-proven", "failed", FOUND), { findings: FOUND }); assert.deepEqual(brief(one), [[1, undefined, "open"], [2, "FR-002", "open"], [3, "FR-010", "open"]]); assert.equal(one[1]!.text, "FR-002 is not proven: The output says so."); assert.deepEqual(one[2]!.places, [{ file: "a.ts", from: 3, to: 3 }]);
  const two = go(one, states("not-proven"), { earlier: [{ n: 1, state: "settled" }] }); assert.deepEqual(brief(two), [[1, undefined, "settled"], [2, "FR-002", "open"], [3, "FR-010", "settled"]], "the same one is not raised twice");
  assert.deepEqual(brief(go(two, states("proven"), { verdict: "approve" })).map((x) => x[2]), ["settled", "settled", "settled"]); assert.equal(brief(go(two, states("not-proven"), { verdict: "approve" }))[1]![2], "open", "its approval does not settle what it calls not proven");
  const yes = two.map((o): Objection => (o.n === 2 ? { ...o, state: "accepted", accepted: { by: "human@anna", reason: "The bank has no test account.", gateId: "g" as never, at: 1 } } : o)); assert.equal(go(yes, states("not-proven"), { verdict: "approve" }).length, 3); assert.deepEqual(brief(go(yes, states("failed"))).at(-1), [4, "FR-002", "open"]);
  const silent = look([], at, judgedBy(statesOf(SPEC, { verdict: "approve" }, P(run("npm test"))), [], at.gate, { verdict: "approve" })).list; assert.equal(silent.length, 1); assert.equal(look(silent, at, judgedBy(states("proven"), silent, at.gate, { verdict: "approve" })).list[0]!.state, "settled"); assert.match(silent[0]!.text, /nothing about 3 requirements.*FR-001, FR-002, FR-010/);
});
test("the verifier is told which requirements it judges and how; what it says is kept at the commit; approving needs a reason, which the next gate shows", () => begun(async (f, dir) => {
  let v = await next(f); ({ next: v } = await moveHere(f, "retry", v, { kind: "approve" }, "a")); assert.equal(v.openGate?.gateKey, "7-verification"); const brief = turnsIn(dir).filter((t) => t.role === "verifier")[0]!.brief; assert.match(brief, /# The requirements to judge[\s\S]*each of these 2: FR-001, FR-002\.[\s\S]*`npm test`/);
  assert.doesNotMatch(turnsIn(dir).find((t) => t.role === "code-reviewer")!.brief, /The requirements to judge/); const commit = (await plan(dir))!.items!.at(-1)!.commit!, d = (await withReader(join(dir, "s"), (r) => r.snapshot<RequirementStateDocData>("kiln.requirement-state", `retry:${commit}`)))!; assert.deepEqual([d.commit, d.list!.map((x) => [x.id, x.state])], [commit, [["FR-001", "proven"], ["FR-002", "not-proven"]]]);
  assert.deepEqual((await events(f, "requirements.judged")).map((e) => e.data), [{ feature: "retry", gate: "7-verification", round: 1, commit, proven: 1, failed: 0, notProven: 1 }]);
  assert.match(JSON.stringify((await moveHere(f, "retry", v, { kind: "approve" }, "b")).outcome), /objections-open: one objection is open \(O1\)/);
  ({ next: v } = await moveHere(f, "retry", v, { kind: "approve", accepts: [{ n: 1, reason: "I try it with the bank's test account." }] } as never, "c")); assert.equal(v.openGate?.gateKey, "8-docs");
  const list = (await withReader(join(dir, "s"), (r) => r.snapshot<ObjectionsDocData>("kiln.objections", "retry")))!.list!; assert.deepEqual(list.map((o) => [o.requirement, o.state]), [["FR-002", "accepted"]]); assert.match(turnsIn(dir).find((t) => t.role === "techwriter")!.brief, /Decided by the person[\s\S]*FR-002 is not proven[\s\S]*test account/);
  ({ next: v } = await moveHere(f, "retry", v, { kind: "approve" }, "d")); assert.equal(v.openGate?.gateKey, "9-pr"); for (const role of ["techwriter", "pr-writer"]) { const b = turnsIn(dir).find((t) => t.role === role)!.brief; assert.match(b, new RegExp(`# How it was checked[\\s\\S]*At the commit ${commit.slice(0, 12)}[\\s\\S]*\`npm test\` passed\\.[\\s\\S]*1 proven, 0 failed, 1 not proven\\.\\n- FR-001 proven: The output says so\\.\\n- FR-002 not proven:[\\s\\S]*None of them was changed after that commit`)); }
  assert.ok(turnsIn(dir).filter((t) => !/^(techwriter|pr-writer)$/.test(t.role)).every((t) => !/# How it was checked\n/.test(t.brief)));
}, { turn: (role) => (role === "verifier" ? { verdict: "approve", requirements: [say("FR-001", "proven"), say("FR-002", "not-proven")] } : undefined) }));
