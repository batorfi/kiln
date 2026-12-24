// `packages/server/src/read-model.ts` (r19 T014/T026/T031/T036, data-model.md §2/§5): the new, effect-mode
// `Consumer` (research R4) that folds committed events into an in-memory cache — never persisted, never a
// second source of truth (FR-013). Grouped by `Event.correlation` (`contracts/src/events/grammar.ts`'s
// `correlationOf`, unchanged) wherever one exists.
import type { Backbone } from "#durable/record/backbone.ts";
import type { Consumer } from "#durable/record/consumer.ts";
import type { Event } from "#contracts/events/types.ts";

export interface GateEntry {
  gateId: string;
  gateKey: string;
  decision?: string;
  decidedBy?: string;
  /** r20 (data-model.md §6): when `gate.settled` folded — "worth knowing"'s own `waitingSince` (needs/index.ts). Absent while the gate is still open. */
  decidedAt?: number;
}

export interface StepEntry {
  unit: string;
  label: string;
  status: "running" | "settled" | "failed" | "aborted";
  /** A failed step only: why, and when (ms epoch). */
  reason?: string;
  failedAt?: number;
}

export interface FeatureHistory {
  feature: string;
  gates: GateEntry[];
  steps: StepEntry[];
}

export interface Metric {
  count: number;
  lastAt: string | null;
}

/** FR-030's own "a small set" — the real, cataloged event types this row's two mechanics (gates, units)
 * directly produce. FR-031: a type in this list with zero matching events MUST still read as an explicit
 * `0`, never be blank or omitted — so every one of them is seeded below, in `newReadModel`, before any event
 * is ever folded. A type NOT in this list is simply not one of "this row's own basic metrics" (never shown
 * at all, which is different from, and not a violation of, "zero reads as zero"). */
export const TRACKED_METRIC_TYPES = ["gate.opened", "gate.settled", "unit.queued", "unit.started", "unit.settled", "unit.failed", "unit.aborted"] as const;

export interface ReadModel {
  /** data-model.md §2 — single-factory this row (no `workshop`/`host` package exists yet, Assumptions). */
  workshop: { factoryCount: 1; needsAttention: boolean };
  factory: {
    liveGate: { gateId: string; gateKey: string } | null;
    /** r21 (HITL-2, T031): `awaitingApproval` is set while this unit's own risky call is paused on a
     * person's decision (`tool-approval.requested`), cleared the moment it is decided — never a THIRD
     * running-step shape, just an optional overlay on the existing one. */
    runningStep: { unit: string; label: string; awaitingApproval?: { callId: string; tool: string } } | null;
    /** Queued (`unit.queued`), not yet started — in the order queued; data-model.md §2's own "upNext". */
    upNext: { unit: string; label: string }[];
  };
  features: Map<string, FeatureHistory>;
  /** data-model.md §5 (FR-030/031): a direct count/timestamp per real, cataloged event type — nothing derived. */
  metrics: Map<string, Metric>;
}

export function newReadModel(): ReadModel {
  const metrics = new Map<string, Metric>(TRACKED_METRIC_TYPES.map((t) => [t, { count: 0, lastAt: null }]));
  return {
    workshop: { factoryCount: 1, needsAttention: false },
    factory: { liveGate: null, runningStep: null, upNext: [] },
    // (upNext is tracked purely from unit.queued/unit.started — no walk/flow lookahead this row)
    features: new Map(),
    metrics,
  };
}

function featureOf(model: ReadModel, feature: string): FeatureHistory {
  let f = model.features.get(feature);
  if (!f) {
    f = { feature, gates: [], steps: [] };
    model.features.set(feature, f);
  }
  return f;
}

function featureNameOf(e: Event): string | undefined {
  return e.correlation?.startsWith("run:") ? e.correlation.slice(4) : undefined;
}

/** Folds ONE event into `model`, in place. Pure with respect to `model`'s own shape (no I/O) — the only
 * reason this isn't exported as a fully pure function returning a new model is that the cache is deliberately
 * mutated, never rebuilt whole on every event (cheap, since there is only ever one reader: this process). */
