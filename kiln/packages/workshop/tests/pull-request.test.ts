// r31 (BROWN-5, data-model.md §5/§6): `hasRealRemote` true/false against a real local git repo with/without a
// configured `origin`; `openPullRequest`'s own `status` discriminates `opened`/`no-remote`/`failed` (SC-005,
// SC-006). No real `gh` call is exercised here (no network, no real GitHub credentials in a test) — only the
// `hasRealRemote`-gated branch, which is this module's own, real git-backed logic.
import { test } from "node:test";
import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { promisify } from "node:util";
import { hasRealRemote, openPullRequest } from "#workshop/pull-request.ts";

const run = promisify(execFile);

async function gitRepo(): Promise<string> {
  const dir = mkdtempSync(join(tmpdir(), "k31-pr-"));
  await run("git", ["init", "-q"], { cwd: dir });
  await run("git", ["-c", "user.email=t@t", "-c", "user.name=t", "commit", "--allow-empty", "-q", "-m", "init"], { cwd: dir });
  return dir;
}

test("hasRealRemote is false with no origin configured", async () => {
  const dir = await gitRepo();
  try {
    assert.equal(await hasRealRemote(dir), false);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("hasRealRemote is true once origin is configured", async () => {
  const dir = await gitRepo();
  try {
    await run("git", ["remote", "add", "origin", "https://example.invalid/repo.git"], { cwd: dir });
    assert.equal(await hasRealRemote(dir), true);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("openPullRequest answers no-remote without ever shelling to gh, when no remote is configured", async () => {
  const dir = await gitRepo();
  try {
    const result = await openPullRequest(dir, { title: "t", body: "b" });
    assert.deepEqual(result, { status: "no-remote" });
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
