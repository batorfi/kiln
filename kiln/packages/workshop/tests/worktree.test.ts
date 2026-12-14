// r25 (WORK-6): a real `git worktree add`/`remove`, against a real scratch git repo — never a mock of `git`
// itself (the same standard this repo already holds `knowledge/src/vault.ts`'s own tests to).
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, mkdtempSync, rmSync } from "node:fs";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { WorkshopStore } from "#workshop/store.ts";
import { registerFactory } from "#workshop/registry.ts";
import { createFactoryWorktree, orphanedWorktrees, removeFactoryWorktree } from "#workshop/worktree.ts";

const run = promisify(execFile);

async function withRepoAndHost(run_: (repoRoot: string, hostDir: string, store: WorkshopStore) => Promise<void>): Promise<void> {
  const root = mkdtempSync(join(tmpdir(), "k25-worktree-"));
  const repoRoot = join(root, "repo");
  const hostDir = join(root, "host");
  await run("git", ["init", "-q", repoRoot]);
  await run("git", ["-C", repoRoot, "config", "user.email", "test@example.com"]);
  await run("git", ["-C", repoRoot, "config", "user.name", "Test"]);
  await run("git", ["-C", repoRoot, "commit", "--allow-empty", "-q", "-m", "first"]);
  const store = new WorkshopStore(hostDir);
  try {
    await run_(repoRoot, hostDir, store);
  } finally {
    store.close();
    rmSync(root, { recursive: true, force: true });
  }
}

test("creating a factory's worktree makes a real directory on a fresh branch, and commits workshop.worktree-created", () =>
  withRepoAndHost(async (repoRoot, hostDir, store) => {
    registerFactory(hostDir, store, "alpha", "/tmp/factory-a", "alpha");
    const worktreePath = join(repoRoot, "..", "alpha-worktree");
    const record = await createFactoryWorktree(repoRoot, hostDir, store, "alpha", worktreePath);
    assert.equal(record.path, worktreePath);
    assert.ok(existsSync(join(worktreePath, ".git")));
    const branch = await run("git", ["-C", worktreePath, "branch", "--show-current"]);
    assert.equal(branch.stdout.trim(), "kiln/alpha");
  }));

test("removing a factory's worktree deletes the real directory, and commits workshop.worktree-removed", () =>
  withRepoAndHost(async (repoRoot, hostDir, store) => {
    registerFactory(hostDir, store, "alpha", "/tmp/factory-a", "alpha");
    const worktreePath = join(repoRoot, "..", "alpha-worktree");
    await createFactoryWorktree(repoRoot, hostDir, store, "alpha", worktreePath);
    await removeFactoryWorktree(repoRoot, hostDir, store, "alpha");
    assert.ok(!existsSync(worktreePath));
    assert.ok(store.getWorktree("alpha")!.removedAt !== null);
  }));

test("a retired factory whose worktree was never cleaned up shows up as an orphan", () =>
  withRepoAndHost(async (repoRoot, hostDir, store) => {
    registerFactory(hostDir, store, "alpha", "/tmp/factory-a", "alpha");
    const worktreePath = join(repoRoot, "..", "alpha-worktree");
    await createFactoryWorktree(repoRoot, hostDir, store, "alpha", worktreePath);
    const { retireFactory } = await import("#workshop/registry.ts");
    retireFactory(hostDir, store, "alpha");

    const orphans = orphanedWorktrees(store);
    assert.equal(orphans.length, 1);
    assert.equal(orphans[0]!.factoryId, "alpha");
  }));
