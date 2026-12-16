// r27 (research.md R6, FR-021): a heartbeat older than three ticks (default tick 30s ⇒ 90s) is "unknown
// since <time>", never a false "healthy" — `isUnknownSince` is the one shared comparison `kiln health`
// (health-commands.ts) and any future watcher-side caller both use, so neither keeps its own copy of the
// threshold.
import { test } from "node:test";
import assert from "node:assert/strict";
import { DEFAULT_UNKNOWN_SINCE_MS, isUnknownSince } from "#server/health/heartbeat.ts";

test("a heartbeat seen within the threshold is not unknown", () => {
  const now = 1_000_000;
  assert.equal(isUnknownSince(now - 1_000, now), false);
  assert.equal(isUnknownSince(now - (DEFAULT_UNKNOWN_SINCE_MS - 1), now), false);
});

test("a heartbeat exactly at the threshold is not yet unknown; one past it is", () => {
  const now = 1_000_000;
  assert.equal(isUnknownSince(now - DEFAULT_UNKNOWN_SINCE_MS, now), false);
  assert.equal(isUnknownSince(now - (DEFAULT_UNKNOWN_SINCE_MS + 1), now), true);
});

test("a custom threshold is honored (three missed ticks at a non-default tick interval)", () => {
  const now = 1_000_000;
  const tickMs = 10_000;
  assert.equal(isUnknownSince(now - 3 * tickMs, now, 3 * tickMs), false);
  assert.equal(isUnknownSince(now - (3 * tickMs + 1), now, 3 * tickMs), true);
});
