// r27 (research.md R6, FR-021): a watcher's own staleness — "unknown since <time>" instead of a false
// "healthy" the moment a heartbeat goes quiet. Three missed ticks at the default 30s tick ⇒ 90s; shared by
// `kiln health` (health-commands.ts) and the watcher's own future callers, so neither keeps its own copy of
// the threshold.
export const DEFAULT_UNKNOWN_SINCE_MS = 90_000;

export function isUnknownSince(lastSeenAt: number, now: number, thresholdMs: number = DEFAULT_UNKNOWN_SINCE_MS): boolean {
  return now - lastSeenAt > thresholdMs;
}
