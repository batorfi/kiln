// r63 T032, T033 (FR-030 to FR-032, FR-043, R7, SC-005): the build of an approved plan with played models, commands and commits: one step and one commit for each task, in their order, at most two repairs, then a stop from which a person goes on.
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { Factory } from "#durable/factory.ts";
import { withReader } from "#durable/record/tools.ts";
import type { BuildDocData } from "#durable/tasks/build-task.ts";
import { moveHere, walkTo } from "./support.ts";
import { openPlayed, turnsIn, whole } from "./support-child/feature-owner.ts";
import { approveRoadmap, openRoadmap, withRows } from "./support-child/roadmap.ts";

const ME = "human@anna", linesIn = (p: string): string[] => (existsSync(p) ? readFileSync(p, "utf8").split("\n").filter(Boolean) : []), built = (dir: string) => linesIn(join(dir, "built.txt")).map((l) => JSON.parse(l) as { steps: string[]; files: string[]; subject: string; body: string });
const plan = (dir: string, n = 1): Promise<BuildDocData | undefined> => withReader(join(dir, "s"), (r) => r.snapshot("kiln.build", `retry:${n}`)) as Promise<BuildDocData | undefined>;
async function approveSafePoint(f: Factory, key = "go"): Promise<void> { for (let i = 0; i < 400; i++) { const v = await f.walks.state("retry"); if (v.openGate?.gateKey !== "5-checkpoint") return; const r = await moveHere(f, "retry", v as never, { kind: "approve" }, `${key}${i}`); if (r.outcome.status === "committed") return; await new Promise((ok) => setTimeout(ok, 15)); } throw new Error("the safe point was never ready"); }
async function begun(run: (f: Factory, dir: string) => Promise<void>, o: Parameters<typeof whole>[1] = {}, commands = ["npm test"]): Promise<void> {
  const dir = mkdtempSync(join(tmpdir(), "k63b-")), f = await openPlayed(dir, whole(dir, o));
  try { await f.ready; await withRows(f, [{ id: "retry", short: "Retry a payment" }]); await openRoadmap(f); await approveRoadmap(f, "retry"); await walkTo(f, "retry", "5-checkpoint"); await f.allowCommands("retry", "allow", ME, { commands }); await approveSafePoint(f); await run(f, dir); } finally { await f.close().catch(() => {}); rmSync(dir, { recursive: true, force: true }); }
}
const events = async (f: Factory, type: string) => (await f.inspect()).outbox.filter((e) => e.type === type), next = (f: Factory) => f.walks.next("retry", "gate:retry:5-checkpoint:1"), workers = (dir: string): string[] => turnsIn(dir).filter((t) => t.role === "worker").map((t) => t.brief);

