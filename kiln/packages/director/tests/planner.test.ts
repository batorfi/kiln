// `packages/director/src/planner.ts` (r18 T018/T019/T020, User Story 1): a real planner unit (fake `WorkersApi`
// standing in for a real model turn — the same precedent `durable/tests/tasks/unit-worker.test.ts` already
// set for every other role) runs end to end, through to a checked draft. Proves FR-003 (an ordinary unit, the
// existing mechanism, no new task kind) together with FR-004/010-012 (exactly one draft, checked before any
// person sees it).
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { openFactory, type Factory } from "#durable/factory.ts";
import { openReader } from "#durable/library/open.ts";
import type { LaneApi, TurnInput, TurnResult, WorkersApi } from "#durable/types.ts";
import { draftFromUnitOutput, runPlannerUnit, schedulePlannerUnit, type PlannerOutput } from "#director/planner.ts";
import { readDraft } from "#director/store.ts";
import type { CommittedStateSnapshot } from "#director/checks.ts";

function fakeLane(): LaneApi {
  const held = new Set<number>();
  return {
    async acquire(step) { held.add(step); return { holder: step, since: Date.now() }; },
    async release(step) { held.delete(step); },
    holds(step) { return held.has(step); },
  };
}

function fakeWorkers(turnsOf: (input: TurnInput) => TurnResult | Promise<TurnResult>): WorkersApi {
  return { runTurn: (input) => Promise.resolve(turnsOf(input)) };
}

const EMPTY_SNAPSHOT: CommittedStateSnapshot = { roles: new Set(["worker"]), rows: new Set(["r1", "r2"]), rowOwner: new Map([["r1", "person"]]) };

async function withFactory(workers: WorkersApi, run: (f: Factory, store: string) => Promise<void>): Promise<void> {
  const dir = mkdtempSync(join(tmpdir(), "k18-planner-"));
  const store = join(dir, "s");
  const f = await openFactory({ store, lane: fakeLane(), workers });
  try {
    await f.ready;
    await run(f, store);
  } finally {
    await f.close().catch(() => {});
    rmSync(dir, { recursive: true, force: true });
  }
}

test("schedulePlannerUnit creates an ordinary kiln.unit task with role 'planner' and no roleVersion field (FR-003, FR-031, research R6)", () =>
  withFactory(fakeWorkers(() => ({ kind: "done", result: { kind: "work-plan", choices: [] } satisfies PlannerOutput })), async (f, store) => {
    const created = await schedulePlannerUnit(f, "u1", "fake-model", "/tmp");
    assert.equal(created.status, "created");
    const reader = await openReader(store);
    try {
      const tasks = await reader.tasks({ kind: "kiln.unit" });
      assert.equal(tasks.length, 1);
      const input = tasks[0].input as unknown as { role: string; roleVersion?: number };
      assert.equal(input.role, "planner");
      assert.equal("roleVersion" in input, false, "a scheduled planner unit's own spec never carries a roleVersion");
    } finally {
      await reader.close();
    }
  }));

test("a planner unit that resolves cleanly settles, and its output becomes a passing, announced draft (User Story 1 AC2)", () =>
  withFactory(
    fakeWorkers((input) => ({ kind: "done", result: { kind: "work-plan", choices: [{ reason: "order r1 before r2" }], references: { rows: ["r1", "r2"] } } satisfies PlannerOutput as never })),
    async (f) => {
      const draft = await runPlannerUnit(f, "u2", "fake-model", "/tmp", "strongest", EMPTY_SNAPSHOT);
      assert.equal(draft.kind, "work-plan");
      assert.equal(draft.role, "planner");
      assert.equal(draft.tier, "strongest");
      assert.deepEqual(draft.checked, { result: "pass", faults: [] });
    },
  ));

test("a planner unit whose draft names an unresolved role fails its check, by name, and is still stored — never silently omitted (User Story 1 AC1/AC3)", () =>
  withFactory(
    fakeWorkers(() => ({ kind: "done", result: { kind: "work-plan", choices: [{ reason: "x" }], references: { roles: ["ghost-role"] } } satisfies PlannerOutput as never })),
    async (f, store) => {
      const draft = await runPlannerUnit(f, "u3", "fake-model", "/tmp", "strongest", EMPTY_SNAPSHOT);
      assert.equal(draft.checked!.result, "fail");
      assert.deepEqual(draft.checked!.faults.map((fault) => fault.code), ["unresolved-role"]);
      const stored = await readDraft(store, draft.draftId);
      assert.deepEqual(stored!.checked, draft.checked, "a failed draft is still stored, labelled by its own checked field");
    },
  ));

test("two separately-drafted units with the same kind of defect reach the same fault code against the same snapshot (checkDraft's own purity, proven directly in checks.test.ts, holds through this seam too)", () =>
  withFactory(fakeWorkers(() => ({ kind: "done", result: { kind: "work-plan", choices: [{ reason: "x" }], references: { roles: ["ghost-role"] } } satisfies PlannerOutput as never })), async (f) => {
    const output: PlannerOutput = { kind: "work-plan", choices: [{ reason: "x" }], references: { roles: ["ghost-role"] } };
    const first = await draftFromUnitOutput(f, "9", "strongest", output, EMPTY_SNAPSHOT);
    const second = await draftFromUnitOutput(f, "10", "strongest", output, EMPTY_SNAPSHOT);
    assert.equal(first.checked!.result, second.checked!.result);
    assert.deepEqual(first.checked!.faults.map((fault) => fault.code), second.checked!.faults.map((fault) => fault.code));
  }));
