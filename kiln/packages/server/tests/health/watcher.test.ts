// r27 (research.md R1/R6): the generic tick — heartbeat, raise/update, and auto-resolve — against a fake
// clock, never real sleep.
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { resolveSignal } from "#workshop/health-telemetry.ts";
import { WorkshopStore } from "#workshop/store.ts";
import { RETENTION_MS, tick, type HealthCheck } from "#server/health/watcher.ts";

function withStore<T>(run: (hostDir: string, store: WorkshopStore) => Promise<T> | T): Promise<T> {
  const dir = mkdtempSync(join(tmpdir(), "k27-watcher-"));
  const store = new WorkshopStore(dir);
  return Promise.resolve(run(dir, store)).finally(() => {
    store.close();
    rmSync(dir, { recursive: true, force: true });
  });
}

const FINDING = {
  domain: "models", conditionKey: "load-timeout", subject: "model:m1", headline: "slow load", severity: "warning" as const,
  whyItMatters: "holds up steps", evidence: { ms: 9000 }, clearsWhen: "the next load is within baseline", brokenGuarantee: false,
};

test("one tick writes a heartbeat for the watcher itself", () =>
  withStore(async (hostDir, store) => {
    await tick(hostDir, store, [], 1000);
    assert.equal(store.getHeartbeat("watcher")!.lastSeenAt, 1000);
  }));

test("two ticks observing the SAME condition update one signal row, never create a second", () =>
  withStore(async (hostDir, store) => {
    const flaky: HealthCheck = { domain: "models", run: () => [FINDING] };
    await tick(hostDir, store, [flaky], 1000);
    await tick(hostDir, store, [flaky], 2000);
    const open = store.listSignals();
    assert.equal(open.length, 1);
    assert.equal(open[0]!.updatedAt, 2000);
  }));

test("a tick after the clearing condition holds resolves the signal automatically", () =>
  withStore(async (hostDir, store) => {
    let stillActive = true;
    const check: HealthCheck = { domain: "models", run: () => (stillActive ? [FINDING] : []) };
    await tick(hostDir, store, [check], 1000);
    assert.equal(store.listSignals().length, 1);
    stillActive = false;
    await tick(hostDir, store, [check], 2000);
    assert.equal(store.listSignals().length, 0);
    assert.equal(store.listSignals({ state: "resolved" }).length, 1);
  }));

test("a check that throws leaves its domain's open signals untouched and does not stop the tick", () =>
  withStore(async (hostDir, store) => {
    const ok: HealthCheck = { domain: "models", run: () => [FINDING] };
    await tick(hostDir, store, [ok], 1000);
    const broken: HealthCheck = { domain: "models", run: () => { throw new Error("boom"); } };
    const errors: string[] = [];
    await tick(hostDir, store, [broken], 2000, (domain) => errors.push(domain));
    assert.deepEqual(errors, ["models"]);
    assert.equal(store.listSignals().length, 1, "the signal a failing check cannot re-confirm is left exactly as it was");
  }));

test("a tick opportunistically prunes a resolved signal and a heartbeat older than the 90-day retention window, never an open signal (research.md R9)", () =>
  withStore(async (hostDir, store) => {
    const check: HealthCheck = { domain: "models", run: () => [FINDING] };
    await tick(hostDir, store, [check], 1000); // raises FINDING at t=1000
    resolveSignal(hostDir, store, store.listSignals()[0]!.id, 2000); // resolved at t=2000, old
    await tick(hostDir, store, [], 3000); // writes a heartbeat at t=3000, old
    const stillOpen: HealthCheck = { domain: "bench", run: () => [{ ...FINDING, domain: "bench", conditionKey: "orphan", subject: "factory:f1" }] };

    const farFuture = 3000 + RETENTION_MS + 10_000;
    await tick(hostDir, store, [stillOpen], farFuture);

    assert.equal(store.listSignals({ state: "resolved" }).length, 0, "the old resolved signal was pruned");
    assert.equal(store.getHeartbeat("watcher")!.lastSeenAt, farFuture, "pruning never removes the FRESH heartbeat this very tick just wrote");
    assert.equal(store.listSignals().find((s) => s.conditionKey === "orphan")?.state, "raised", "an open signal, however old, is never pruned");
  }));
