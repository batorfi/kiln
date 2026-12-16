// r27 (data-model.md §1/§4, contracts/health-signals.md): the event-committing half of the health store's own
// API — `store.ts`'s `raiseSignal`/`resolveSignal`/`acknowledgeSignal`/`snoozeSignal`/`writeHeartbeat` are SQLite
// only (T007); every lifecycle transition ALSO commits the matching `health.*` catalog event (research.md R3),
// mirroring `registry.ts`'s own `hostDir` + `store` wrapper pattern exactly — these are free functions, never
// `WorkshopStore` methods, so `store.ts` itself never needs to know a log path exists.
import { join } from "node:path";
import { appendEvent } from "#durable/record/simple-log.ts";
import { EVENTS_LOG_NAME } from "./registry.ts";
import type { HealthSignal, RaiseSignalInput, WorkshopStore } from "./store.ts";

function commit(hostDir: string, event: { type: string; subject: string; data: unknown }, now: () => number): void {
  appendEvent(join(hostDir, EVENTS_LOG_NAME), { type: event.type, subject: event.subject, actor: "system", data: event.data }, now);
}

const signalSubject = (domain: string, subject: string): string => `${domain}:${subject}`;

/** `store.raiseSignal` cannot itself say whether this call created a fresh row, re-opened a resolved one (a
 * NEW lifecycle, contracts/health-signals.md), or only refreshed an already-open one — so this looks the row
 * up BEFORE calling it, the only way to pick `health.signal-raised` (the first two cases) apart from
 * `health.signal-updated` (the third). */
export function raiseSignal(hostDir: string, store: WorkshopStore, input: RaiseSignalInput, now: number, clock: () => number = Date.now): HealthSignal {
  const existing = store.findSignal(input.domain, input.conditionKey, input.subject);
  const signal = store.raiseSignal(input, now);
  const subject = signalSubject(signal.domain, signal.subject);
  if (!existing || existing.state === "resolved") {
    commit(hostDir, {
      type: "health.signal-raised", subject,
      data: {
        id: signal.id, domain: signal.domain, conditionKey: signal.conditionKey, headline: signal.headline, subject: signal.subject, severity: signal.severity, since: signal.since,
        whyItMatters: signal.whyItMatters, evidence: JSON.stringify(signal.evidence), likelyCause: signal.likelyCause, suggestedAction: signal.suggestedAction,
        directorAction: signal.directorAction, clearsWhen: signal.clearsWhen, brokenGuarantee: signal.brokenGuarantee,
      },
    }, clock);
  } else {
    commit(hostDir, { type: "health.signal-updated", subject, data: { id: signal.id, conditionKey: signal.conditionKey, evidence: JSON.stringify(signal.evidence), recurrenceCount: signal.recurrenceCount } }, clock);
  }
  return signal;
}

export function resolveSignal(hostDir: string, store: WorkshopStore, id: string, now: number, clock: () => number = Date.now): HealthSignal | null {
  const existing = store.getSignal(id);
  const resolved = store.resolveSignal(id, now);
  if (existing && resolved) commit(hostDir, { type: "health.signal-resolved", subject: signalSubject(existing.domain, existing.subject), data: { id, conditionKey: existing.conditionKey } }, clock);
  return resolved;
}

export function acknowledgeSignal(hostDir: string, store: WorkshopStore, id: string, by: string, now: number, clock: () => number = Date.now): HealthSignal | null {
  const existing = store.getSignal(id);
  const acked = store.acknowledgeSignal(id, now);
  if (existing && acked) commit(hostDir, { type: "health.signal-acknowledged", subject: signalSubject(existing.domain, existing.subject), data: { id, by } }, clock);
  return acked;
}

/** Throws `BrokenGuaranteeNeverSnoozed` (from `store.snoozeSignal`) before anything commits — a refused
 * snooze on a broken-guarantee signal leaves no `health.signal-snoozed` event either (FR-012). */
export function snoozeSignal(hostDir: string, store: WorkshopStore, id: string, by: string, until: number, now: number, clock: () => number = Date.now): HealthSignal {
  const existing = store.getSignal(id);
  const snoozed = store.snoozeSignal(id, until, now);
  if (existing) commit(hostDir, { type: "health.signal-snoozed", subject: signalSubject(existing.domain, existing.subject), data: { id, by, until } }, clock);
  return snoozed;
}

export function writeHeartbeat(hostDir: string, store: WorkshopStore, component: string, now: number, clock: () => number = Date.now): void {
  store.writeHeartbeat(component, now);
  commit(hostDir, { type: "health.watcher-heartbeat", subject: `watcher:${component}`, data: { component } }, clock);
}
