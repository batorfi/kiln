// r27 (FR-026, data-model.md §1 "lastDigestAt"): an acknowledged warning that still persists re-surfaces as
// exactly one digest line a day — `digestDue` is the one predicate both the watcher's own tick (which stamps
// `lastDigestAt`) and `kiln health`'s rendering (which reads it back) share.
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { raiseSignal } from "#workshop/health-telemetry.ts";
import { WorkshopStore, type HealthSignal } from "#workshop/store.ts";
import { digestDue, tick } from "#server/health/watcher.ts";

async function withHost<T>(run: (hostDir: string, store: WorkshopStore) => T | Promise<T>): Promise<T> {
  const dir = mkdtempSync(join(tmpdir(), "k27-digest-"));
  const hostDir = join(dir, "host");
  const store = new WorkshopStore(hostDir);
  try {
    return await run(hostDir, store);
  } finally {
    store.close();
    rmSync(dir, { recursive: true, force: true });
  }
}

const DAY = 86_400_000;

function raised(store: WorkshopStore, hostDir: string, now: number): HealthSignal {
  return raiseSignal(hostDir, store, { domain: "models", conditionKey: "slow-model-load", subject: "model:x", headline: "h", severity: "warning", whyItMatters: "w", evidence: {}, clearsWhen: "c", brokenGuarantee: false }, now);
}

test("digestDue is false for a non-acknowledged signal, no matter its age", () =>
  withHost((hostDir, store) => {
    const s = raised(store, hostDir, 0);
    assert.equal(digestDue(s, DAY * 10), false);
  }));

test("digestDue is false right after acknowledging; true once a full day has passed", () =>
  withHost((hostDir, store) => {
    const s = raised(store, hostDir, 0);
    store.acknowledgeSignal(s.id, 1000);
    const acked = store.getSignal(s.id)!;
    assert.equal(digestDue(acked, 1000 + DAY - 1), false);
    assert.equal(digestDue(acked, 1000 + DAY), true);
  }));

test("after markDigested, digestDue is false again until another full day passes", () =>
  withHost((hostDir, store) => {
    const s = raised(store, hostDir, 0);
    store.acknowledgeSignal(s.id, 1000);
    store.markDigested(s.id, 1000 + DAY);
    const digested = store.getSignal(s.id)!;
    assert.equal(digestDue(digested, 1000 + DAY + 1000), false);
    assert.equal(digestDue(digested, 1000 + 2 * DAY), true);
  }));

test("a watcher tick stamps lastDigestAt on a due, persisting acknowledged signal, and leaves a not-yet-due one alone", () =>
  withHost(async (hostDir, store) => {
    const due = raised(store, hostDir, 0);
    store.acknowledgeSignal(due.id, 0);
    const notYet = raiseSignal(hostDir, store, { domain: "bench", conditionKey: "orphaned-worktree", subject: "factory:f1", headline: "h2", severity: "warning", whyItMatters: "w", evidence: {}, clearsWhen: "c", brokenGuarantee: false }, 0);
    store.acknowledgeSignal(notYet.id, DAY - 1000); // acknowledged too recently to be due yet

    await tick(hostDir, store, [], DAY);

    assert.equal(store.getSignal(due.id)!.lastDigestAt, DAY);
    assert.equal(store.getSignal(notYet.id)!.lastDigestAt, null);
  }));
