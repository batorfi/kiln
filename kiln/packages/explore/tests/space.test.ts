// r43 T019 (FR-001, FR-002, FR-004, FR-005, FR-007, FR-043): opening, listing and removing a space, what is refused, and what the next command does with a space that a kill left half done.
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, readdirSync, statSync, symlinkSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { connect } from "#durable/channel/client.ts";
import { channelSocketPath } from "#durable/channel/path.ts";
import { showRecord, withReader } from "#durable/record/tools.ts";
import { readEvents } from "#durable/record/simple-log.ts";
import { NO_GATES_HERE } from "#durable/types.ts";
import { git } from "#scan/git.ts";
import { notCopied } from "../src/clone.ts";
import { factsOf, statusView } from "../src/look.ts";
import { hold, scan, withSpace } from "../src/serve.ts";
import { contentsOf, findSpace, homeOf, isSpaceStore, listSpaces, removeSpace } from "../src/space.ts";
import { commitAll, gitIn, put, SHOP, withWorld } from "./support/world.ts";

const gone = (): number => spawnSync(process.execPath, ["-e", ""]).pid;
const log = (hostDir: string): { type: string; data: unknown; actor: string }[] => readEvents(join(hostDir, "events.jsonl"));
const patch = (dir: string, change: Record<string, unknown>): void => { const f = join(dir, "space.json"); writeFileSync(f, JSON.stringify({ ...JSON.parse(readFileSync(f, "utf8")), ...change })); };

test("opening makes a copy, a profile and a record, asks nothing about a factory, and starts no scan", () => withWorld(SHOP, async (w) => {
  put(w.repo, { "packages/orders/index.js": "changed\n", "new.js": "x\n" });
  const s = await w.open();
  assert.equal(s.name, "shop");
  assert.equal(s.state, "ready");
  const profile = readFileSync(join(s.knowledge, "pages/codebase/profile.md"), "utf8");
  assert.match(profile, /javascript/i);
  assert.match(profile, /1 changed and 1 new file/, "work that is not committed was counted in the original, and not read");
  assert.deepEqual((await showRecord(s.store)).map((e) => e.type).filter((t) => !t.startsWith("command.")), ["codebase.profiled", "scan.estimated"]);
  assert.deepEqual(log(w.home.hostDir).map((e) => [e.type, e.actor, e.data]), [["explore.opened", "human@ana", { space: "shop", commit: s.commit, by: "human@ana" }]]);
  assert.equal((await statusView(s)).scan.state, "never");
  assert.equal(statSync(s.dir).mode & 0o077, 0, "nobody else on the machine can read it");
}));

test("the copy has the history of every branch and tag, and no remote, no hard link, no stash and nothing that was only staged", () => withWorld(SHOP, async (w) => {
  gitIn(w.repo, "branch", "other");
  gitIn(w.repo, "tag", "v1");
  put(w.repo, { "secret-plan.txt": "only in the stash\n" });
  gitIn(w.repo, "add", "-A");
  gitIn(w.repo, "stash");
  put(w.repo, { "staged.txt": "only staged\n" });
  gitIn(w.repo, "add", "-A");
  const s = await w.open(), staged = gitIn(w.repo, "rev-parse", ":staged.txt").trim(), stash = gitIn(w.repo, "rev-parse", "stash").trim();
  assert.equal((await git(s.code, ["remote"])).trim(), "");
  assert.deepEqual((await git(s.code, ["branch", "--format=%(refname:short)"])).trim().split("\n"), ["main", "other"]);
  assert.equal((await git(s.code, ["tag"])).trim(), "v1");
  for (const oid of [staged, stash]) await assert.rejects(git(s.code, ["cat-file", "-e", oid]));
  const links = (dir: string): number[] => readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? links(join(dir, e.name)) : [statSync(join(dir, e.name)).nlink]));
  assert.ok(links(join(s.code, "objects")).every((n) => n === 1));
}));

test("a detached head, a linked worktree, a folder below the top and a shallow history can all be opened", () => withWorld(SHOP, async (w) => {
  put(w.repo, { "b.js": "1\n" });
  const second = commitAll(w.repo, "second");
  gitIn(w.repo, "checkout", "-q", "--detach", "HEAD~1");
  assert.equal((await w.open({ name: "detached", repository: join(w.repo, "packages") })).commit, gitIn(w.repo, "rev-parse", "HEAD").trim());
  gitIn(w.repo, "worktree", "add", "-q", join(w.root, "linked"), "main");
  assert.equal((await w.open({ name: "linked", repository: join(w.root, "linked") })).commit, second);
  gitIn(w.root, "clone", "-q", "--depth", "1", `file://${w.repo}`, "shallow");
  const s = await w.open({ name: "shallow", repository: join(w.root, "shallow") });
  assert.equal((await scan(w.home, "shallow", { by: "ana", noModel: true })).commit, s.commit);
  assert.equal((await factsOf(s)).repository.period?.shallow, true);
}));

