// r43 T027 (FR-006, research.md R7): what KILN processes on one machine tell each other, and what follows from it for a space, a factory and the model's memory.
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, readdirSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { openFactory } from "#durable/factory.ts";
import { behindOthers, giveWay, openHostLane, type HostLane } from "#lane/giving-way.ts";
import { createKilnProvider } from "#lane/kiln-provider.ts";
import { createLane } from "#lane/lane-task.ts";
import { createResidency, ResidencyBudgetError } from "#lane/residency.ts";

async function withHost(run: (dir: string, open: (name: string, o?: { pid?: number; now?: () => number }) => HostLane) => Promise<void>): Promise<void> {
  const dir = mkdtempSync(join(tmpdir(), "r43-host-")), opened: HostLane[] = [];
  try {
    await run(dir, (name, o) => { const h = openHostLane(dir, name, o); opened.push(h); return h; });
  } finally {
    for (const h of opened) h.close();
    rmSync(dir, { recursive: true, force: true });
  }
}
/** The number of a process that has ended. */
const gone = (): number => spawnSync(process.execPath, ["-e", ""]).pid;

/** An Ollama that keeps a list of loaded models. */
async function withOllama(sizes: Record<string, number>, run: (loaded: Set<string>) => Promise<void>): Promise<void> {
  const loaded = new Set<string>(), original = globalThis.fetch;
  const json = (body: unknown): Response => new Response(JSON.stringify(body));
  globalThis.fetch = (async (url: string | URL | Request, init?: RequestInit) => {
    const u = String(url);
    if (u.endsWith("/api/tags")) return json({ models: Object.entries(sizes).map(([name, size]) => ({ name, size })) });
    if (u.endsWith("/api/ps")) return json({ models: [...loaded].map((name) => ({ name })) });
    const body = JSON.parse(String(init!.body)) as { model: string; keep_alive: number };
    if (body.keep_alive === 0) loaded.delete(body.model); else loaded.add(body.model);
    return json({ done: true, done_reason: "load" });
  }) as typeof fetch;
  try { await run(loaded); } finally { globalThis.fetch = original; }
}

test("a space waits while a factory has work, goes on when it has none, and says once that it waits", () => withHost(async (_dir, open) => {
  const factory = open("shop"), space = open("explore");
  assert.deepEqual(await giveWay(space), { waited: false });
  factory.work(true);
  let parked = 0, done = false;
  const waiting = giveWay(space, { everyMs: 5, parked: async () => { parked++; } }).then((r) => { done = true; return r; });
  await new Promise((r) => setTimeout(r, 50));
  assert.equal(done, false);
  factory.work(false);
  assert.deepEqual(await waiting, { waited: true });
  assert.equal(parked, 1);
}));

test("a wait ends when it is aborted", () => withHost(async (_dir, open) => {
  const factory = open("shop"), space = open("explore"), stop = new AbortController();
  factory.work(true);
  const waiting = giveWay(space, { everyMs: 60_000, signal: stop.signal });
  stop.abort(new Error("closing"));
  await assert.rejects(waiting, /closing/);
}));

test("the file of a process that is gone, one nobody renews and one that is not ours are not waited for", () => withHost(async (dir, open) => {
  const space = open("explore");
  open("killed", { pid: gone() }).work(true);
  open("old", { now: () => Date.now() - 10 * 60_000 }).work(true);
  writeFileSync(join(dir, "lane", "1-abc.json"), "{ not json");
  writeFileSync(join(dir, "lane", "2-abc.json"), JSON.stringify({ pid: process.pid, work: true }));
  assert.equal(space.mustWait(), false);
}));

test("only the owner can read the files, and closing removes them", () => withHost(async (dir, open) => {
  const h = open("shop");
  const [file] = readdirSync(join(dir, "lane"));
  assert.equal(statSync(join(dir, "lane", file)).mode & 0o077, 0);
  assert.equal(statSync(join(dir, "lane")).mode & 0o077, 0);
  h.close();
  assert.deepEqual(readdirSync(join(dir, "lane")), []);
}));

