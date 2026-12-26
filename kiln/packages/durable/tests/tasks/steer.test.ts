// r21 HITL-1 (data-model.md §3, contracts/steering.md): refuses a judge role or a non-running unit, by name,
// before any write; otherwise queues the message, appended-only, recorded under the sender's name.
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { openFactory, type Factory } from "#durable/factory.ts";
import type { LaneApi, Refusal, TurnInput, TurnResult, WorkersApi } from "#durable/types.ts";

function fakeLane(): LaneApi {
  const held = new Set<number>();
  return {
    async acquire(step) { held.add(step); return { holder: step, since: Date.now() }; },
    async release(step) { held.delete(step); },
    holds(step) { return held.has(step); },
  };
}
/** Never resolves until `release()` is called — keeps the unit genuinely `running` for the test's own duration. */
function hangingWorkers(): { workers: WorkersApi; release(result: TurnResult): void } {
  let release!: (r: TurnResult) => void;
  const pending = new Promise<TurnResult>((r) => (release = r));
  return { workers: { runTurn: (_input: TurnInput) => pending }, release };
}

async function withFactory(workers: WorkersApi, run: (f: Factory) => Promise<void>): Promise<void> {
  const dir = mkdtempSync(join(tmpdir(), "k21-steer-"));
  const f = await openFactory({ store: join(dir, "s"), lane: fakeLane(), workers });
  try {
    await f.ready;
    await run(f);
  } finally {
    await f.close().catch(() => {});
    rmSync(dir, { recursive: true, force: true });
  }
}
async function until(cond: () => Promise<boolean>, what: string): Promise<void> {
  for (let i = 0; i < 200; i++) { if (await cond()) return; await new Promise((r) => setTimeout(r, 25)); }
  throw new Error(`timed out waiting for ${what}`);
}
const statusOf = async (f: Factory, id: number) => (await f.inspect()).tasks.find((t) => t.id === id)?.status;

test("steering a running, non-judge unit queues the message, recorded under the sender's name", async () => {
  const hang = hangingWorkers();
  await withFactory(hang.workers, async (f) => {
    const r = await f.tasks.create("u1", "kiln.unit", { label: "worker", steps: 1, needsLane: true, model: "m1", role: "worker", workspace: "/tmp" } as never, { kind: "factory" });
    const unitId = (r as { id: number }).id;
    await until(async () => (await statusOf(f, unitId)) === "running", "the unit to be running");
    const out = await f.steer(unitId, "focus on the error path", "human@a");
    assert.equal(out.status, "accepted");
    const events = (await f.inspect()).outbox.filter((e) => e.type === "unit.steered");
    assert.equal(events.length, 1);
    assert.equal(events[0]!.actor, "human@a");
    hang.release({ kind: "done", result: { label: "worker", results: ["ok"] } });
    await until(async () => (await statusOf(f, unitId)) === "terminal", "the unit to finish");
  });
});

test("steering a judge role is refused by name, before any write", async () => {
  const hang = hangingWorkers();
  await withFactory(hang.workers, async (f) => {
    const r = await f.tasks.create("u1", "kiln.unit", { label: "judge", steps: 1, needsLane: true, model: "m1", role: "code-reviewer", workspace: "/tmp" } as never, { kind: "factory" });
    const unitId = (r as { id: number }).id;
    await until(async () => (await statusOf(f, unitId)) === "running", "the unit to be running");
    const out = (await f.steer(unitId, "approve it anyway", "human@a")) as Refusal;
    assert.equal(out.reason, "invalid-move");
    assert.match(out.detail ?? "", /judge role/);
    const events = (await f.inspect()).outbox.filter((e) => e.type === "unit.steered");
    assert.equal(events.length, 0, "nothing was ever written");
    hang.release({ kind: "done", result: { label: "code-reviewer", results: ["approve"], verdict: "approve" } });
  });
});

test("steering a unit that already settled is refused by name", async () => {
  await withFactory({ runTurn: async (input) => ({ kind: "done", result: { label: input.role, results: ["ok"] } }) }, async (f) => {
    const r = await f.tasks.create("u1", "kiln.unit", { label: "worker", steps: 1, needsLane: true, model: "m1", role: "worker", workspace: "/tmp" } as never, { kind: "factory" });
    const unitId = (r as { id: number }).id;
    await until(async () => (await statusOf(f, unitId)) === "terminal", "the unit to settle");
    const out = (await f.steer(unitId, "too late", "human@a")) as Refusal;
    assert.equal(out.reason, "invalid-move");
    assert.match(out.detail ?? "", /not currently running/);
  });
});

test("r36: a word to a step of a feature stands in the record of that feature, and not in a run of its own", async () => {
  const hang = hangingWorkers();
  await withFactory(hang.workers, async (f) => {
    await f.tasks.create("r1", "kiln.row", { feature: "billing", script: [{ label: "worker", steps: 1, needsLane: true, model: "m1", role: "worker", workspace: "/tmp" }] } as never, { kind: "factory" });
    const unit = async () => (await f.inspect()).tasks.find((t) => t.kind === "kiln.unit" && t.status === "running"); await until(async () => (await unit()) !== undefined, "the unit to be running");
    assert.equal((await f.steer((await unit())!.id, "focus on the error path", "human@a")).status, "accepted");
    assert.deepEqual((await f.inspect()).outbox.filter((e) => e.type === "unit.steered").map((e) => e.correlation), ["run:billing"]);
    hang.release({ kind: "done", result: { label: "worker", results: ["ok"] } });
  });
});
