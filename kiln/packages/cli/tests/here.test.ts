// r44 T028, T029 (FR-010 to FR-012, FR-051, SC-007): `kiln here` in a folder of a repository: which factory it finds, and what it says. The browser is played: no test opens a page where a person works.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { chmodSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { openAdminWriter } from "#durable/admin.ts";
import { appendEvent } from "#durable/record/append.ts";
import { enterFactory, WorkshopStore } from "#server/factory-registry.ts";
import { startSupervisor } from "#server/supervisor/supervisor.ts";
import { workshopDoor } from "../src/front-door.ts";
import { hereSays, since, type Said } from "../src/here-commands.ts";
import { fileIn, repositoryAt, thingsHere, whichOf } from "../src/here.ts";
import { gitIn } from "../../scan/tests/support/repo.ts";
import { agentRoom, page, type AgentRoom } from "./support/agent-room.ts";
import { kiln } from "./support/kiln.ts";

/** As `kiln init` leaves it: the factory's copy is a second working copy of the person's repository. */
function asInit(r: AgentRoom): string { const work = join(r.w.configDir, "factories", "billing", "worktree"); rmSync(work, { recursive: true, force: true }); gitIn(r.repo, "worktree", "add", "-q", "-b", "kiln/billing", work); return work; }
async function second(r: AgentRoom, name: string, repo = r.repo): Promise<void> {
  const at = join(r.w.configDir, "factories", name), store = join(at, "store"); mkdirSync(store, { recursive: true }); await (await openAdminWriter(store)).close(); gitIn(repo, "worktree", "add", "-q", "-b", `kiln/${name}`, join(at, "worktree"));
  const dir = join(r.w.configDir, "workshop"), s = new WorkshopStore(dir); try { enterFactory(dir, s, store, name); } finally { s.close(); }
}
const opened: string[] = [], says = async (r: AgentRoom, cwd: string, ...a: string[]): Promise<Said> => { const s = await hereSays([...a, "--host-dir", r.w.hostDir, "--config-dir", r.w.configDir], { cwd, browser: () => "/played", open: async (_c, url) => { opened.push(url); return true; } }); assert.ok("title" in s, JSON.stringify(s)); return s; };
const all = (s: Said): string => [s.title, ...(s.lines ?? []), ...(s.faint ?? [])].join("\n");
const waitsAt = async (r: AgentRoom, id: string, key: string): Promise<string> => { const gateId = `gate:${id}:${key}:1`, a = await openAdminWriter(r.w.store); try { await a.run(`test:gate:${id}`, "test.gate", {}, async (tx) => { await appendEvent(tx, { type: "gate.opened", subject: gateId, at: Date.now(), actor: "factory", cause: "test", correlation: `run:${id}`, data: { briefRef: "b1", gateKey: key, round: 1 } } as never); return {}; }).then((x) => assert.equal(x.status, "applied", JSON.stringify(x))); } finally { await a.close(); } return gateId; };
/** The workshop's own process and its front door, without a factory that runs. */
const running = async (r: AgentRoom, run: (door: string) => Promise<void>): Promise<void> => { const s = await startSupervisor({ hostDir: r.w.hostDir, repoRoot: r.w.dir, budgetBytes: 1 }), door = await workshopDoor(r.w.hostDir, r.w.configDir, 0); try { await run(`http://127.0.0.1:${door.port}`); } finally { await door.close(); await s.close(); } };

