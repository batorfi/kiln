// r27 (FR-030/FR-031/FR-032): a signal's cited baseline evidence must be, provably, the record's own derived
// number — never a separately-maintained value that could drift. Proven two ways: recomputing a known, fixed
// event sequence from scratch matches what was actually stored (FR-030/FR-032); two hosts fed different
// histories for the SAME conditionKey never cross (FR-031, each `WorkshopStore` is its own SQLite file).
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { updateBaseline } from "#server/health/baseline.ts";
import { WorkshopStore } from "#workshop/store.ts";

function withStore<T>(run: (store: WorkshopStore) => T): T {
  const dir = mkdtempSync(join(tmpdir(), "k27-baseline-repro-"));
  const store = new WorkshopStore(join(dir, "host"));
  try {
    return run(store);
  } finally {
    store.close();
    rmSync(dir, { recursive: true, force: true });
  }
}

const FIXED_SEQUENCE = [120, 95, 140, 110, 105, 130, 98, 115, 102, 108, 125, 99, 133, 107, 119, 101, 128, 112, 97, 121, 400];

function feed(store: WorkshopStore, domain: string, conditionKey: string, values: readonly number[], now: number): void {
  for (const v of values) {
    const prev = store.getBaseline(domain, conditionKey);
    const { baseline } = updateBaseline(prev, domain, conditionKey, v, now);
    store.putBaseline(baseline);
  }
}

test("a baseline recomputed from a known, fixed sequence of events matches a stored run exactly (FR-030/FR-032)", () =>
  withStore((store) => {
    feed(store, "models", "load-ms", FIXED_SEQUENCE, 1000);
    const stored = store.getBaseline("models", "load-ms")!;

    // recompute from scratch, purely in memory, against the SAME fixed sequence
    let recomputed = null as Parameters<typeof updateBaseline>[0];
    for (const v of FIXED_SEQUENCE) recomputed = updateBaseline(recomputed, "models", "load-ms", v, 1000).baseline;

    assert.equal(stored.sampleCount, recomputed!.sampleCount);
    assert.equal(stored.mean, recomputed!.mean);
    assert.equal(stored.m2, recomputed!.m2);
    assert.equal(stored.lastValue, recomputed!.lastValue);
    assert.equal(stored.lastValue, FIXED_SEQUENCE.at(-1));
  }));

test("feeding the identical sequence twice from a fresh store both times yields byte-identical stored baselines — the math is a pure function of the sequence, nothing else", () => {
  const run = () =>
    withStore((store) => {
      feed(store, "models", "load-ms", FIXED_SEQUENCE, 1000);
      return store.getBaseline("models", "load-ms")!;
    });
  const a = run();
  const b = run();
  assert.deepEqual(a, b);
});

test("two separate WorkshopStore instances (two hosts) produce independent baselines for the SAME conditionKey fed different histories (FR-031)", () => {
  const dirA = mkdtempSync(join(tmpdir(), "k27-baseline-hostA-"));
  const dirB = mkdtempSync(join(tmpdir(), "k27-baseline-hostB-"));
  const storeA = new WorkshopStore(join(dirA, "host"));
  const storeB = new WorkshopStore(join(dirB, "host"));
  try {
    feed(storeA, "models", "load-ms", [100, 100, 100], 1000);
    feed(storeB, "models", "load-ms", [9000, 9000, 9000], 1000);
    const a = storeA.getBaseline("models", "load-ms")!;
    const b = storeB.getBaseline("models", "load-ms")!;
    assert.equal(a.mean, 100);
    assert.equal(b.mean, 9000);
    assert.notEqual(a.mean, b.mean, "the same conditionKey on two hosts must never cross");
  } finally {
    storeA.close();
    storeB.close();
    rmSync(dirA, { recursive: true, force: true });
    rmSync(dirB, { recursive: true, force: true });
  }
});