test("each task is one step and one commit, in the approved order; a failing test waits for the task that makes it pass; then the reviewer reads", () => begun(async (f, dir) => {
  const v = await next(f); assert.equal(v.openGate?.gateKey, "6-review"); assert.deepEqual(turnsIn(dir).map((t) => t.role).slice(-4), ["worker", "worker", "worker", "code-reviewer"]);
  assert.deepEqual(built(dir).map((c) => [c.steps, c.files, c.subject]), [[["task:retry:1:T002", "task:retry:1:T001"], ["tests/retry.test.ts", "src/retry.ts"], "Try again after a wait, in src/retry.ts"], [["task:retry:1:T003"], ["src/page.ts"], "Say so on the page, in src/page.ts"]]); assert.match(built(dir)[0]!.body, /^Task 2 of 3 of "Retry a payment", with its test: T001$/);
  const [one, two] = workers(dir); assert.match(one!, /the task T001 of the approved plan, 1 of 3/); assert.match(one!, /FR-001: It tries 3 times/); assert.doesNotMatch(one!, /FR-002: The page/); assert.match(one!, /fails until the next task/); assert.match(two!, /Tests that were written before and fail until now.*T001/); assert.match(two!, /KILN runs: `npm test`/); assert.match(two!, /Write only these files: src\/retry\.ts, tests\/retry\.test\.ts\./);
  const d = (await plan(dir))!; assert.equal(d.state, "done"); assert.deepEqual(d.items!.map((i) => i.state), ["committed", "committed", "committed"]); assert.deepEqual((await events(f, "task.committed")).map((e) => e.data), [{ feature: "retry", gate: "6-review", task: "T002", of: 3, files: 2, repairs: 0, commit: d.items![1]!.commit, with: ["T001"] }, { feature: "retry", gate: "6-review", task: "T003", of: 3, files: 1, repairs: 0, commit: d.items![2]!.commit }]);
}));
test("what fails goes back to the worker with the output, twice; then the feature stands still, and goes on with a hint, with another model or with what a person repaired", () => {
  let good = false; return begun(async (f, dir) => {
    const v = await next(f), stop = v.stop!; assert.equal(v.openGate, null); assert.equal(v.status, "active"); assert.deepEqual([stop.kind, stop.what, stop.ways, stop.run!.output], ["tests", "T003 Say so on the page, in src/page.ts", ["again", "model", "self"], "the page is empty"]); assert.equal(workers(dir).length, 5); assert.match(workers(dir)[3]!, /What failed after try 1[\s\S]*the page is empty/); assert.equal(built(dir).length, 1, "what is finished stays");
    assert.deepEqual((await events(f, "task.stopped")).map((e) => e.data), [{ feature: "retry", gate: "6-review", kind: "tests", what: "T003 Say so on the page, in src/page.ts", tries: 2 }]);
    assert.equal((await f.goOn("retry", "x1", "factory", 1, { kind: "again" })).status, "refused"); assert.equal((await f.goOn("retry", "x2", ME, 7, { kind: "again" })).status, "refused"); assert.match(JSON.stringify(await f.goOn("retry", "x3", ME, 1, { kind: "model", model: "none" })), /cannot be used/);
    assert.equal((await f.goOn("retry", "w1", ME, 1, { kind: "again", hint: "Look at the store." })).status, "applied"); const v2 = await f.walks.next("retry", "stop:1"); assert.equal(v2.stop!.n, 2); assert.equal(workers(dir).length, 8); assert.match(workers(dir)[5]!, /A hint of the person[\s\S]*Look at the store\./);
    assert.equal((await f.goOn("retry", "w1", ME, 1, { kind: "again", hint: "Look at the store." })).status, "repeat"); assert.equal((await f.goOn("retry", "w2", ME, 2, { kind: "self" })).status, "applied"); const v3 = await f.walks.next("retry", "stop:2"); assert.equal(v3.stop!.n, 3); assert.equal(workers(dir).length, 8, "a person repaired it: no step is made"); assert.match(v3.stop!.why!, /still fails/);
    good = true; assert.equal((await f.goOn("retry", "w3", ME, 3, { kind: "model", model: "stronger" })).status, "applied"); assert.equal((await f.walks.next("retry", "stop:3")).openGate?.gateKey, "6-review"); assert.equal(built(dir).length, 2); assert.deepEqual((await events(f, "task.resumed")).map((e) => (e.data as { how: string }).how), ["again", "self", "model"]); assert.equal((await plan(dir))!.items![2]!.model, "stronger");
  }, { says: (_t, n) => (n > 3 && !good ? { exit: 1, output: "the page is empty" } : undefined) });
});
test("a worker that changes nothing has not finished; what it had no business to change is named; a command that failed before anything was built proves nothing", () => begun(async (f, dir) => {
  const v = await next(f); assert.equal(v.stop!.kind, "nothing"); assert.match(v.stop!.what!, /^T002/); await f.goOn("retry", "g", ME, v.stop!.n!, { kind: "again" }); assert.equal((await f.walks.next("retry", `stop:${v.stop!.n}`)).openGate?.gateKey, "6-review");
  const d = (await plan(dir))!; assert.deepEqual(d.items![2]!.putBack, ["coverage/x.html"]); assert.deepEqual(d.red, ["lint"]); assert.equal(built(dir).length, 3);
}, { does: (id, n) => (id === "T002" && n === 2 ? [] : id === "T003" ? ["src/page.ts", "coverage/x.html"] : undefined), says: (t) => (t === "lint" ? { exit: 1, output: "2 warnings" } : {}) }, ["npm test", "lint"]));
test("sent back to the code it is a repair with one commit; begun again the attempt before is set aside; behind a new plan everything is built anew", () => begun(async (f, dir) => {
  let v = await next(f); ({ next: v } = await moveHere(f, "retry", v, { kind: "revise", note: "The wait is too short." }, "r")); assert.equal(v.openGate?.gateId, "gate:retry:6-review:2"); assert.match(workers(dir).at(-1)!, /Your part: a repair[\s\S]*The wait is too short\./); assert.deepEqual(built(dir).at(-1)!.steps, ["task:retry:1:R1"]);
  ({ next: v } = await moveHere(f, "retry", v, { kind: "restart", note: "Begin again." } as never, "a")); assert.equal(v.openGate?.gateKey, "6-review"); assert.deepEqual(linesIn(join(dir, "aside.txt")), ["retry-1 5afe"]); assert.deepEqual(built(dir).map((c) => c.steps[0]), ["task:retry:2:T002", "task:retry:2:T003"]); assert.equal((await plan(dir, 2))!.items!.length, 3);
  await f.walks.move("retry", "back", { kind: "reject", decidedBy: ME, target: "4-plan", note: "Other tasks." }); v = await f.walks.next("retry", v.openGate!.gateId); assert.equal(v.openGate?.gateKey, "4-plan"); assert.deepEqual(linesIn(join(dir, "aside.txt")).slice(1), ["retry-2 5afe"]); await walkTo(f, "retry", "5-checkpoint", 2); await approveSafePoint(f, "second"); assert.equal((await f.walks.next("retry", "gate:retry:5-checkpoint:2")).openGate?.gateKey, "6-review"); assert.deepEqual(built(dir).map((c) => c.steps[0]), ["task:retry:3:T002", "task:retry:3:T003"]);
}, { does: (id) => (id === "R" ? ["src/retry.ts"] : undefined) }));
test("sent elsewhere while it stands still, the feature goes there", () => begun(async (f, dir) => {
  const v = await next(f); assert.equal(v.stop!.kind, "tests"); await f.walks.move("retry", "back", { kind: "reject", decidedBy: ME, target: "3-spec", note: "It asks for the wrong thing." }); const at = await f.walks.next("retry", "stop:1"); assert.equal(at.openGate?.gateKey, "3-spec"); assert.equal(at.stop, undefined); assert.equal(linesIn(join(dir, "aside.txt")).length, 1);
}, { says: (_t, n) => (n > 3 ? { exit: 1, output: "no" } : undefined) }));
test("killed at each point of the build, no task is lost and none is committed twice", async () => {
  await Promise.all(([["feature.command-ran", ""], ["feature.task-commit-made", ""], ["feature.task-recorded", ""], ["feature.set-aside", "again"]] as const).map(async ([at, more]) => {
    const dir = mkdtempSync(join(tmpdir(), "k63x-"));
    try {
      const signal = await new Promise<string | null>((ok) => { const p = spawn(process.execPath, [join(import.meta.dirname, "support-child/feature-owner.ts"), dir, at, "", "builds", more], { stdio: "ignore", timeout: 60_000 }); p.on("exit", (_c, s) => ok(s)); }); assert.equal(signal, "SIGKILL", at); assert.equal(readFileSync(join(dir, "killed"), "utf8"), at);
      const f = await openPlayed(dir, whole(dir)); try {
        await f.ready; if (at === "feature.command-ran") await approveSafePoint(f, "late"); const v = await walkTo(f, "retry", "6-review", more ? 2 : 1); assert.equal(v.openGate?.gateKey, "6-review", at); const n = more ? 2 : 1;
        assert.deepEqual(built(dir).map((c) => c.steps), [[`task:retry:${n}:T002`, `task:retry:${n}:T001`], [`task:retry:${n}:T003`]], at); assert.deepEqual((await events(f, "task.committed")).slice(more ? 2 : 0).map((e) => (e.data as { task: string }).task), ["T002", "T003"], at);
      } finally { await f.close(); }
    } finally { rmSync(dir, { recursive: true, force: true }); }
  }));
});
