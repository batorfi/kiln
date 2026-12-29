// r69 T020 (FR-001 to FR-012, FR-015, SC-006, SC-007): one step as a person looks at it, read from a real store of a feature with played models, by the function that the browser and the terminal ask.
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { featureOfStep, featureRecord } from "#server/records.ts";
import { makeCourses } from "#server/insight/course.ts";
import { atWork, stepView, type StepView } from "#server/insight/step-view.ts";
import { begun, events, ME, next } from "../../durable/tests/walk/support-child/building.ts";

const until = async <T>(what: () => Promise<T | null | undefined | false>): Promise<T> => { for (let i = 0; i < 300; i++) { const x = await what(); if (x) return x; await new Promise((r) => setTimeout(r, 15)); } throw new Error("it did not come"); };
interface At { store: string; hostDir: string; factory: string; view(unit: number, o?: { after?: number; running?: boolean; now?: number }): Promise<StepView | null>; units(): Promise<{ unit: number; label: string; state: string }[]>; working(): Promise<number[]> }
const at = (dir: () => string, hostDir: string): At => { const q = () => ({ store: join(dir(), "s"), hostDir, factory: "shop", feature: "retry" }); return { ...q, get store() { return join(dir(), "s"); }, hostDir, factory: "shop", view: (unit, o = {}) => stepView({ ...q(), unit, me: ME, ...o }), units: async () => { const r = (await featureRecord(q()))!; return r.steps.map((s) => ({ unit: s.unit, label: r.labels.get(s.unit)!, state: s.state })); }, working: async () => atWork({ ...q(), record: (await featureRecord(q()))! }) } as At; };
/** The folder is only known once the feature has begun, so it is found by what the played worker is told. */
async function shop(o: Parameters<typeof begun>[1], run: (x: At, f: Parameters<Parameters<typeof begun>[0]>[0]) => Promise<void>, during?: (x: At, f: Parameters<Parameters<typeof begun>[0]>[0]) => Promise<void>): Promise<void> {
  const hostDir = mkdtempSync(join(tmpdir(), "k69-view-")); let dir = ""; const x = at(() => dir, hostDir);
  try { await begun(async (f) => run(x, f), { ...o, courses: makeCourses(hostDir), where: (d: string) => { dir = d; }, ...(during ? { during: (f) => during(x, f) } : {}) }); } finally { rmSync(hostDir, { recursive: true, force: true }); }
}

