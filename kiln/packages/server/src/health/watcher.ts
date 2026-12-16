// r27 (research.md R1/R6): the health watcher's own per-tick observation loop — composed from the supervisor
// exactly the way `detectOverlaps` already is ("a best-effort first pass; never blocks startup"). OBSERVE-
// NEVER-ACT (H1, FR-008): every tick only reads and raises/updates/resolves signals in the workshop's own
// store; it never touches a factory, a step, the lane, or a gate.
import type { HealthSignal, RaiseSignalInput, WorkshopStore } from "#workshop/store.ts";
import { raiseSignal, resolveSignal, writeHeartbeat } from "#workshop/health-telemetry.ts";

/** research.md's own digest cadence (FR-026): once a day. */
export const DIGEST_INTERVAL_MS = 86_400_000;

/** research.md R9: ordinary telemetry (resolved signals, heartbeats) is kept 90 days — never
 * `health_baseline`, never the permanent `health.broken_guarantee` event log, which `pruneHealthTelemetry`
 * itself does not touch. */
export const RETENTION_MS = 90 * 86_400_000;

/** True when an acknowledged signal that still persists is due for its one-line-a-day re-surface (FR-026) —
 * never resolved, so "persists" needs no separate check here (a resolved signal cannot be in `acknowledged`
 * state at all). Measured from `lastDigestAt`, or from `acknowledgedAt` the first time, so the first digest
 * lands a full day after acknowledgment, not immediately. */
export function digestDue(signal: HealthSignal, now: number, intervalMs: number = DIGEST_INTERVAL_MS): boolean {
  if (signal.state !== "acknowledged") return false;
  const since = signal.lastDigestAt ?? signal.acknowledgedAt;
  return since === null || now - since >= intervalMs;
}

/** One domain's own currently-true problems, as of this tick — everything a `HealthCheck` does NOT list for
 * its own domain is treated as cleared (contracts/health-signals.md: "resolve automatically the moment their
 * clearing condition holds", FR-006). A check never resolves anything itself; the tick does, uniformly. */
export interface Finding extends RaiseSignalInput {}
export interface HealthCheck {
  /** The ONE domain this check owns (`health.md` §4) — the tick auto-resolves every OTHER currently-open
   * signal of this domain that this check's own `run()` does not report as still active. */
  domain: string;
  run(store: WorkshopStore, now: number): Finding[] | Promise<Finding[]>;
}

const dedupeKey = (conditionKey: string, subject: string): string => `${conditionKey}\u0000${subject}`;

/** A broken-guarantee scan, run every tick alongside the ordinary domain checks but NEVER through their
 * Finding/auto-resolve machinery: a broken-guarantee signal is permanent (FR-013, never cleared), and a
 * domain's "not reported active this tick" auto-resolve would otherwise wrongly resolve it the very next
 * tick, since a structural violation is a one-time fact, not a continuously re-observed live state. Each
 * scan keeps its own dedup so it reports a given violation once, never re-raising it forever. */
export type GuaranteeCheck = (hostDir: string, store: WorkshopStore, now: number) => Promise<void>;

/** One watcher tick: writes the watcher's own heartbeat, then runs every check and reconciles its domain's
 * open signals against what it reported this time. Never throws for one check's own failure — a check that
 * throws is skipped (reported, never silently swallowed) so one broken domain never stops the others
 * (the SAME "a bad apple does not spoil the tick" discipline `detectOverlaps`'s own best-effort framing sets). */
export async function tick(hostDir: string, store: WorkshopStore, checks: readonly HealthCheck[], now: number, onCheckError: (domain: string, error: unknown) => void = () => {}, guaranteeChecks: readonly GuaranteeCheck[] = []): Promise<void> {
  writeHeartbeat(hostDir, store, "watcher", now);
  for (const check of checks) {
    let active: Finding[];
    try {
      active = await check.run(store, now);
    } catch (e) {
      onCheckError(check.domain, e);
      continue; // this domain's own open signals are left exactly as they were — never resolved on a check failure
    }
    const activeKeys = new Set(active.map((f) => dedupeKey(f.conditionKey, f.subject)));
    for (const f of active) raiseSignal(hostDir, store, f, now);
    for (const open of store.listSignals()) {
      if (open.domain === check.domain && !activeKeys.has(dedupeKey(open.conditionKey, open.subject))) resolveSignal(hostDir, store, open.id, now);
    }
  }
  for (const guarantee of guaranteeChecks) {
    try {
      await guarantee(hostDir, store, now);
    } catch (e) {
      onCheckError("record", e);
    }
  }
  // FR-026: every acknowledged signal still open gets checked, every tick, for whether today's one digest is
  // due yet — stamping `lastDigestAt` is the only action here; rendering the digest line itself is `kiln
  // health`'s own concern (health-commands.ts), reading the SAME `lastDigestAt` this just set.
  for (const signal of store.listSignals({ state: "acknowledged" })) {
    if (digestDue(signal, now)) store.markDigested(signal.id, now);
  }
  // research.md R9: opportunistic 90-day retention, the SAME best-effort "never blocks the tick" discipline
  // as every check above — a prune failure is reported, never allowed to stop heartbeats or checks.
  try {
    store.pruneHealthTelemetry(RETENTION_MS, now);
  } catch (e) {
    onCheckError("retention", e);
  }
}

export interface WatcherHandle {
  stop(): void;
}

/** research.md R6: the tick interval every default (unknown-since, crash-recovery-gap) is sized from. */
export const DEFAULT_TICK_INTERVAL_MS = 30_000;

/** Starts the periodic tick (research.md R6: 30s default) and returns a handle to stop it — the SAME shape
 * `startSupervisor`'s own `close()` already needs for `detectOverlaps`, nothing durable of the watcher's own
 * survives between ticks beyond what each tick itself commits to the store. */
export function startWatcher(hostDir: string, store: WorkshopStore, checks: readonly HealthCheck[], opts: { intervalMs?: number; now?: () => number; onCheckError?: (domain: string, error: unknown) => void; onTickError?: (error: unknown) => void; guaranteeChecks?: readonly GuaranteeCheck[] } = {}): WatcherHandle {
  const intervalMs = opts.intervalMs ?? DEFAULT_TICK_INTERVAL_MS;
  const now = opts.now ?? Date.now;
  const timer = setInterval(() => {
    tick(hostDir, store, checks, now(), opts.onCheckError, opts.guaranteeChecks).catch((e) => opts.onTickError?.(e));
  }, intervalMs);
  timer.unref?.(); // a pending tick never keeps the process alive on its own (the SAME discipline host timers already follow)
  return { stop: () => clearInterval(timer) };
}
