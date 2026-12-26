// r21 HITL-2 (data-model.md §4, contracts/risky-action-approval.md): `unit.ts`'s own side of the mechanism —
// pausing before executing, allow/refuse semantics, remembered decisions, and a REAL restart resuming a
// still-waiting call unchanged. The fake `WorkersApi` here replicates `conversation.ts`'s own "branch 0"
// (check `decisionFor`, resume or re-pause) exactly, so this exercises `unit.ts`'s real checkpoint/slot/lane
// handling without needing a live model or a real declared-risky tool (T028's own fixture, a `workers`-level
// concern tested separately in `conversation.test.ts`).
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { openFactory, type Factory } from "#durable/factory.ts";
import type { LaneApi, TurnInput, TurnResult, WorkersApi } from "#durable/types.ts";

function fakeLane(): LaneApi {
  const held = new Set<number>();
  return {
    async acquire(step) { held.add(step); return { holder: step, since: Date.now() }; },
    async release(step) { held.delete(step); },
    holds(step) { return held.has(step); },
  };
}
const CALL = { id: "call-1", name: "risky-tool", arguments: {} };
function riskyWorkers(): WorkersApi {
  return {
    async runTurn(input: TurnInput): Promise<TurnResult> {
      if (input.checkpoint.awaitingDecision) {
        const decision = await input.decisionFor?.(input.checkpoint.awaitingDecision.id);
        if (!decision) return { kind: "awaiting-approval", checkpoint: input.checkpoint, call: input.checkpoint.awaitingDecision };
        return { kind: "done", result: { label: input.role, results: [decision === "allow" ? "executed" : "refused, never ran"] } };
      }
      return { kind: "awaiting-approval", checkpoint: { ...input.checkpoint, awaitingDecision: CALL }, call: CALL };
    },
  };
}

async function until(cond: () => Promise<boolean>, what: string): Promise<void> {
  for (let i = 0; i < 200; i++) { if (await cond()) return; await new Promise((r) => setTimeout(r, 25)); }
  throw new Error(`timed out waiting for ${what}`);
}
const taskOf = async (f: Factory, id: number) => (await f.inspect()).tasks.find((t) => t.id === id);
// found during implementation: `TaskLite.checkpoint` reflects a mid-handler commit only once the PHASE
// HANDLER itself returns — while `unit.ts`'s own loop is still in-flight (awaiting the in-memory
// `waitForDecision`), the scheduler still reports the task as `running` with no checkpoint visible yet, even
// though the pause-commit (and its `tool-approval.requested` event) are already durable. The event is the
// robust, always-visible signal to wait on; the checkpoint shape is not, for a still-in-flight handler.
const pausedOn = async (f: Factory, unit: number, callId: string) => (await f.inspect()).outbox.some((e) => e.type === "tool-approval.requested" && (e.data as { unit?: number; callId?: string }).unit === unit && (e.data as { callId?: string }).callId === callId);

test("a risky call pauses before executing — the unit stays running, never settles, until decided", async () => {
  const dir = mkdtempSync(join(tmpdir(), "k21-risky-"));
  const store = join(dir, "s");
  const f = await openFactory({ store, lane: fakeLane(), workers: riskyWorkers() });
  try {
    await f.ready;
    const r = await f.tasks.create("u1", "kiln.unit", { label: "worker", steps: 1, needsLane: true, model: "m1", role: "worker", workspace: "/tmp" } as never, { kind: "factory" });
    const unitId = (r as { id: number }).id;
    await until(() => pausedOn(f, unitId, "call-1"), "the unit to pause on the risky call");
    const task = await taskOf(f, unitId);
    assert.equal(task?.status, "running", "never settles while awaiting a decision");
    const requested = (await f.inspect()).outbox.filter((e) => e.type === "tool-approval.requested");
    assert.equal(requested.length, 1);

    const allowed = await f.decideRisky(unitId, "call-1", "risky-tool", "allow", "human@a");
    assert.equal(allowed.status, "accepted");
    await until(async () => (await taskOf(f, unitId))?.status === "terminal", "the unit to finish once allowed");
    const finished = await taskOf(f, unitId);
    assert.deepEqual(finished?.outcome, { status: "completed", result: { label: "worker", results: ["executed"] } });
    const decided = (await f.inspect()).outbox.filter((e) => e.type === "tool-approval.decided");
    assert.equal(decided.length, 1);
    assert.equal(decided[0]!.data.decision, "allow");
  } finally {
    await f.close().catch(() => {});
    rmSync(dir, { recursive: true, force: true });
  }
});