test("a worker at work: what it was given, what it does now, and that it can be told something and stopped", async () => {
  let seen = false; await shop({ hangs: (r, n) => r === "worker" && n === 1 && !seen }, async (x) => { const all = await x.units(), one = all.find((u) => u.label === "workers:6-review:T001")!, v = (await x.view(one.unit))!; assert.equal(v.state, "ended"); assert.equal(v.stoppedBy, "you"); assert.equal(v.canStop, false); assert.equal(v.tries.length, 1); }, async (x, f) => {
    const unit = await until(async () => (await x.units()).find((u) => u.label === "workers:6-review:T001" && u.state === "runs")?.unit), v = await until(async () => { const y = await x.view(unit); return y?.now?.does === "says" ? y : null; });
    assert.equal(await featureOfStep(x.store, unit), "retry"); assert.equal(v.featureName, "Retry a payment"); assert.deepEqual([v.role, v.judge, v.kiln, v.canSay, v.canStop, v.works], ["worker", false, false, true, true, true]); assert.equal(v.gate?.name, "Code review"); assert.equal(v.now!.tail, "half a thought"); assert.ok(v.given.length > 0);
    const l = v.limits; assert.deepEqual([l.replies, l.time!.near, l.time!.most, l.tokens, l.money!.most, l.money!.near, l.money!.stopped], [{ used: 48, most: 60, near: true }, false, 100_000, { used: 4, most: 1000, near: false }, 5, false, false], "a warning from four fifths on"); assert.equal((await x.view(unit, { now: l.time!.since + 80_000 }))!.limits.time!.near, true);
    assert.deepEqual(await x.working(), [unit]);
    assert.ok(v.course.lines.some((l) => l.k === "text")); const again = (await x.view(unit, { after: v.course.next }))!; assert.deepEqual(again.course.lines, []); assert.equal((await x.view(unit, { running: false }))!.canSay, false); assert.equal(await x.view(9999), null);
    await f.steer(unit, "use the settings", ME); assert.deepEqual((await x.view(unit))!.words.map((w) => [w.text, w.by, w.state]), [["use the settings", "you", "waits"]]); seen = true; await f.stopUnit(unit, ME); await until(async () => (await x.view(unit))!.state === "ended"); assert.equal((await x.view(unit))!.words[0]!.state, "not read");
  });
});
test("a command that KILN runs for a task stands in the course of that task, which counts as working meanwhile", async () => {
  let go: () => void = () => {}; const wait = new Promise<void>((r) => (go = r)); let n = 0;
  await shop({ wait: () => (++n === 3 ? wait : Promise.resolve()) }, async (x) => {
    const all = await x.units(), v = (await x.view(all.find((u) => u.label === "workers:6-review:T002")!.unit))!; assert.equal(v.works, false); assert.equal(v.now, null); assert.ok(v.course.lines.some((l) => l.k === "ran" && l.exit === 0)); assert.deepEqual(v.course.lines.map((l) => l.k).filter((k) => k !== "wait" && k !== "said"), ["begin", "end", "run", "ran"]);
  }, async (x) => { const unit = await until(async () => { const u = await x.working(); return u.length === 1 && n === 3 ? u[0] : null; }), v = await until(async () => { const y = await x.view(unit); return y?.now?.does === "runs" ? y : null; }); assert.equal(v.state, "done"); assert.deepEqual([v.works, v.canStop, v.canSay], [true, true, false]); assert.equal(v.now!.path, "npm test"); go(); });
});
test("a step whose model's host is busy says when it asks again", async () => {
  let seen = false; await shop({ hangs: (r, n) => r === "worker" && n === 1 && !seen }, async () => {}, async (x, f) => {
    const unit = await until(async () => (await x.units()).find((u) => u.label === "workers:6-review:T001" && u.state === "runs")?.unit), had = await until(async () => { const y = await x.view(unit); return y?.now ? y : null; }), at = had.now!.since + 1000;
    makeCourses(x.hostDir, { now: () => at }).note({ factory: "shop", feature: "retry", unit }, { k: "wait", for: "host", ms: 120_000 }); const n = (await x.view(unit))!.now!; assert.deepEqual([n.does, n.for, n.since, n.again], ["waits", "host", at, at + 120_000]); seen = true; await f.stopUnit(unit, ME);
  });
});
test("a judge: that it judges, and none of its words before it has decided; all of them after", async () => {
  let judge = 0, free: () => void = () => {}; const wait = new Promise<void>((r) => (free = r));
  await shop({ hangs: (r) => r === "code-reviewer" && judge++ === 0 }, async (x) => { const all = (await x.units()).filter((u) => u.label.startsWith("judge:6-review") || u.label.startsWith("review:6-review")); const v = (await x.view(all.at(-1)!.unit))!; assert.equal(v.judge, true); assert.equal(JSON.stringify(v).includes("half a thought"), false, "it was stopped, so it never decided"); assert.equal(v.course.held, true); free(); await wait; }, async (x, f) => {
    const unit = await until(async () => (await x.units()).find((u) => /6-review/.test(u.label) && !/^workers/.test(u.label) && u.state === "runs")?.unit), v = await until(async () => { const y = await x.view(unit); return y && y.course.lines.some((l) => l.held) ? y : null; });
    assert.deepEqual([v.judge, v.decided, v.canSay, v.canStop], [true, false, false, true]); assert.equal(JSON.stringify(v).includes("half a thought"), false); await f.stopUnit(unit, ME); await until(async () => (await x.view(unit))!.state === "ended");
  });
});
