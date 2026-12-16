// r27 (research.md R5 condition 4): a retired factory's own live factory-log projection, byte-compared
// against a fresh rebuild (`durable/src/record/tools.ts`'s `rebuildLog`, UNCHANGED — the SAME reducer
// `durable/src/record/consumers/factory-log.ts`'s own live writer uses, so an untouched file always matches
// by construction). No run named "demo" in these tests ever committed any event, so a fresh rebuild of it is
// always the empty file — exactly what lets this test stand up the mismatch/match cases without needing a
// full lane/worker walk just to produce real factory-log content.
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { openFactory } from "#durable/factory.ts";
import { logDir, logFile } from "#durable/record/consumers/factory-log.ts";
import { WorkshopStore } from "#workshop/store.ts";
import { registerFactory, retireFactory } from "#workshop/registry.ts";
import { createRebuildCheck } from "#server/health/rebuild-check.ts";

async function withRetiredFactory<T>(run: (factoryStore: string, hostDir: string, store: WorkshopStore) => Promise<T>): Promise<T> {
  const dir = mkdtempSync(join(tmpdir(), "k27-rebuild-"));
  const factoryStore = join(dir, "factory-a");
  const hostDir = join(dir, "host");
  const f = await openFactory({ store: factoryStore });
  await f.ready;
  await f.close();
  const store = new WorkshopStore(hostDir);
  try {
    registerFactory(hostDir, store, "alpha", factoryStore, "alpha");
    retireFactory(hostDir, store, "alpha");
    return await run(factoryStore, hostDir, store);
  } finally {
    store.close();
    rmSync(dir, { recursive: true, force: true });
  }
}

test("a live projection that matches a fresh rebuild (the empty file, for a run with no events) raises nothing", () =>
  withRetiredFactory(async (factoryStore, hostDir, store) => {
    mkdirSync(logDir(factoryStore), { recursive: true });
    writeFileSync(logFile(factoryStore, "demo"), "");
    const check = createRebuildCheck();
    await check(hostDir, store, 1000);
    assert.equal(store.listSignals().length, 0);
  }));

test("a live projection that does NOT match a fresh rebuild is caught once, and never re-raised on a later tick", () =>
  withRetiredFactory(async (factoryStore, hostDir, store) => {
    mkdirSync(logDir(factoryStore), { recursive: true });
    writeFileSync(logFile(factoryStore, "demo"), "not the real projection\n");
    const check = createRebuildCheck();
    await check(hostDir, store, 1000);
    const open = store.listSignals();
    assert.equal(open.length, 1);
    assert.equal(open[0]!.domain, "record");
    assert.equal(open[0]!.conditionKey, "non-identical-rebuild");
    assert.equal(open[0]!.brokenGuarantee, true);
    assert.equal(open[0]!.severity, "critical");

    await check(hostDir, store, 2000);
    assert.equal(store.listSignals().length, 1, "no second raise, no bumped recurrence");
  }));

test("a factory with no projections directory at all never crashes the check", () =>
  withRetiredFactory(async (_factoryStore, hostDir, store) => {
    const check = createRebuildCheck();
    await check(hostDir, store, 1000);
    assert.equal(store.listSignals().length, 0);
  }));
