// r69 T010, T015 (FR-001, FR-013, FR-014, US4): a person stops a step of a feature. It stands still then, with the ways on that every stop has; what is finished stays; a judge begins from nothing. And the commands that KILN runs stand in the course of what they belong to.
import { test } from "node:test";
import assert from "node:assert/strict";
import type { CourseLine } from "#contracts/course.ts";

import type { CourseApi } from "#durable/types.ts";
import { begun, built, events, linesIn, ME, next, turnsOf } from "./support-child/building.ts";
import { join } from "node:path";

type Noted = CourseLine & { unit: number; held?: true };
const notes = (): { lines: Noted[]; courses: CourseApi } => { const lines: Noted[] = []; return { lines, courses: { note: (s, l) => { assert.equal(s.factory, "shop"); assert.equal(s.feature, "retry"); lines.push({ ...l, unit: s.unit } as Noted); } } }; };
const until = async (what: () => unknown): Promise<void> => { for (let i = 0; i < 300; i++) { if (await what()) return; await new Promise((r) => setTimeout(r, 15)); } throw new Error("it did not come"); };

test("a task of the build is stopped: finished tasks stay, the feature waits for a person, and goes on with a hint", () => {
  const { lines, courses } = notes(); let hangs = true; return begun(async (f, dir) => {
    const v = await next(f), stop = v.stop!;
    assert.match(stop.what!, /^T003/); assert.match(stop.why!, /^anna stopped it/); assert.deepEqual(stop.ways, ["again", "model", "self", "end"]); assert.equal(built(dir).length, 1); assert.equal((await events(f, "unit.stop-asked"))[0]!.actor, ME); assert.equal((await events(f, "unit.failed")).length, 0);
    hangs = false; assert.equal((await f.goOn("retry", "on", ME, stop.n!, { kind: "again", hint: "Use the settings." })).status, "applied"); assert.equal((await f.walks.next("retry", `stop:${stop.n}`)).openGate?.gateKey, "6-review"); assert.equal(built(dir).length, 2); assert.match(turnsOf(dir, "worker").at(-1)!, /Use the settings\./);
  }, { courses, hangs: (role, n) => role === "worker" && n === 3 && hangs, during: async (f) => { await until(() => lines.some((l) => l.k === "text")); assert.equal((await f.stopUnit(lines.findLast((l) => l.k === "text")!.unit, ME)).status, "accepted"); } });
});
test("the command that KILN runs for a task is stopped the same way", () => {
  const { lines, courses } = notes(); let hangs = true, runs = 0; return begun(async (f) => {
    const v = await next(f), stop = v.stop!; assert.match(stop.why!, /^anna stopped it/); assert.equal(stop.run!.output, "half of it"); assert.equal(lines.findLast((l) => l.k === "ran")!.k, "ran");
    hangs = false; await f.goOn("retry", "on", ME, stop.n!, { kind: "again" }); assert.equal((await f.walks.next("retry", `stop:${stop.n}`)).openGate?.gateKey, "6-review");
  }, { courses, wait: (_t, signal) => { runs++; return runs === 3 && hangs ? new Promise<void>((r) => signal!.addEventListener("abort", () => r(), { once: true })) : Promise.resolve(); }, during: async (f) => { await until(() => runs === 3); assert.equal((await f.stopUnit(lines.findLast((l) => l.k === "run")!.unit, ME)).status, "accepted"); } });
});
test("a judge is stopped: it decided nothing, no gate opens, and it begins from nothing", () => {
  const { lines, courses } = notes(); return begun(async (f, dir) => {
    const unit = lines.find((l) => l.k === "text" && l.held)!.unit, v = await next(f), stop = v.stop!; assert.equal(v.openGate, null); assert.match(stop.why!, /^anna stopped it/); assert.ok(!lines.some((l) => l.k === "decided" && l.unit === unit));
    await f.goOn("retry", "on", ME, stop.n!, { kind: "again" }); assert.equal((await f.walks.next("retry", `stop:${stop.n}`)).openGate?.gateKey, "6-review"); const [one, two] = turnsOf(dir, "code-reviewer").slice(-2); assert.equal(two, one, "it is told the same as before"); assert.ok(lines.some((l) => l.k === "decided" && l.unit !== unit));
  }, { courses, hangs: (role, n) => role === "code-reviewer" && n === 1, during: async (f) => { await until(() => lines.some((l) => l.k === "text" && l.held)); await f.stopUnit(lines.find((l) => l.k === "text" && l.held)!.unit, ME); } });
});
test("every step has a course with a beginning and an end, and every command stands in one", () => {
  const { lines, courses } = notes(); return begun(async (f, dir) => {
    await next(f); await until(() => lines.filter((l) => l.k === "end").length === new Set(lines.map((l) => l.unit)).size); const units = (await f.inspect()).tasks.filter((t) => t.kind === "kiln.unit").map((t) => t.id), of = (u: number): Noted[] => lines.filter((l) => l.unit === u);
    for (const u of units) { assert.equal(of(u)[0]!.k, "begin", String(u)); assert.ok(of(u).some((l) => l.k === "end" && l.how === "done"), String(u)); }
    assert.equal(lines.filter((l) => l.k === "ran").length, linesIn(join(dir, "ran.txt")).length); const own = [...new Set(lines.filter((l) => l.k === "ran").map((l) => l.unit))].map((u) => (of(u)[0] as { label: string }).label); assert.deepEqual(own, ["kiln:safe-point", "workers:6-review:T001", "workers:6-review:T002", "workers:6-review:T003", "kiln:proof"]);
    assert.equal(lines.filter((l) => l.k === "said").map((l) => (l as { add: string }).add).join("").includes("all passed"), true);
  }, { courses });
});
