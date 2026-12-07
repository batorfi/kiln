// `packages/server/src/read-model.ts` (r19 T014/T026/T031/T036): the new consumer, registered against a REAL
// factory, driven by REAL gate/unit events — never a synthetic Event object constructed by hand.
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { openFactory, type Factory } from "#durable/factory.ts";
import { makeReadModelConsumer, newReadModel, type ReadModel } from "#server/read-model.ts";

async function withModel(run: (f: Factory, model: ReadModel) => Promise<void>): Promise<void> {
  const dir = mkdtempSync(join(tmpdir(), "k19-read-model-"));
  const store = join(dir, "s");
  const f = await openFactory({ store });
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
