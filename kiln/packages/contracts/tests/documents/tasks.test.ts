// r63 T031 (FR-030, R7): what KILN reads out of an approved list of tasks, and what it does not take from it.
import { test } from "node:test";
import assert from "node:assert/strict";
import { checkDocument } from "#contracts/documents/check.ts";
import { buildTasks, mayWait, orderFaults, pathIn, ticked, wordsOf } from "#contracts/documents/tasks.ts";

const TEXT = `# Tasks: Retry

## Phase 1

- [ ] T001 [test] [US1] A test that a failed payment is tried again, in \`tests/retry.test.ts\` (FR-001)
- [ ] T002 [US1] Try again after a wait. Use \`src/pay/clock.ts\` as it is. (FR-001, FR-002)
  Files: src/pay/retry.ts, \`src/pay/\`
- [ ] T003 [P] **Say so** on the page: src/page.ts and/or package.json (FR-003 to FR-004)
`;
test("tasks stand in their order, each with its files, its requirements and one line for a commit", () => {
  const t = buildTasks(TEXT); assert.deepEqual(t.map((x) => [x.id, x.title, x.test]), [["T001", "A test that a failed payment is tried again, in tests/retry.test.ts", true], ["T002", "Try again after a wait", false], ["T003", "Say so on the page: src/page.ts and/or package.json", false]]);
  assert.deepEqual(t.map((x) => x.files), [["tests/retry.test.ts"], ["src/pay/retry.ts", "src/pay/**"], ["src/page.ts", "package.json"]]); assert.deepEqual(t[1]!.requirements, ["FR-001", "FR-002"]);
});
test("a task whose lines are wrapped has a whole title, and a range names every requirement in it (r63 T048)", () => {
  const t = buildTasks("- [ ] T001 Correct the sentence about `pay` in `README.md` (FR-001, FR-002; no requirement\n  obliges this line, it is only accurate).\n  Write only that.\n- [ ] T002 Write the bounded loop in `src/pay.mjs`, making the four failing\n  tests pass (FR-001–FR-004, FR-009 to FR-011).\n- [ ] T003 Say so in src/page.ts\n  Files: src/more.ts\n");
  assert.deepEqual(t.map((x) => x.title), ["Correct the sentence about pay in README.md", "Write the bounded loop in src/pay.mjs, making the four failing tests pass", "Say so in src/page.ts"]);
  assert.deepEqual(t[1]!.requirements, ["FR-001", "FR-002", "FR-003", "FR-004", "FR-009", "FR-010", "FR-011"]); assert.equal(buildTasks("- [ ] T001 In a.ts (FR-1 to FR-99999)")[0]!.requirements.length, 201);
});
test("a path that leads out of the project, into the Git data or everywhere is none", () => {
  for (const bad of ["../x.ts", "`/etc/passwd`", "~/x.ts", ".git/hooks/pre-commit", "`a/.git/config`", "a/../../b.ts", "**", "`**/*.ts`", "https://x.org/a.js", "and/or", "`retry`", "e.g.", "node_modules/a/b.js", "x".repeat(400), "3.5"]) assert.equal(pathIn(bad), null, bad);
  for (const [say, is] of [["`src/a.ts`.", "src/a.ts"], ["(src/a.ts),", "src/a.ts"], ["./src/a.ts:12", "src/a.ts"], ["`Makefile`", "Makefile"], [".env.example", ".env.example"], ["app/[id]/page.tsx", "app/[id]/page.tsx"], ["src/pay/", "src/pay/**"], ["`bin/start`", "bin/start"]] as const) assert.equal(pathIn(say), is, say);
});
test("a failing test waits for the next task that is none, and at most three wait", () => {
  const t = buildTasks(["a.test.ts", "b.test.ts", "c.test.ts", "d.test.ts", "src/a.ts", "e.test.ts"].map((f, i) => `- [ ] T00${i + 1} Do it in ${f}`).join("\n")); assert.deepEqual([0, 1, 2, 3, 4, 5].map((i) => mayWait(t, i, Math.min(i, 5))), [true, true, true, false, false, false]); assert.deepEqual(orderFaults(t), [], "without the mark nothing says that they fail");
  const marked = buildTasks([1, 2, 3, 4].map((n) => `- [ ] T00${n} [test] In t${n}.test.ts`).concat("- [ ] T005 In src/a.ts", "- [ ] T006 [test] In z.test.ts").join("\n")); assert.deepEqual(orderFaults(marked).map((f) => f.id), ["T004", "T006"]);
  assert.ok(checkDocument({ file: "tasks.md", text: "# Tasks\n\n- [ ] T001 [test] Fails, in a.test.ts\n" }).faults.some((f) => /makes its test pass/.test(f.says))); assert.ok(checkDocument({ file: "tasks.md", text: "# Tasks\n\n- [ ] T001 Change `retryPayment` as said\n" }).faults.some((f) => /names no file/.test(f.says)));
});
test("a hostile list is read in little time", () => { for (const s of ["a/".repeat(150_000), "(".repeat(300_000), "FR-1 ".repeat(60_000), "`".repeat(300_000), "[P] ".repeat(75_000), "a".repeat(300_000), "( FR-1".repeat(50_000)]) { const t = performance.now(); buildTasks(`- [ ] T001 ${s}`); assert.ok(performance.now() - t < 1000, `${s.slice(0, 8)}: ${performance.now() - t}`); } });
test("only what stands under Files: may be changed, also when the lines are set in bold or as a list; without that line it is all that the task names", () => {
  const t = buildTasks("- [ ] T001 Try again\n  Leave `src/bank.ts` as it is.\n  **Files:** `src/pay.ts`,\n  `src/wait.ts`\n  **Serves:** FR-001\n  Done when: `tests/pay.test.ts` passes.\n- [ ] T002 Say so\n  - Files:\n    - `README.md`\n\n  Do not touch `src/pay.ts`.\n- [ ] T003 As before, in src/a.ts and src/b.ts\n- [ ] T004 Nothing\n  Files: none, see `x`\n  Read src/c.ts\n- [ ] T005 More\n  Files: `src/a.ts` (new; leave `src/b.ts` alone), src/c.ts and `src/d/`\n  Do not touch `src/e.ts`.\n");
  assert.deepEqual(t.map((x) => x.files), [["src/pay.ts", "src/wait.ts"], ["README.md"], ["src/a.ts", "src/b.ts"], [], ["src/a.ts", "src/c.ts", "src/d/**"]]); assert.deepEqual(t.map((x) => x.title).slice(0, 2), ["Try again Leave src/bank.ts as it is", "Say so"]); assert.deepEqual(t[0]!.requirements, ["FR-001"]);
});
test("a tick goes into the box of the tasks that are finished, and nothing else changes", () => {
  const was = "# T\r\n\r\n- [ ] T001 A [ ] b\r\n- [x] T002 C\n```\n- [ ] T001 in code\n```\n* [ ] **T003** D"; assert.equal(ticked(was, ["T001", "T002", "T003"]), "# T\r\n\r\n- [x] T001 A [ ] b\r\n- [x] T002 C\n```\n- [ ] T001 in code\n```\n* [x] **T003** D"); assert.equal(ticked(was, ["T009"]), was); assert.equal(ticked("", ["T001"]), "");
});
test("a task that is too long to read goes back; its files and numbers do not count, and without a limit nothing is said", () => {
  const list = (n: number, title = "Try again"): string => `# Tasks\n\n- [ ] T001 ${title}\n  Files: ${"src/a.ts ".repeat(50)}\n  Serves: ${"FR-001 ".repeat(50)}\n  Done when: ${"word ".repeat(n)}\n`, look = (text: string, most?: number): string[] => checkDocument({ file: "tasks.md", text, ...(most ? { mostTaskWords: most } : {}) }).faults.map((f) => f.says);
  assert.equal(wordsOf(buildTasks(list(116))[0]!), 120); assert.deepEqual(look(list(116), 120), []); assert.match(look(list(117), 120).join(), /T001 has 121 words/); assert.deepEqual(look(list(400)), []); assert.match(look(list(1, `Try ${"again ".repeat(15)}`), 120).join(), /first line of T001 is longer than 80/);
});
