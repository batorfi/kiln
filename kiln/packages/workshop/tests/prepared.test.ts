// r68 T008 (FR-010, FR-015): a prepared step is kept once, taken once, and ends by itself.
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { PreparedSteps, STEP_MS, type NewStep } from "../src/prepared.ts";

const STEP: NewStep = { client: "Claude Code", command: "gate approve", argv: ["gate", "approve", "--in", "billing"], cwd: "/w", about: { key: "factory:billing", place: "/f/billing", name: "billing" }, feature: "refunds", gate: "gate:refunds:4-spec:1", says: "approves the gate", costs: null, sends: null, deletes: null, texts: [{ at: "Q1", text: "no" }], files: {}, piped: null, print: "a1" };
const on = (run: (s: PreparedSteps, dir: string) => void): void => { const dir = mkdtempSync(join(tmpdir(), "k68p-")), s = new PreparedSteps(dir); try { run(s, dir); } finally { s.close(); rmSync(dir, { recursive: true, force: true }); } };

test("the same command for the same state is one step; another state, another text or another folder is another one", () => on((s) => {
  const a = s.keep(STEP, 1000); assert.equal(a.fresh, true); assert.deepEqual({ ...a.step, number: 0 }, { ...STEP, number: 0, state: "waits", at: 1000, endsAt: 1000 + STEP_MS, endedAt: null, endedBy: null, answer: null });
  assert.deepEqual(s.keep(STEP, 2000), { step: a.step, fresh: false });
  for (const more of [{ print: "a2" }, { cwd: "/v" }, { argv: [...STEP.argv, "--yes"] }, { files: { "words.md": "x" } }, { piped: "x" }]) assert.equal(s.keep({ ...STEP, ...more }, 2000).fresh, true, JSON.stringify(more));
  assert.equal(s.list().length, 6);
}));
test("two that confirm at the same moment: one of them carries it out. What was taken and never ended is not taken again", () => on((s, dir) => {
  const { number } = s.keep(STEP, 1000).step, two = new PreparedSteps(dir);
  try { assert.deepEqual([s.take(number, "human@anna", 2000), two.take(number, "human@anna", 2000)], [true, false]); assert.equal(two.one(number)!.state, "taken"); assert.equal(two.drop(number, "thrown-away", "human@anna", 3000), false); } finally { two.close(); }
  assert.equal(s.keep(STEP, 3000).fresh, true, "it is another one now"); assert.equal(s.finish(number, "done", "x".repeat(5000), 4000), true); assert.equal(s.finish(number, "refused", "", 5000), false);
  const done = s.one(number)!; assert.deepEqual([done.state, done.endedBy, done.endedAt, done.answer!.length], ["done", "human@anna", 4000, 4000]);
}));
test("after seven days it ends, is told once, and cannot be confirmed", () => on((s) => {
  const { number } = s.keep(STEP, 1000).step, late = 1000 + STEP_MS; assert.deepEqual(s.tooOld(late - 1), []); assert.equal(s.take(number, "human@anna", late), false);
  assert.deepEqual(s.tooOld(late).map((x) => x.number), [number]); assert.deepEqual(s.tooOld(late), []); assert.equal(s.one(number)!.state, "too-old"); assert.deepEqual(s.list(), []); assert.equal(s.list(true).length, 1); assert.equal(s.one(99), null);
}));
