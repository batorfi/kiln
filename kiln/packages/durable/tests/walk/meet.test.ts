// r66 T012, T014 (FR-001, FR-003, FR-004, FR-007): where the features are is told to the board, and a gate names what others change too. The board is played in memory.
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { Factory } from "#durable/factory.ts";
import type { Meets, UnderWay } from "#durable/walk/meet.ts";
import { moveHere, walkTo } from "./support.ts";
import { other, playedBoard } from "./support-child/board.ts";
import { approveSafePoint, events, ME } from "./support-child/building.ts";
import { openPlayed, whole } from "./support-child/feature-owner.ts";
import { approveRoadmap, openRoadmap, roadmapGate, withRows } from "./support-child/roadmap.ts";

type Board = ReturnType<typeof playedBoard>;
async function on(board: Board | undefined, run: (f: Factory, dir: string) => Promise<void>, o: Parameters<typeof whole>[1] = {}): Promise<void> {
  const dir = mkdtempSync(join(tmpdir(), "k66m-")), f = await openPlayed(dir, { ...whole(dir, o), ...(board ? { others: board } : {}) });
  try { await f.ready; await withRows(f, [{ id: "retry", short: "Retry a payment" }]); await openRoadmap(f); await run(f, dir); } finally { await f.close().catch(() => {}); rmSync(dir, { recursive: true, force: true }); }
}
const evidence = async <T>(f: Factory, gate: string, name: string): Promise<T> => ((await f.brief(gate))!.evidence as Record<string, unknown>)[name] as T;
const until = async (is: () => boolean | Promise<boolean>, what: string): Promise<void> => { for (let i = 0; i < 300; i++) { if (await is()) return; await new Promise((r) => setTimeout(r, 20)); } assert.fail(`it did not come: ${what}`); };
const at = (f: Factory, gate: Parameters<typeof walkTo>[2]) => walkTo(f, "retry", gate);
const build = async (f: Factory): Promise<void> => { await at(f, "5-checkpoint"); await f.allowCommands("retry", "allow", ME, { commands: ["npm test"] }); await approveSafePoint(f); };