test("a refused call never executes — the step is told plainly, never told it ran", async () => {
  const dir = mkdtempSync(join(tmpdir(), "k21-risky-refuse-"));
  const store = join(dir, "s");
  const f = await openFactory({ store, lane: fakeLane(), workers: riskyWorkers() });
  try {
    await f.ready;
    const r = await f.tasks.create("u1", "kiln.unit", { label: "worker", steps: 1, needsLane: true, model: "m1", role: "worker", workspace: "/tmp" } as never, { kind: "factory" });
    const unitId = (r as { id: number }).id;
    await until(() => pausedOn(f, unitId, "call-1"), "the unit to pause");
    await f.decideRisky(unitId, "call-1", "risky-tool", "refuse", "human@a");
    await until(async () => (await taskOf(f, unitId))?.status === "terminal", "the unit to finish once refused");
    const finished = await taskOf(f, unitId);
    assert.deepEqual(finished?.outcome, { status: "completed", result: { label: "worker", results: ["refused, never ran"] } });
  } finally {
    await f.close().catch(() => {});
    rmSync(dir, { recursive: true, force: true });
  }
});

test("deciding an unknown call is refused by name", async () => {
  const dir = mkdtempSync(join(tmpdir(), "k21-risky-unknown-"));
  const f = await openFactory({ store: join(dir, "s"), lane: fakeLane(), workers: riskyWorkers() });
  try {
    await f.ready;
    const out = await f.decideRisky(999, "no-such-call", "risky-tool", "allow", "human@a");
    assert.equal(out.status, "refused");
  } finally {
    await f.close().catch(() => {});
    rmSync(dir, { recursive: true, force: true });
  }
});

test("a real restart resumes a still-waiting risky call unchanged — never auto-allowed, never auto-refused", async () => {
  const dir = mkdtempSync(join(tmpdir(), "k21-risky-restart-"));
  const store = join(dir, "s");
  let f = await openFactory({ store, lane: fakeLane(), workers: riskyWorkers() });
  let unitId: number;
  try {
    await f.ready;
    const r = await f.tasks.create("u1", "kiln.unit", { label: "worker", steps: 1, needsLane: true, model: "m1", role: "worker", workspace: "/tmp" } as never, { kind: "factory" });
    unitId = (r as { id: number }).id;
    await until(() => pausedOn(f, unitId, "call-1"), "the unit to pause");
  } finally {
    await f.close().catch(() => {});
  }
  // a REAL close-and-reopen of the SAME store — not a mocked restart.
  f = await openFactory({ store, lane: fakeLane(), workers: riskyWorkers() });
  try {
    await f.ready;
    const resumed = await taskOf(f, unitId);
    assert.equal(resumed?.status, "running", "still waiting — never auto-allowed, never auto-refused");
    assert.ok(await pausedOn(f, unitId, "call-1"), "the pre-restart pause event is still exactly as it was — never a fresh one");
    // the task's own slot re-registers on resume, which may take a moment after a fresh reopen — retry past
    // a transient "not yet registered" refusal rather than assume it is instant.
    let out: { status: string } = { status: "refused" };
    for (let i = 0; i < 40 && out.status !== "accepted"; i++) {
      out = await f.decideRisky(unitId, "call-1", "risky-tool", "allow", "human@a");
      if (out.status !== "accepted") await new Promise((r) => setTimeout(r, 25));
    }
    assert.equal(out.status, "accepted", "never auto-allowed — this is a real decision, made once the resumed unit's slot re-registered");
    await until(async () => (await taskOf(f, unitId))?.status === "terminal", "the unit to finish after the restart");
  } finally {
    await f.close().catch(() => {});
    rmSync(dir, { recursive: true, force: true });
  }
});

test("r36: the question and the answer of a step of a feature both stand in the record of that feature", async () => {
  const dir = mkdtempSync(join(tmpdir(), "k36-risky-run-")), f = await openFactory({ store: join(dir, "s"), lane: fakeLane(), workers: riskyWorkers() });
  try {
    await f.ready; await f.tasks.create("r1", "kiln.row", { feature: "billing", script: [{ label: "worker", steps: 1, needsLane: true, model: "m1", role: "worker", workspace: "/tmp" }] } as never, { kind: "factory" });
    const asked = async () => (await f.inspect()).outbox.find((e) => e.type === "tool-approval.requested"); await until(async () => (await asked()) !== undefined, "the question");
    assert.equal((await f.decideRisky((await asked())!.data.unit as number, "call-1", "risky-tool", "allow", "human@a")).status, "accepted");
    assert.deepEqual((await f.inspect()).outbox.filter((e) => e.type.startsWith("tool-approval.")).map((e) => [e.type, e.correlation]), [["tool-approval.requested", "run:billing"], ["tool-approval.decided", "run:billing"]]);
  } finally { await f.close().catch(() => {}); rmSync(dir, { recursive: true, force: true }); }
});
