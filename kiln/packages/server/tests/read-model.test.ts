// `packages/server/src/read-model.ts` (r19 T014/T026/T031/T036): the new consumer, registered against a REAL
// factory, driven by REAL gate/unit events — never a synthetic Event object constructed by hand.
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { openFactory, type Factory } from "#durable/factory.ts";
import type { LaneApi, TurnInput, TurnResult, WorkersApi } from "#durable/types.ts";
import { fillFromRecord, fold, historyOf, makeReadModelConsumer, newReadModel, workshopStatusOf, type ReadModel } from "#server/read-model.ts";

async function withModel(run: (f: Factory, model: ReadModel) => Promise<void>, workers?: WorkersApi): Promise<void> {
  const dir = mkdtempSync(join(tmpdir(), "k19-read-model-"));
  const store = join(dir, "s");
  const f = await openFactory(workers ? { store, lane: fakeLane(), workers } : { store });
  const model = newReadModel();
  try {
    await f.ready;
    f.backbone.register(makeReadModelConsumer(model)); // research R1: registered AFTER the factory is already running — the tested, supported path
    await run(f, model);
  } finally {
    await f.close().catch(() => {});
    rmSync(dir, { recursive: true, force: true });
  }
}

function fakeLane(): LaneApi {
  const held = new Set<number>();
  return {
    async acquire(step) { held.add(step); return { holder: step, since: Date.now() }; },
    async release(step) { held.delete(step); },
    holds(step) { return held.has(step); },
  };
}

async function until(cond: () => boolean, what: string, tries = 400): Promise<void> {
  for (let i = 0; i < tries; i++) {
    if (cond()) return;
    await new Promise((r) => setTimeout(r, 10));
  }
  throw new Error(`timed out waiting for ${what}`);
}

test("a gate opening and settling is folded into factory.liveGate and the feature's own gate history", () => withModel(async (f, model) => {
  const opened = await f.gates.open("k-open-1", { gateId: "gate:f1:gate0:1", gateKey: "gate0", flow: "v2", brief: { kind: "roadmap" }, openedBy: "factory" });
  assert.equal(opened.status, "opened");
  await until(() => model.factory.liveGate?.gateId === "gate:f1:gate0:1", "the read model to see the open gate");
  assert.equal(model.factory.liveGate?.gateKey, "gate0");
  assert.equal(model.workshop.needsAttention, true);

  const shown = await f.brief("gate:f1:gate0:1");
  const outcome = await f.gates.submit("gate:f1:gate0:1", "k-move-1", { kind: "approve", decidedBy: "human@test", briefRef: (opened as { gate: { briefRef: string } }).gate.briefRef, stateVersion: shown!.stateVersion, admit: {} } as never);
  assert.equal(outcome.status, "committed");
  await until(() => model.factory.liveGate === null, "the read model to see the gate settle");
  assert.equal(model.workshop.needsAttention, false);

  const history = model.features.get("f1");
  assert.ok(history, "the feature's own history should exist");
  assert.equal(history!.gates[0]?.gateId, "gate:f1:gate0:1");
  assert.equal(history!.gates[0]?.decision, "approve");
  assert.equal(history!.gates[0]?.decidedBy, "human@test");
}));

test("a unit starting and settling is folded into factory.runningStep and the feature's own step history", () => withModel(async (f, model) => {
  // a scripted (steps: 1) unit settles essentially instantly in this test harness — the transient "currently
  // running" state is inherently racy to poll for directly, so this proves the END state (settled, cleared)
  // rather than trying to catch the fleeting middle one.
  await f.tasks.create("u1", "kiln.row", { feature: "f2", script: [{ label: "write-spec", steps: 1 }] } as never, { kind: "factory" });
  await until(() => model.features.get("f2")?.steps[0]?.status === "settled", "the step to settle");
  assert.equal(model.factory.runningStep, null, "nothing should still read as running once everything has settled");
  assert.deepEqual(model.factory.upNext, [], "a started (then settled) unit must be removed from upNext, never double-counted");
  const history = model.features.get("f2")!;
  assert.equal(history.steps[0]?.label, "write-spec");
}));

