// r34 T008 (research.md R3): background requests on the one lane — ordinary work always goes first, a held lane is waited for, and a holder can see that ordinary work is waiting.
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { openFactory, type Factory } from "#durable/factory.ts";
import { createLane, LaneError } from "../src/lane-task.ts";

type Api = ReturnType<typeof createLane>["api"];
const pending = (p: Promise<unknown>): Promise<boolean> => Promise.race([p.then(() => false, () => false), new Promise<boolean>((r) => setTimeout(() => r(true), 60))]);

async function withStore(run: (open: (before?: (api: Api) => void) => Promise<{ api: Api; close(): Promise<void> }>) => Promise<void>): Promise<void> {
  const dir = mkdtempSync(join(tmpdir(), "k34lane-"));
  const opened: Factory[] = [];
  try {
    await run(async (before) => {
      const lane = createLane();
      before?.(lane.api);
      const f = await openFactory({ store: join(dir, "s"), lane: lane.api, tasks: lane.kinds });
      opened.push(f);
      await f.ready;
      return { api: lane.api, close: () => f.close() };
    });
  } finally {
    for (const f of opened) await f.close().catch(() => {});
    rmSync(dir, { recursive: true, force: true });
  }
}
const log = (order: number[], step: number, p: Promise<unknown>) => p.then(() => { order.push(step); });

test("ordinary work goes before background work that asked earlier; background is first asked, first served", () => withStore(async (open) => {
  const { api } = await open();
  await api.acquire(1);
  const order: number[] = [];
  const waits = [log(order, 10, api.acquire(10, { background: true })), log(order, 11, api.acquire(11, { background: true })), log(order, 2, api.acquire(2)), log(order, 3, api.acquire(3))];
  for (const [i, step] of [1, 2, 3, 10].entries()) {
    await api.release(step);
    await waits[[2, 3, 0, 1][i]];
  }
  assert.deepEqual(order, [2, 3, 10, 11]);
}));

test("contended() is true only for the holder, and only while ORDINARY work waits", () => withStore(async (open) => {
  const { api } = await open();
  await api.acquire(10, { background: true });
  assert.equal(api.contended!(10), false);
  const other = api.acquire(11, { background: true });
  assert.equal(api.contended!(10), false, "another background request is not a reason to give way");
  const stop = new AbortController();
  const gone = api.acquire(1, { signal: stop.signal });
  assert.equal(api.contended!(10), true);
  assert.equal(api.contended!(1), false, "a waiting step does not hold the lane");
  stop.abort();
  await assert.rejects(gone, LaneError);
  assert.equal(api.contended!(10), false, "a request that stopped waiting no longer counts");
  await api.release(10);
  await other;
}));

test("background work waits while the lane is held, also after a restart, until an ordinary request ends the hold", () => withStore(async (open) => {
  const first = await open();
  await first.api.acquire(1, { hold: true });
  await first.api.release(1);
  assert.equal(await pending(first.api.acquire(10, { background: true })), true);
  await first.close();
  const { api } = await open();
  const bg = api.acquire(10, { background: true });
  assert.equal(await pending(bg), true, "the hold is a stored fact: it survives the restart");
  await api.acquire(2);
  await api.release(2);
  assert.equal((await bg).holder, 10);
}));

test("requests made before the lane has started: ordinary work first, background last, each by task id", () => withStore(async (open) => {
  const order: number[] = [];
  let waits: Promise<unknown>[] = [];
  const { api } = await open((early) => {
    const ask = (step: number, background: boolean) => early.acquire(step, { background }).then(async () => { order.push(step); await early.release(step); });
    waits = [ask(4, true), ask(9, false), ask(3, true), ask(8, false)];
  });
  await Promise.all(waits);
  assert.deepEqual(order, [8, 9, 3, 4]);
  assert.equal(api.holds!(4), false);
}));

test("a background request that is aborted while waiting is skipped", () => withStore(async (open) => {
  const { api } = await open();
  await api.acquire(1);
  const stop = new AbortController();
  const gone = api.acquire(10, { background: true, signal: stop.signal });
  const behind = api.acquire(11, { background: true });
  stop.abort();
  await assert.rejects(gone, LaneError);
  await api.release(1);
  assert.equal((await behind).holder, 11);
}));
