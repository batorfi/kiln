// r27 (FR-022, contracts/kiln-health-cli.md "Crash recovery reporting"): on `kiln workshop start`, after
// `acquireLock` succeeds (so no other owner is live — this is not a restart racing a still-live process), this
// compares the watcher's own PRIOR heartbeat (left over in the store from before the restart) against the new
// owner's `startedAt`. A gap longer than one tick interval means the watcher was not ticking for a while before
// this start — a crash, not a clean stop/start — reported ONCE, as an ordinary (not broken-guarantee) info
// signal: walks resume from their own committed checkpoints exactly as before this row (nothing here changes
// that), so the only new thing Health adds is naming that a gap happened, and how long it was.
import { raiseSignal } from "#workshop/health-telemetry.ts";
import type { WorkshopStore } from "#workshop/store.ts";

export function reportCrashRecovery(hostDir: string, store: WorkshopStore, ownerStartedAt: number, tickIntervalMs: number, now: number): void {
  const watcherHeartbeat = store.listHeartbeats().find((h) => h.component === "watcher");
  if (!watcherHeartbeat) return; // no prior heartbeat at all: a first-ever start, not a recovery
  const gapMs = ownerStartedAt - watcherHeartbeat.lastSeenAt;
  if (gapMs <= tickIntervalMs) return; // the previous watcher was still ticking up to a clean stop/restart

  raiseSignal(hostDir, store, {
    domain: "record",
    conditionKey: "crash-recovery",
    subject: "watcher",
    headline: `the watcher resumed after a gap of ${Math.round(gapMs / 1000)}s since its last heartbeat`,
    severity: "info",
    whyItMatters: "a gap this long means the previous process stopped heartbeating before this one started — a crash, not a clean stop",
    evidence: { lastSeenAt: watcherHeartbeat.lastSeenAt, resumedAt: ownerStartedAt, gapMs },
    directorAction: "none — walks resume from their own committed checkpoints; the restart itself approved nothing",
    clearsWhen: "acknowledged (a one-time report, not a continuing condition)",
    brokenGuarantee: false,
  }, now);
}
