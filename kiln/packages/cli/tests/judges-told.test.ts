// After the paid walk of r63: a judge of the code sees what became of the tests that were there before, and hears what the person has settled at another gate. Git and the commands are real, and only the models are played.
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, realpathSync, rmSync, unlinkSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { means } from "#bench/spike/contained.ts";
import { stepsAt } from "#contracts/flow/work.ts";
import { v2 } from "#contracts/flow/v2.ts";
import { moveHere } from "../../durable/tests/walk/support.ts";
import { oldTestsOf } from "../src/feature-start.ts";
import { git, put, type Shop, type Turn } from "./support/real-build.ts";
import { toMerge, type Built } from "./support/merge-shop.ts";

const skip = means() === null ? "commands cannot be shut in on this machine" : false, OLD = 'import { test } from "node:test";\ntest("two", () => {});\n';
async function at(to: string, turn: (t: Turn) => object | undefined, run: (b: Built & Shop & { move(m: object): Promise<string> }) => Promise<void>): Promise<void> {
  const dir = realpathSync(mkdtempSync(join(tmpdir(), "k49j-"))), path = process.env.PATH; let b: (Built & Shop) | undefined, k = 0;
  try {
    b = await toMerge(dir, { to, turn, files: { "tests/two.test.mjs": OLD, "tests/three.test.mjs": OLD } }); const { f } = b;
    await run({ ...b, move: async (m) => { const v = await f.walks.next("retry"), was = v.openGate!.gateId, r = await moveHere(f, "retry", v, m as never, `x${++k}`); if (r.outcome.status !== "committed") return JSON.stringify(r.outcome); return (await f.walks.next("retry", was)).openGate?.gateId ?? "none"; } });
  } finally { await b?.f.close(); process.env.PATH = path; rmSync(dir, { recursive: true, force: true, maxRetries: 20, retryDelay: 25 }); }
}
const briefs = (b: Shop, role: string): string[] => b.turns().filter((t) => t.role === role).map((t) => t.brief);

test("the reviewer and the verifier see the old lines of a test that the feature changed, and which one it removed; a new test is not among them", { skip, timeout: 90_000 }, () => at("7-verification", (t) => {
  if (t.role === "plan-writer") put(t.docs, { "tasks.md": "# Tasks: Retry\n\n- [ ] T001 Try a failed payment again\n  Files: `src/retry.mjs`, `tests/`\n  Serves: FR-001\n  Done when: the tests pass.\n" });
  if (t.role === "worker") { put(t.at, { "tests/two.test.mjs": OLD.replace('"two"', '"less"'), "tests/new.test.mjs": OLD }); unlinkSync(join(t.at, "tests/three.test.mjs")); } return undefined;
}, async (b) => {
  for (const role of ["code-reviewer", "verifier"]) { const [text] = briefs(b, role), part = text!.slice(text!.indexOf("# Tests that were there before this feature")); assert.match(part, /tests\/two\.test\.mjs was changed\.[\s\S]*\n-test\("two"[^\n]*\n\+test\("less"/, role); assert.match(part, /tests\/three\.test\.mjs was removed\./); assert.doesNotMatch(part.split("# The requirements")[0]!, /new\.test\.mjs|pay\.test\.mjs/); }
  for (const g of ["2-architecture", "2a-experience", "6-review", "6a-ui-review", "7-verification"] as const) assert.equal(stepsAt(v2, g)!.find((x) => x.place === "judge")!.mostNote, 80, g); for (const role of ["architecture-critic", "code-reviewer", "verifier"]) assert.match(briefs(b, role)[0]!, /Its note has at most 80 words/); for (const role of ["worker", "architecture-critic"]) assert.doesNotMatch(briefs(b, role)[0]!, /Tests that were there before/);
}));
test("what is longer than a judge can read beside its work is cut at the end of a line, and said", { skip, timeout: 90_000 }, () => at("6-review", () => undefined, async (b) => {
  assert.match(briefs(b, "code-reviewer")[0]!, /No file of tests was changed or removed/); const long = (n: string): string => Array.from({ length: 900 }, (_, i) => `// ${n} ${i} 😀 some words\n`).join("");
  put(b.copy, Object.fromEntries(["two", "three", "pay"].map((n) => [`tests/${n}.test.mjs`, long(n)]))); git(b.copy, "commit", "-qam", "long");
  const base = git(b.copy, "merge-base", "HEAD", "main"), all = await oldTestsOf({ place: b.copy, base, documents: "specs/001-retry-a-payment" }); assert.deepEqual(all.map((x) => [x.path, x.cut]), [["tests/pay.test.mjs", true], ["tests/three.test.mjs", true], ["tests/two.test.mjs", true]]);
  for (const x of all) { assert.ok(x.lines!.length <= 12_000 && x.lines!.length > 11_000); assert.match(x.lines!.split("\n").at(-1)!, /^\+.*some words$/); }
}));
test("what the person settled at Code review is told to the verifier too, also after a repair from Verification; a plan that is approved again begins anew", { skip, timeout: 120_000 }, () => at("6-review", () => undefined, async (b) => {
  assert.doesNotMatch(briefs(b, "code-reviewer")[0]!, /What the person said before/);
  assert.match(await b.move({ kind: "revise", note: "Leave the design as it is." }), /6-review:2/); const second = briefs(b, "code-reviewer")[1]!; assert.match(second, /The person sent the work back with this note, and now it is here again[\s\S]*Leave the design as it is\./); assert.doesNotMatch(second, /What the person said before|say in your last message what you did/);
  assert.match(await b.move({ kind: "approve" }), /7-verification/); assert.match(briefs(b, "verifier")[0]!, /# What the person said before[\s\S]*Code review, round 1:\nLeave the design as it is\./);
  assert.match(await b.move({ kind: "reject", target: "@build", note: "Try it with two at once." }), /6-review:3/); const third = briefs(b, "code-reviewer")[2]!; assert.match(third, /What the person said before[\s\S]*Leave the design/); assert.equal(third.split("Try it with two at once.").length, 2, "the last note is told once");
  assert.match(await b.move({ kind: "approve" }), /7-verification:2/); assert.match(briefs(b, "verifier")[1]!, /Code review, round 1:\nLeave the design as it is\.\n\nVerification, round 1:\nTry it with two at once\./);
  assert.match(await b.move({ kind: "reject", target: "4-plan", note: "Another way." }), /4-plan/); await b.walkOn(); assert.doesNotMatch(briefs(b, "verifier").at(-1)!, /Leave the design|two at once/);
}));
