// r25 (US1, FR-001-005): register two factories, confirm both listed; "restart" (close and reopen the SAME
// store directory) and confirm both still listed; retire one, confirm it drops from the active listing while
// its row still exists.
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { WorkshopStore } from "#workshop/store.ts";
import { activeFactories, EVENTS_LOG_NAME, listFactories, registerFactory, retireFactory } from "#workshop/registry.ts";

function withHostDir(run: (dir: string) => void): void {
  const dir = mkdtempSync(join(tmpdir(), "k25-workshop-"));
  try {
    run(dir);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

test("two factories register, both are listed, each committing its own event", () => withHostDir((dir) => {
  const store = new WorkshopStore(dir);
  registerFactory(dir, store, "alpha", "/tmp/factory-a", "alpha", () => 1000);
  registerFactory(dir, store, "beta", "/tmp/factory-b", "beta", () => 2000);
  const all = listFactories(store);
  assert.equal(all.length, 2);
  assert.deepEqual(all.map((f) => f.factoryId), ["alpha", "beta"]);
  assert.ok(all.every((f) => f.status === "active"));
  const events = readFileSync(join(dir, EVENTS_LOG_NAME), "utf8").trim().split("\n").map((l) => JSON.parse(l));
  assert.deepEqual(events.map((e) => e.type), ["workshop.factory-registered", "workshop.factory-registered"]);
  store.close();
}));

test("closing and reopening the SAME store directory still lists every factory (a restart)", () => withHostDir((dir) => {
  const first = new WorkshopStore(dir);
  registerFactory(dir, first, "alpha", "/tmp/factory-a", "alpha");
  registerFactory(dir, first, "beta", "/tmp/factory-b", "beta");
  first.close();

  const second = new WorkshopStore(dir);
  assert.deepEqual(listFactories(second).map((f) => f.factoryId).sort(), ["alpha", "beta"]);
  second.close();
}));

test("retiring a factory drops it from the active listing, but its row still exists", () => withHostDir((dir) => {
  const store = new WorkshopStore(dir);
  registerFactory(dir, store, "alpha", "/tmp/factory-a", "alpha");
  registerFactory(dir, store, "beta", "/tmp/factory-b", "beta");
  retireFactory(dir, store, "beta");

  assert.deepEqual(activeFactories(store).map((f) => f.factoryId), ["alpha"]);
  const all = listFactories(store);
  assert.equal(all.length, 2);
  const beta = all.find((f) => f.factoryId === "beta")!;
  assert.equal(beta.status, "retired");
  assert.ok(beta.retiredAt !== null);
  store.close();
}));
