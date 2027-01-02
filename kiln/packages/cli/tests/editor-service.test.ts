// r44 T031, T032 (FR-010, FR-011, FR-013, FR-023): the texts for Zed, where a person's copies are, and the instructions, whose every command is run here as Zed would run it.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { gitIn } from "../../scan/tests/support/repo.ts";
import { steadyMain } from "#record/release.ts";
import { EditorService, KEYS, tasksFor } from "../src/editor-service.ts";
import { agentRoom, type AgentRoom } from "./support/agent-room.ts";
import { playedZed } from "./support/editor.ts";
import { json, kiln, MAIN } from "./support/kiln.ts";
import { atDoor } from "./support/workshop-room.ts";

interface Task { label: string; command: string; args: string[] }
const DOC = readFileSync(new URL("../../../../docs/site/work-in-your-editor/set-up-zed.md", import.meta.url), "utf8"), blocks = [tasksFor("/path/to/kiln/packages/cli/src/main.ts"), KEYS] as const, dirs = (r: AgentRoom): string[] => ["--host-dir", r.w.hostDir, "--config-dir", r.w.configDir];
function asInit(r: AgentRoom): void { const work = join(r.w.configDir, "factories", "billing", "worktree"); rmSync(work, { recursive: true, force: true }); gitIn(r.repo, "worktree", "add", "-q", "-b", "kiln/billing", work); }

