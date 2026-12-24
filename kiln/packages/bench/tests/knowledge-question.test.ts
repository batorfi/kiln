// r56 T014 (FR-022 to FR-024, SC-004, SC-005): each reply ends in a state that says what it is worth, and no words of a model are lost.
import { test } from "node:test";
import assert from "node:assert/strict";
import { knowledgeHandler, parseAnswer, repliesOf } from "#bench/knowledge/question.ts";
import { reply, withKeeper } from "./support/knowledge.ts";

const Q = "How often is a failed charge retried?";

test("an answer keeps the pages that exist and were read; the others are removed and named", () => withKeeper(async (r) => {
  const { s, o } = await r.ask(Q, [reply("After [[retry-policy]] and [[ghost|the ghost]].", ["factory:retry-policy", "[[retry-policy]]", "pages/retry-policy.md", "invented-page", "workshop:naming"])]);
  assert.equal(s.state, "complete"); assert.equal(o!.state, "answered"); assert.equal(o!.text, "After [[retry-policy]] and the ghost."); assert.equal(r.sent.length, 1);
  assert.deepEqual(o!.cited, [{ scope: "factory", page: "retry-policy", title: "Retry policy" }]);
  assert.deepEqual(o!.removed, [{ name: "invented-page", why: "no such page" }, { name: "workshop:naming", why: "not read" }, { name: "ghost", why: "no such page" }]);
  assert.ok(o!.read.some((p) => p.page === "retry-policy") && !o!.read.some((p) => p.page === "naming"));
}));
test("a page the model opened itself can be cited", () => withKeeper(async (r) => {
  const { o } = await r.ask(Q, [{ tool: "read-source", args: { ref: "workshop:naming" } }, reply("Plain words.", ["workshop:naming"])]);
  assert.deepEqual(o!.cited.map((c) => c.page), ["naming"]); assert.deepEqual(o!.removed, []);
}));
test("without one valid citation it is asked once more, and then the words are kept as unchecked", () => withKeeper(async (r) => {
  const bad = await r.ask(Q, [reply("It is retried forever.", ["ghost"])]);
  assert.equal(r.sent.length, 2); assert.match(r.sent[1], /could not be used/); assert.equal(bad.o!.state, "unchecked"); assert.equal(bad.o!.text, "It is retried forever."); assert.deepEqual(bad.o!.cited, []); assert.deepEqual(bad.o!.removed, [{ name: "ghost", why: "no such page" }]);
  const good = await r.ask(Q, [reply("It is.", []), reply("After 30 seconds.", "retry-policy")]); assert.equal(good.o!.state, "answered"); assert.equal(good.o!.text, "After 30 seconds.");
}));
test("plain words once are asked for again; twice they are shown as they are", () => withKeeper(async (r) => {
  assert.equal((await r.ask(Q, ["Sure! After 30 s.", reply("After 30 seconds.", ["retry-policy"])])).o!.state, "answered");
  const { s, o } = await r.ask(Q, ["First words.", "Second words."]); assert.equal(o!.state, "unchecked"); assert.equal(o!.text, "Second words."); assert.deepEqual(repliesOf(r.bed.bench, s.id), ["Second words.", "First words."]);
  assert.equal((await r.ask(Q, ["Only these words.", ""])).o!.text, "Only these words.");
  assert.equal((await r.ask(Q, ['{"answer": 5}', '```json\n{"answer":"After 30 seconds.","citedPages":["retry-policy"]}\n```'])).o!.state, "answered");
}));
test("an empty answer is not found: at once, with what was read and what is missing", () => withKeeper(async (r) => {
  const { o } = await r.ask(Q, [reply("", ["retry-policy"], "how often")]);
  assert.equal(r.sent.length, 1); assert.equal(o!.state, "not-found"); assert.equal(o!.missing, "how often"); assert.deepEqual(o!.cited, []); assert.ok(o!.read.length > 0);
}));
test("a question to one knowledge base neither reads nor cites another; one without a page still gets an answer", () => withKeeper(async (r) => {
  const { o } = await r.ask("What are names?", [{ tool: "read-source", args: { ref: "workshop:naming" } }, reply("Plain words.", ["workshop:naming"])], ["factory"]);
  assert.equal(o!.state, "unchecked"); assert.deepEqual(o!.removed, [{ name: "workshop:naming", why: "no such page" }]); assert.ok(!r.sent.join().includes("Names are plain words"));
  assert.equal((await r.ask("xyzzy", [reply("")], [])).o!.state, "not-found");
}));
test("work on a feature goes first: a question waits as background work, for the keeper's role", () => withKeeper(async (r) => {
  const q = r.bed.bench.askKnowledge({ factoryId: "alpha", text: Q, scopes: ["factory"], model: "m", place: "local" }), run = await knowledgeHandler(r.d).prepare(r.bed.bench.session(q.sessionId)!, { answers: 0, reads: 0 }); assert.equal(run.waitedFor, undefined); assert.equal(run.role, "keeper");
}));
test("another model than the one that was named is not asked", () => withKeeper(async (r) => {
  const change = { tool: "list-sources", args: { scope: "factory" } }; let n = 0;
  const get = r.d.model; r.d.model = () => (n++ === 0 ? get() : { model: "other", locality: "remote" });
  const { s, o } = await r.ask(Q, [change]); assert.equal(r.sent.length, 1); assert.equal(s.state, "stopped"); assert.equal(s.stopCode, "model-unavailable"); assert.match(s.errorDetail!, /asked of m, and the keeper now uses other/); assert.equal(o, null);
}));

test("a reply with a quotation mark in the wrong place is read when the answer and its pages are whole, and never in part", () => {
  const at = (x: string) => "```json\n" + `{"operation":"query",${x}}` + "\n```";
  assert.deepEqual(parseAnswer(at('"answer":"300 GB/s.","citedPages":["factory:a"],"missing:""')), { answer: "300 GB/s.", cited: ["factory:a"], missing: "" });
  for (const x of ['"answer":"They said "no" to it","citedPages":["factory:a"],"missing":""', '"answer":"Yes","citedPages":["factory:a"],"missing:"the price"', '"answer":"Yes","citedPages":["factory:a","missing":""', '"answer":"Yes']) assert.equal(parseAnswer(at(x)), null, x);
});
