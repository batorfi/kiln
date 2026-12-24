// r60 T070 (FR-054, SC-008): from a concept forward to rows, features and code, and from a merged feature back.
import { test } from "node:test";
import assert from "node:assert/strict";
import { pinOf, type SetNow } from "#durable/concept/pin.ts";
import { backFrom, forwardFrom, type KnownFeature } from "#durable/concept/trace.ts";

const v = (version: number, approvedAt: number) => ({ version, digest: "d", commit: "c", approvedBy: "a", approvedAt });
const concept = (conceptId: string, part: string, ...versions: ReturnType<typeof v>[]) => ({ conceptId, part, version: versions.length, versions }) as never;
const set: SetNow = { concepts: [concept("vision", "vision", v(1, 1)), concept("prd", "prd", v(1, 1)), concept("capture", "doc", v(1, 1), v(2, 20)), concept("sync", "doc", v(1, 1))], prd: { requirements: [{ id: "CAP-1", priority: "Must", conceptId: "capture", state: "active" }, { id: "SYNC-1", priority: "Could", conceptId: "sync", state: "deferred", reason: "later" }] } };
const rows = [{ id: "one", short: "Notes", serves: ["CAP-1"] }, { id: "two", short: "Photos", serves: ["CAP-1"] }, { id: "three", short: "None" }];
const known = (feature: string, status: string, serves: string[], merged?: KnownFeature["merged"]): KnownFeature => ({ feature, status, pin: pinOf(feature, serves, set, 10), ...(merged ? { merged } : {}) });
const features = [known("one", "done", ["CAP-1"], { base: "b", head: "h" }), known("three", "active", []), { feature: "old", status: "done", pin: null }, known("two", "not-admitted", ["CAP-1"])];

test("a concept leads to its requirements, their rows, the features built from them with the version they had, and the commits", () => {
  const f = forwardFrom("capture", set, rows, features);
  assert.equal(f.version, 2);
  assert.deepEqual(f.requirements, [{ id: "CAP-1", priority: "Must", state: "active", conceptId: "capture", rows: [
    { id: "one", short: "Notes", feature: { feature: "one", status: "merged", version: 1, base: "b", head: "h" } }, { id: "two", short: "Photos", feature: null }] }]);
  assert.deepEqual(f.features, []);
  assert.deepEqual(forwardFrom("vision", set, rows, features).features.map((x) => [x.feature, x.version]), [["one", 1], ["three", 1]]);
  assert.equal(forwardFrom("prd", set, rows, features).requirements[1].reason, "later");
});
test("a merged feature leads back to its requirement and its concept, with what is in force now; one without a set leads nowhere", () => {
  const b = backFrom("one", set, rows, features)!;
  assert.deepEqual([b.short, b.requirements], ["Notes", [{ id: "CAP-1", priority: "Must", conceptId: "capture" }]]);
  assert.deepEqual(b.versions.find((x) => x.id === "capture"), { id: "capture", version: 1, now: 2 });
  for (const no of ["old", "two", "nowhere"]) assert.equal(backFrom(no, set, rows, features), null);
});
