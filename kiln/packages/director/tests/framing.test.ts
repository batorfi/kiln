// r29 (T016, FR-004): a framing draft is an ordinary planner unit, checked before anyone sees it.
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { openFactory, type Factory } from "#durable/factory.ts";
import { withReader } from "#durable/record/tools.ts";
import type { LaneApi, TurnInput, TurnResult, WorkersApi } from "#durable/types.ts";
import { BRIEF_HEADINGS, type FramingOutput } from "#director/framing-checks.ts";
import { FramingDraftError, runFramingUnit, scheduleFramingUnit } from "#director/framing.ts";

function fakeLane(): LaneApi {
  const held = new Set<number>();
  return { async acquire(step) { held.add(step); return { holder: step, since: Date.now() }; }, async release(step) { held.delete(step); }, holds(step) { return held.has(step); } };
}
const fakeWorkers = (turn: (i: TurnInput) => TurnResult): WorkersApi => ({ runTurn: (i) => Promise.resolve(turn(i)) });
async function withFactory(workers: WorkersApi, run: (f: Factory, store: string) => Promise<void>) {
  const dir = mkdtempSync(join(tmpdir(), "k29-framing-"));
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
const goodBrief: FramingOutput = { kind: "brief", markdown: BRIEF_HEADINGS.map((h) => `## ${h}\n- x\n`).join(""), citations: [] };

test("a framing unit is an ordinary kiln.unit with role planner, naming its kind as a recorded input", () =>
  withFactory(fakeWorkers(() => ({ kind: "done", result: goodBrief as never })), async (f, store) => {
    assert.equal((await scheduleFramingUnit(f, "fr1", "m", "/tmp", "brief", ["file:notes.md"])).status, "created");
    const tasks = await withReader(store, (r) => r.tasks({ kind: "kiln.unit" }));
    const t = tasks[0].input as unknown as { role: string; inputs: string[] };
    assert.equal(t.role, "planner");
    assert.deepEqual(t.inputs, ["framing:brief", "file:notes.md"]);
  }));

test("a clean draft is returned; a draft failing the checks, or of the wrong kind, fails loudly", async () => {
  await withFactory(fakeWorkers(() => ({ kind: "done", result: goodBrief as never })), async (f) => {
    assert.equal((await runFramingUnit(f, "fr2", "m", "/tmp", "brief")).kind, "brief");
  });
  await withFactory(fakeWorkers(() => ({ kind: "done", result: { kind: "brief", markdown: "## Problem\nx\n", citations: [] } as never })), async (f) => {
    await assert.rejects(runFramingUnit(f, "fr3", "m", "/tmp", "brief"), (e: Error) => e instanceof FramingDraftError && /fails its checks/.test(e.message));
  });
  await withFactory(fakeWorkers(() => ({ kind: "done", result: goodBrief as never })), async (f) => {
    await assert.rejects(runFramingUnit(f, "fr4", "m", "/tmp", "charter"), /returned no charter draft/);
  });
});
