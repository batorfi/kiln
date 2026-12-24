import { test } from "node:test";
import assert from "node:assert/strict";
import { objectIn } from "#contracts/object-in.ts";

test("the object is found alone, in a fence, after a marker, and between sentences", () => {
  for (const t of ['{"a":{"b":"}"}}', '```json\n{"a":{"b":"}"}}\n```', '<channel|>```json\n{"a":{"b":"}"}}\n```', 'Here it is: {"a":{"b":"}"}}\nDone.']) assert.deepEqual(objectIn(t), { a: { b: "}" } }, t);
});
test("words, a list, half an object, and two objects are none", () => {
  for (const t of ["The kitchen closes at 21:00.", '["a"]', '{"a":', "}{", '{"a":1} or {"a":2}']) assert.equal(objectIn(t), null, t);
});
