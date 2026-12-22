// r31 (BROWN-8, data-model.md §7): `rebaseAt`'s own three outcomes — clean (no drift), drifted (the feature's
// own touched files also changed upstream), conflict (a person decides, never a worker) — against real local
// git repos (two worktrees of the SAME repo, one "upstream," one the feature's own branch).
import { test } from "node:test";
import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { promisify } from "node:util";
import { rebaseAt } from "#workshop/rebase.ts";

const run = promisify(execFile);
const git = (dir: string, args: string[]) => run("git", args, { cwd: dir });
const commit = (dir: string, msg: string) => run("git", ["-c", "user.email=t@t", "-c", "user.name=t", "commit", "-q", "-m", msg], { cwd: dir });

async function repoWithFeatureBranch(): Promise<string> {
  const dir = mkdtempSync(join(tmpdir(), "k31-rebase-"));
  await git(dir, ["init", "-q"]);
  await git(dir, ["checkout", "-q", "-b", "main"]);
  writeFileSync(join(dir, "own.txt"), "line1\nline2\nline3\n");
  await git(dir, ["add", "-A"]);
  await commit(dir, "init");
  await git(dir, ["checkout", "-q", "-b", "feature"]);
  writeFileSync(join(dir, "own.txt"), "line1-feature\nline2\nline3\n");
  await git(dir, ["add", "-A"]);
  await commit(dir, "feature touches own.txt");
  return dir;
}

test("clean: nothing the feature touched changed upstream", async () => {
  const dir = await repoWithFeatureBranch();
  try {
    const result = await rebaseAt(dir, "main");
    assert.deepEqual(result, { outcome: "clean" });
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("drifted: upstream also changed the SAME file, on a different line — no conflict, but still drift", async () => {
  const dir = await repoWithFeatureBranch();
  try {
    await git(dir, ["checkout", "-q", "main"]);
    writeFileSync(join(dir, "own.txt"), "line1\nline2\nline3-upstream\n");
    await git(dir, ["add", "-A"]);
    await commit(dir, "upstream touches own.txt, a different line");
    await git(dir, ["checkout", "-q", "feature"]);
    const result = await rebaseAt(dir, "main");
    assert.equal(result.outcome, "drifted");
    assert.deepEqual((result as { drifted: string[] }).drifted, ["own.txt"]);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("conflict: upstream and the feature both changed the SAME line, left paused for a person", async () => {
  const dir = await repoWithFeatureBranch();
  try {
    await git(dir, ["checkout", "-q", "main"]);
    writeFileSync(join(dir, "own.txt"), "line1-upstream\nline2\nline3\n");
    await git(dir, ["add", "-A"]);
    await commit(dir, "upstream touches own.txt's first line too");
    await git(dir, ["checkout", "-q", "feature"]);
    const result = await rebaseAt(dir, "main");
    assert.equal(result.outcome, "conflict");
    assert.deepEqual((result as { conflicted: string[] }).conflicted, ["own.txt"]);
    await run("git", ["rebase", "--abort"], { cwd: dir }); // leave the repo usable for cleanup
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
