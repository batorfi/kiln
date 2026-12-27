// r63 T034 (US5, research R7, R15): what a judge of the code gets, and what becomes of its findings: the output at exactly the commit that it judges, the findings that a person shares for the worker, the others decided, and the worker's answers for the second look.
import { test } from "node:test";
import assert from "node:assert/strict";
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { withReader } from "#durable/record/tools.ts";
import type { ObjectionsDocData } from "#durable/walk/objections.ts";
import type { ProofDocData } from "#durable/walk/proof.ts";
import { moveHere } from "./support.ts";
import { begun, built, events, linesIn, next, plan, workers } from "./support-child/building.ts";
import { turnsIn } from "./support-child/feature-owner.ts";

const briefs = (dir: string, role: string): string[] => turnsIn(dir).filter((t) => t.role === role).map((t) => t.brief), objections = async (dir: string) => ((await withReader(join(dir, "s"), (r) => r.snapshot<ObjectionsDocData>("kiln.objections", "retry")))?.list ?? []).filter((o) => o.gate === "6-review" || o.gate === "7-verification");
const FOUND = [{ text: "A late answer of the bank is ignored.", basis: ["specification"], places: [{ file: "src/retry.ts", from: 61, to: 61 }] }, { text: "The word attempt stands for two things.", basis: ["other"] }];