test("a feature is on the board from its begin to its end, with its plan, its tasks and what its branch has", () => { const b = playedBoard([]); return on(b, async (f) => {
  await approveRoadmap(f, "retry"); await at(f, "1-concept"); await until(() => b.mine.get("retry")?.gate === "1-concept", "the first gate");
  const first = b.mine.get("retry")!; assert.deepEqual([first.title, first.place, first.places, first.state, first.planned, first.changed, first.built], ["Retry a payment", 2, 12, "waits", [], [], false]);
  await at(f, "4-plan"); await until(() => b.mine.get("retry")?.gate === "4-plan", "the plan"); assert.deepEqual(b.mine.get("retry")!.planned.map((p) => [p.path, p.task!.n, p.task!.built]), [["tests/retry.test.ts", 1, null], ["src/retry.ts", 2, null], ["src/page.ts", 3, null]]);
  await build(f); await at(f, "6-review"); await until(() => b.mine.get("retry")?.gate === "6-review", "the code"); const code = b.mine.get("retry")!;
  assert.deepEqual([code.built, [...code.changed].sort()], [true, ["src/page.ts", "src/retry.ts", "tests/retry.test.ts"]]); assert.ok(code.planned.every((p) => typeof p.task!.built === "number"));
  assert.ok(b.told.flat().some((r) => r.gate === "5-checkpoint" && r.state === "working" && r.of === 3 && r.task !== null), "how far the build is");
  await at(f, "9-pr"); const v = await f.walks.state("retry"); await moveHere(f, "retry", v as never, { kind: "approve" }, "end"); await until(() => b.mine.get("retry")?.state === "merged", "the end");
}, { wait: () => new Promise((r) => setTimeout(r, 80)) }); });
test("one that stands still says so, and one that a person ends is dropped", () => { const b = playedBoard([]); return on(b, async (f) => {
  await approveRoadmap(f, "retry"); await build(f); const v = await f.walks.next("retry", "gate:retry:5-checkpoint:1"); assert.equal(v.stop!.kind, "tests"); await until(() => b.mine.get("retry")?.state === "stands-still", "the stop");
  await f.goOn("retry", "end", ME, v.stop!.n!, { kind: "end" }); await until(() => b.mine.get("retry")?.state === "dropped", "the end");
}, { says: (_t, n) => (n > 3 ? { exit: 1, output: "no" } : undefined) }); });
test("the gates name what another feature changes too, with both tasks; the record has it once for each set of files, and its end", () => { const b = playedBoard([other()]); return on(b, async (f) => {
  const way = await evidence<{ known: boolean; features: UnderWay[] }>(f, await roadmapGate(f), "underWay"); assert.deepEqual([way.known, way.features.map((x) => [x.title, x.factory, x.gateName, x.task, x.of, x.folders])], [true, [["Vouchers", "shop-web", "Implementation", 4, 9, ["src"]]]]);
  await approveRoadmap(f, "retry"); await at(f, "1-concept"); assert.equal(await evidence(f, "gate:retry:1-concept:1", "meets"), undefined, "nothing is known of its files yet");
  await at(f, "4-plan"); const before = (await f.brief("gate:retry:4-plan:1"))!, m = (before.evidence as unknown as { meets: Meets }).meets;
  assert.deepEqual([m.known, m.compared, m.with.length], [true, 1, 1]); assert.deepEqual(m.with[0]!.files.map((x) => [x.path, x.here.task?.n, x.here.task?.built, x.there.task?.title, x.there.task?.built]), [["src/retry.ts", 2, null, "Show the voucher", 7]]);
  await until(async () => (await events(f, "features.met")).length === 1, "the record"); assert.deepEqual((await events(f, "features.met")).map((e) => e.data), [{ feature: "retry", gate: "gate:retry:4-plan:1", files: ["src/retry.ts"], other: "vouchers", factory: "shop-web" }]);
  b.others = [other({ changed: ["src/other.ts"], planned: [] })]; const after = (await f.brief("gate:retry:4-plan:1"))!; assert.deepEqual((after.evidence as unknown as { meets: Meets }).meets.with.map((x) => [x.files.length, x.folders]), [[0, ["src"]]], "only a remark");
  assert.equal(after.stateVersion, before.stateVersion, "a decision does not go stale because another factory went on"); await build(f); await at(f, "6-review"); await until(async () => (await events(f, "features.parted")).length === 1, "the end of it"); assert.equal((await events(f, "features.met")).length, 1);
}); });
test("a meeting that begins while the worker builds shows at the next gate, and stops nobody", () => { const b = playedBoard([other({ planned: [], changed: ["docs/x.md"] })]); return on(b, async (f) => {
  await approveRoadmap(f, "retry"); await build(f); b.others = [other({ planned: [], changed: ["src/page.ts"] })]; await at(f, "6-review");
  const m = await evidence<Meets>(f, "gate:retry:6-review:1", "meets"); assert.deepEqual(m.with[0]!.files.map((x) => [x.path, x.here.known, x.here.task?.n, x.there.task]), [["src/page.ts", "branch", 3, null]]); assert.equal((await events(f, "task.stopped")).length, 0);
}); });
test("of a restricted feature neither title nor task is told, and the record does not name it", () => { const b = playedBoard([other({ title: null, planned: [{ path: "src/retry.ts", task: { n: 3, title: null, built: null } }] })]); return on(b, async (f) => {
  assert.deepEqual((await evidence<{ features: UnderWay[] }>(f, await roadmapGate(f), "underWay")).features[0]!.folders, []);
  await approveRoadmap(f, "retry"); await at(f, "4-plan"); await until(async () => (await events(f, "features.met")).length === 1, "the record"); assert.equal(((await events(f, "features.met"))[0]!.data as { other: unknown }).other, null);
  assert.equal((await evidence<Meets>(f, "gate:retry:4-plan:1", "meets")).with[0]!.title, null);
}); });
test("this factory's own restricted document closes its title and its tasks", () => { const b = playedBoard([]); return on(b, async (f) => {
  await approveRoadmap(f, "retry"); await at(f, "4-plan"); await until(() => b.mine.get("retry")?.gate === "4-plan", "the plan"); const r = b.mine.get("retry")!; assert.deepEqual([r.title, r.planned.map((p) => p.task!.title), r.planned.length], [null, [null, null, null], 3]);
}, { tasks: "---\nrestricted: true\n---\n# Tasks: Retry\n\n- [ ] T001 [test] A test that it tries again, in `tests/retry.test.ts` (FR-001)\n- [ ] T002 Try again after a wait, in `src/retry.ts` (FR-001)\n- [ ] T003 Say so on the page, in `src/page.ts` (FR-002)\n" }); });
test("a board that fails holds up no gate, and is told all when it answers again", () => { const b = playedBoard([]), see = b.see; let good = false; b.see = async () => { if (!good) throw new Error("the disk is full"); return see(); }; return on(b, async (f) => {
  await approveRoadmap(f, "retry"); await at(f, "4-plan"); assert.match(JSON.stringify(await evidence(f, "gate:retry:4-plan:1", "meets")), /could not be read/); assert.equal(b.told.length, 0); good = true;
  await build(f); await until(() => b.mine.has("retry"), "all of it");
}); });
test("a factory without a board says that nothing is known", () => on(undefined, async (f) => { await approveRoadmap(f, "retry"); await at(f, "4-plan"); assert.deepEqual({ ...(await evidence<Meets>(f, "gate:retry:4-plan:1", "meets")), at: 0 }, { known: false, compared: 0, at: 0, with: [] }); }));
