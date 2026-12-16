// r27 (data-model.md §1-§3): the new health_signal/health_baseline/health_heartbeat tables on `WorkshopStore`.
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { BrokenGuaranteeNeverSnoozed, WorkshopStore, type RaiseSignalInput } from "#workshop/store.ts";

function withStore<T>(run: (store: WorkshopStore) => T): T {
  const dir = mkdtempSync(join(tmpdir(), "k27-store-health-"));
  const store = new WorkshopStore(dir);
  try {
    return run(store);
  } finally {
    store.close();
    rmSync(dir, { recursive: true, force: true });
  }
}

const SIGNAL: RaiseSignalInput = {
  domain: "models", conditionKey: "load-timeout", subject: "model:m1", headline: "model m1 is loading far slower than usual",
  severity: "warning", whyItMatters: "a slow load holds up every step waiting on this model", evidence: { ms: 9000 },
  clearsWhen: "the next load completes within baseline", brokenGuarantee: false,
};

test("raising a signal twice for the SAME condition updates the one row, never creates a second", () =>
  withStore((store) => {
    const first = store.raiseSignal(SIGNAL, 1000);
    const second = store.raiseSignal({ ...SIGNAL, evidence: { ms: 9500 } }, 2000);
    assert.equal(second.id, first.id);
    assert.equal(store.listSignals().length, 1);
    assert.deepEqual(second.evidence, { ms: 9500 });
    assert.equal(second.since, 1000, "since is preserved across an update");
  }));

test("resolving a signal and re-raising the same condition reuses the row, preserving since and incrementing recurrence", () =>
  withStore((store) => {
    const raised = store.raiseSignal(SIGNAL, 1000);
    store.resolveSignal(raised.id, 2000);
    const reraised = store.raiseSignal(SIGNAL, 3000);
    assert.equal(reraised.id, raised.id);
    assert.equal(reraised.since, 1000);
    assert.equal(reraised.recurrenceCount, 1);
    assert.equal(reraised.state, "raised");
    assert.equal(reraised.resolvedAt, null);
  }));

test("acknowledging a signal keeps it visible with an acknowledgedAt", () =>
  withStore((store) => {
    const raised = store.raiseSignal(SIGNAL, 1000);
    const ack = store.acknowledgeSignal(raised.id, 2000);
    assert.equal(ack!.state, "acknowledged");
    assert.equal(ack!.acknowledgedAt, 2000);
  }));

test("snoozing a warning signal sets snoozedUntil", () =>
  withStore((store) => {
    const raised = store.raiseSignal(SIGNAL, 1000);
    const snoozed = store.snoozeSignal(raised.id, 9999, 2000);
    assert.equal(snoozed.state, "snoozed");
    assert.equal(snoozed.snoozedUntil, 9999);
  }));

test("snoozing a broken-guarantee signal is refused", () =>
  withStore((store) => {
    const raised = store.raiseSignal({ ...SIGNAL, brokenGuarantee: true }, 1000);
    assert.throws(() => store.snoozeSignal(raised.id, 9999, 2000), BrokenGuaranteeNeverSnoozed);
    assert.equal(store.getSignal(raised.id)!.state, "raised", "the refused snooze leaves the signal's state unchanged");
  }));

test("a resolved signal drops off listSignals()'s default view", () =>
  withStore((store) => {
    const raised = store.raiseSignal(SIGNAL, 1000);
    store.resolveSignal(raised.id, 2000);
    assert.equal(store.listSignals().length, 0);
    assert.equal(store.listSignals({ state: "resolved" }).length, 1);
  }));

test("upserting and reading a baseline", () =>
  withStore((store) => {
    assert.equal(store.getBaseline("models", "load-ms"), null);
    store.putBaseline({ domain: "models", conditionKey: "load-ms", sampleCount: 3, mean: 20, m2: 200, lastValue: 30, updatedAt: 1000 });
    const b = store.getBaseline("models", "load-ms");
    assert.equal(b!.sampleCount, 3);
    assert.equal(b!.mean, 20);
    store.putBaseline({ domain: "models", conditionKey: "load-ms", sampleCount: 4, mean: 22, m2: 250, lastValue: 40, updatedAt: 2000 });
    assert.equal(store.getBaseline("models", "load-ms")!.sampleCount, 4);
  }));

test("writing and listing heartbeats", () =>
  withStore((store) => {
    store.writeHeartbeat("watcher", 1000);
    store.writeHeartbeat("factory-log", 1000);
    store.writeHeartbeat("watcher", 2000);
    assert.equal(store.getHeartbeat("watcher")!.lastSeenAt, 2000);
    assert.equal(store.listHeartbeats().length, 2);
  }));

test("pruning telemetry removes old resolved signals and old heartbeats, never an open signal or a baseline", () =>
  withStore((store) => {
    const open = store.raiseSignal(SIGNAL, 1000);
    const resolved = store.raiseSignal({ ...SIGNAL, conditionKey: "other" }, 1000);
    store.resolveSignal(resolved.id, 1000);
    store.writeHeartbeat("watcher", 1000);
    store.putBaseline({ domain: "models", conditionKey: "load-ms", sampleCount: 1, mean: 1, m2: 0, lastValue: 1, updatedAt: 1000 });

    store.pruneHealthTelemetry(5000, 10_000); // cutoff 5000; everything at 1000 is older
    assert.equal(store.getSignal(resolved.id), null, "the old resolved signal is pruned");
    assert.notEqual(store.getSignal(open.id), null, "an open signal is never pruned");
    assert.equal(store.listHeartbeats().length, 0, "the old heartbeat is pruned");
    assert.notEqual(store.getBaseline("models", "load-ms"), null, "a baseline is never pruned");
  }));