test("a judge of the code gets the output at the commit that it judges; the next gate reads the same proof as long as nothing is committed", () => begun(async (f, dir) => {
  let v = await next(f); const head = (await plan(dir))!.items!.at(-1)!.commit!, brief = briefs(dir, "code-reviewer")[0]!; assert.equal(linesIn(join(dir, "ran.txt")).length, 5, "one at the safe point, one after each task, one for the judge");
  assert.match(brief, new RegExp(`# What KILN ran at this commit[\\s\\S]*at the commit ${head}[\\s\\S]*\`npm test\` passed\\.[\\s\\S]*all passed`)); assert.match(brief, /# Approved documents[\s\S]*concept\.md/); assert.doesNotMatch(briefs(dir, "plan-writer")[0]!, /What KILN ran/);
  const told = (await events(f, "step.told")).at(-1)!.data as { role: string; given: { name: string }[] }; assert.equal(told.role, "code-reviewer"); assert.ok(told.given.some((g) => g.name === "output"));
  ({ next: v } = await moveHere(f, "retry", v, { kind: "approve" }, "a")); assert.equal(v.openGate?.gateKey, "7-verification"); assert.equal(linesIn(join(dir, "ran.txt")).length, 5); assert.match(briefs(dir, "verifier")[0]!, new RegExp(`at the commit ${head}`));
  const p = (await withReader(join(dir, "s"), (r) => r.snapshot<ProofDocData>("kiln.proof", `retry:${head}`)))!; assert.deepEqual([p.state, p.runs!.length, p.loose], ["done", 1, undefined]);
}));
test("a command that failed before anything was built is named as such, and what a run leaves behind is taken away", () => begun(async (f, dir) => {
  await next(f); assert.match(briefs(dir, "code-reviewer")[0]!, /`lint` failed, with exit code 1\. It failed before anything of this feature was built, too\.[\s\S]*2 warnings/); assert.deepEqual(linesIn(join(dir, "put-back.txt")), ["coverage/index.html"]);
}, { says: (t, _n, dir) => { if (t === "lint") { if (linesIn(join(dir, "ran.txt")).length > 9) writeFileSync(join(dir, "changed.txt"), "coverage/index.html\n"); return { exit: 1, output: "2 warnings" }; } return {}; } }, ["npm test", "lint"]));
test("a finding that the person does not share is decided and nobody repairs it; the others go to the worker, whose answers the reviewer gets", () => begun(async (f, dir) => {
  let v = await next(f); assert.deepEqual((await objections(dir)).map((o) => [o.n, o.state]), [[1, "open"], [2, "open"]]); assert.match(JSON.stringify((await moveHere(f, "retry", v, { kind: "revise", note: "x", accepts: [{ n: 7, reason: "no" }] } as never, "bad")).outcome), /O7 is not open/);
  ({ next: v } = await moveHere(f, "retry", v, { kind: "revise", note: "Write a test for it too.", accepts: [{ n: 2, reason: "Both words are in our glossary." }] } as never, "r")); assert.equal(v.openGate?.gateId, "gate:retry:6-review:2");
  const repair = workers(dir).at(-1)!; assert.match(repair, /# Objections of the judge[\s\S]*add the test that would have found it[\s\S]*O1\. A late answer of the bank is ignored\.\nAt: src\/retry\.ts:61/); assert.match(repair, /# Decided by the person[\s\S]*attempt stands for two things\.\nThe person: Both words are in our glossary\./); assert.match(repair, /Write a test for it too\./); assert.doesNotMatch(repair, /# What the judge found/);
  const again = briefs(dir, "code-reviewer")[1]!; assert.match(again, /# Your earlier objections[\s\S]*in the code as it is now[\s\S]*The author: changed — it is asked once more/); assert.match(again, new RegExp(`at the commit ${built(dir).at(-1)!.steps[0] === "task:retry:1:R1" ? (await plan(dir))!.items!.at(-1)!.commit : "?"}`));
  assert.deepEqual((await objections(dir)).map((o) => [o.n, o.state]), [[1, "settled"], [2, "accepted"]]); assert.equal((await events(f, "objection.accepted")).length, 1);
}, { does: (id) => (id === "R" ? ["src/retry.ts"] : undefined), turn: (role, n) => (role === "code-reviewer" ? (n === 1 ? { verdict: "objection", note: "One is serious.", findings: FOUND } : { verdict: "approve", earlier: [{ n: 1, state: "settled" }] }) : role === "worker" && n === 4 ? { results: ["Done.\nO1: changed — it is asked once more"] } : undefined) }));
test("the verifier's objection is repaired by itself, twice at most; its findings go to the worker, and the output it reads is that of the new commit", () => begun(async (f, dir) => {
  let v = await next(f); ({ next: v } = await moveHere(f, "retry", v, { kind: "approve" }, "a")); assert.equal(v.openGate?.gateKey, "7-verification"); assert.equal(briefs(dir, "verifier").length, 3); assert.equal(workers(dir).length, 5);
  assert.match(workers(dir)[3]!, /what was found at Verification[\s\S]*O1\. FR-002 is not proven/); const items = (await plan(dir))!.items!; assert.deepEqual(items.slice(3).map((i) => [i.id, i.state]), [["R1", "committed"], ["R2", "committed"]]);
  for (const [i, b] of briefs(dir, "verifier").entries()) assert.match(b, new RegExp(`at the commit ${items[2 + i]!.commit}`)); assert.deepEqual((await objections(dir)).map((o) => [o.requirement, o.state]), [["FR-002", "open"], ["unsaid", "open"]]); assert.doesNotMatch(workers(dir)[3]!, /said nothing/);
}, { does: (id) => (id === "R" ? ["src/page.ts"] : undefined), turn: (role) => (role === "verifier" ? { verdict: "objection", findings: [{ text: "FR-002 is not proven: no test opens the page.", basis: ["specification"] }] } : undefined) }));
test("when the commands cannot be run for the judge, the feature stands still and goes on once they can", () => { let broken = false; return begun(async (f, dir) => {
  const v = await next(f); assert.equal(v.stop!.kind, "step"); assert.match(v.stop!.why!, /could not be run at the commit [0-9a-f]+: no room on the disk/); assert.deepEqual(v.stop!.ways, ["again", "end"]); assert.equal(briefs(dir, "code-reviewer").length, 0);
  broken = false; await f.goOn("retry", "g", "human@anna", v.stop!.n!, { kind: "again" }); assert.equal((await f.walks.next("retry", `stop:${v.stop!.n}`)).openGate?.gateKey, "6-review"); assert.equal(briefs(dir, "code-reviewer").length, 1);
}, { says: (_t, n) => { if (n === 5) broken = true; if (broken) throw new Error("no room on the disk"); return {}; } }); });
