// `packages/team/src/git.ts` (r38 T015): against a REAL throwaway local-path remote — never mocked, same
// standing practice as `knowledge/tests/vault.test.ts`.
import { test } from "node:test";
import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { existsSync, lstatSync, mkdirSync, mkdtempSync, readdirSync, rmSync, symlinkSync, writeFileSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { bring, clone, commit, innerRepositories, pull, push } from "#team/git.ts";
import { publish } from "#team/publish.ts";

const run = promisify(execFile);

function withDir(run: (dir: string) => Promise<void>): Promise<void> {
  const dir = mkdtempSync(join(tmpdir(), "k38-git-"));
  return run(dir).finally(() => rmSync(dir, { recursive: true, force: true }));
}

const commitAndPush = async (path: string, files: string[], message: string) => { await commit(path, files, message); const r = await push(path); return r.status; };

/** A real, bare git remote a `clone`/`push` can target — the SAME shape `kiln team init`'s own founder
 * targets when the team space is "nothing more than a git repository" (team-space.md §3, C6). */
async function bareRemote(dir: string): Promise<string> {
  const remote = join(dir, "remote.git");
  await run("git", ["init", "-q", "--bare", remote]);
  return remote;
}

test("init then commitAndPush against a real local-path remote; clone sees the pushed content", () => withDir(async (dir) => {
  const remote = await bareRemote(dir);
  const founder = join(dir, "founder");
  await run("git", ["clone", "-q", remote, founder]);
  writeFileSync(join(founder, "roadmap.md"), "# the team roadmap\n");
  const result = await commitAndPush(founder, ["roadmap.md"], "team: genesis");
  assert.equal(result, "pushed");

  const joiner = join(dir, "joiner");
  await clone(remote, joiner);
  assert.equal(readFileSync(join(joiner, "roadmap.md"), "utf8"), "# the team roadmap\n");
}));

test("pull brings a second workshop's own already-cloned copy up to date", () => withDir(async (dir) => {
  const remote = await bareRemote(dir);
  const a = join(dir, "a");
  await run("git", ["clone", "-q", remote, a]);
  writeFileSync(join(a, "roadmap.md"), "v1\n");
  await commitAndPush(a, ["roadmap.md"], "v1");

  const b = join(dir, "b");
  await clone(remote, b);

  writeFileSync(join(a, "roadmap.md"), "v2\n");
  await commitAndPush(a, ["roadmap.md"], "v2");

  await pull(b);
  assert.equal(readFileSync(join(b, "roadmap.md"), "utf8"), "v2\n");
}));

/** Two copies of one team space, with `roadmap.md` in it. */
async function two(dir: string): Promise<{ remote: string; a: string; b: string }> {
  const remote = await bareRemote(dir);
  const [a, b] = [join(dir, "a"), join(dir, "b")];
  await clone(remote, a);
  writeFileSync(join(a, "roadmap.md"), "v0\n");
  await commitAndPush(a, ["roadmap.md"], "v0");
  await clone(remote, b);
  return { remote, a, b };
}
const inRemote = async (remote: string, file: string): Promise<string> => (await run("git", ["--git-dir", remote, "show", `HEAD:${file}`])).stdout;

test("a push refused because the team moved on is a named answer", () => withDir(async (dir) => {
  const { a, b } = await two(dir);
  writeFileSync(join(a, "one.md"), "a\n");
  await commitAndPush(a, ["one.md"], "a");
  writeFileSync(join(b, "two.md"), "b\n");
  assert.equal(await commitAndPush(b, ["two.md"], "b"), "behind");
}));

test("R24: two publish at once, and both arrive; also a commit an earlier KILN left behind", () => withDir(async (dir) => {
  const { remote, a, b } = await two(dir);
  writeFileSync(join(b, "left.md"), "left behind\n");
  await commit(b, ["left.md"], "never pushed");
  writeFileSync(join(a, "one.md"), "a\n");
  assert.equal((await publish(a, "a")).status, "pushed");
  writeFileSync(join(b, "two.md"), "b\n");
  assert.deepEqual(await publish(b, "b"), { status: "pushed", files: ["left.md", "two.md"] });
  assert.equal(await inRemote(remote, "one.md"), "a\n");
  assert.equal(await inRemote(remote, "two.md"), "b\n");
  assert.equal(await inRemote(remote, "left.md"), "left behind\n");
  await pull(a);
  assert.equal(readFileSync(join(a, "two.md"), "utf8"), "b\n");
  assert.equal((await publish(b, "again")).status, "nothing-pending");
}));

test("R24: one file changed on both sides is a person's decision; nothing is touched before it, and the own version is kept either way", () => withDir(async (dir) => {
  for (const keep of ["mine", "theirs"] as const) {
    const at = join(dir, keep);
    mkdirSync(at);
    const { remote, a, b } = await two(at);
    writeFileSync(join(a, "roadmap.md"), "from a\n");
    await publish(a, "a");
    writeFileSync(join(b, "roadmap.md"), "from b\n");
    writeFileSync(join(b, "other.md"), "other\n");
    const refused = await publish(b, "b");
    assert.equal(refused.status, "conflict");
    assert.deepEqual((refused as { files: string[] }).files, ["roadmap.md"]);
    assert.equal(readFileSync(join(b, "roadmap.md"), "utf8"), "from b\n");
    assert.equal(await inRemote(remote, "roadmap.md"), "from a\n");
    const sent = await publish(b, "b", { keep }) as { status: string; saved: string };
    assert.equal(sent.status, "pushed");
    assert.equal(await inRemote(remote, "roadmap.md"), keep === "mine" ? "from b\n" : "from a\n");
    assert.equal(await inRemote(remote, "other.md"), "other\n");
    assert.equal(readFileSync(join(sent.saved, "roadmap.md"), "utf8"), "from b\n");
  }
}));

test("the same change made on both sides is no conflict, and a file with a name like a pattern is only itself", () => withDir(async (dir) => {
  const { remote, a, b } = await two(dir);
  for (const p of [a, b]) { writeFileSync(join(p, "roadmap.md"), "agreed\n"); writeFileSync(join(p, "new.md"), "agreed\n"); }
  await publish(a, "a");
  writeFileSync(join(b, "[n]*.md"), "odd name\n");
  assert.equal((await publish(b, "b", { only: ["roadmap.md", "[n]*.md"] })).status, "pushed");
  assert.equal(await inRemote(remote, "[n]*.md"), "odd name\n");
}));

test("what a fetch brings is looked at before anything is pushed on top of it", () => withDir(async (dir) => {
  const { remote, a, b } = await two(dir);
  writeFileSync(join(a, "one.md"), "a\n");
  await publish(a, "a");
  writeFileSync(join(b, "two.md"), "b\n");
  assert.deepEqual(await publish(b, "b", { check: async () => (existsSync(join(b, "one.md")) ? "stop" : undefined) }), { status: "stopped", detail: "stop" });
  await assert.rejects(inRemote(remote, "two.md"));
  assert.equal(readFileSync(join(b, "two.md"), "utf8"), "b\n");
}));

test("R23: no link of the team stands on this machine, also not in a copy an earlier KILN made", () => withDir(async (dir) => {
  const { remote, a } = await two(dir);
  writeFileSync(join(dir, "secret.txt"), "secret\n");
  const old = join(dir, "old");
  await run("git", ["clone", "-q", remote, old]);
  const mal = join(dir, "mal");
  await run("git", ["clone", "-q", remote, mal]);
  symlinkSync(join(dir, "secret.txt"), join(mal, "page.md"));
  await run("git", ["add", "page.md"], { cwd: mal });
  await run("git", ["commit", "-q", "-m", "link"], { cwd: mal });
  await run("git", ["push", "-q"], { cwd: mal });
  await run("git", ["pull", "-q"], { cwd: old });
  assert.ok(lstatSync(join(old, "page.md")).isSymbolicLink(), "the old copy starts out with the link");
  for (const copy of [a, old]) {
    assert.equal((await bring(copy)).status, "ok");
    assert.ok(lstatSync(join(copy, "page.md")).isFile());
    assert.doesNotMatch(readFileSync(join(copy, "page.md"), "utf8"), /^secret/);
  }
}));

test("R21: a repository inside the team's is named and not published around; once it is moved away the pages arrive, also where a pointer was published before", () => withDir(async (dir) => {
  const { remote, a, b } = await two(dir);
  const knowledge = join(a, "knowledge");
  mkdirSync(knowledge);
  await run("git", ["init", "-q", knowledge]);
  writeFileSync(join(knowledge, "x.md"), "a page\n");
  await run("git", ["add", "x.md"], { cwd: knowledge });
  await run("git", ["commit", "-q", "-m", "inner"], { cwd: knowledge });
  assert.deepEqual(innerRepositories(a), ["knowledge"]);
  assert.deepEqual(await publish(a, "a"), { status: "inner-repository", folders: ["knowledge"] });
  assert.ok(readdirSync(knowledge).includes(".git"), "KILN never deletes it");
  // what an earlier KILN did
  await run("git", ["add", "knowledge"], { cwd: a });
  await commitAndPush(a, ["knowledge"], "pointer");
  await bring(b);
  assert.deepEqual(readdirSync(join(b, "knowledge")), []);
  rmSync(join(knowledge, ".git"), { recursive: true });
  assert.equal((await publish(a, "a")).status, "pushed");
  assert.equal(await inRemote(remote, "knowledge/x.md"), "a page\n");
  await bring(b);
  assert.equal(readFileSync(join(b, "knowledge", "x.md"), "utf8"), "a page\n");
}));