export function fold(model: ReadModel, e: Event): void {
  const metric = model.metrics.get(e.type); // present only for a TRACKED_METRIC_TYPES entry (pre-seeded at 0)
  if (metric) {
    metric.count += 1;
    metric.lastAt = e.time;
  }

  const feature = featureNameOf(e);

  switch (e.type) {
    case "gate.opened": {
      const data = e.data as { gateKey: string };
      model.factory.liveGate = { gateId: e.subject, gateKey: data.gateKey };
      model.workshop.needsAttention = true;
      if (feature) featureOf(model, feature).gates.push({ gateId: e.subject, gateKey: data.gateKey });
      break;
    }
    case "gate.settled": {
      const data = e.data as { move: string; decidedBy: string };
      if (model.factory.liveGate?.gateId === e.subject) model.factory.liveGate = null;
      model.workshop.needsAttention = false;
      if (feature) {
        const gate = featureOf(model, feature).gates.find((g) => g.gateId === e.subject);
        if (gate) {
          gate.decision = data.move;
          gate.decidedBy = data.decidedBy;
          gate.decidedAt = Date.parse(e.time);
        }
      }
      break;
    }
    case "unit.queued": {
      const data = e.data as { unit: number; label: string };
      model.factory.upNext.push({ unit: String(data.unit), label: data.label });
      break;
    }
    case "unit.started": {
      const data = e.data as { unit: number; label: string };
      const unit = String(data.unit);
      model.factory.runningStep = { unit, label: data.label };
      model.factory.upNext = model.factory.upNext.filter((u) => u.unit !== unit);
      if (feature) featureOf(model, feature).steps.push({ unit, label: data.label, status: "running" });
      break;
    }
    case "unit.settled":
    case "unit.failed":
    case "unit.aborted": {
      const data = e.data as { unit: number; label: string };
      const unit = String(data.unit);
      if (model.factory.runningStep?.unit === unit) model.factory.runningStep = null;
      if (feature) {
        const step = featureOf(model, feature).steps.find((s) => s.unit === unit);
        if (step && e.type === "unit.failed") Object.assign(step, { reason: (data as { reason?: string }).reason, failedAt: Date.parse(e.time) });
        if (step) step.status = e.type === "unit.settled" ? "settled" : e.type === "unit.failed" ? "failed" : "aborted";
      }
      break;
    }
    case "tool-approval.requested": {
      const data = e.data as { unit: number; tool: string; callId: string };
      const unit = String(data.unit);
      if (model.factory.runningStep?.unit === unit) model.factory.runningStep.awaitingApproval = { callId: data.callId, tool: data.tool };
      break;
    }
    case "tool-approval.decided": {
      const data = e.data as { unit: number };
      const unit = String(data.unit);
      if (model.factory.runningStep?.unit === unit) delete model.factory.runningStep.awaitingApproval;
      break;
    }
    default:
      break;
  }
}

/** The new consumer itself (research R1/R4) — registered the same way `factory-log.ts`'s own consumer
 * already is, just later (`ownerCommand`, after `startOwner` resolves). `onBatch` lets the SSE layer (T016+)
 * forward the same events to every open connection, without a second read of the record. */
export function makeReadModelConsumer(model: ReadModel, onBatch?: (batch: readonly Event[]) => void): Consumer {
  return {
    name: "web-read-model",
    version: 1,
    mode: "effect",
    async deliver(batch) {
      for (const e of batch) fold(model, e);
      onBatch?.(batch);
    },
  };
}

/** r20 (WEB-6): the SAME projection `kiln status`'s channel op and the browser's SSE snapshot (`sse.ts`'s
 * `serializeModel`) both return — one shape, never two independently-derived ones. */
export function workshopStatusOf(model: ReadModel): unknown {
  return {
    workshop: model.workshop,
    factory: model.factory,
    features: [...model.features.values()],
    metrics: Object.fromEntries(model.metrics),
  };
}

/** `register()` is synchronous — on an already-started backbone it starts the consumer's catch-up loop in
 * the BACKGROUND and returns at once, never waiting for it. Calling this right after guarantees the first
 * browser connection's own snapshot (built from `model` directly, in `sse.ts`) actually reflects the whole
 * record on a store with real history, not a still-backfilling, partial one. Bounded only as a safety net —
 * a hang here would mean the SAME backbone every other consumer (factory-log) already relies on is stuck. */
export async function waitForCaughtUp(backbone: Backbone, name: string, timeoutMs = 30_000): Promise<void> {
  const deadline = Date.now() + timeoutMs;
  for (;;) {
    const status = (await backbone.status()).find((s) => s.name === name);
    if (!status || status.lag <= 0) return;
    if (status.failed) throw new Error(`consumer "${name}" failed while catching up at seq ${status.failed.seq}: ${status.failed.error}`);
    if (Date.now() > deadline) throw new Error(`consumer "${name}" did not catch up within ${timeoutMs}ms (lag ${status.lag})`);
    await new Promise((r) => setTimeout(r, 10));
  }
}