test("submodules and large files kept elsewhere are named as not read", () => withWorld({ ...SHOP, "big.bin": "version https://git-lfs.github.com/spec/v1\noid sha256:0\nsize 9\n" }, async (w) => {
  gitIn(w.repo, "update-index", "--add", "--cacheinfo", `160000,${gitIn(w.repo, "rev-parse", "HEAD").trim()},lib/other`);
  gitIn(w.repo, "commit", "-q", "-m", "submodule");
  const s = await w.open();
  assert.deepEqual((await notCopied(s.code, s.commit)).map((x) => x.path), ["lib/other", "big.bin"]);
}));

test("no repository, no commits, no folder: each is refused in a sentence and leaves nothing behind", () => withWorld(SHOP, async (w) => {
  mkdirSync(join(w.root, "plain"));
  mkdirSync(join(w.root, "empty"));
  gitIn(join(w.root, "empty"), "init", "-q");
  await assert.rejects(w.open({ repository: join(w.root, "plain") }), /not in a git repository/);
  await assert.rejects(w.open({ repository: join(w.root, "empty") }), /no commits yet/);
  await assert.rejects(w.open({ repository: join(w.root, "nowhere") }), /there is no folder/);
  await assert.rejects(w.open({ name: "../x" }), /cannot be the name/);
  await assert.rejects(w.open({ exclude: ["../x"] }), /not a folder in the repository/);
  assert.equal(existsSync(w.home.home), false);
}));

test("a space inside the repository is refused, also when a link leads there", () => withWorld(SHOP, async (w) => {
  symlinkSync(w.repo, join(w.root, "elsewhere"));
  const { openSpace } = await import("../src/space.ts");
  for (const home of [join(w.repo, "spaces"), join(w.repo, ".git", "spaces"), join(w.root, "elsewhere", "deep", "spaces")]) {
    await assert.rejects(openSpace(homeOf(w.home.hostDir, home), { repository: w.repo, by: "ana", fill: async () => {} }), /inside the repository/);
    assert.equal(existsSync(home), false);
  }
}));

test("a repository has one space; another repository with the same folder name gets another name", () => withWorld(SHOP, async (w) => {
  await w.open();
  await assert.rejects(w.open({ name: "again" }), /already has a space: "shop"/);
  const other = join(w.root, "b", "shop");
  mkdirSync(other, { recursive: true });
  gitIn(other, "init", "-q");
  put(other, { "x.py": "x = 1\n" });
  commitAll(other, "another");
  assert.equal((await w.open({ repository: other })).name, "shop-2");
  await assert.rejects(findSpace(w.home), /there are 2 spaces, so name one: shop, shop-2/);
  assert.deepEqual((await listSpaces(w.home)).map((s) => s.name), ["shop", "shop-2"]);
}));

test("a failure while opening leaves nothing, and is not recorded as opened", () => withWorld(SHOP, async (w) => {
  await assert.rejects(w.open({ fill: async () => { throw new Error("the disk is full"); } }), /disk is full/);
  assert.deepEqual(readdirSync(w.home.home), []);
  assert.deepEqual(log(w.home.hostDir), []);
}));

test("a space left half opened by a killed command is undone; one that was already recorded is finished; one being opened now is left alone", () => withWorld(SHOP, async (w) => {
  const s = await w.open();
  patch(s.dir, { state: "opening", pid: gone() });
  assert.equal((await listSpaces(w.home))[0].state, "ready", "the record says that it was opened");
  patch(s.dir, { state: "opening", pid: gone(), id: "another" });
  assert.deepEqual(await listSpaces(w.home), []);
  assert.equal(existsSync(s.dir), false);
  const again = await w.open();
  patch(again.dir, { state: "opening", pid: process.ppid, id: "third" });
  await assert.rejects(findSpace(w.home), /being opened by another command/);
}));

test("removing lists what goes, can keep the knowledge base, and is recorded once, also when it was interrupted", () => withWorld(SHOP, async (w) => {
  let s = await w.open();
  assert.ok((await contentsOf(s)).every((c) => c.path.startsWith(s.dir)));
  mkdirSync(join(w.root, "taken"));
  await assert.rejects(removeSpace(w.home, s, { by: "ben", keepKnowledge: join(w.root, "taken") }), /already exists/);
  await removeSpace(w.home, s, { by: "ben", keepKnowledge: join(w.root, "kept") });
  assert.equal(existsSync(s.dir), false);
  assert.ok(existsSync(join(w.root, "kept/pages/codebase/profile.md")));
  s = await w.open();
  patch(s.dir, { state: "removing", pid: gone(), removedBy: "ben", keepKnowledge: join(w.root, "kept-2") });
  assert.deepEqual(await listSpaces(w.home), []);
  assert.ok(existsSync(join(w.root, "kept-2/pages/codebase/profile.md")));
  assert.deepEqual(log(w.home.hostDir).filter((e) => e.type === "explore.removed").map((e) => e.actor), ["human@ben", "human@ben"]);
}));

