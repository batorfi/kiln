// r27 (FR-022, contracts/kiln-health-cli.md "Crash recovery reporting"): the watcher's own prior heartbeat,
// left over in the store from before a restart, compared against the new owner's `startedAt` — a gap longer
// than one tick means the previous process stopped heartbeating before this one started.
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { writeHeartbeat } from "#workshop/health-telemetry.ts";
import { WorkshopStore } from "#workshop/store.ts";
import { reportCrashRecovery } from "#server/health/recovery.ts";

function withHost<T>(run: (hostDir: string, store: WorkshopStore) => T): T {
  const dir = mkdtempSync(join(tmpdir(), "k27-recovery-"));
  const hostDir = join(dir, "host");
  const store = new WorkshopStore(hostDir);
  try {
    return run(hostDir, store);
  } finally {
    store.close();
    rmSync(dir, { recursive: true, force: true });
  }
}

const TICK_MS = 30_000;

test("a first-ever start (no prior heartbeat at all) reports nothing — not a recovery", () =>
  withHost((hostDir, store) => {
    reportCrashRecovery(hostDir, store, Date.now(), TICK_MS, Date.now());
    assert.deepEqual(store.listSignals(), []);
  }));

test("a clean stop/restart within one tick interval reports nothing", () =>
  withHost((hostDir, store) => {
    const now = 1_000_000;
    writeHeartbeat(hostDir, store, "watcher", now);
    reportCrashRecovery(hostDir, store, now + TICK_MS, TICK_MS, now + TICK_MS);
    assert.deepEqual(store.listSignals(), []);
  }));

test("a gap longer than one tick interval raises a one-time info signal naming the gap, never a broken guarantee", () =>
  withHost((hostDir, store) => {
    const now = 1_000_000;
    writeHeartbeat(hostDir, store, "watcher", now);
    const resumedAt = now + TICK_MS * 5;
    reportCrashRecovery(hostDir, store, resumedAt, TICK_MS, resumedAt);
    const signals = store.listSignals();
    assert.equal(signals.length, 1);
    assert.equal(signals[0].domain, "record");
    assert.equal(signals[0].conditionKey, "crash-recovery");
    assert.equal(signals[0].subject, "watcher");
    assert.equal(signals[0].severity, "info");
    assert.equal(signals[0].brokenGuarantee, false);
    assert.deepEqual(signals[0].evidence, { lastSeenAt: now, resumedAt, gapMs: TICK_MS * 5 });
  }));

test("a second recovery report after an already-open one updates it, rather than raising a second signal", () =>
  withHost((hostDir, store) => {
    const now = 1_000_000;
    writeHeartbeat(hostDir, store, "watcher", now);
    reportCrashRecovery(hostDir, store, now + TICK_MS * 5, TICK_MS, now + TICK_MS * 5);
    writeHeartbeat(hostDir, store, "watcher", now + TICK_MS * 5); // the watcher's own next tick refreshes the heartbeat
    reportCrashRecovery(hostDir, store, now + TICK_MS * 20, TICK_MS, now + TICK_MS * 20); // a SECOND restart, later
    assert.equal(store.listSignals().length, 1, "the same (domain, conditionKey, subject) key updates in place — research.md R5's own dedup");
  }));
