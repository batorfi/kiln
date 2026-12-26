import { test } from "node:test";
import assert from "node:assert/strict";
import { objectIn } from "#contracts/object-in.ts";

test("the object is found alone, in a fence, after a marker, and between sentences", () => {
  for (const t of ['{"a":{"b":"}"}}', '```json\n{"a":{"b":"}"}}\n```', '<channel|>```json\n{"a":{"b":"}"}}\n```', 'Here it is: {"a":{"b":"}"}}\nDone.']) assert.deepEqual(objectIn(t), { a: { b: "}" } }, t);
});
test("words, a list, half an object, and two objects are none", () => {
  for (const t of ["The kitchen closes at 21:00.", '["a"]', '{"a":', "}{", '{"a":1} or {"a":2}']) assert.equal(objectIn(t), null, t);
});
test("after a model has thought aloud, the answer is what follows its marker, not a draft before it", () => {
  assert.deepEqual(objectIn('I try ```json\n{"a":1}\n``` or {"a":2}.\nI will write it.<channel|>```json\n{"a":3}\n```'), { a: 3 }); assert.deepEqual(objectIn('{"a":1}<channel|>'), { a: 1 }); assert.equal(objectIn('{"a":1} or {"a":2}<channel|>Done.'), null);
});
