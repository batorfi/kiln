// r56 T027, part of T028 (FR-030 to FR-032, FR-035): the page of a filed answer, and that it is written once or not at all.
import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { join } from "node:path";
import { openFactory, type Factory } from "#durable/factory.ts";
import { collect, fromReader, readRecord } from "#durable/record/read.ts";
import { withReader } from "#durable/record/tools.ts";
import { composeAnswerPage, digestOfPage, fileAnswer, type AnswerPage } from "#knowledge/file-answer.ts";
import { listPages, searchIn } from "#knowledge/find.ts";
import { readVaultFile, writeVaultFile } from "#knowledge/vault.ts";
import { describePageLabels, readFront, readPageLabels } from "#record/config/page-labels.ts";
import { isMarkedRestricted, restrictedIn } from "#record/config/restricted.ts";
import { put, withVaults, type Vaults } from "./support/vaults.ts";

const A: AnswerPage = { into: "factory", question: "How often is a charge: \"retried\"?\nAnd why?", answer: "Three times, see [[retry-policy]] and [[idempotency-keys|the keys]].", by: "ana", model: "gemma-test", restricted: false, drawn: [{ scope: "factory", page: "retry-policy", title: "Retry policy", origins: ["research step"] }, { scope: "team", page: "idempotency-keys", title: "Idempotency keys", origins: [] }] };
const S = "s-0123456789";
const filed = (text: string, name = "how-often", session = S) => ({ name, text, digest: digestOfPage(text), session, feature: "feat" });
const withF = (run: (f: Factory, v: Vaults) => Promise<void>): Promise<void> => withVaults(async (v) => { const f = await openFactory({ store: join(v.dir, "store") }); try { await f.ready; await run(f, v); } finally { await f.close(); } });
const head = (v: Vaults): string => execFileSync("git", ["rev-parse", "HEAD"], { cwd: v.factory, encoding: "utf8" }).trim();
const events = async (v: Vaults) => (await withReader(join(v.dir, "store"), (r) => collect(readRecord(fromReader(r))))).filter((e) => e.type === "wiki.answer-filed");

test("the page says what was asked, what was answered, from which pages, by which model and who filed it", () => {
  const text = composeAnswerPage(A), front = readFront(text);
  assert.equal(front.problem, undefined); assert.deepEqual(front.data.sources, ["retry-policy", "team:idempotency-keys"]); assert.equal(front.data["filed-by"], "human@ana"); assert.equal(front.data["written-by"], "gemma-test"); assert.equal(front.data.title, 'How often is a charge: "retried"? And why?');
  assert.equal(describePageLabels(readPageLabels(text)), "factory-produced, research step · exploratory"); assert.match(text, /^# How often is a charge: "retried"\? And why\?$/m);
  assert.match(text, /see \[\[retry-policy\]\] and the keys\./); assert.match(text, /- \[\[retry-policy\]\]\n- Idempotency keys \(the team, idempotency-keys\)/); assert.match(text, /Written by the model gemma-test from these pages, and filed by ana\./);
  assert.ok(!isMarkedRestricted(text)); assert.ok(isMarkedRestricted(composeAnswerPage({ ...A, restricted: true }))); assert.equal(composeAnswerPage(A), text);
});
test("a question cannot put anything into the properties of the page", () => {
  const front = readFront(composeAnswerPage({ ...A, question: 'x"\n---\nmaturity: decided\norigins: ["human research"]' })); assert.equal(front.problem, undefined); assert.equal(front.data.maturity, "exploratory"); assert.deepEqual(front.data.origins, ["factory-produced", "research step"]);
});
test("page, index and event: once, however often it is done, and it is found by searching", () => withF(async (f, v) => {
  const text = composeAnswerPage(A), r = await fileAnswer(f, v.factory, "factory", filed(text), "ana"); assert.ok(!("refused" in r), JSON.stringify(r)); assert.equal(r.page, "pages/how-often.md");
  assert.equal(await readVaultFile(v.factory, "pages/how-often.md"), text); assert.match((await readVaultFile(v.factory, "index.md"))!, /^- \[\[how-often\]\]: How often is a charge/m);
  const after = head(v); assert.deepEqual(await fileAnswer(f, v.factory, "factory", filed(text), "ana"), r); assert.equal(head(v), after);
  const [e, ...more] = await events(v); assert.deepEqual(more, []); assert.deepEqual(e.data, { unit: `answer-${S}`, page: "how-often", commit: r.commit, by: "human@ana", digest: digestOfPage(text), scope: "factory", feature: "feat" });
  assert.equal(searchIn(await listPages([{ scope: "factory", path: v.factory }]), "charge retried why").hits[0].entry.name, "how-often");
}));
test("killed after the page, or after the commit: again gives one page, one commit and one event", () => withF(async (f, v) => {
  const text = composeAnswerPage(A); await writeVaultFile(v.factory, "pages/how-often.md", text); // killed before the commit
  const r = await fileAnswer(f, v.factory, "factory", filed(text), "ana"); assert.ok(!("refused" in r)); assert.equal((await events(v)).length, 1);
  const other = composeAnswerPage({ ...A, answer: "Four." }), k = filed(other, "four", "s-aaaaaaaaaa"), unit = "answer-s-aaaaaaaaaa";
  await writeVaultFile(v.factory, "pages/four.md", other); execFileSync("git", ["add", "pages/four.md"], { cwd: v.factory }); execFileSync("git", ["-c", "user.name=t", "-c", "user.email=t@example.com", "commit", "-qm", `x\n\nkiln-unit: ${unit}`], { cwd: v.factory }); // killed before the record
  const at = head(v); assert.ok(!("refused" in (await fileAnswer(f, v.factory, "factory", k, "ana")))); assert.equal(head(v), at); assert.equal((await events(v)).length, 2);
}));
test("a taken name, a concept's name, a name that leads out, another text than was shown: nothing is written", () => withF(async (f, v) => {
  put(v.factory, { "pages/concept/orders.md": "# Orders\n" }); const text = composeAnswerPage(A), before = head(v);
  for (const name of ["retry-policy", "orders", "../out", "a/b", "concept/x", "", "Index", "index", "-a", "a.md", "x".repeat(81)]) assert.ok("refused" in (await fileAnswer(f, v.factory, "factory", filed(text, name), "ana")), name);
  assert.ok("refused" in (await fileAnswer(f, v.factory, "factory", { ...filed(text), digest: "0" }, "ana"))); assert.ok("refused" in (await fileAnswer(f, v.factory, "factory", { ...filed(text), session: "$(x)" }, "ana")));
  assert.equal(head(v), before); assert.deepEqual(await events(v), []); assert.equal(await readVaultFile(v.factory, "pages/how-often.md"), undefined);
  assert.ok(!("refused" in (await fileAnswer(f, v.factory, "factory", filed(text), "ana")))); assert.ok("refused" in (await fileAnswer(f, v.factory, "factory", filed(text, "again"), "ana"))); assert.equal((await events(v)).length, 1);
}));
test("what is filed from a restricted page stays on this machine", () => withF(async (f, v) => {
  assert.ok(!("refused" in (await fileAnswer(f, v.factory, "factory", filed(composeAnswerPage({ ...A, restricted: true })), "ana")))); assert.ok((await restrictedIn(v.factory)).paths.has("pages/how-often.md"));
}));