test("the instructions name the same six tasks and three keys that KILN gives, and every key has its task", () => {
  const labels = (blocks[0] as Task[]).map((t) => t.label); assert.equal(labels.length, 6);
  const keys = Object.values((KEYS[0] as { bindings: Record<string, [string, { task_name: string }]> }).bindings); assert.equal(keys.length, 3); for (const k of Object.keys((KEYS[0] as { bindings: object }).bindings)) assert.ok(DOC.includes(`| \`${k}\` |`), k); for (const [, k] of keys) assert.ok(labels.includes(k.task_name)); for (const l of labels) assert.ok(DOC.includes(`| *${l}* |`), l);
});
test("every command of the instructions runs, in the folder and with the names that Zed gives it", () => agentRoom(async (r) => {
  asInit(r); const file = join(r.repo, "packages/orders/index.js"), of: Record<string, string> = { $ZED_FILE: file, $ZED_ROW: "3", $ZED_SELECTED_TEXT: "export function total(lines) {" }, fill = (a: string): string => a.replace(/\$ZED_[A-Z_]+/g, (v) => { assert.ok(of[v], `${v} is not known`); return of[v]!; });
  const got = await Promise.all((blocks[0] as Task[]).map((t) => { assert.equal(t.command, "node"); assert.equal(t.args[0], "/path/to/kiln/packages/cli/src/main.ts"); return kiln([...t.args.slice(1).map(fill), ...dirs(r)], {}, 60_000, r.repo); }));
  assert.deepEqual(got.map((g) => g.code), [0, 0, 0, 1, 0, 0], JSON.stringify(got.map((g) => g.stderr))); assert.match(got[0]!.stdout, /^billing is not running now/); assert.match(got[2]!.stdout, /^No gate waits for the branch main/); assert.match(got[3]!.stderr, /Start it with: kiln workshop start/); assert.match(got[4]!.stdout, /belongs to the module orders/);
  assert.equal(json(await kiln(["feed", "list", "--json", ...dirs(r)])).length, 1);
  const sh = /^kiln (agent allow .*)$/m.exec(readFileSync(new URL("../../../../docs/site/work-in-your-editor/let-zeds-agent-ask-kiln.md", import.meta.url), "utf8"))![1]!.replace("tea-shop", "billing").split(" "), a = await kiln([...sh, ...dirs(r)]); assert.match(a.stdout + a.stderr, /Zed/); assert.match(a.stdout + a.stderr, /--yes/, "it is shown first");
}));
test("the texts name the folders of KILN only where they are not the usual ones", () => {
  assert.ok(!JSON.stringify(tasksFor(MAIN)).includes("--host-dir")); const mine = tasksFor(MAIN, { hostDir: "/work/a home", configDir: "/work/settings" }) as Task[]; for (const t of mine) assert.deepEqual(t.args.slice(-4), ["--host-dir", "/work/a home", "--config-dir", "/work/settings"]);
});
test("a person's copies: known from git, named by hand only for the same repository, and opened to try it", () => agentRoom(async (r) => {
  const zed = playedZed(r.w.dir), s = new EditorService({ hostDir: r.w.hostDir, configDir: r.w.configDir, me: () => "human@anna", zed: () => zed.command }), of = async (key: string): Promise<string | null> => (await s.copies()).find((c) => c.key === key)!.folder;
  asInit(r); assert.equal(await of("factory:billing"), r.repo); assert.equal(await of(`space:${r.space.name}`), r.repo);
  const clone = join(r.w.dir, "my clone"), strange = join(r.w.dir, "strange"); execFileSync("git", ["clone", "-q", r.repo, clone]); mkdirSync(strange); gitIn(strange, "init", "-q");
  await assert.rejects(s.name("factory:billing", strange), /another repository/); await assert.rejects(s.name("factory:billing", "clone"), /whole path/); await assert.rejects(s.name("factory:nobody", clone), /does not know this one/); await s.name("factory:billing", clone); assert.equal(await of("factory:billing"), clone); assert.equal(await of(`space:${r.space.name}`), r.repo);
  assert.equal((await s.open("factory:billing")).state, "opened"); assert.deepEqual(zed.starts(), [[clone]], "without a README the folder itself"); writeFileSync(join(clone, "README.md"), "# Shop\n"); await s.open("factory:billing"); assert.deepEqual(zed.starts().at(-1), [clone, `${join(clone, "README.md")}:1`]);
}));
test("the door answers for the page, and takes nothing it does not know; the terminal does the same", () => agentRoom(async (r) => {
  asInit(r); await atDoor(r.w, async (a) => {
    const x = await a.get("/editor"); assert.equal(x.status, 200); assert.equal(x.body.zed, false, "a test never finds the real Zed"); assert.equal(JSON.parse(x.body.tasks).length, 6); assert.deepEqual(x.body.agents, []);
    assert.equal((await a.post("/editor/act", { act: "copy", about: "factory:billing", folder: "/", by: "human@ben" })).status, 400); assert.equal((await a.post("/editor/act", { act: "install" })).status, 400); assert.equal((await a.post("/editor/act", { act: "copy", about: "factory:billing", folder: join(r.w.dir, "nowhere") })).status, 422); assert.equal((await a.post("/editor/act", { act: "open", about: "factory:billing" })).body.state, "no editor");
  });
  const [t, c, set, no] = await Promise.all([kiln(["editor", "text", ...dirs(r)]), kiln(["editor", "copy", ...dirs(r)]), kiln(["editor", "copy", "billing", r.repo, ...dirs(r)]), kiln(["editor", "copy", "billing", ...dirs(r)])]); assert.match(t.stdout, /zed: open tasks[\s\S]*KILN: ask about this place[\s\S]*alt-q/); assert.match(c.stdout, /^billing: .*shop$/m); assert.equal(set.code, 0, set.stderr); assert.equal(no.code, 2);
}));
test("the texts to copy name the version in use and no number, so they hold after an update; from source they name the folder", () => {
  const root = mkdtempSync(join(tmpdir(), "kiln-steady-")), main = "kiln/packages/cli/src/main.ts"; try {
    for (const v of ["0.1.1", "0.1.2"]) { mkdirSync(join(root, v)); writeFileSync(join(root, v, "release.json"), "{}"); } symlinkSync("0.1.1", join(root, "current")); const before = steadyMain(join(root, "0.1.1")); assert.equal(before, join(root, "current", main));
    rmSync(join(root, "current")); symlinkSync("0.1.2", join(root, "current")); assert.equal(steadyMain(join(root, "0.1.2")), before); assert.equal(steadyMain(join(root, "0.1.1/")), before, "also when the older one still runs");
    const source = join(root, "source"); mkdirSync(source); assert.equal(steadyMain(source), join(source, main)); assert.equal(steadyMain(), MAIN);
  } finally { rmSync(root, { recursive: true, force: true }); }
});
