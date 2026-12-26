// r63 T030 (FR-033, FR-034, R9): a person allows the commands at the Implementation gate, KILN tries them at the safe point, and only then may the build begin. The commands are played.
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { Factory } from "#durable/factory.ts";
import { withReader } from "#durable/record/tools.ts";
import type { CommandSet } from "#durable/types.ts";
import { commandsFault, type SafePointDocData } from "#durable/walk/commands.ts";
import { moveHere, walkTo } from "./support.ts";
import { openPlayed, type PlayedCommands } from "./support-child/feature-owner.ts";
import { approveRoadmap, openRoadmap, withRows } from "./support-child/roadmap.ts";

const ME = "human@anna", G = "gate:retry:5-checkpoint:1", SET: CommandSet = { commands: ["npm test", "npm run build"], packages: "npm ci" };
interface X { f: Factory; dir: string; ran(): string[]; doc(gate?: string): Promise<SafePointDocData | undefined>; until(state: string): Promise<SafePointDocData>; approve(key: string): Promise<{ status: string; detail?: string }> }
async function there(run: (x: X) => Promise<void>, commands: PlayedCommands = {}, before?: (dir: string) => void): Promise<void> {
  const dir = mkdtempSync(join(tmpdir(), "k63c-")); before?.(dir); const f = await openPlayed(dir, { commands }), doc = (gate = G) => withReader(join(dir, "s"), (r) => r.snapshot("kiln.safe-point", gate)) as Promise<SafePointDocData | undefined>;
  const x: X = { f, dir, doc, ran: () => (existsSync(join(dir, "ran.txt")) ? readFileSync(join(dir, "ran.txt"), "utf8").split("\n").filter(Boolean) : []), until: async (state) => { for (let i = 0; i < 400; i++) { const d = await doc(); if (d?.state === state) return d; await new Promise((r) => setTimeout(r, 15)); } throw new Error(`never ${state}: ${JSON.stringify(await doc())}`); }, approve: async (key) => (await moveHere(f, "retry", await f.walks.state("retry") as never, { kind: "approve" }, key)).outcome as never };
  try { await f.ready; await withRows(f, [{ id: "retry", short: "Retry a payment" }]); await openRoadmap(f); await approveRoadmap(f, "retry"); await walkTo(f, "retry", "5-checkpoint"); await run(x); } finally { await f.close().catch(() => {}); rmSync(dir, { recursive: true, force: true }); }
}
const allow = (f: Factory, key: string, set: CommandSet = SET, by = ME) => f.allowCommands("retry", key, by, set);