test("a folder leads to its factory: from the person's copy, a folder in it, a second working copy, and the factory's own", () => agentRoom(async (r) => {
  const work = asInit(r), other = join(r.w.dir, "second copy"); gitIn(r.repo, "worktree", "add", "-q", "-b", "late-fees", other); mkdirSync(join(r.repo, "packages/orders/deep"));
  for (const at of [r.repo, join(r.repo, "packages/orders/deep"), other, join(other, "packages"), work]) {
    const w = whichOf(await thingsHere(at, r.w.hostDir, r.w.configDir)); assert.ok("one" in w, at); assert.equal(w.one.t.key, "factory:billing"); assert.deepEqual(w.also, [r.space.name], "the space is of the same repository");
  }
}));
test("between two factories KILN does not guess, and names them; a repository it does not know, and a folder without one, are told apart", () => agentRoom(async (r) => {
  asInit(r); await second(r, "billing-next"); const s = await says(r, r.repo, "status");
  assert.deepEqual(s, { title: "Two factories work on this repository.", lines: ["Say which one, with --factory:", "  billing", "  billing-next"], bad: true });
  assert.equal((await says(r, r.repo, "status", "--factory", "billing-next")).title, "billing-next is not running now");
  assert.match((await says(r, r.repo, "status", "--factory", "nobody")).title, /knows no factory or explore space nobody/);
  const strange = join(r.w.dir, "strange"); mkdirSync(strange); const none = await says(r, strange, "needs"); assert.equal(none.title, "This folder is in no git repository."); assert.equal(none.bad, true);
  gitIn(strange, "init", "-q"); const unknown = await says(r, strange, "needs"); assert.equal(unknown.title, "KILN does not know this repository."); assert.match(all(unknown), /kiln workshop start, then Explore\n.*kiln init/); assert.equal(unknown.bad, true);
  assert.equal((await says(r, strange, "status", "--factory", "billing")).title, "billing is not about this repository.");
}));
test("another clone is recognised once a person has said that it is their copy", () => agentRoom(async (r) => {
  asInit(r); const clone = join(r.w.dir, "clone"); execFileSync("git", ["clone", "-q", r.repo, clone]); assert.match(all(await says(r, clone, "status")), /another copy of a repository that KILN knows/);
  const s = new WorkshopStore(r.w.hostDir); try { s.nameOwnCopy("factory:billing", clone, "human@anna", 1); } finally { s.close(); } assert.equal((await says(r, clone, "status")).title, "billing is not running now");
}));
test("two factories in two folders of one repository: the folder one stands in says which, and a file is named from there", () => agentRoom(async (r) => {
  const repository = (await repositoryAt(join(r.repo, "packages/orders")))!; assert.equal(repository.prefix, "packages/orders/");
  assert.equal(fileIn(repository, { prefix: "packages/" }, join(r.repo, "packages/orders/index.js")), "orders/index.js"); assert.equal(fileIn(repository, { prefix: "packages/orders/" }, join(r.repo, "packages/prices/index.js")), null); assert.equal(fileIn(repository, { prefix: "" }, join(r.w.dir, "other.js")), null);
  assert.equal(fileIn(repository, { prefix: "" }, join(r.repo, "not/there/yet.js")), "not/there/yet.js");
}));
test("a repository that is only in Explore: its state and its modules, and no gates", () => agentRoom(async (r) => {
  rmSync(join(r.w.configDir, "factories", "billing", "worktree"), { recursive: true, force: true }); execFileSync("git", ["clone", "-q", r.repo, join(r.w.configDir, "factories", "billing", "worktree")]);
  assert.equal((await says(r, r.repo, "status")).title, `${r.space.name} is in Explore`); assert.match((await says(r, r.repo, "gate")).title, /is only in Explore: it has no gates/); assert.match((await says(r, r.repo, "needs")).title, /only in Explore: nothing waits/);
  await running(r, async (door) => { opened.length = 0; await says(r, r.repo, "ask", "packages/orders/index.js:3"); await says(r, r.repo, "known", "packages/orders/index.js"); assert.deepEqual(opened, [`${door}/explore#/${r.space.name}/ask-about/packages%2Forders%2Findex.js%3A3`, `${door}/explore#/${r.space.name}/page/codebase%2Fmodules%2Forders`]); });
}));
test("what is known about a file: its module, what uses it, who works there, and its page", () => agentRoom(async (r) => {
  asInit(r); await r.feature("004-late-fees", "Late fees", ["packages/prices/"]);
  await running(r, async (door) => {
    opened.length = 0; const s = await says(r, join(r.repo, "packages"), "known", "prices/index.js"); assert.equal(s.title, "packages/prices/index.js belongs to the module prices"); assert.ok(s.lines!.includes("Used by: orders"), all(s)); assert.deepEqual(s.faint!.slice(0, 2), ["billing works on this path: “Late fees”", "The page is open in your browser."]); assert.match(s.faint![2]!, /^Also in Explore/);
    assert.deepEqual(opened, [`${door}/f/billing/knowledge#factory/codebase/modules/prices`]);
    const none = await says(r, r.repo, "known", "docs/old/notes.md"); assert.match(none.title, /belongs to no module/); writeFileSync(join(r.repo, "new.js"), "1\n"); assert.match((await says(r, r.repo, "known", "new.js")).title, /KILN knows no module of new\.js/);
  });
  r.pages({ "pages/codebase/modules/prices.md": page("prices", "What a thing costs, and since when.") }); const s = await says(r, r.repo, "known", join(r.repo, "packages/prices/index.js")); assert.equal(s.lines![0], "What a thing costs, and since when."); assert.ok(all(s).includes("KILN is not running, so its page cannot open.\nStart it with: kiln workshop start")); assert.equal(s.bad, undefined, "the rest was answered");
}));
test("a question about a place opens its page with the place; without KILN it says how to start it", () => agentRoom(async (r) => {
  asInit(r); const file = join(r.repo, "packages/orders/index.js"); assert.deepEqual(await says(r, r.repo, "ask", `${file}:5`).then(({ title, lines, bad }) => ({ title, lines, bad })), { title: "KILN is not running, so the page cannot open.", lines: ["Start it with: kiln workshop start"], bad: true });
  await running(r, async (door) => { opened.length = 0; const s = await says(r, r.repo, "ask", `${file}:5`); assert.equal(s.title, "A question about packages/orders/index.js:5"); assert.deepEqual(opened, [`${door}/f/billing/knowledge#/questions/about/packages%2Forders%2Findex.js%3A5`]); assert.ok(!opened[0]!.includes("secret")); });
  assert.equal((await says(r, r.repo, "ask", "nothing.js:3")).title, "There is no file nothing.js:3."); const odd = join(r.repo, "a b;$(x):7"); writeFileSync(odd, "1\n"); await running(r, async () => { opened.length = 0; await says(r, r.repo, "ask", odd); assert.match(opened[0]!, /about\/a%20b%3B%24\(x\)%3A7$/); });
}));
test("the gate of this branch: by the name of the feature, or all of them on the factory's own branch", () => agentRoom(async (r) => {
  const work = asInit(r); await r.feature("004-late-fees", "Late fees"); await r.feature("invoice-retries", "Invoice retries"); gitIn(r.repo, "checkout", "-q", "-b", "anna/late-fees");
  assert.deepEqual(await says(r, r.repo, "gate"), { title: "No gate waits for the branch anna/late-fees.", lines: [`Its feature “Late fees”: ${(await says(r, r.repo, "status")).lines![1]!.replace(/^.*?” +/, "")}.`] });
  const id = await waitsAt(r, "invoice-retries", "3-spec"), other = await says(r, r.repo, "gate"); assert.equal(other.title, "No gate waits for the branch anna/late-fees."); gitIn(r.repo, "checkout", "-q", "-b", "012-invoice-retries");
  await running(r, async (door) => { opened.length = 0; const s = await says(r, r.repo, "gate"); assert.match(s.title, /of “Invoice retries” waits for you$/); assert.deepEqual(opened, [`${door}/f/billing/gate#/${encodeURIComponent(id)}`]); });
  const closed = await says(r, r.repo, "gate"); assert.equal(closed.bad, true); assert.match(all(closed), /not running, so its page cannot open/);
  gitIn(r.repo, "checkout", "-q", "-b", "something-else"); const none = await says(r, r.repo, "gate"); assert.match(all(none), /has no feature of that name under way\.\n\nOpen in billing:\n  .* of “Invoice retries”/);
  await waitsAt(r, "004-late-fees", "3-spec"); assert.equal((await says(r, work, "gate")).title, "2 gates wait on the branch kiln/billing.");
  const needs = await says(r, r.repo, "needs"); assert.equal(needs.title, "billing is not running now."); assert.equal(needs.lines!.length, 3); assert.match(needs.faint![1]!, /^Start it with: kiln owner --store /);
}));
test("how long something waits, in words", () => {
  const now = new Date(2026, 11, 26, 18, 0).getTime(), at = (d: number, h: number, m = 0): number => new Date(2026, 11, d, h, m).getTime();
  assert.deepEqual([since(now, now), since(at(26, 17, 55), now), since(at(26, 16), now), since(at(25, 16, 5), now), since(at(3, 9, 7), now), since(0, now)], ["just now", "5 min", "2 h", "since yesterday, 16:05", "since Dec 3, 09:07", ""]);
});
test("the command as an editor runs it: one browser with one address, nothing changed, and a wrong word is answered with what there is", () => agentRoom(async (r) => {
  asInit(r); const browser = join(r.w.dir, "browser"), log = join(r.w.dir, "pages"); writeFileSync(browser, `#!/bin/sh\necho "$#|$1" >> '${log}'\n`); chmodSync(browser, 0o755); const dirs = ["--host-dir", r.w.hostDir, "--config-dir", r.w.configDir], before = gitIn(r.repo, "status", "--porcelain"), file = join(r.repo, "packages/orders/index.js");
  await running(r, async (door) => { const a = await kiln(["here", "ask", `${file}:2`, ...dirs], { KILN_BROWSER: browser }); assert.equal(a.code, 0, a.stderr); assert.equal(readFileSync(log, "utf8"), `1|${door}/f/billing/knowledge#/questions/about/packages%2Forders%2Findex.js%3A2\n`); assert.ok(!/\x1b/.test(a.stdout)); });
  const [b, c, d] = await Promise.all([kiln(["here", "known", file, ...dirs]), kiln(["here", "ask", `${file}:2`, ...dirs]), kiln(["here", "decide", ...dirs])]); assert.equal(b.code, 0, b.stderr); assert.equal(c.code, 1); assert.equal(d.code, 2); assert.match(d.stderr, /usage: kiln here needs/); assert.equal(gitIn(r.repo, "status", "--porcelain"), before); assert.ok(existsSync(file));
}));
