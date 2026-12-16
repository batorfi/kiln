// r27 (research.md R6): Welford's running mean/stddev, pure — no store, no clock beyond the `now` the caller
// passes in.
import { test } from "node:test";
import assert from "node:assert/strict";
import { FAR_OUTSIDE_DEVIATIONS, STILL_LEARNING_BELOW, updateBaseline } from "#server/health/baseline.ts";

test("a running mean updates correctly, sample by sample", () => {
  let baseline = null as Parameters<typeof updateBaseline>[0];
  for (const v of [10, 20, 30]) {
    const r = updateBaseline(baseline, "models", "load-ms", v, 1000);
    baseline = r.baseline;
  }
  assert.equal(baseline!.sampleCount, 3);
  assert.equal(baseline!.mean, 20);
});

test("below the learning threshold, a measurement is reported as still learning, never far-outside", () => {
  let baseline = null as Parameters<typeof updateBaseline>[0];
  let last;
  for (let i = 0; i < STILL_LEARNING_BELOW - 1; i++) {
    last = updateBaseline(baseline, "models", "load-ms", 100, 1000);
    baseline = last.baseline;
  }
  assert.equal(last!.stillLearning, true);
  assert.equal(last!.farOutside, false);
});

test("once learned, a value beyond the deviation threshold is reported as far outside", () => {
  let baseline = null as Parameters<typeof updateBaseline>[0];
  for (let i = 0; i < STILL_LEARNING_BELOW + 5; i++) {
    const r = updateBaseline(baseline, "models", "load-ms", 100, 1000);
    baseline = r.baseline;
  }
  const outlier = updateBaseline(baseline, "models", "load-ms", 100 + FAR_OUTSIDE_DEVIATIONS * 1000, 1000);
  assert.equal(outlier.stillLearning, false);
  assert.equal(outlier.farOutside, true);
});

test("once learned, a value within the baseline is never reported as far outside", () => {
  let baseline = null as Parameters<typeof updateBaseline>[0];
  for (let i = 0; i < STILL_LEARNING_BELOW + 5; i++) {
    const r = updateBaseline(baseline, "models", "load-ms", 100 + (i % 2), 1000);
    baseline = r.baseline;
  }
  const inlier = updateBaseline(baseline, "models", "load-ms", 100, 1000);
  assert.equal(inlier.farOutside, false);
});