test("the lane says that it has work from the first request to the last release, and never for background work", async () => {
  const dir = mkdtempSync(join(tmpdir(), "r43-lane-")), said: boolean[] = [];
  const lane = createLane({ onWork: (b) => { if (said.at(-1) !== b) said.push(b); } });
  const f = await openFactory({ store: join(dir, "s"), lane: lane.api, tasks: lane.kinds });
  try {
    await f.ready;
    said.length = 0;
    await lane.api.acquire(9, { background: true });
    assert.equal(said.includes(true), false);
    const waits = lane.api.acquire(1);
    assert.deepEqual(said, [false, true], "it waits behind background work, and says so");
    await lane.api.release(9);
    await waits;
    const second = lane.api.acquire(2);
    await lane.api.release(1);
    await second;
    assert.deepEqual(said, [false, true], "no gap between two pieces of work");
    await lane.api.release(2);
    assert.deepEqual(said, [false, true, false]);
  } finally {
    await f.close();
    rmSync(dir, { recursive: true, force: true });
  }
});

test("a request waits for its turn before the reply, also when the step already has the lane", async () => {
  const order: string[] = [];
  const lane = { holds: () => true } as unknown as Parameters<typeof createKilnProvider>[0];
  const provider = createKilnProvider(lane, async (model) => { order.push(`before ${model}`); });
  await provider.requestThroughLane({ step: 1, model: "m", call: async () => { order.push("reply"); } });
  assert.deepEqual(order, ["before m", "reply"]);
});

test("two processes share a model: neither takes the other's for a stranger, nor unloads it under the other", () => withHost((_dir, open) => withOllama({ m: 10, n: 10 }, async (loaded) => {
  const factory = createResidency({ budgetBytes: 100, host: open("shop") }), space = createResidency({ budgetBytes: 100, host: open("explore") });
  await space.load("m");
  assert.equal(await factory.reconcile("n"), null, "the space's model is not outside KILN");
  await factory.load("m");
  assert.deepEqual(await space.unload("m"), { unloaded: false });
  assert.deepEqual([...loaded], ["m"]);
  assert.deepEqual(await factory.unload("m"), { unloaded: true });
  assert.deepEqual([...loaded], []);
})));

test("a model nobody at KILN loaded is still reported, and one that a killed process left is unloaded", () => withHost((dir, open) => withOllama({ m: 10, x: 10 }, async (loaded) => {
  open("killed", { pid: gone() }).models(["m"]);
  const r = createResidency({ budgetBytes: 100, host: open("shop") });
  loaded.add("m");
  assert.equal(await r.reconcile("other"), null);
  assert.deepEqual([...loaded], []);
  assert.equal(readdirSync(join(dir, "lane")).filter((f) => f.endsWith(".json")).length, 1, "its file is gone too");
  loaded.add("x");
  assert.equal((await r.reconcile("other"))?.model, "x");
})));

test("the budget is one for the machine: a load waits until another process gives the memory back, and refuses if it does not", () => withHost((_dir, open) => withOllama({ m: 60, n: 60 }, async () => {
  const space = createResidency({ budgetBytes: 100, host: open("explore") }), factory = createResidency({ budgetBytes: 100, host: open("shop") });
  await space.load("m");
  const strict = createResidency({ budgetBytes: 100, host: open("other"), sharedWaitMs: 1 });
  await assert.rejects(strict.load("n"), ResidencyBudgetError);
  const waits = factory.load("n");
  await new Promise((r) => setTimeout(r, 50));
  await space.unload("m");
  assert.deepEqual(await waits, { loaded: true });
})));

test("r44: background work of a factory waits for the feature work of another one, and gives way to it after its reply; feature work itself does not wait", async () => {
  const dir = mkdtempSync(join(tmpdir(), "k44-lane-")), mine = openHostLane(dir, "billing"), other = openHostLane(dir, "orders-api"), asked: number[] = [];
  try {
    const api = behindOthers({ start: async () => {}, acquire: async (step) => { asked.push(step); return { holder: step, since: 0 }; }, release: async () => {}, holds: (step) => step === 7, contended: () => false }, mine, 5);
    other.work(true); const background = api.acquire(7, { background: true }); await api.acquire(1, {}); await new Promise((r) => setTimeout(r, 40)); assert.deepEqual(asked, [1], "only feature work goes on");
    assert.deepEqual([api.contended!(7), api.contended!(8)], [true, false]); other.work(false); await background; assert.deepEqual(asked, [1, 7]); assert.equal(api.contended!(7), false);
    other.work(true); const stop = new AbortController(), gone = api.acquire(9, { background: true, signal: stop.signal }); stop.abort(); await assert.rejects(gone); assert.deepEqual(asked, [1, 7]);
  } finally { mine.close(); other.close(); rmSync(dir, { recursive: true, force: true }); }
});
