// r26 T010 (research.md R4): `diffFactsOf` against a throwaway git tree — a real `git diff`, not a fixture.
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, writeFileSync, rmSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { diffFactsOf } from "#record/config/diff-facts.ts";

const run = promisify(execFile);

async function initRepo(): Promise<string> {
  const dir = mkdtempSync(join(tmpdir(), "kiln-diff-facts-"));
  await run("git", ["init", "-q"], { cwd: dir });
  await run("git", ["config", "user.email", "test@example.com"], { cwd: dir });
  await run("git", ["config", "user.name", "Test"], { cwd: dir });
  writeFileSync(join(dir, "README.md"), "hello\n");
  await run("git", ["add", "."], { cwd: dir });
  await run("git", ["commit", "-q", "-m", "base"], { cwd: dir });
  return dir;
}

/** `git diff` never sees an untracked file — staging it is how a feature's own, not-yet-committed changes are visible, the same as a real worktree's unstaged edits would be once added. */
async function stage(dir: string): Promise<void> {
  await run("git", ["add", "-A"], { cwd: dir });
}

test("a dependency manifest change is reported", async () => {
  const dir = await initRepo();
  try {
    writeFileSync(join(dir, "package.json"), '{"name":"x"}\n');
    await stage(dir);
    const facts = await diffFactsOf("HEAD", dir);
    assert.equal(facts.dependencyChanged, true);
    assert.equal(facts.lockfileChanged, false);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("a lockfile change is reported, distinct from a dependency manifest change", async () => {
  const dir = await initRepo();
  try {
    writeFileSync(join(dir, "package-lock.json"), "{}\n");
    await stage(dir);
    const facts = await diffFactsOf("HEAD", dir);
    assert.equal(facts.lockfileChanged, true);
    assert.equal(facts.dependencyChanged, false);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("distinct file-type extensions are collected, and a diff's total changed lines counted", async () => {
  const dir = await initRepo();
  try {
    writeFileSync(join(dir, "a.sql"), "select 1;\nselect 2;\n");
    writeFileSync(join(dir, "b.ts"), "const x = 1;\n");
    await stage(dir);
    const facts = await diffFactsOf("HEAD", dir);
    assert.deepEqual([...facts.fileTypesChanged!].sort(), [".sql", ".ts"]);
    assert.equal(facts.changedLines, 3);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("no change at all yields all-false/empty facts", async () => {
  const dir = await initRepo();
  try {
    const facts = await diffFactsOf("HEAD", dir);
    assert.equal(facts.dependencyChanged, false);
    assert.equal(facts.lockfileChanged, false);
    assert.deepEqual(facts.fileTypesChanged, []);
    assert.equal(facts.changedLines, 0);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