test("a scan writes the pages, a second one at the same commit does nothing, and a new commit is fetched", () => withWorld(SHOP, async (w) => {
  const s = await w.open({ exclude: ["docs/old"] });
  const first = await scan(w.home, "shop", { by: "ana", noModel: true });
  assert.ok(existsSync(join(s.knowledge, "pages/codebase/Start here.md")));
  const f = await factsOf(s);
  assert.deepEqual(f.structure.modules.find((m) => m.id === "orders")?.dependsOn.map((d) => (typeof d === "string" ? d : d.module)), ["prices"]);
  assert.ok(f.inventory.skipped.some((x) => x.relPath === "docs/old" && x.reason === "excluded"));
  assert.equal((await scan(w.home, "shop", { by: "ana", noModel: true })).upToDate, true);
  put(w.repo, { "packages/prices/extra.js": "export const x = 1;\n" });
  const commit = commitAll(w.repo, "second");
  assert.equal((await statusView(s)).behind, 1);
  const next = await scan(w.home, "shop", { by: "ana", noModel: true });
  assert.equal(next.commit, commit);
  assert.notEqual(next.task, first.task);
  assert.equal((await statusView(await findSpace(w.home))).behind, 0);
}));

test("a scanned commit can still be read after its branch was rewritten", () => withWorld(SHOP, async (w) => {
  const s = await w.open();
  gitIn(w.repo, "commit", "-q", "--amend", "-m", "rewritten");
  put(w.repo, { "z.js": "1\n" });
  commitAll(w.repo, "more");
  await assert.rejects(scan(w.home, "shop", { by: "ana", noModel: true }), /another repository now/, "its first commit is another one");
  await git(s.code, ["gc", "--prune=now", "--quiet"]);
  assert.equal((await git(s.code, ["cat-file", "-t", s.commit])).trim(), "commit");
}));

test("two commands at once: the second goes through the first, and there is one scan", () => withWorld(SHOP, async (w) => {
  const s = await w.open();
  const [a, b] = await Promise.all([scan(w.home, "shop", { by: "ana", noModel: true }), scan(w.home, "shop", { by: "ben", noModel: true })]);
  assert.equal(a.task, b.task);
  assert.equal((await withReader(s.store, (r) => r.tasks({ kind: "kiln.scan" }))).length, 1);
}));

test("a second command does its work in the process that has the space, and takes over when that one ends", () => withWorld(SHOP, async (w) => {
  const s = await w.open(), first = await hold(s, { by: "ana" });
  await assert.rejects(removeSpace(w.home, s, { by: "ana" }), /another command is working/);
  let seen = 0;
  await withSpace(w.home, "shop", { by: "ben" }, async (x) => {
    seen++;
    if (seen === 1) assert.equal(x.factory, undefined);
    if (seen === 1) await first.close();
    await x.run({ do: "model", key: "m-1", id: "a-model", locality: "local" });
  });
  assert.equal(seen, 2);
  const allowed = (await showRecord(s.store)).filter((e) => e.type === "explore.model-allowed");
  assert.deepEqual(allowed.map((e) => [e.actor, e.data]), [["human@ben", { model: "a-model", locality: "local", by: "human@ben" }]]);
}));

test("a space has no gates, features or roadmap: nothing there can open one", () => withWorld(SHOP, async (w) => {
  const s = await w.open(), held = await hold(s, { by: "ana" });
  try {
    const c = await connect(channelSocketPath(s.store));
    const admitted = await c.admit("k", "f", {} as never).catch((e: Error) => ({ detail: e.message }));
    assert.match(JSON.stringify(admitted), new RegExp(NO_GATES_HERE.slice(0, 40)));
    c.close();
  } finally {
    await held.close();
  }
  assert.equal(isSpaceStore(s.store), "shop");
  assert.equal(isSpaceStore(join(w.root, "store")), null);
  const docs = await withReader(s.store, async (r) => (await Promise.all((["kiln.gate", "kiln.walk", "kiln.roadmap-row", "kiln.roadmap-version"] as const).map((d) => r.docs(d)))).flat());
  assert.deepEqual(docs, []);
}));

test("a lock that a cut-off git left in the copy does not stop the next scan", () => withWorld(SHOP, async (w) => {
  const s = await w.open();
  for (const f of ["config.lock", "HEAD.lock", "refs/explore/head.lock"]) writeFileSync(join(s.code, f), "");
  put(w.repo, { "b.js": "1\n" });
  const commit = commitAll(w.repo, "second");
  assert.equal((await scan(w.home, "shop", { by: "ana", noModel: true })).commit, commit);
}));
