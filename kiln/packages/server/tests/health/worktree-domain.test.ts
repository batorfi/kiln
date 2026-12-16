// r27 (research.md R10, WORK-6): the watcher's own bench/worktree domain tick calls `orphanedWorktrees`
// (UNCHANGED) and raises exactly one signal per orphan it returns — a real git repo, never a mock of `git`
// (the same standard `worktree.test.ts` already holds itself to).
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { WorkshopStore } from "#workshop/store.ts";
import { registerFactory, retireFactory } from "#workshop/registry.ts";
import { createFactoryWorktree } from "#workshop/worktree.ts";
import { tick } from "#server/health/watcher.ts";
import { worktreeDomainCheck } from "#server/health/worktree-domain.ts";

const run = promisify(execFile);

async function withRepoAndHost(run_: (repoRoot: string, hostDir: string, store: WorkshopStore) => Promise<void>): Promise<void> {
  const root = mkdtempSync(join(tmpdir(), "k27-wtdomain-"));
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

test("a tick raises exactly one signal for a retired factory's un-cleaned worktree", () =>
  withRepoAndHost(async (repoRoot, hostDir, store) => {
    registerFactory(hostDir, store, "alpha", "/tmp/factory-a", "alpha");
    await createFactoryWorktree(repoRoot, hostDir, store, "alpha", join(repoRoot, "..", "alpha-worktree"));
    retireFactory(hostDir, store, "alpha");

    await tick(hostDir, store, [worktreeDomainCheck], Date.now());

    const open = store.listSignals();
    assert.equal(open.length, 1);
    assert.equal(open[0]!.domain, "bench");
    assert.equal(open[0]!.conditionKey, "orphaned-worktree");
    assert.equal(open[0]!.subject, "factory:alpha");
    assert.equal(open[0]!.severity, "warning");
    assert.equal(open[0]!.brokenGuarantee, false);
  }));

test("a tick with no orphan raises nothing, and resolves one if the worktree is since cleaned up", () =>
  withRepoAndHost(async (repoRoot, hostDir, store) => {
    registerFactory(hostDir, store, "alpha", "/tmp/factory-a", "alpha");
    await createFactoryWorktree(repoRoot, hostDir, store, "alpha", join(repoRoot, "..", "alpha-worktree"));
    retireFactory(hostDir, store, "alpha");
    await tick(hostDir, store, [worktreeDomainCheck], 1000);
    assert.equal(store.listSignals().length, 1);

    const { removeFactoryWorktree } = await import("#workshop/worktree.ts");
    await removeFactoryWorktree(repoRoot, hostDir, store, "alpha");
    await tick(hostDir, store, [worktreeDomainCheck], 2000);
    assert.equal(store.listSignals().length, 0);
  }));