test("a list of commands that cannot be shown or kept as it is, is refused", () => {
  for (const [v, say] of [["npm test", /a list/], [{ commands: Array(11).fill("a") }, /at most 10/], [{ commands: [" "] }, /at most 1000/], [{ commands: ["a\nb"] }, /one line/], [{ commands: ["npm test\u200b"] }, /cannot be seen/], [{ commands: ["a\u001b[1A"] }, /cannot be seen/], [{ commands: ["a", "a"] }, /twice/], [{ commands: ["a"], packages: "a" }, /twice/], [{ commands: [], local: [0] }, /port/], [{ commands: [], variables: ["A=1"] }, /by its name/], [{ commands: [], minutes: 999 }, /120/], [{ commands: [], network: true }, /no setting/]] as const) assert.match(commandsFault(v)!, say);
  assert.equal(commandsFault({ commands: [] }), null); assert.equal(commandsFault({ ...SET, local: "all", variables: ["DB_NAME"], minutes: 20 }), null);
});
test("nothing runs and nothing is built before a person allowed the commands; then the packages come first, and the safe point says what passed", () => there(async (x) => {
  const d = await x.until("asks"); const see = (await x.f.commandsOf("retry"))!; assert.deepEqual([see.now.allowed, see.now.suggested.packages, see.gateId, see.safe!.state], [null, "npm ci", G, "asks"]); assert.equal(await x.f.commandsOf("nobody"), null); assert.match(d.why!, /nobody has allowed/); assert.deepEqual(x.ran(), []); const no = await x.approve("early"); assert.equal(no.status, "refused"); assert.match(no.detail!, /allow the commands first/);
  assert.equal((await allow(x.f, "a0", SET, "factory")).status, "refused"); assert.equal((await allow(x.f, "a0", { commands: ["a\nb"] })).status, "refused"); assert.equal(existsSync(join(x.dir, "allowed.json")), false);
  assert.equal((await allow(x.f, "a1")).status, "applied"); const done = await x.until("done"); assert.deepEqual(x.ran(), ["packages npm ci", "check npm test", "check npm run build"]); assert.deepEqual(done.runs!.map((r) => [r.kind, r.text, r.exit]), [["packages", "npm ci", 0], ["check", "npm test", 1], ["check", "npm run build", 0]]); assert.equal(done.commit, "c0ffee");
  assert.equal((await allow(x.f, "a1")).status, "repeat"); assert.equal(x.ran().length, 3, "the same request does nothing again"); const ev = (await x.f.inspect()).outbox; assert.deepEqual(ev.filter((e) => e.type === "commands.allowed").map((e) => [e.actor, e.data]), [[ME, { feature: "retry", commands: SET.commands, packages: "npm ci" }]]); assert.equal(ev.filter((e) => e.type === "commands.ran").length, 3);
  assert.equal((await x.approve("go")).status, "committed", "a test that failed before is shown to the person, who decides");
}, { says: (t) => (t === "npm test" ? { exit: 1, output: "1 failed" } : {}) }));
test("while they run nothing is approved and nothing is changed; without the packages there is no build; another list of packages needs a new yes", () => {
  let go = (): void => {}; const gate = new Promise<void>((r) => { go = r; }); let n = 0;
  return there(async (x) => {
    await allow(x.f, "b1"); await x.until("running"); for (let i = 0; i < 200 && x.ran().length === 0; i++) await new Promise((r) => setTimeout(r, 10)); assert.match((await x.approve("b")).detail!, /still tries/); const r = await allow(x.f, "b2", { commands: ["other"] }); assert.equal(r.status, "refused"); assert.match(JSON.stringify(r), /just now/); go();
    const d = await x.until("failed"); assert.match(d.why!, /packages could not be fetched/); assert.match((await x.approve("c")).detail!, /not tried at the safe point: the packages/); assert.deepEqual(x.ran(), ["packages npm ci"]);
    await allow(x.f, "b3"); await x.until("done"); writeFileSync(join(x.dir, "changed"), ""); assert.match((await x.approve("d")).detail!, /needs a new yes/); rmSync(join(x.dir, "changed")); assert.equal((await x.approve("e")).status, "committed");
  }, { wait: () => gate, says: (t) => (t === "npm ci" && n++ === 0 ? { exit: 1 } : {}) });
});
test("what was allowed for an earlier feature is tried by itself, and an empty list is a person's word too", () => there(async (x) => { await x.until("done"); assert.deepEqual(x.ran(), ["check npm test"]); assert.equal((await allow(x.f, "none", { commands: [] })).status, "applied"); await x.until("done"); assert.equal((await x.approve("go")).status, "committed"); }, {}, (dir) => writeFileSync(join(dir, "allowed.json"), JSON.stringify({ commands: ["npm test"], packages: null, variables: [], minutes: 10, by: ME, at: 1, digest: "x" }))));
test("killed after a command ran, the owner that comes next goes on, and each result stands there once", async () => {
  const dir = mkdtempSync(join(tmpdir(), "k63k-"));
  try {
    const r = spawnSync(process.execPath, [join(import.meta.dirname, "support-child/feature-owner.ts"), dir, "feature.command-ran", "", "commands"], { encoding: "utf8", timeout: 60_000 }); assert.equal(r.signal, "SIGKILL", r.stderr.slice(-800));
    const f = await openPlayed(dir, { commands: {} }); try { await f.ready; let d: SafePointDocData | undefined; for (let i = 0; i < 400 && d?.state !== "done"; i++) { await new Promise((ok) => setTimeout(ok, 15)); d = (await withReader(join(dir, "s"), (x) => x.snapshot("kiln.safe-point", G))) as SafePointDocData; } assert.deepEqual(d!.runs!.map((x) => x.text), ["npm ci", "npm test", "npm run build"]); } finally { await f.close(); }
  } finally { rmSync(dir, { recursive: true, force: true }); }
});
