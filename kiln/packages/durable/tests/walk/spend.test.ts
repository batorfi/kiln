// r63 T010 (FR-050, FR-051): a feature does not spend more than its limit, it waits instead, and what nobody can say the cost of counts as spent.
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { Factory } from "#durable/factory.ts";
import { openPlayed, sentIn } from "./support-child/feature-owner.ts";
import { approveRoadmap, openRoadmap, withRows } from "./support-child/roadmap.ts";

const near = (a: number, b: number): void => assert.ok(Math.abs(a - b) < 1e-9, `${a} is not ${b}`);
const events = async (f: Factory, type: string) => (await f.inspect()).outbox.filter((e) => e.type === type);
async function until<T>(what: () => Promise<T | undefined | null | false>): Promise<T> { for (let n = 0; n < 400; n++) { const v = await what(); if (v) return v; await new Promise((r) => setTimeout(r, 20)); } throw new Error("it did not happen"); }
const stopped = (f: Factory) => until(async () => { const s = await f.spend("retry"); return s?.stopped && s; });
async function begun(o: NonNullable<Parameters<typeof openPlayed>[1]>, limitUsd: number, run: (f: Factory, dir: string) => Promise<void>): Promise<void> {
  const dir = mkdtempSync(join(tmpdir(), "k63s-")), f = await openPlayed(dir, o);
  try { await f.ready; await withRows(f, [{ id: "retry", short: "Retry a payment" }]); await openRoadmap(f); await approveRoadmap(f, "retry", { limitUsd }); await run(f, dir); } finally { await f.close().catch(() => {}); rmSync(dir, { recursive: true, force: true }); }
}

test("the real cost takes the place of what was reserved, and the brief and the walk say the sum", () => begun({ pays: { most: 1, real: 0.25 } }, 5, async (f) => {
  const v = await f.walks.next("retry"); near(v.spend!.spentUsd, 0.5); assert.equal(v.spend!.limitUsd, 5); assert.equal(v.spend!.stopped, undefined);
  near(((await f.brief(v.openGate!.gateId))!.evidence as any).spend.spentUsd, 0.5);
}));

test("a request that could go over the limit is not sent; the step waits, a person raises the limit, and it goes on with nothing lost", () => begun({ pays: { most: 1, real: 0.6 } }, 1.5, async (f, dir) => {
  const s = await stopped(f); near(s.spentUsd, 0.6); assert.equal(s.stopped!.needsUsd, 1); assert.equal(sentIn(dir), 1);
  assert.deepEqual((await events(f, "spend.stopped")).map((e) => (e.data as any).needsUsd), [1]); assert.equal((await f.walks.state("retry")).status, "active");
  const no = async (to: number, by: string, why: RegExp) => { const r = await f.raiseLimit(`n${to}${by}`, "retry", to, by); assert.equal(r.status, "refused"); assert.match((r as { detail: string }).detail, why); };
  await no(1.5, "human@anna", /a higher one/); await no(Number.NaN, "human@anna", /JSON|amount/); await no(1e6, "human@anna", /at most/); await no(9, "script:x", /only a person/); assert.equal(sentIn(dir), 1);
  assert.equal((await f.raiseLimit("up", "retry", 1.55, "human@anna")).status, "applied"); await new Promise((r) => setTimeout(r, 150)); assert.equal(sentIn(dir), 1, "still not enough");
  assert.equal((await f.raiseLimit("up2", "retry", 3, "human@anna")).status, "applied"); assert.equal((await f.raiseLimit("up2", "retry", 3, "human@anna")).status, "repeat");
  const v = await f.walks.next("retry"); assert.equal(v.openGate?.gateKey, "1-concept"); assert.equal(sentIn(dir), 2); near(v.spend!.spentUsd, 1.2); assert.equal(v.spend!.stopped, undefined);
  assert.deepEqual((await events(f, "spend.raised")).map((e) => [e.actor, (e.data as any).fromUsd, (e.data as any).toUsd]), [["human@anna", 1.5, 1.55], ["human@anna", 1.55, 3]]); assert.equal((await events(f, "spend.stopped")).length, 1);
}));

test("stopped at the limit, a new owner waits at the same place and says so once", async () => {
  const dir = mkdtempSync(join(tmpdir(), "k63s-")), o = { pays: { most: 1, real: 0.6 } };
  try {
    const a = await openPlayed(dir, o); await a.ready; await withRows(a, [{ id: "retry", short: "R" }]); await openRoadmap(a); await approveRoadmap(a, "retry", { limitUsd: 1.5 }); await stopped(a); await a.close();
    const b = await openPlayed(dir, o); await b.ready; await new Promise((r) => setTimeout(r, 300)); assert.equal(sentIn(dir), 1); assert.equal((await events(b, "spend.stopped")).length, 1);
    await b.raiseLimit("up", "retry", 4, "human@anna"); assert.equal((await b.walks.next("retry")).openGate?.gateKey, "1-concept"); await b.close();
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test("killed after the reservation, the reserved amount counts as spent", async () => {
  const dir = mkdtempSync(join(tmpdir(), "k63s-"));
  try {
    const r = spawnSync(process.execPath, [join(import.meta.dirname, "support-child/feature-owner.ts"), dir, "feature.spend-reserved", "open", "pays"], { encoding: "utf8", timeout: 60_000 }); assert.equal(r.signal, "SIGKILL", r.stderr.slice(-800)); assert.equal(readFileSync(join(dir, "killed"), "utf8"), "feature.spend-reserved");
    const f = await openPlayed(dir, { pays: { most: 1, real: 0.25 } }); try { await f.ready; const v = await f.walks.next("retry"); near(v.spend!.spentUsd, 1.5); assert.equal(v.spend!.limitUsd, 5, "filled in"); } finally { await f.close(); }
  } finally { rmSync(dir, { recursive: true, force: true }); }
});
