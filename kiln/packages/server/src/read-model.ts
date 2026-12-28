// `packages/server/src/read-model.ts` (r19 T014/T026/T031/T036, data-model.md §2/§5): the new, effect-mode
// `Consumer` (research R4) that folds committed events into an in-memory cache — never persisted, never a
// second source of truth (FR-013). Grouped by `Event.correlation` (`contracts/src/events/grammar.ts`'s
// `correlationOf`, unchanged) wherever one exists.
import type { Backbone } from "#durable/record/backbone.ts";
import type { Consumer } from "#durable/record/consumer.ts";
import type { Event } from "#contracts/events/types.ts";
import { openReader } from "#durable/library/open.ts";
import { fromReader, readRecord, readRun } from "#durable/record/read.ts";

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

export interface OpenGate { gateId: string; gateKey: string; feature: string | null; since: number; /** r66: a person let it wait for another feature. */ held?: true }
export interface RunningStep { unit: string; label: string; feature?: string; awaitingApproval?: { callId: string; tool: string; since?: number } }

export interface ReadModel {
  /** data-model.md §2 — single-factory this row (no `workshop`/`host` package exists yet, Assumptions). */
  workshop: { factoryCount: 1; needsAttention: boolean };
  /** r61 (research R5): the number of the last event in here. One that is delivered again is not counted again. */
  lastSeq: number;
  /** r61: every step of a feature, or its last one only. All of them are read from the record when somebody opens the feature. */
  everyStep: boolean;
  factory: {
    /** r61: every gate that waits, the oldest first. `liveGate` is the newest of them, for the page of before. */
    openGates: OpenGate[];
    running: RunningStep[];
    liveGate: { gateId: string; gateKey: string } | null;
    /** r21 (HITL-2, T031): `awaitingApproval` is set while this unit's own risky call is paused on a
     * person's decision (`tool-approval.requested`), cleared the moment it is decided — never a THIRD
     * running-step shape, just an optional overlay on the existing one. */
    runningStep: RunningStep | null;
    /** Queued (`unit.queued`), not yet started — in the order queued; data-model.md §2's own "upNext". */
    upNext: { unit: string; label: string }[];
  };
  features: Map<string, FeatureHistory>;
  /** data-model.md §5 (FR-030/031): a direct count/timestamp per real, cataloged event type — nothing derived. */
  metrics: Map<string, Metric>;
}

export function newReadModel(everyStep = false): ReadModel {
  const metrics = new Map<string, Metric>(TRACKED_METRIC_TYPES.map((t) => [t, { count: 0, lastAt: null }]));
  return {
    workshop: { factoryCount: 1, needsAttention: false },
    lastSeq: 0,
    everyStep,
    factory: { openGates: [], running: [], liveGate: null, runningStep: null, upNext: [] },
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
  if (e.seq <= model.lastSeq) return;
  if (e.seq > 0) model.lastSeq = e.seq;
  const metric = model.metrics.get(e.type); // present only for a TRACKED_METRIC_TYPES entry (pre-seeded at 0)
  if (metric) {
    metric.count += 1;
    metric.lastAt = e.time;
  }

  const feature = featureNameOf(e);

  switch (e.type) {
    case "gate.opened": {
      const data = e.data as { gateKey: string };
      gatesNow(model, [...model.factory.openGates.filter((g) => g.gateId !== e.subject), { gateId: e.subject, gateKey: data.gateKey, feature: feature ?? null, since: Date.parse(e.time) }]);
      if (feature) featureOf(model, feature).gates.push({ gateId: e.subject, gateKey: data.gateKey });
      break;
    }
    case "gate.settled": {
      const data = e.data as { move: string; decidedBy: string };
      gatesNow(model, model.factory.openGates.filter((g) => g.gateId !== e.subject));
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
      runningNow(model, [...model.factory.running.filter((r) => r.unit !== unit), { unit, label: data.label, ...(feature ? { feature } : {}) }]);
      model.factory.upNext = model.factory.upNext.filter((u) => u.unit !== unit);
      if (feature) {
        const f = featureOf(model, feature), step: StepEntry = { unit, label: data.label, status: "running" };
        f.steps = [...(model.everyStep ? f.steps.filter((s) => s.unit !== unit) : []), step]; // a step that is started again after a stop is the same step
      }
      break;
    }
    case "unit.settled":
    case "unit.failed":
    case "unit.aborted": {
      const data = e.data as { unit: number; label: string };
      const unit = String(data.unit);
      runningNow(model, model.factory.running.filter((r) => r.unit !== unit));
      model.factory.upNext = model.factory.upNext.filter((u) => u.unit !== unit); // stopped before it began
      if (feature) {
        const step = featureOf(model, feature).steps.find((s) => s.unit === unit);
        if (step && e.type === "unit.failed") Object.assign(step, { reason: (data as { reason?: string }).reason, failedAt: Date.parse(e.time) });
        if (step) step.status = e.type === "unit.settled" ? "settled" : e.type === "unit.failed" ? "failed" : "aborted";
      }
      break;
    }
    case "gate.waits": case "gate.wait-ended": // its place in the list stays, so that nothing jumps under a hand
      model.factory.openGates = model.factory.openGates.map((g) => { if (g.gateId !== e.subject) return g; const { held: _, ...rest } = g; return e.type === "gate.waits" ? { ...rest, held: true } : rest; }); break;
    case "tool-approval.requested": {
      const data = e.data as { unit: number; tool: string; callId: string };
      const step = model.factory.running.find((r) => r.unit === String(data.unit));
      if (step) step.awaitingApproval = { callId: data.callId, tool: data.tool, since: Date.parse(e.time) };
      break;
    }
    case "tool-approval.decided": {
      const data = e.data as { unit: number };
      const step = model.factory.running.find((r) => r.unit === String(data.unit));
      if (step) delete step.awaitingApproval;
      break;
    }
    default:
      break;
  }
}

function gatesNow(model: ReadModel, open: OpenGate[]): void {
  const last = open.at(-1);
  model.factory.openGates = open;
  model.factory.liveGate = last ? { gateId: last.gateId, gateKey: last.gateKey } : null;
  model.workshop.needsAttention = open.length > 0;
}
function runningNow(model: ReadModel, running: RunningStep[]): void {
  model.factory.running = running;
  model.factory.runningStep = running.at(-1) ?? null;
}

/** r61 (research R5): the whole record, once, before the consumer adds what is newer. The consumer remembers how far it read, so after a restart it alone would begin in the middle, with every count and every feature gone. */
export async function fillFromRecord(model: ReadModel, storeDir: string): Promise<void> {
  const reader = await openReader(storeDir);
  try { for await (const e of readRecord(fromReader(reader))) fold(model, e); } finally { await reader.close(); }
}
/** One feature with all its gates and steps, from the record. */
export async function historyOf(storeDir: string, feature: string): Promise<FeatureHistory | undefined> {
  const reader = await openReader(storeDir), model = newReadModel(true);
  try { for await (const e of readRun(fromReader(reader), feature)) fold(model, e); } finally { await reader.close(); }
  return model.features.get(feature);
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
      const fresh = batch.filter((e) => e.seq > model.lastSeq);
      for (const e of fresh) fold(model, e);
      if (fresh.length > 0) onBatch?.(fresh);
    },
  };
}

/** r20 (WEB-6): the SAME projection `kiln status`'s channel op and the browser's SSE snapshot (`sse.ts`'s
 * `serializeModel`) both return — one shape, never two independently-derived ones. */
export function workshopStatusOf(model: ReadModel): unknown {
  return {
    workshop: model.workshop,
    lastSeq: model.lastSeq,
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
