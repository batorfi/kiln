// `cli/src/wiki-port.ts` (r24 T023, data-model.md §7): `realWikiPort.ingest`/`revert`, called with
// `vault: "workshop"`, ALSO commit `wiki.workshop-updated` — the SAME single event every workshop-vault op
// reports itself by. Called with `vault: "factory"`, no such event is committed (r23's own, unmodified
// behavior). Against a REAL Factory and a REAL, throwaway vault — never mocked.
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { openFactory, type Factory } from "#durable/factory.ts";
import type { LaneApi, TurnInput, TurnResult, WorkersApi } from "#durable/types.ts";
import { collect, fromReader, readRecord } from "#durable/record/read.ts";
import { withReader } from "#durable/record/tools.ts";
import { ensureVault } from "#knowledge/vault.ts";
import { realWikiPort } from "../src/wiki-port.ts";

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

async function withFactoryAndVault(workers: WorkersApi, run: (f: Factory, vaultPath: string, storeDir: string) => Promise<void>): Promise<void> {
  const dir = mkdtempSync(join(tmpdir(), "k24-wiki-port-"));
  const store = join(dir, "s");
  const vaultPath = join(dir, "vault");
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

test("realWikiPort.ingest against the workshop vault also commits wiki.workshop-updated", () =>
  withFactoryAndVault(fakeWorkers(() => ({ kind: "done", result: { label: "x", results: [JSON.stringify({ operation: "ingest", pagesWritten: [], summary: "noted" })] } })), async (f, vaultPath, store) => {
    await realWikiPort.ingest(f, vaultPath, store, "a-model", "s1", "# a fact\n", undefined, "anyone@workshop", "workshop");
    const all = await withReader(store, (reader) => collect(readRecord(fromReader(reader))));
    const updated = all.find((e) => e.type === "wiki.workshop-updated");
    assert.ok(updated, "wiki.workshop-updated was never committed for a workshop-vault ingest");
    assert.equal(updated!.actor, "anyone@workshop");
    assert.equal((updated!.data as { vault: string }).vault, "workshop");
  }));

test("realWikiPort.ingest against the factory vault never commits wiki.workshop-updated", () =>
  withFactoryAndVault(fakeWorkers(() => ({ kind: "done", result: { label: "x", results: [JSON.stringify({ operation: "ingest", pagesWritten: [], summary: "noted" })] } })), async (f, vaultPath, store) => {
    await realWikiPort.ingest(f, vaultPath, store, "a-model", "s1", "# a fact\n", undefined, "human@test", "factory");
    const all = await withReader(store, (reader) => collect(readRecord(fromReader(reader))));
    assert.equal(all.filter((e) => e.type === "wiki.workshop-updated").length, 0);
  }));

test("realWikiPort.revert against the workshop vault also commits wiki.workshop-updated", () =>
  withFactoryAndVault(fakeWorkers(() => ({ kind: "done", result: { label: "x", results: [JSON.stringify({ operation: "ingest", pagesWritten: [], summary: "noted" })] } })), async (f, vaultPath, store) => {
    const ingested = await realWikiPort.ingest(f, vaultPath, store, "a-model", "s1", "# a fact\n", undefined, "anyone@workshop", "workshop") as { unit: string };
    await realWikiPort.revert(f, vaultPath, ingested.unit, "anyone@workshop", "workshop");
    const all = await withReader(store, (reader) => collect(readRecord(fromReader(reader))));
    const updates = all.filter((e) => e.type === "wiki.workshop-updated");
    assert.equal(updates.length, 2, "both the ingest and the revert each report themselves");
  }));
