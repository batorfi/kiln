// `record/src/config/locality.ts` (r17, T013/T024): the :cloud/-cloud suffix rule and its near-misses.
import { test } from "node:test";
import assert from "node:assert/strict";
import { fileURLToPath } from "node:url";
import { localityOf } from "#record/config/locality.ts";
import { readConfig } from "#record/config/read.ts";

const fixture = (name: string) => fileURLToPath(new URL(`../../../../fixtures/${name}`, import.meta.url));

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

test("Acceptance Scenario 2: a catalog listing reports locality from the real parsed models.yaml, with checkConfig never invoked at all", () => {
  // read.ts's own parse is exactly what a future catalog-listing display reads from (research R9) — this
  // exercises that real path, not a hand-typed string, and never calls checkConfig/checkJudgeTier.
  const parsed = readConfig(fixture("kiln.config-invalid/cloud-tag-under-local-only"));
  const localities = [...parsed.models.values()].map((m) => ({ id: m.id, locality: localityOf(m.id as string) }));
  assert.deepEqual(localities, [
    { id: "gemma4:12b", locality: "local" },
    { id: "gemma4:4b-cloud", locality: "remote" },
  ]);
});
