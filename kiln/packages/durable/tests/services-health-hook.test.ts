// r27 (research.md R4, FR-014/FR-027): `tasks/row.ts`'s own `awaitHold` — consults `services.health?.shouldHold
// (feature)` before a walk phase dispatches; with the port absent it never holds (the SAME degrade-gracefully
// convention every other optional `Services` port already follows).
import { test } from "node:test";
import assert from "node:assert/strict";
import { awaitHold } from "#durable/tasks/row.ts";
import type { Services } from "#durable/services.ts";

test("with no health port, awaitHold resolves immediately — it never holds", async () => {
  const controller = new AbortController();
  const s = {} as Services;
  const t0 = Date.now();
  await awaitHold(s, "f1", controller.signal, 1000);
  assert.ok(Date.now() - t0 < 200, "should not have waited at all");
});

test("with the port present and shouldHold answering null, awaitHold resolves immediately", async () => {
  const controller = new AbortController();
  const s = { health: { shouldHold: () => null } } as Services;
  const t0 = Date.now();
  await awaitHold(s, "f1", controller.signal, 1000);
  assert.ok(Date.now() - t0 < 200);
});

test("with shouldHold answering a hold, awaitHold genuinely waits and polls again — resolving only once it clears", async () => {
  const controller = new AbortController();
  let held = true;
  const calls: string[] = [];
  const s = { health: { shouldHold: (feature: string) => { calls.push(feature); return held ? "hold" : null; } } } as Services;
  const done = awaitHold(s, "f1", controller.signal, 5);
  setTimeout(() => { held = false; }, 15);
  await done;
  assert.ok(calls.length >= 2, "should have polled more than once while held");
  assert.ok(calls.every((f) => f === "f1"));
});

test("aborting the signal ends the wait at once, even while still held", async () => {
  const controller = new AbortController();
  const s = { health: { shouldHold: () => "pause" as const } } as Services;
  const done = awaitHold(s, "f1", controller.signal, 10_000);
  const t0 = Date.now();
  setTimeout(() => controller.abort(), 20);
  await done;
  assert.ok(Date.now() - t0 < 500, "abort should end the wait long before the poll interval");
});
