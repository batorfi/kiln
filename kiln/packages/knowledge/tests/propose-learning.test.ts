// `packages/knowledge/src/operations.ts`'s `proposeLearning` (r24 T044-T049, contracts/drift-and-
// learnings.md §Learnings.4): against a REAL Factory, a REAL factory vault AND a REAL, separate workshop
// vault — never mocked — with a FAKE `WorkersApi` standing in for a live model.
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { openFactory, type Factory } from "#durable/factory.ts";
import type { LaneApi, TurnInput, TurnResult, WikiLearningDocData, WorkersApi } from "#durable/types.ts";
import { withReader } from "#durable/record/tools.ts";
import { proposeLearning } from "#knowledge/operations.ts";
import { commitLearningRecorded } from "#knowledge/store.ts";
import { ensureVault, listVaultFiles, readVaultFile, writeVaultFile } from "#knowledge/vault.ts";

function fakeLane(): LaneApi {
  const held = new Set<number>();
  return {
    async acquire(step) { held.add(step); return { holder: step, since: Date.now() }; },
    async release(step) { held.delete(step); },
    holds(step) { return held.has(step); },
  };
}

function fakeWorkers(turnsOf: (input: TurnInput) => TurnResult | Promise<TurnResult>): WorkersApi {
  return { runTurn: (input) => Promise.resolve(turnsOf(input)) };
}

async function withTwoVaults(workers: WorkersApi, run: (f: Factory, factoryVaultPath: string, workshopVaultPath: string, store: string) => Promise<void>): Promise<void> {
  const dir = mkdtempSync(join(tmpdir(), "k24-propose-"));
  const store = join(dir, "s");
  const factoryVaultPath = join(dir, "factory-vault");
  const workshopVaultPath = join(dir, "workshop-vault");
  const f = await openFactory({ store, lane: fakeLane(), workers });
  try {
    await f.ready;
    await ensureVault(factoryVaultPath);
    await ensureVault(workshopVaultPath);
    await run(f, factoryVaultPath, workshopVaultPath, store);
  } finally {
    await f.close().catch(() => {});
    rmSync(dir, { recursive: true, force: true });
  }
}

async function recordALearning(f: Factory, factoryVaultPath: string, id: string, text: string): Promise<void> {
  await writeVaultFile(factoryVaultPath, `pages/${id}.md`, text);
  const outcome = await commitLearningRecorded(f.commands, id, `pages/${id}.md`, `event-${id}`);
  assert.equal(outcome.status, "applied");
}

test("proposeLearning refuses outright for a learning marked restricted, never touching the workshop vault (T044/T045/T048, FR-032)", () =>
  withTwoVaults(fakeWorkers(() => { throw new Error("must never be called — the proposal is refused before any ingest"); }), async (f, factoryVaultPath, workshopVaultPath, store) => {
    await recordALearning(f, factoryVaultPath, "learning-1", "---\nrestricted: true\n---\n# a restricted learning\n");
    const result = await proposeLearning(f, factoryVaultPath, workshopVaultPath, store, "a-model", "learning-1", "human@test");
    assert.deepEqual(result, { status: "refused-restricted" });
    const { raw } = await listVaultFiles(workshopVaultPath);
    assert.deepEqual(raw, [], "nothing was ever written to the workshop vault");
  }));

test("proposeLearning refuses outright when a page it cites via sources is restricted, even if the learning's own page is not (T045, FR-032)", () =>
  withTwoVaults(fakeWorkers(() => { throw new Error("must never be called"); }), async (f, factoryVaultPath, workshopVaultPath, store) => {
    await writeVaultFile(factoryVaultPath, "pages/cited.md", "---\nrestricted: true\n---\n# cited\n");
    await recordALearning(f, factoryVaultPath, "learning-2", '---\nsources: ["cited"]\n---\n# a learning citing a restricted page\n');
    const result = await proposeLearning(f, factoryVaultPath, workshopVaultPath, store, "a-model", "learning-2", "human@test");
    assert.deepEqual(result, { status: "refused-restricted" });
  }));

test("proposeLearning ingests an unrestricted learning into the workshop vault, status becomes accepted (T044/T046/T049, FR-031)", () =>
  withTwoVaults(fakeWorkers(() => ({
    kind: "done",
    result: { label: "wiki-ingest", results: [JSON.stringify({ operation: "ingest", pagesWritten: ["pages/learning-3.md"], summary: "a learning worth sharing" })] },
  })), async (f, factoryVaultPath, workshopVaultPath, store) => {
    await recordALearning(f, factoryVaultPath, "learning-3", "# an unrestricted learning\n\nworth remembering beyond this factory.\n");
    await writeVaultFile(workshopVaultPath, "pages/learning-3.md", "# an unrestricted learning\n\nworth remembering beyond this factory.\n");
    const result = await proposeLearning(f, factoryVaultPath, workshopVaultPath, store, "a-model", "learning-3", "human@test");
    assert.ok(!("refused" in (result as object)), `expected acceptance, got: ${JSON.stringify(result)}`);
    assert.equal((result as { status: string }).status, "accepted");
    const page = await readVaultFile(workshopVaultPath, "pages/learning-3.md");
    assert.ok(page, "the learning never landed in the workshop vault");
    const doc = await withReader(store, (reader) => reader.snapshot<WikiLearningDocData>("kiln.wiki-learning", "learning-3"));
    assert.equal(doc?.status, "accepted");
  }));

test("proposeLearning refuses when no recorded learning exists for the given id", () =>
  withTwoVaults(fakeWorkers(() => ({ kind: "done", result: { label: "x", results: ["{}"] } })), async (f, factoryVaultPath, workshopVaultPath, store) => {
    const result = await proposeLearning(f, factoryVaultPath, workshopVaultPath, store, "a-model", "no-such-learning", "human@test");
    assert.ok("refused" in (result as object));
  }));
