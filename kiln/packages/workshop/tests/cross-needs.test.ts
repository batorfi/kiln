// r25 (HOST-1/DIR-6's cross-factory half): against TWO real factory processes (in-process, each with its own
// real channel server — the same `openFactory(...).serve()` a real `kiln owner` itself calls), confirming the
// supervisor's own aggregation reaches both, tags each item with its own `factoryId`, and degrades (rather
// than failing outright) when a registered factory's own channel is unreachable.
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { openFactory, type Factory } from "#durable/factory.ts";
import type { GateSpec } from "#durable/types.ts";
import { WorkshopStore } from "#workshop/store.ts";
import { registerFactory } from "#workshop/registry.ts";
import { crossFactoryNeeds } from "#workshop/cross-needs.ts";

const spec = (gateId: string, gateKey: string): GateSpec => ({ gateId, gateKey: gateKey as never, flow: "v2" as never, brief: { kind: "roadmap" }, openedBy: "factory" });

async function withTwoFactories(run: (hostDir: string, store: WorkshopStore, alpha: Factory, beta: Factory) => Promise<void>): Promise<void> {
  const hostDir = mkdtempSync(join(tmpdir(), "k25-cross-needs-"));
  const alpha = await openFactory({ store: join(hostDir, "alpha") });
  const beta = await openFactory({ store: join(hostDir, "beta") });
  const store = new WorkshopStore(hostDir);
  try {
    await alpha.ready;
    await beta.ready;
    await alpha.serve();
    await beta.serve();
    registerFactory(hostDir, store, "alpha", join(hostDir, "alpha"), "alpha");
    registerFactory(hostDir, store, "beta", join(hostDir, "beta"), "beta");
    await run(hostDir, store, alpha, beta);
  } finally {
    store.close();
    await alpha.close();
    await beta.close();
    rmSync(hostDir, { recursive: true, force: true });
  }
}

test("items from two real factories are merged, each tagged with its own factoryId", () =>
  withTwoFactories(async (_hostDir, store, alpha, beta) => {
    await alpha.gates.open("k1", spec("gate:demo:gate0:1", "gate0"));
    await beta.gates.open("k2", spec("gate:demo:gate0:1", "gate0"));

    const items = await crossFactoryNeeds(store);
    assert.equal(items.length, 2);
    assert.deepEqual(items.map((i) => i.factoryId).sort(), ["alpha", "beta"]);
  }));

test("a retired factory is never polled, even if its channel is still technically reachable", () =>
  withTwoFactories(async (hostDir, store, alpha) => {
    await alpha.gates.open("k1", spec("gate:demo:gate0:1", "gate0"));
    const { retireFactory } = await import("#workshop/registry.ts");
    retireFactory(hostDir, store, "beta");

    const items = await crossFactoryNeeds(store);
    assert.deepEqual(items.map((i) => i.factoryId), ["alpha"]);
  }));

test("a registered factory with no reachable channel is skipped — the rest of the list still comes back", () =>
  withTwoFactories(async (hostDir, store, alpha, beta) => {
    await alpha.gates.open("k1", spec("gate:demo:gate0:1", "gate0"));
    await beta.close(); // beta's own channel is now unreachable, but still registered

    const items = await crossFactoryNeeds(store, "default", 300);
    assert.deepEqual(items.map((i) => i.factoryId), ["alpha"]);
  }));
