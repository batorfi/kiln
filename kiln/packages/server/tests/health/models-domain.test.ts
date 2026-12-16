// r27 (research.md R10): the models domain's own tick — a far-outside wait between `host.lease-queued` and
// `host.lease-granted` (UNCHANGED, `host/src/scheduler.ts`) raises a signal; a later, in-baseline load clears
// it; a still-learning baseline never fires.
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { appendEvent } from "#durable/record/simple-log.ts";
import { WorkshopStore } from "#workshop/store.ts";
import { tick } from "#server/health/watcher.ts";
import { createModelsDomainCheck } from "#server/health/models-domain.ts";

async function withHost<T>(run: (hostDir: string, store: WorkshopStore) => Promise<T> | T): Promise<T> {
  const dir = mkdtempSync(join(tmpdir(), "k27-models-"));
  const store = new WorkshopStore(dir);
  try {
    return await run(dir, store);
  } finally {
    store.close();
    rmSync(dir, { recursive: true, force: true });
  }
}

function logQueueAndGrant(hostDir: string, factoryId: string, model: string, queuedAtIso: string, grantedAtIso: string): void {
  const logPath = join(hostDir, "events.jsonl");
  appendEvent(logPath, { type: "host.lease-queued", subject: `lease:${factoryId}:${model}`, actor: "system", data: { factoryId, model } }, () => new Date(queuedAtIso).getTime());
  appendEvent(logPath, { type: "host.lease-granted", subject: `lease:${factoryId}:${model}`, actor: "system", data: { factoryId, model, shared: false } }, () => new Date(grantedAtIso).getTime());
}

test("below the learning threshold, a slow wait never fires — only learns", () =>
  withHost(async (hostDir, store) => {
    const check = createModelsDomainCheck(hostDir);
    for (let i = 0; i < 5; i++) logQueueAndGrant(hostDir, "alpha", "m1", `2026-01-01T00:0${i}:00.000Z`, `2026-01-01T00:0${i}:05.000Z`);
    await tick(hostDir, store, [check], Date.now());
    assert.equal(store.listSignals().length, 0);
    assert.ok(store.getBaseline("models", "slow-model-load")!.sampleCount >= 5);
  }));

test("once learned, a far-outside wait raises a signal, and a later in-baseline wait clears it", () =>
  withHost(async (hostDir, store) => {
    const check = createModelsDomainCheck(hostDir);
    for (let i = 0; i < 25; i++) logQueueAndGrant(hostDir, "alpha", "m1", `2026-01-01T00:${String(i).padStart(2, "0")}:00.000Z`, `2026-01-01T00:${String(i).padStart(2, "0")}:00.100Z`);
    await tick(hostDir, store, [check], 1000);
    assert.equal(store.listSignals().length, 0, "still within baseline so far");

    logQueueAndGrant(hostDir, "alpha", "m1", "2026-01-01T01:00:00.000Z", "2026-01-01T01:05:00.000Z"); // 5 minutes — wildly outside a ~0.1s baseline
    await tick(hostDir, store, [check], 2000);
    const open = store.listSignals();
    assert.equal(open.length, 1);
    assert.equal(open[0]!.domain, "models");
    assert.equal(open[0]!.conditionKey, "slow-model-load");

    logQueueAndGrant(hostDir, "alpha", "m1", "2026-01-01T02:00:00.000Z", "2026-01-01T02:00:00.100Z"); // back within baseline
    await tick(hostDir, store, [check], 3000);
    assert.equal(store.listSignals().length, 0);
  }));
