// r25 (WORK-6): overlap detection against two real worktrees, each with a real commit touching a shared file —
// never a synthetic file list.
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { WorkshopStore } from "#workshop/store.ts";
import { registerFactory } from "#workshop/registry.ts";
import { createFactoryWorktree } from "#workshop/worktree.ts";
import { detectOverlaps } from "#workshop/overlap.ts";

const run = promisify(execFile);

async function withTwoWorktrees(run_: (repoRoot: string, hostDir: string, store: WorkshopStore) => Promise<void>): Promise<void> {
  const root = mkdtempSync(join(tmpdir(), "k25-overlap-"));
  const repoRoot = join(root, "repo");
  const hostDir = join(root, "host");
  await run("git", ["init", "-q", "-b", "main", repoRoot]);
  await run("git", ["-C", repoRoot, "config", "user.email", "test@example.com"]);
  await run("git", ["-C", repoRoot, "config", "user.name", "Test"]);
  writeFileSync(join(repoRoot, "shared.ts"), "export const x = 1;\n");
  writeFileSync(join(repoRoot, "untouched.ts"), "export const y = 1;\n");
  await run("git", ["-C", repoRoot, "add", "."]);
  await run("git", ["-C", repoRoot, "commit", "-q", "-m", "first"]);

  const store = new WorkshopStore(hostDir);
  try {
    registerFactory(hostDir, store, "alpha", "/tmp/a", "alpha");
    registerFactory(hostDir, store, "beta", "/tmp/b", "beta");
    const alphaPath = join(root, "alpha-worktree");
    const betaPath = join(root, "beta-worktree");
    await createFactoryWorktree(repoRoot, hostDir, store, "alpha", alphaPath);
    await createFactoryWorktree(repoRoot, hostDir, store, "beta", betaPath);
    await run_(repoRoot, hostDir, store);
  } finally {
    store.close();
    rmSync(root, { recursive: true, force: true });
  }
}

async function commitChange(worktreePath: string, file: string, content: string): Promise<void> {
  writeFileSync(join(worktreePath, file), content);
  await run("git", ["-C", worktreePath, "add", file]);
  await run("git", ["-C", worktreePath, "commit", "-q", "-m", `edit ${file}`]);
}

test("two factories editing the SAME file: one overlap signal, naming exactly that file", () =>
  withTwoWorktrees(async (root, hostDir, store) => {
    await commitChange(join(root, "..", "alpha-worktree"), "shared.ts", "export const x = 2;\n");
    await commitChange(join(root, "..", "beta-worktree"), "shared.ts", "export const x = 3;\n");

    const signals = await detectOverlaps(root, hostDir, store);
    assert.equal(signals.length, 1);
    assert.deepEqual(signals[0]!.files, ["shared.ts"]);
    assert.deepEqual([signals[0]!.featureA.factoryId, signals[0]!.featureB.factoryId].sort(), ["alpha", "beta"]);
  }));

test("two factories editing DIFFERENT files: no overlap signal", () =>
  withTwoWorktrees(async (root, hostDir, store) => {
    await commitChange(join(root, "..", "alpha-worktree"), "shared.ts", "export const x = 2;\n");
    await commitChange(join(root, "..", "beta-worktree"), "untouched.ts", "export const y = 2;\n");

    const signals = await detectOverlaps(root, hostDir, store);
    assert.deepEqual(signals, []);
  }));