// r21 T031: the ONE live-view signal a browser control needs to know "this unit is paused on a risky call" —
// folded from the real `tool-approval.requested`/`tool-approval.decided` events a real pause/resume produces
// (unit.ts), never a synthetic Event built by hand (this file's own header discipline).
const RISKY_CALL = { id: "call-1", name: "risky-tool", arguments: {} };
function riskyWorkers(): WorkersApi {
  return {
    async runTurn(input: TurnInput): Promise<TurnResult> {
      if (input.checkpoint.awaitingDecision) {
        const decision = await input.decisionFor?.(input.checkpoint.awaitingDecision.id);
        if (!decision) return { kind: "awaiting-approval", checkpoint: input.checkpoint, call: input.checkpoint.awaitingDecision };
        return { kind: "done", result: { label: input.role, results: [decision] } };
      }
      return { kind: "awaiting-approval", checkpoint: { ...input.checkpoint, awaitingDecision: RISKY_CALL }, call: RISKY_CALL };
    },
  };
}

test("a risky call pausing and being decided is folded into runningStep.awaitingApproval, set then cleared (HITL-2, T031)", () => withModel(async (f, model) => {
  const r = await f.tasks.create("u1", "kiln.unit", { label: "worker", steps: 1, needsLane: true, model: "m1", role: "worker", workspace: "/tmp" } as never, { kind: "factory" });
  const unitId = (r as { id: number }).id;
  await until(() => model.factory.runningStep?.awaitingApproval?.callId === "call-1", "the read model to see the pause");
  assert.equal(model.factory.runningStep?.awaitingApproval?.tool, "risky-tool");

  const decided = await f.decideRisky(unitId, "call-1", "risky-tool", "allow", "human@a");
  assert.equal(decided.status, "accepted");
  // the SAME race the file's own earlier test already accepts (a scripted unit settles essentially
  // instantly): the fake resolves and settles in one breath, so the "decided but still running"
  // middle state is too fleeting to poll for reliably. Proven instead: the END state is clean (no
  // leftover awaitingApproval anywhere), and both real events actually committed, in order.
  await until(() => model.factory.runningStep === null, "the unit to finish once allowed");
  const types = (await f.inspect()).outbox.map((e) => e.type);
  assert.deepEqual(types.filter((t) => t === "tool-approval.requested" || t === "tool-approval.decided"), ["tool-approval.requested", "tool-approval.decided"]);
}, riskyWorkers()));

test("metrics are a direct count/timestamp of every tracked event type folded, nothing synthesized (FR-030)", () => withModel(async (f, model) => {
  await f.tasks.create("u1", "kiln.unit", { label: "bare", steps: 1 } as never, { kind: "factory" });
  await until(() => (model.metrics.get("unit.settled")?.count ?? 0) >= 1, "at least one unit.settled to be counted");
  const queued = model.metrics.get("unit.queued");
  assert.ok(queued);
  assert.equal(queued!.count, 1);
  assert.equal(typeof queued!.lastAt, "string");
}));

test("a tracked metric with zero matching events reads as an explicit 0, never blank or omitted (FR-031)", () => withModel(async (_f, model) => {
  const gateOpened = model.metrics.get("gate.opened");
  assert.ok(gateOpened, "gate.opened is one of TRACKED_METRIC_TYPES — it must be present from the start");
  assert.equal(gateOpened!.count, 0);
  assert.equal(gateOpened!.lastAt, null);
}));

test("a fresh workshop reads as idle, plainly, never implying more than the one real factory (US4 AC2/AC3, FR-021)", () => withModel(async (_f, model) => {
  assert.equal(model.workshop.factoryCount, 1);
  assert.equal(model.workshop.needsAttention, false);
  assert.equal(model.factory.liveGate, null);
  assert.equal(model.factory.runningStep, null);
}));

test("an open gate is reflected in needsAttention — the most prominent state the workshop overview can be in (US4 AC1)", () => withModel(async (f, model) => {
  await f.gates.open("k1", { gateId: "gate:f1:gate0:1", gateKey: "gate0", flow: "v2", brief: { kind: "roadmap" }, openedBy: "factory" });
  await until(() => model.workshop.needsAttention === true, "needsAttention to flip on for the open gate");
}));

test("an event type outside the tracked set (e.g. command.accepted) is never added to the metrics map at all", () => withModel(async (f, model) => {
  await f.tasks.create("u1", "kiln.unit", { label: "bare", steps: 1 } as never, { kind: "factory" });
  await until(() => (model.metrics.get("unit.settled")?.count ?? 0) >= 1, "the real work to finish");
  assert.equal(model.metrics.has("command.accepted"), false);
}));

