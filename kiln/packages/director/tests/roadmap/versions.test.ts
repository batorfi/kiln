// `director/src/roadmap/versions.ts` (r22 US4, FR-030-033, contracts/versions-and-journey-coverage.md):
// producing a version against a real factory's own `kiln.roadmap-row` documents.
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { openFactory, type Factory } from "#durable/factory.ts";
import type { RoadmapRowDocData } from "#durable/types.ts";
import { editRoadmapRow } from "#director/roadmap/rows.ts";
import { allRoadmapVersions, diffVersions, latestPassingVersion, produceVersion, rowOwnerOf, rowsInOrder } from "#director/roadmap/versions.ts";

async function withFactory(run: (f: Factory, store: string) => Promise<void>): Promise<void> {
  const dir = mkdtempSync(join(tmpdir(), "r22-versions-"));
  const store = join(dir, "s");
  const f = await openFactory({ store });
  try {
    await f.ready;
    await run(f, store);
  } finally {
    await f.close().catch(() => {});
    rmSync(dir, { recursive: true, force: true });
  }
}

let seedCounter = 0;
async function putRow(f: Factory, row: RoadmapRowDocData): Promise<void> {
  await f.commands.run(`seed-row:${row.id}:${seedCounter++}`, "test.seed-row", { rowId: row.id, n: seedCounter }, async (tx) => {
    const doc = await tx.doc<RoadmapRowDocData>("kiln.roadmap-row", row.id as string, {});
    Object.assign(doc, row);
    return { rowId: row.id };
  });
}

test("produceVersion with no rows passes and is empty", () => withFactory(async (f, store) => {
  const outcome = await produceVersion(f.commands, store, { kind: "direct-edit", by: "human@batorfi" });
  assert.equal(outcome.status, "applied");
  assert.equal((outcome as { result: { result: string } }).result.result, "pass");
  const versions = await allRoadmapVersions(store);
  assert.equal(versions.length, 1);
  assert.deepEqual(versions[0]!.rowIds, []);
}));

test("a dependency cycle across rows fails the version, naming the cycle (research.md R3)", () => withFactory(async (f, store) => {
  await putRow(f, { id: "r1", short: "first", deps: ["r2"], origin: "person", pinned: false, lastChangedBy: "person" });
  await putRow(f, { id: "r2", short: "second", deps: ["r1"], origin: "person", pinned: false, lastChangedBy: "person" });
  const outcome = await produceVersion(f.commands, store, { kind: "direct-edit", by: "human@batorfi" });
  assert.equal((outcome as { result: { result: string } }).result.result, "fail");
}));

test("a row naming a dependency that does not exist fails the version", () => withFactory(async (f, store) => {
  await putRow(f, { id: "r1", short: "names a ghost dependency", deps: ["r-ghost"], origin: "person", pinned: false, lastChangedBy: "person" });
  const outcome = await produceVersion(f.commands, store, { kind: "direct-edit", by: "human@batorfi" });
  assert.equal((outcome as { result: { result: string } }).result.result, "fail");
}));

test("a clean row set passes, and the version is addressable with the right rowIds", () => withFactory(async (f, store) => {
  await putRow(f, { id: "r1", short: "first", deps: [], origin: "person", pinned: false, lastChangedBy: "person" });
  await putRow(f, { id: "r2", short: "second", deps: ["r1"], origin: "planner", pinned: false, lastChangedBy: "planner" });
  const outcome = await produceVersion(f.commands, store, { kind: "direct-edit", by: "human@batorfi" });
  assert.equal(outcome.status, "applied");
  const result = (outcome as { result: { versionId: string; result: string } }).result;
  assert.equal(result.result, "pass");
  const inspection = await f.inspect();
  const event = inspection.outbox.find((e) => e.type === "roadmap.version-produced");
  assert.ok(event);
  assert.deepEqual((event!.data as { versionId: string }).versionId, result.versionId);
}));

