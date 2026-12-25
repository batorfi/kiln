// r61 T015 (FR-007, SC-008): what was confirmed is what is done.
import { test } from "node:test";
import assert from "node:assert/strict";
import { Fault, twice } from "../src/confirm.ts";

test("nothing is done before it was confirmed, and only exactly what was shown is done", async () => {
  let done = 0; const go = async (): Promise<string> => { done++; return "sent"; }, first = await twice({}, { text: "a" }, ["a", 1], go) as { seen: object; digest: string };
  assert.deepEqual(first.seen, { text: "a" }); assert.equal(done, 0); assert.equal(await twice({ confirmed: first.digest }, { text: "a" }, ["a", 1], go), "sent"); assert.equal(done, 1);
  await assert.rejects(twice({ confirmed: first.digest }, { text: "a" }, ["a", 2], go), (e: Fault) => { assert.equal(e.status, 409); assert.deepEqual((e.more as { seen: object }).seen, { text: "a" }); assert.notEqual((e.more as { digest: string }).digest, first.digest); return true; }); assert.equal(done, 1);
  for (const confirmed of ["", null, true, 1, {}, [first.digest], first.digest.slice(1), `${first.digest} `]) await assert.rejects(twice({ confirmed }, {}, ["a", 1], go), Fault); assert.equal(done, 1);
});
