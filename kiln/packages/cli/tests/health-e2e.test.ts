// r27 (US1 acceptance scenarios, quickstart.md §1): a real `kiln workshop start` process's own watcher tick
// raises a real, self-explaining signal for a real orphaned worktree, and `kiln health` reads it back offline —
// the SAME two-process shape `workshop-channel.test.ts` already holds `kiln workshop` to.
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { kiln, startKilnWorkshop, type KilnOwner } from "./support/kiln.ts";

const run = promisify(execFile);

function world() {
  const dir = mkdtempSync(join(tmpdir(), "k27-e2e-"));
  const hostDir = join(dir, "host");
  const repoRoot = join(dir, "repo");
  const configDir = join(dir, "kiln.config");
  mkdirSync(configDir, { recursive: true });
  writeFileSync(join(configDir, "health.yaml"), "tick_interval_ms: 200\n"); // fast ticks — never a real 30s wait in a test
  return { dir, hostDir, repoRoot, configDir, cleanup: () => rmSync(dir, { recursive: true, force: true }) };
}

test("US1: a real watcher tick raises a self-explaining signal for an orphaned worktree, and kiln health reports it", async () => {
  const w = world();
  let workshop: KilnOwner | undefined;
  try {
    await run("git", ["init", "-q", w.repoRoot]);
    await run("git", ["-C", w.repoRoot, "config", "user.email", "test@example.com"]);
    await run("git", ["-C", w.repoRoot, "config", "user.name", "Test"]);
    await run("git", ["-C", w.repoRoot, "commit", "--allow-empty", "-q", "-m", "first"]);

    workshop = startKilnWorkshop(w.hostDir, w.repoRoot, {}, 20_000, ["--config-dir", w.configDir]);
    await workshop.ready;

    const registered = await kiln(["workshop", "register", "--host-dir", w.hostDir, "--store", "/tmp/k27-factory-a", "--name", "alpha"]);
    assert.equal(registered.code, 0, registered.stderr);

    // a worktree record for "alpha", then retiring it — mirrors worktree.test.ts's own real-git setup.
    const { WorkshopStore } = await import("#workshop/store.ts");
    const { createFactoryWorktree } = await import("#workshop/worktree.ts");
    const { retireFactory } = await import("#workshop/registry.ts");
    const store = new WorkshopStore(w.hostDir);
    await createFactoryWorktree(w.repoRoot, w.hostDir, store, "alpha", join(w.repoRoot, "..", "alpha-worktree"));
    retireFactory(w.hostDir, store, "alpha");
    store.close();

    // give the real watcher's own 200ms tick a couple of cycles to observe the new orphan.
    await new Promise((resolve) => setTimeout(resolve, 900));

    const health = await kiln(["health", "--host-dir", w.hostDir]);
    assert.equal(health.code, 0, health.stderr);
    assert.ok(health.stdout.includes("alpha"), health.stdout);
    assert.ok(health.stdout.includes("orphaned-worktree") || health.stdout.includes("worktree was never cleaned up"), health.stdout);
    assert.ok(health.stdout.includes("healthy") || health.stdout.includes("watcher"), health.stdout);
  } finally {
    workshop?.kill();
    w.cleanup();
  }
});
