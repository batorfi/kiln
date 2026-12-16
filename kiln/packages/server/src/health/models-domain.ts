// r27 (research.md R10, OBS-1 "metrics derived from events"): the models domain's own tick — reads
// `host.lease-queued`/`host.lease-granted` (UNCHANGED, `host/src/scheduler.ts`) straight from the host's own
// committed event log, never a separately-maintained number, and feeds each matched wait's own duration
// through T009's baseline, raising/resolving per FR-004/FR-005.
import { join } from "node:path";
import { readEvents } from "#durable/record/simple-log.ts";
import { updateBaseline } from "./baseline.ts";
import type { Finding, HealthCheck } from "./watcher.ts";

const CONDITION_KEY = "slow-model-load";

/** Keeps an in-memory cursor over the log's own line count, and the currently-open finding per model (if
 * any) — an accepted implementation default (research.md R6's own framing): a process restart re-scans the
 * log once more, which can re-sample a batch of already-seen durations into the baseline. This never crosses
 * a HOST (FR-031 is about separate `WorkshopStore` instances, structurally untouched either way), and the
 * Welford step itself stays pure regardless (US4's own confirmation, T040/T041). The open-finding map, not
 * the generic tick's own per-domain auto-resolve, is what keeps a slow-load signal open across ticks with no
 * fresh event — the condition is a POINT-IN-TIME observation, not a continuously re-checked live state. */
export function createModelsDomainCheck(hostDir: string): HealthCheck {
  let processed = 0;
  const queuedAt = new Map<string, number>(); // `${factoryId}:${model}` -> queued-at, ms
  const open = new Map<string, Finding>(); // model -> its current finding, while still unexplained by a later, in-baseline load

  return {
    domain: "models",
    run(store, now) {
      const events = readEvents(join(hostDir, "events.jsonl"));
      const fresh = events.slice(processed);
      processed = events.length;
      for (const e of fresh) {
        const data = e.data as { factoryId?: string; model?: string };
        if (typeof data.factoryId !== "string" || typeof data.model !== "string") continue;
        const key = `${data.factoryId}:${data.model}`;
        if (e.type === "host.lease-queued") {
          queuedAt.set(key, new Date(e.time).getTime());
          continue;
        }
        if (e.type !== "host.lease-granted" || !queuedAt.has(key)) continue;
        const waitedMs = new Date(e.time).getTime() - queuedAt.get(key)!;
        queuedAt.delete(key);
        const prev = store.getBaseline("models", CONDITION_KEY);
        const update = updateBaseline(prev, "models", CONDITION_KEY, waitedMs, now);
        store.putBaseline(update.baseline);
        if (update.farOutside) {
          open.set(data.model, {
            domain: "models",
            conditionKey: CONDITION_KEY,
            subject: `model:${data.model}`,
            headline: `model "${data.model}" took far longer than usual to become available`,
            severity: "warning",
            whyItMatters: "a slow model load holds up every step waiting on it",
            evidence: { model: data.model, waitedMs, baselineMeanMs: update.baseline.mean, stddevMs: update.stddev },
            likelyCause: "the host is under unusually heavy load, or this model is unusually large to load",
            suggestedAction: null,
            directorAction: null,
            clearsWhen: "a later load of the same model finishes within its learned baseline",
            brokenGuarantee: false,
          });
        } else {
          open.delete(data.model);
        }
      }
      return [...open.values()];
    },
  };
}
