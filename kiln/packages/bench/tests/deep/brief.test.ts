// r67 T006: a brief as it is kept, and what is refused before anything can be sent.
import { test } from "node:test";
import assert from "node:assert/strict";
import { briefOf, LENGTHS, missingIn, pagesRead } from "#bench/deep/brief.ts";

test("a brief grows: what is missing is named, and nothing is guessed but the length and the kinds of sources", () => {
  const b = briefOf({ scope: "  Apps without a connection \r\n" });
  assert.deepEqual([b.scope, b.length, b.sources], ["Apps without a connection", "standard", ["industrial", "academic"]]);
  assert.deepEqual(missingIn(b), ["at least one question", "who reads it"]);
  assert.deepEqual(missingIn(briefOf({ scope: "x", questions: ["a?", " a? ", ""], audience: "engineers" })), []);
  assert.deepEqual(missingIn(briefOf({ scope: "x", questions: ["a?"], audience: "e", sources: ["gossip"] })), ["which kinds of sources"]);
});
test("three lengths, at most three questions, and addresses that can be read", () => {
  assert.deepEqual(Object.values(LENGTHS).map((l) => [l.pages, l.sources]), [[2, 8], [6, 20], [15, 45]]);
  assert.throws(() => briefOf({ length: "endless" }), /short, standard or deep/);
  assert.throws(() => briefOf({ questions: ["a", "b", "c", "d"] }), /at most 3 questions/);
  assert.throws(() => briefOf({ addresses: ["file:///etc/passwd"] }), /file:/);
  assert.deepEqual(briefOf({ addresses: ["https://Example.com"] }).addresses, ["https://example.com/"]);
});
test("something that looks like a key is refused, wherever it stands, and not repeated", () => {
  const key = `sk-or-${"v1abcdef".repeat(4)}`;
  for (const v of [{ scope: `use ${key}` }, { questions: [key] }, { audience: key }, { addresses: [`https://a.example/?token=${"x".repeat(8)}`] }]) assert.throws(() => briefOf(v), (e: Error) => /password or a key/.test(e.message) && !e.message.includes(key));
});
test("the agent reads the concept and the pages that were left in, and none without a factory", () => {
  const page = (id: string, read: boolean) => ({ id, title: id, version: 1, read });
  const b = briefOf({ factory: "billing", concept: page("offline", true), pages: [page("vision", true), page("prd", false), page("offline", true)] });
  assert.deepEqual(pagesRead(b).map((p) => p.id), ["offline", "vision"]);
  assert.deepEqual(pagesRead({ ...b, factory: null }).map((p) => p.id), ["offline"]);
});
