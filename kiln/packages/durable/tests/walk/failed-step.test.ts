// A failed step used to end the walk without a word: nothing in the record, and whoever waited for the next gate waited for ever.
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { openFactory } from "#durable/factory.ts";
import { createLane } from "#lane/lane-task.ts";
import { INTERFACE, approveAll, drive } from "./support.ts";

test("a failed step is in the record with its reason, and whoever waits for the next gate is told", async () => {
  const dir = mkdtempSync(join(tmpdir(), "failed-step-"));
  const workers = { runTurn: async () => { throw new Error(`no such tool ${"x".repeat(400)}`); } };
  const lane = createLane();
  const f = await openFactory({ store: join(dir, "s"), lane: lane.api, tasks: lane.kinds, workers: workers as never });
  try {
    await f.ready;
    const role = { role: "worker", model: "m" };
    await f.walks.admit("k1", "billing", { ...INTERFACE, script: { real: { roles: { author: role, workers: role, judge: role }, workspace: dir } } } as never);
    const d = await drive(f, "billing", approveAll, 20);
    assert.equal(d.last.status, "failed");
    assert.equal(d.last.openGate, null);
    const failed = (await f.inspect()).outbox.filter((e) => e.type === "unit.failed");
    assert.equal(failed.length, 1);
    const data = failed[0].data as { label: string; reason: string };
    assert.match(data.label, /^author:1-concept:1$/);
    assert.match(data.reason, /^no such tool x+$/);
    assert.equal(data.reason.length, 300);
    assert.equal((await f.walks.move("billing", "k2", { kind: "reject", target: "1-concept", note: "again", decidedBy: "person:a" } as never)).status, "refused");
  } finally {
    await f.close().catch(() => {});
    rmSync(dir, { recursive: true, force: true });
  }
});

test("a step that used up its replies has failed: no gate opens on half a work (r63 T003)", async () => {
  const dir = mkdtempSync(join(tmpdir(), "out-of-rounds-"));
  const lane = createLane(), workers = { runTurn: async () => ({ kind: "done", result: { label: "worker", results: ["half"], outOfRounds: 60 } }) };
  const f = await openFactory({ store: join(dir, "s"), lane: lane.api, tasks: lane.kinds, workers: workers as never });
  try {
    await f.ready;
    const role = { role: "worker", model: "m" };
    await f.walks.admit("k1", "billing", { ...INTERFACE, script: { real: { roles: { author: role, workers: role, judge: role }, workspace: dir } } } as never);
    const d = await drive(f, "billing", approveAll, 20);
    assert.equal(d.last.status, "failed");
    const all = (await f.inspect()).outbox;
    assert.match(String((all.find((e) => e.type === "unit.failed")!.data as { reason: string }).reason), /not finished after 60 replies/);
    assert.equal(all.some((e) => e.type === "unit.settled"), false);
  } finally { await f.close().catch(() => {}); rmSync(dir, { recursive: true, force: true }); }
});
