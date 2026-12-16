// r27 (research.md R5 condition 1): a real factory's own gate, settled by a non-human with no delegation,
// is reported as a `gate-settled-without-move` broken guarantee — reusing `checkStream`'s own existing
// `stream-silent-approval` fault (UNCHANGED) through `verifyRecord` (UNCHANGED), never a second gate check.
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { openFactory } from "#durable/factory.ts";
import { WorkshopStore } from "#workshop/store.ts";
import { registerFactory } from "#workshop/registry.ts";
import { createGateSettlementCheck } from "#server/health/gate-settlement.ts";

async function withFactoryAndHost<T>(run: (factoryStore: string, hostDir: string, store: WorkshopStore) => Promise<T>): Promise<T> {
  const dir = mkdtempSync(join(tmpdir(), "k27-gate-"));
  const factoryStore = join(dir, "factory-a");
  const hostDir = join(dir, "host");
  const store = new WorkshopStore(hostDir);
  try {
    return await run(factoryStore, hostDir, store);
  } finally {
    store.close();
    rmSync(dir, { recursive: true, force: true });
  }
}

test("a gate settled by a non-human with no delegation is reported once, never again on a later tick", () =>
  withFactoryAndHost(async (factoryStore, hostDir, store) => {
    const f = await openFactory({ store: factoryStore });
    const gateId = "gate:demo:gate0:1";
    try {
      await f.ready;
      const opened = await f.gates.open("o1", { gateId, gateKey: "gate0", flow: "v2", brief: { title: "demo" }, openedBy: "factory" });
      assert.equal(opened.status, "opened");
      const shown = await f.brief(gateId);
      await f.gates.submit(gateId, "m1", { kind: "approve", decidedBy: "bot@ci", briefRef: shown!.briefRef, stateVersion: shown!.stateVersion } as never);
    } finally {
      await f.close();
    }

    registerFactory(hostDir, store, "alpha", factoryStore, "alpha");
    const check = createGateSettlementCheck();
    await check(hostDir, store, 1000);

    const open = store.listSignals();
    assert.equal(open.length, 1);
    assert.equal(open[0]!.domain, "record");
    assert.equal(open[0]!.conditionKey, "gate-settled-without-move");
    assert.equal(open[0]!.brokenGuarantee, true);
    assert.equal(open[0]!.severity, "critical");

    await check(hostDir, store, 2000); // a second tick must not re-raise or bump recurrence
    const stillOpen = store.listSignals();
    assert.equal(stillOpen.length, 1);
    assert.equal(stillOpen[0]!.recurrenceCount, open[0]!.recurrenceCount);
  }));

test("a gate settled by a human never raises anything", () =>
  withFactoryAndHost(async (factoryStore, hostDir, store) => {
    const f = await openFactory({ store: factoryStore });
    const gateId = "gate:demo:gate0:1";
    try {
      await f.ready;
      const opened = await f.gates.open("o1", { gateId, gateKey: "gate0", flow: "v2", brief: { title: "demo" }, openedBy: "factory" });
      assert.equal(opened.status, "opened");
      const shown = await f.brief(gateId);
      await f.gates.submit(gateId, "m1", { kind: "approve", decidedBy: "human@batorfi", briefRef: shown!.briefRef, stateVersion: shown!.stateVersion } as never);
    } finally {
      await f.close();
    }

    registerFactory(hostDir, store, "alpha", factoryStore, "alpha");
    const check = createGateSettlementCheck();
    await check(hostDir, store, 1000);
    assert.equal(store.listSignals().length, 0);
  }));
