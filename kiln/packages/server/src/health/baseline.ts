// r27 (research.md R6, data-model.md §2): a per-(host, domain, conditionKey) running mean/stddev, Welford's
// online algorithm — O(1) per sample, no stored history beyond the running moments themselves. "Far outside
// its baseline" and the watcher's own cadence are IMPLEMENTATION DEFAULTS, not spec requirements (confirmed
// during /speckit-clarify: health.md §7 deliberately leaves the exact statistic unspecified) — both are named
// constants here so a later row can make them configurable without touching the math.
import type { HealthBaseline } from "#workshop/store.ts";

/** Below this many samples, a baseline has not learned enough to fire against (FR-005: "still learning"). */
export const STILL_LEARNING_BELOW = 20;
/** Beyond this many standard deviations from the running mean, a measurement is "far outside its baseline" (FR-004). */
export const FAR_OUTSIDE_DEVIATIONS = 3;

export interface BaselineUpdate {
  baseline: HealthBaseline;
  /** Below `STILL_LEARNING_BELOW` samples (FR-005) — the caller MUST NOT fire a signal against a fixed default while this is true. */
  stillLearning: boolean;
  /** `value` is beyond `FAR_OUTSIDE_DEVIATIONS` standard deviations from the running mean (FR-004) — always `false` while `stillLearning`. */
  farOutside: boolean;
  stddev: number;
}

const seed = (domain: string, conditionKey: string): HealthBaseline => ({ domain, conditionKey, sampleCount: 0, mean: 0, m2: 0, lastValue: 0, updatedAt: 0 });

/** One Welford step: `prev` is the stored baseline (or `null` for a condition never observed on this host before). Pure — the caller persists the returned `baseline` (research.md R2: `WorkshopStore.putBaseline`).
 * `stillLearningBelow`/`farOutsideDeviations` default to the shipped constants above but are each individually
 * overridable from `kiln.config/health.yaml` (FR-003, research.md R6) — the caller reads the override, this
 * function never reaches into config itself. */
export function updateBaseline(prev: HealthBaseline | null, domain: string, conditionKey: string, value: number, now: number, stillLearningBelow = STILL_LEARNING_BELOW, farOutsideDeviations = FAR_OUTSIDE_DEVIATIONS): BaselineUpdate {
  const p = prev ?? seed(domain, conditionKey);
  const sampleCount = p.sampleCount + 1;
  const delta = value - p.mean;
  const mean = p.mean + delta / sampleCount;
  const delta2 = value - mean;
  const m2 = p.m2 + delta * delta2;
  const baseline: HealthBaseline = { domain, conditionKey, sampleCount, mean, m2, lastValue: value, updatedAt: now };
  const stillLearning = sampleCount < stillLearningBelow;
  const stddev = sampleCount > 1 ? Math.sqrt(m2 / sampleCount) : 0;
  const farOutside = !stillLearning && stddev > 0 && Math.abs(value - mean) > farOutsideDeviations * stddev;
  return { baseline, stillLearning, farOutside, stddev };
}
