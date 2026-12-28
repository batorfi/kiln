// r67 T004, T005: a deep research in the private store: its states, what can no longer change, its steps, and its purse.
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, mkdtempSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { briefOf } from "#bench/deep/brief.ts";
import type { Part } from "#bench/deep/records.ts";
import { BenchStore } from "#bench/store.ts";

const BRIEF = briefOf({ scope: "Working without a connection", questions: ["Which ways are there?"], audience: "engineers", length: "short" });
function withStore(run: (s: BenchStore) => void | Promise<void>): Promise<void> {
  const dir = mkdtempSync(join(tmpdir(), "k67rec-")), s = new BenchStore(dir);
  return Promise.resolve(run(s)).finally(() => { s.close(); rmSync(dir, { recursive: true, force: true }); });
}
const begun = (s: BenchStore): string => s.deep.add({ factoryId: "alpha", brief: BRIEF, limitUsd: 0.5 }).id;
/** To a plan that waits for a yes. */
function planned(s: BenchStore): { id: string; digest: string } {
  const id = begun(s);
  for (const to of ["asking", "planning"] as const) s.deep.move(id, to);
  const { digest } = s.deep.addPlan(id, "{}"); s.deep.move(id, "plan");
  return { id, digest };
}

test("a research has a number that is never given out twice, and only moves that make sense", () => withStore((s) => {
  const first = begun(s), second = begun(s);
  assert.deepEqual([first, second], ["r-1", "r-2"]);
  assert.throws(() => s.deep.move(first, "researching"), /r-1 is a brief: this cannot be done now/);
  s.deep.drop(second);
  assert.equal(begun(s), "r-3");
  assert.deepEqual(s.deep.all().map((d) => d.id), ["r-3", "r-1"]);
  assert.throws(() => s.deep.must("r-2"), /there is no research r-2/);
}));

test("a stopped research goes back to where it was", () => withStore((s) => {
  const id = begun(s); s.deep.move(id, "asking"); s.deep.move(id, "planning");
  const d = s.deep.move(id, "stopped", { why: "model", says: "the model does not answer" });
  assert.deepEqual([d.was, d.why, d.says], ["planning", "model", "the model does not answer"]);
  const on = s.deep.move(id, d.was!);
  assert.deepEqual([on.state, on.was, on.why, on.says], ["planning", null, null, null]);
}));

test("a changed brief goes back to the start, and open questions about the old words are gone", () => withStore((s) => {
  const id = begun(s); s.deep.move(id, "asking");
  s.deep.ask(id, [{ question: "a?", why: "w", suggestion: "s" }, { question: "b?", why: "w", suggestion: "t" }]);
  assert.equal(s.deep.answer(id, 1, "suggested")!.answer, "s");
  assert.equal(s.deep.answer(id, 1, "person", "other"), null, "decided once");
  assert.throws(() => s.deep.answer(id, 2, "person", "  "), /say something/);
  s.deep.setBrief(id, BRIEF);
  assert.equal(s.deep.must(id).state, "asking", "the same words change nothing");
  s.deep.setBrief(id, { ...BRIEF, scope: "Something else" });
  assert.deepEqual([s.deep.must(id).state, s.deep.briefNumber(id), s.deep.questions(id).map((q) => q.n)], ["brief", 2, [1]]);
}));

test("only the plan that was shown is approved, for the brief as it is, and then neither can change", () => withStore((s) => {
  const { id, digest } = planned(s);
  assert.equal(s.deep.approve(id, "0".repeat(64)), "changed");
  assert.equal(s.deep.approve(id, digest.slice(0, 4)), "changed", "too short to mean one plan");
  const newer = s.deep.addPlan(id, '{"a":1}');
  assert.equal(s.deep.approve(id, digest), "changed");
  assert.equal(s.deep.must(id).state, "plan");
  assert.equal(s.deep.approve(id, newer.digest), "approved");
  assert.equal(s.deep.approve(id, newer.digest), "repeated");
  assert.equal(s.deep.must(id).state, "researching");
  assert.throws(() => s.deep.addPlan(id, "{}"), /approved/);
  assert.throws(() => s.deep.setBrief(id, { ...BRIEF, scope: "x" }), /approved/);
}));

