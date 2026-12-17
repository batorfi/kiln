// r27 (OBS-5, data-model.md §4, contracts/broken-guarantee-events.md): the one shared surfacing path for all
// five named conditions — each one's own catch site (owner-lock.ts's `StoreOwned` at the supervisor, lane-
// task.ts's strongest-tier throw, `checkStream`'s stream-silent-approval fault, the rebuild-check mismatch, the
// dormant `policy` egress hook) calls this, never builds its own signal shape. Lives in `server` because every
// catch site that can actually surface one sits in or above `server` (`durable`/`lane` sit BELOW `workshop` in
// checks/boundaries.json and so may never import it directly — this is why, e.g., T026 is only reachable at
// the supervisor's own `acquireLock` call site, not `durable/src/factory.ts`'s bare one).
import { join } from "node:path";
import { appendEvent } from "#durable/record/simple-log.ts";
import { raiseSignal } from "#workshop/health-telemetry.ts";
import { EVENTS_LOG_NAME } from "#workshop/registry.ts";
import type { WorkshopStore } from "#workshop/store.ts";

// r45 (data-model.md §6, research.md R8, FR-031): "judge-served-model-mismatch" — a REMOTE judge's response
// naming a `responseModel` that differs from what was requested, confirmed only after a real remote call,
// never a static config check (unlike "judge-off-strongest", which judge-tier.ts already owns as a purely
// offline config check and is never reused for this).
export type BrokenGuaranteeCondition = "gate-settled-without-move" | "judge-off-strongest" | "disallowed-egress" | "non-identical-rebuild" | "two-store-owners" | "model-outside-residency" | "judge-served-model-mismatch";

export interface BrokenGuaranteeDetails {
  condition: BrokenGuaranteeCondition;
  /** Identifies THIS occurrence (e.g. the store path for two-store-owners) — the signal's own dedup key
   * alongside `condition` (research.md R5): a second, distinct occurrence of the SAME condition against a
   * DIFFERENT subject is its own signal, never folded into the first. */
  subject: string;
  headline: string;
  whyItMatters: string;
  evidence: unknown;
  directorAction: string | null;
}

/** Raises the signal (critical, permanent, never-snoozable — FR-012, via `raiseSignal`'s own dedup) AND
 * separately commits the permanent `health.broken-guarantee` event (FR-013: "kept with the record
 * permanently", appended fresh on EVERY call — never deduplicated the way the signal row itself is, because
 * each call is its own discrete occurrence worth its own permanent record, even when the signal row it updates
 * is not a fresh one). */
export function raiseBrokenGuarantee(hostDir: string, store: WorkshopStore, details: BrokenGuaranteeDetails, now: number, clock: () => number = Date.now): void {
  raiseSignal(hostDir, store, {
    domain: "record",
    conditionKey: details.condition,
    subject: details.subject,
    headline: details.headline,
    severity: "critical",
    whyItMatters: details.whyItMatters,
    evidence: details.evidence,
    directorAction: details.directorAction,
    clearsWhen: "never — a broken guarantee is kept permanently (FR-013)",
    brokenGuarantee: true,
  }, now, clock);
  appendEvent(join(hostDir, EVENTS_LOG_NAME), { type: "health.broken-guarantee", subject: `${details.condition}:${details.subject}`, actor: "system", data: { condition: details.condition, evidence: JSON.stringify(details.evidence), directorAction: details.directorAction } }, clock);
}
