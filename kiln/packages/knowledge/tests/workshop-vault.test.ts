// r24 T019 (research.md R2): the workshop wiki is a SECOND, separate vault — never a new vault
// implementation. `ensureVault`/`addRawSource`/`runIngest`/`runQuery`/`runLint`/`runRevert` already take
// `vaultPath` as a plain parameter (r23's own design, unchanged) — this test proves they work completely
// unmodified against a vault shaped like `DEFAULT_WORKSHOP_VAULT_PATH`, exactly as they do against the
// factory vault.
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { openFactory, type Factory } from "#durable/factory.ts";
import type { LaneApi, TurnInput, TurnResult, WorkersApi } from "#durable/types.ts";
import { runIngest, runLint, runQuery, runRevert, type WikiRefusal } from "#knowledge/operations.ts";
import { ensureVault, listVaultFiles } from "#knowledge/vault.ts";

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

async function withWorkshopVault(workers: WorkersApi, run: (f: Factory, vaultPath: string, storeDir: string) => Promise<void>): Promise<void> {
  const dir = mkdtempSync(join(tmpdir(), "k24-workshop-vault-"));
  const store = join(dir, "s");
  // named exactly like `DEFAULT_WORKSHOP_VAULT_PATH`'s own leaf directory — only the parent differs (a tmp dir
  // instead of the repo root), since the point of this test is the SHAPE, not the literal default path.
  const vaultPath = join(dir, "workshop");
  const f = await openFactory({ store, lane: fakeLane(), workers });
  try {
    await f.ready;
    await ensureVault(vaultPath);
    await run(f, vaultPath, store);
  } finally {
    await f.close().catch(() => {});
    rmSync(dir, { recursive: true, force: true });
  }
}

test("runIngest and runRevert work, unmodified, against a second vault shaped like the workshop wiki", () =>
  withWorkshopVault(fakeWorkers(() => ({ kind: "done", result: { label: "x", results: [JSON.stringify({ operation: "ingest", pagesWritten: [], summary: "noted" })] } })), async (f, vaultPath, store) => {
    const ingested = await runIngest(f, vaultPath, store, "a-model", "s1", "# a workshop fact\n", undefined, "anyone@workshop");
    assert.ok(!("refused" in ingested), "ingest must not be refused against a non-factory vault");
    const { raw } = await listVaultFiles(vaultPath);
    assert.ok(raw.includes("s1.md"));

    const reverted = await runRevert(f, vaultPath, (ingested as { unit: string }).unit, "anyone@workshop");
    assert.ok(!("refused" in reverted), "revert must not be refused against a non-factory vault");
    const after = await listVaultFiles(vaultPath);
    assert.ok(!after.raw.includes("s1.md"), "revert restores the vault to its prior state");
  }));

test("runQuery and runLint refuse identically against a second vault, proving neither special-cases a vault path", () =>
  withWorkshopVault(fakeWorkers(() => ({ kind: "done", result: { label: "x", results: ["{}"] } })), async (f, vaultPath) => {
    const queried = await runQuery(f, vaultPath, null, "what is this?", undefined, undefined, "anyone@workshop") as WikiRefusal;
    assert.equal(queried.refused, "invalid-move");
    assert.match(queried.detail, /no model resolves/);
    const linted = await runLint(f, vaultPath, null, "anyone@workshop") as WikiRefusal;
    assert.equal(linted.refused, "invalid-move");
    assert.match(linted.detail, /no model resolves/);
  }));