test("a step has one session that runs, and its sessions follow each other", () => withStore((s) => {
  const id = begun(s), a = s.deep.begin(id, "section/1", "m");
  assert.equal(s.deep.begin(id, "section/1", "m").id, a.id);
  s.setState(a.id, "waiting"); s.setState(a.id, "stopped", { stopCode: "timeout" });
  const again = s.deep.begin(id, "section/1", "m"), b = s.deep.begin(id, "section/2", "m");
  assert.notEqual(again.id, a.id);
  assert.deepEqual([again.parentId, b.parentId], [a.id, again.id]);
  assert.deepEqual(s.deep.sessions(id), [a.id, again.id, b.id]);
  assert.equal(s.deep.ofSession(b.id)!.step, "section/2");
  assert.equal(s.deep.keep(id, "section/1", "words", ["x"]), true);
  assert.equal(s.deep.keep(id, "section/1", "words", ["y"]), false, "the first word counts");
  assert.deepEqual(s.deep.note(id, "section/1", "words"), ["x"]);
}));

test("a version is never changed, the same words are no new one, and the one before can be read", () => withStore((s) => {
  const id = begun(s), one: Part[] = [{ id: "summary", text: "a", findings: [], by: "kiln" }];
  assert.equal(s.deep.addVersion(id, one, "kiln").n, 1);
  assert.equal(s.deep.addVersion(id, one, "kiln").n, 1);
  const two = s.deep.addVersion(id, [{ ...one[0]!, text: "b", by: "person" }], "human@mara");
  assert.deepEqual([two.n, two.from, s.deep.version(id, 1)!.parts[0]!.text], [2, 1, "a"]);
  const c = s.deep.addComment(id, { version: 2, part: "summary", words: null, text: "why?" });
  s.deep.answerComment(id, c.n, "because");
  assert.equal(s.deep.takeComment(id, c.n), false, "an answered comment stays");
}));

test("dropping takes everything that was read and said, and leaves what it cost", () => withStore((s) => {
  const id = begun(s), session = s.deep.begin(id, "section/1", "m");
  s.addSource({ sessionId: session.id, type: "web", ref: "web:w-1", text: "SECRET SOURCE" });
  const page = s.addWebPage({ sessionId: session.id, address: "https://a.example/", finalAddress: "https://a.example/", depth: 0, title: "", text: "SECRET SOURCE", links: [] });
  mkdirSync(join(s.dir, "web"), { recursive: true }); writeFileSync(join(s.dir, "web", `${page.id}.txt`), "SECRET SOURCE");
  s.addUsage(session.id, [{ requestedModel: "m", servedModel: "m", provider: "p", locality: "remote", tokens: { input: 1, output: 1 }, costUsd: 0.25, ms: 10 }]);
  s.deep.drop(id);
  assert.equal(s.deep.get(id), undefined);
  assert.equal(s.session(session.id), undefined);
  assert.equal(existsSync(join(s.dir, "web", `${page.id}.txt`)), false);
  assert.equal(s.spentToday().usd, 0.25);
}));

test("the purse: finding out leaves a share for writing, and nothing goes over the limit", () => withStore(async (s) => {
  const id = begun(s), search = s.deep.purse(id, "section/1"), write = s.deep.purse(id, "write/1");
  const a = await search.reserve(0.2); assert.ok(a);
  assert.equal(await search.reserve(0.11), null, "60 percent of $0.50");
  await search.settle(a, 0.05);
  assert.equal(s.deep.spent(id), 0.05);
  assert.ok(await search.reserve(0.25));
  assert.equal(s.deep.pay(id, "section/1", 0.001), null);
  assert.ok(await write.reserve(0.2), "the share that was kept");
  assert.equal(await write.reserve(0.01), null);
  assert.equal(s.deep.spent(id), 0.5, "what nobody settled counts as spent");
  await search.settle(a, 99); assert.equal(s.deep.spent(id), 0.5, "settled once");
  assert.throws(() => s.deep.raise(id, 0.4), /name a higher one/);
  s.deep.raise(id, 1); assert.ok(await write.reserve(0.3));
}));

test("an answer that holds a key, or is too long, is not kept", () => withStore((s) => {
  const { id } = s.deep.add({ factoryId: "alpha", brief: briefOf({ scope: "x" }), limitUsd: 1 }); s.deep.ask(id, [{ question: "q", why: "w", suggestion: "s" }]);
  assert.throws(() => s.deep.answer(id, 1, "person", `use AKIA${"Q".repeat(16)}`), /password or a key/); assert.throws(() => s.deep.answer(id, 1, "person", "x".repeat(2_001)), /2,000/);
  assert.equal(s.deep.questions(id)[0]!.decided, null);
}));