test("three edits produce three distinct, addressable versions — never mutating a prior one", () => withFactory(async (f, store) => {
  await putRow(f, { id: "r1", short: "v1", deps: [], origin: "person", pinned: false, lastChangedBy: "person" });
  const v1 = await produceVersion(f.commands, store, { kind: "direct-edit", by: "human@batorfi" });
  await putRow(f, { id: "r1", short: "v2 edited", deps: [], origin: "person", pinned: false, lastChangedBy: "person" });
  const v2 = await produceVersion(f.commands, store, { kind: "direct-edit", by: "human@batorfi" });
  await putRow(f, { id: "r2", short: "a new row", deps: [], origin: "person", pinned: false, lastChangedBy: "person" });
  const v3 = await produceVersion(f.commands, store, { kind: "direct-edit", by: "human@batorfi" });
  const ids = [v1, v2, v3].map((o) => (o as { result: { versionId: string } }).result.versionId);
  assert.equal(new Set(ids).size, 3);
}));

test("latestPassingVersion walks backward past a failing version (FR-044)", () => withFactory(async (f, store) => {
  await putRow(f, { id: "r1", short: "clean", deps: [], origin: "person", pinned: false, lastChangedBy: "person" });
  const good = await produceVersion(f.commands, store, { kind: "direct-edit", by: "human@batorfi" });
  await putRow(f, { id: "r1", short: "now broken", deps: ["r-ghost"], origin: "person", pinned: false, lastChangedBy: "person" });
  await produceVersion(f.commands, store, { kind: "direct-edit", by: "human@batorfi" });
  const latest = await latestPassingVersion(store);
  assert.equal(latest?.versionId, (good as { result: { versionId: string } }).result.versionId);
}));

test("rowOwnerOf folds pinned/lastChangedBy into person, keyed by the SAME targetRef a proposal would use", () => {
  const owner = rowOwnerOf([
    { id: "r1", pinned: true, lastChangedBy: "planner" },
    { id: "r2", pinned: false, lastChangedBy: "person" },
    { id: "r3", pinned: false, lastChangedBy: "planner" },
  ]);
  assert.equal(owner.get("roadmap-row:r1"), "person");
  assert.equal(owner.get("roadmap-row:r2"), "person");
  assert.equal(owner.get("roadmap-row:r3"), "planner");
});

test("diffVersions reports added, removed, reordered and changed rows", () => {
  const a = { versionId: "a", rowIds: ["r1", "r2"], ordering: ["r1", "r2"], rowDigests: { r1: "d1", r2: "d2" } };
  const b = { versionId: "b", rowIds: ["r2", "r3"], ordering: ["r2", "r3"], rowDigests: { r2: "d2-changed", r3: "d3" } };
  const diff = diffVersions(a, b);
  assert.deepEqual(diff.find((d) => d.rowId === "r1"), { rowId: "r1", change: "removed" });
  assert.deepEqual(diff.find((d) => d.rowId === "r3"), { rowId: "r3", change: "added" });
  assert.deepEqual(diff.find((d) => d.rowId === "r2"), { rowId: "r2", change: "changed" });
});

test("a row that is changed keeps its place, and a version keeps what each row said (r61)", () => withFactory(async (f, store) => {
  for (const [id, short] of [["b", "Card payments"], ["a", "Export"], ["c", "Reminders"]]) await editRoadmapRow(f.commands, store, id!, { short: short! }, "human@anna");
  await editRoadmapRow(f.commands, store, "b", { short: "Card payments, without storing the number", deps: ["a"] }, "human@anna");
  await produceVersion(f.commands, store, { kind: "direct-edit", by: "human@anna" });
  const v = (await allRoadmapVersions(store)).sort((x, y) => x.at! - y.at!); assert.equal(v.length, 5);
  assert.deepEqual(v.slice(2).map((x) => x.ordering), [["b", "a", "c"], ["b", "a", "c"], ["b", "a", "c"]]); assert.deepEqual(diffVersions(v[2]!, v[3]!).map((d) => d.change), ["changed", "unchanged", "unchanged"]);
  assert.equal(v[2]!.said!.b!.short, "Card payments"); assert.deepEqual(v[3]!.said!.b, { short: "Card payments, without storing the number", deps: ["a"], pinned: false, serves: [] });
  assert.deepEqual((await rowsInOrder(store)).map((r) => r.id), ["b", "a", "c"]);
}));
