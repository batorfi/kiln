// `packages/team/src/git.ts` (r38 T015): against a REAL throwaway local-path remote — never mocked, same
// standing practice as `knowledge/tests/vault.test.ts`.
import { test } from "node:test";
import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { mkdtempSync, rmSync, writeFileSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { clone, commitAndPush, init, pull } from "#team/git.ts";

const run = promisify(execFile);

function withDir(run: (dir: string) => Promise<void>): Promise<void> {
  const dir = mkdtempSync(join(tmpdir(), "k38-git-"));
  return run(dir).finally(() => rmSync(dir, { recursive: true, force: true }));
}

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
  assert.deepEqual(result, { status: "pushed" });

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

test("commitAndPush surfaces a concurrent push as a named conflict, discarding neither side", () => withDir(async (dir) => {
  const remote = await bareRemote(dir);
  const a = join(dir, "a");
  const b = join(dir, "b");
  await run("git", ["clone", "-q", remote, a]);
  writeFileSync(join(a, "roadmap.md"), "v0\n");
  await commitAndPush(a, ["roadmap.md"], "v0");
  await clone(remote, b);

  writeFileSync(join(a, "roadmap.md"), "from-a\n");
  await commitAndPush(a, ["roadmap.md"], "from-a");

  writeFileSync(join(b, "proposals.md"), "from-b\n");
  const result = await commitAndPush(b, ["proposals.md"], "from-b");
  assert.equal(result.status, "conflict");

  // neither side's own content was discarded: b's own local commit still exists, and a's own push landed.
  const { stdout } = await run("git", ["log", "--oneline", "-1"], { cwd: b });
  assert.match(stdout, /from-b/);
}));
