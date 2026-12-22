// r39 (TEAM-6, T039): `makeRealPullRequestPort`'s own three new methods — `postReview`/`requiredChecks`/
// `queuePosition` — against a mocked `gh` call surface: a fake executable script named `gh` prepended onto
// `PATH`, never a real network call or real GitHub credentials, the SAME discipline `workshop/tests/
// pull-request.test.ts` already follows for `openPullRequest`'s own git-backed gate.
import { test } from "node:test";
import assert from "node:assert/strict";
import { chmodSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { WorkshopStore } from "#workshop/store.ts";
import { makeRealPullRequestPort } from "#server/pull-request-port.ts";

const run = promisify(execFile);

/** Writes a fake `gh` onto a fresh directory and prepends it to `PATH` for the duration of `body` — the
 * script just echoes `stdout` for any invocation, ignoring its own arguments (these tests assert on the
 * PORT's own parsing, not on which exact `gh` flags were passed). */
async function withFakeGh<T>(stdout: string, body: () => Promise<T>): Promise<T> {
  const dir = mkdtempSync(join(tmpdir(), "k39-fake-gh-"));
  const script = join(dir, "gh");
  writeFileSync(script, `#!/bin/sh\ncat <<'EOF'\n${stdout}\nEOF\n`);
  chmodSync(script, 0o755);
  const original = process.env.PATH;
  process.env.PATH = `${dir}:${original}`;
  try {
    return await body();
  } finally {
    process.env.PATH = original;
    rmSync(dir, { recursive: true, force: true });
  }
}

/** Like `withFakeGh`, but the fake script exits non-zero, so every call through it rejects. */
async function withFakeExitingGh<T>(code: number, body: () => Promise<T>): Promise<T> {
  const dir = mkdtempSync(join(tmpdir(), "k39-fake-gh-fail-"));
  const script = join(dir, "gh");
  writeFileSync(script, `#!/bin/sh\nexit ${code}\n`);
  chmodSync(script, 0o755);
  const original = process.env.PATH;
  process.env.PATH = `${dir}:${original}`;
  try {
    return await body();
  } finally {
    process.env.PATH = original;
    rmSync(dir, { recursive: true, force: true });
  }
}

async function withWorktree<T>(body: (hostDir: string, factoryId: string) => Promise<T>): Promise<T> {
  const dir = mkdtempSync(join(tmpdir(), "k39-pr-port-"));
  try {
    const worktreeDir = join(dir, "wt");
    await run("git", ["init", "-q", worktreeDir]);
    await run("git", ["-c", "user.email=t@t", "-c", "user.name=t", "commit", "--allow-empty", "-q", "-m", "init"], { cwd: worktreeDir });
    const store = new WorkshopStore(join(dir, "workshop"));
    store.createWorktree("f1", worktreeDir, Date.now());
    store.close();
    return await body(dir, "f1");
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

test("postReview answers posted once gh pr review succeeds", async () => {
  await withWorktree(async (hostDir, factoryId) => {
    const port = makeRealPullRequestPort(hostDir, factoryId);
    await withFakeGh("", async () => {
      const result = await port.postReview("f", "https://example.invalid/pr/1", { by: "human@zsolt", decision: "approve" });
      assert.deepEqual(result, { status: "posted" });
    });
  });
});

test("postReview answers failed when gh itself fails", async () => {
  await withWorktree(async (hostDir, factoryId) => {
    const port = makeRealPullRequestPort(hostDir, factoryId);
    await withFakeExitingGh(1, async () => {
      const result = await port.postReview("f", "https://example.invalid/pr/1", { by: "human@zsolt", decision: "approve" });
      assert.equal(result.status, "failed");
    });
  });
});

test("postReview answers failed with no worktree registered for this factory", async () => {
  const dir = mkdtempSync(join(tmpdir(), "k39-pr-port-nowt-"));
  try {
    const port = makeRealPullRequestPort(dir, "no-such-factory");
    const result = await port.postReview("f", "https://example.invalid/pr/1", { by: "human@zsolt", decision: "approve" });
    assert.deepEqual(result, { status: "failed", failureReason: "this factory has no active worktree registered" });
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("requiredChecks parses gh pr checks' own JSON into name/status, mapping the host's own state vocabulary", async () => {
  await withWorktree(async (hostDir, factoryId) => {
    const port = makeRealPullRequestPort(hostDir, factoryId);
    const stdout = JSON.stringify([{ name: "build", state: "SUCCESS" }, { name: "lint", state: "FAILURE" }, { name: "deploy", state: "PENDING" }]);
    await withFakeGh(stdout, async () => {
      const checks = await port.requiredChecks("f", "https://example.invalid/pr/1");
      assert.deepEqual(checks, [{ name: "build", status: "passed" }, { name: "lint", status: "failed" }, { name: "deploy", status: "pending" }]);
    });
  });
});

test("requiredChecks answers an empty array when gh itself fails (no real checks to report)", async () => {
  await withWorktree(async (hostDir, factoryId) => {
    const port = makeRealPullRequestPort(hostDir, factoryId);
    const checks = await port.requiredChecks("f", "https://example.invalid/pr/1");
    assert.deepEqual(checks, []);
  });
});

test("queuePosition reads a real merge-queue entry's own position when gh reports one", async () => {
  await withWorktree(async (hostDir, factoryId) => {
    const port = makeRealPullRequestPort(hostDir, factoryId);
    const stdout = JSON.stringify({ mergeQueueEntry: { position: 3 } });
    await withFakeGh(stdout, async () => {
      const result = await port.queuePosition("f", "https://example.invalid/pr/1");
      assert.deepEqual(result, { position: 3, total: 3 });
    });
  });
});

test("queuePosition answers no-queue when the host reports no merge-queue entry at all", async () => {
  await withWorktree(async (hostDir, factoryId) => {
    const port = makeRealPullRequestPort(hostDir, factoryId);
    const stdout = JSON.stringify({});
    await withFakeGh(stdout, async () => {
      const result = await port.queuePosition("f", "https://example.invalid/pr/1");
      assert.equal(result, "no-queue");
    });
  });
});
