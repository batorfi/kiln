// `record/src/config/locality.ts` (r17, T013): the :cloud/-cloud suffix rule and its near-misses.
import { test } from "node:test";
import assert from "node:assert/strict";
import { localityOf } from "#record/config/locality.ts";

test("a :cloud or -cloud suffix is remote", () => {
  assert.equal(localityOf("gemma4:12b:cloud"), "remote");
  assert.equal(localityOf("gemma4-12b-cloud"), "remote");
});

test("an ordinary local id is local", () => {
  assert.equal(localityOf("gemma4:12b"), "local");
  assert.equal(localityOf("qwen3.8-flash-next:125b-mlx"), "local");
});

test("near-misses are not caught — the match is exact and case-sensitive", () => {
  assert.equal(localityOf("gemma4:12b-cloudy"), "local");
  assert.equal(localityOf("gemma4:12b-CLOUD"), "local");
  assert.equal(localityOf("gemma4-cloud-variant:12b"), "local");
});