// r61 T004 (research R5, SC-003)
const started = (unit: number, seq: number, type = "unit.started") => ({ type, seq, subject: `unit:${unit}`, time: "2026-12-24T10:00:00.000Z", correlation: "run:billing", data: { unit, label: `step ${unit}`, owner: "task:1" } }) as never;
test("after ten restarts the model says what it said before: every gate that waits, every feature, every count, and nothing twice", async () => {
  const dir = mkdtempSync(join(tmpdir(), "k61-read-model-")), store = join(dir, "s"), said: string[] = [];
  try {
    for (let i = 0; i < 11; i++) {
      const f = await openFactory({ store }), model = newReadModel(), sent: number[] = [];
      try {
        await f.ready;
        await fillFromRecord(model, store);
        f.backbone.register(makeReadModelConsumer(model, (batch) => sent.push(...batch.map((e) => e.seq))));
        if (i === 0) for (const n of [1, 2, 3]) {
          const o = await f.gates.open(`k${n}`, { gateId: `gate:f${n}:gate0:1`, gateKey: "gate0", flow: "v2", brief: { kind: "roadmap" }, openedBy: "factory" });
          if (n === 2) await f.gates.submit("gate:f2:gate0:1", "m2", { kind: "approve", decidedBy: "human@test", briefRef: (o as { gate: { briefRef: string } }).gate.briefRef, stateVersion: (await f.brief("gate:f2:gate0:1"))!.stateVersion, admit: {} } as never);
        }
        const head = (await f.backbone.status())[0]!.head;
        await until(() => model.lastSeq >= head, "the model to know the whole record");
        await until(() => model.metrics.get("gate.settled")!.count === 1, "the decided gate");
        said.push(JSON.stringify(workshopStatusOf(model)));
        assert.equal(new Set(sent).size, sent.length);
      } finally { await f.close(); }
    }
    assert.equal(new Set(said).size, 1, said.join("\n"));
    const now = JSON.parse(said[0]!);
    assert.deepEqual(now.factory.openGates.map((g: { gateId: string; feature: string }) => [g.gateId, g.feature]), [["gate:f1:gate0:1", "f1"], ["gate:f3:gate0:1", "f3"]]);
    assert.deepEqual([now.metrics["gate.opened"].count, now.features.length, now.workshop.needsAttention], [3, 3, true]);
    assert.equal((await historyOf(store, "f2"))!.gates[0]!.decision, "approve"); assert.equal(await historyOf(store, "nobody"), undefined);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});
test("an event that is delivered again is not counted again, and is not sent to a page again", async () => {
  const model = newReadModel(), sent: number[] = [], c = makeReadModelConsumer(model, (b) => sent.push(...b.map((e) => e.seq)));
  await c.deliver!([started(1, 1), started(1, 2, "unit.settled")], new AbortController().signal); await c.deliver!([started(1, 2, "unit.settled"), started(2, 3)], new AbortController().signal); await c.deliver!([started(2, 3)], new AbortController().signal);
  assert.deepEqual(sent, [1, 2, 3]); assert.deepEqual([model.metrics.get("unit.started")!.count, model.metrics.get("unit.settled")!.count, model.lastSeq], [2, 1, 3]);
});
test("one gate that is decided does not hide another that waits, and two steps can run at once", () => {
  const model = newReadModel(), gate = (type: string, id: string, seq: number) => fold(model, { type, seq, subject: `gate:${id}:gate0:1`, time: "2026-12-24T10:00:00.000Z", correlation: `run:${id}`, data: { gateKey: "gate0", move: "approve", decidedBy: "human@a" } } as never);
  gate("gate.opened", "a", 1); gate("gate.opened", "b", 2); gate("gate.settled", "b", 3);
  assert.deepEqual([model.factory.liveGate?.gateId, model.workshop.needsAttention], ["gate:a:gate0:1", true]); gate("gate.settled", "a", 4); assert.deepEqual([model.factory.liveGate, model.workshop.needsAttention], [null, false]);
  fold(model, started(1, 5)); fold(model, started(2, 6)); fold(model, started(2, 7, "unit.settled")); assert.equal(model.factory.runningStep?.unit, "1");
  assert.equal(model.features.get("billing")!.steps.length, 1, "the model keeps the last step; the others are in the record");
  fold(model, started(3, 8, "unit.queued")); fold(model, started(3, 9, "unit.aborted")); assert.deepEqual(model.factory.upNext, [], "a step that was stopped before it began does not wait for ever");
});
