// r29 (T030/T035): the real CleanCloneApi over a registered worktree — a committed skeleton passes, a file that
// exists only in the worktree fails, and head() tracks the committed head.
import { test } from "node:test";
import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { promisify } from "node:util";
import { WorkshopStore } from "#workshop/store.ts";
import { makeRealCleanClonePort } from "#server/clean-clone-port.ts";

const run = promisify(execFile);
const git = (cwd: string, ...a: string[]) => run("git", ["-c", "user.email=t@t", "-c", "user.name=t", ...a], { cwd });

async function withSkeleton<T>(thinPath: string | undefined, body: (hostDir: string, wt: string) => Promise<T>): Promise<T> {
  const dir = mkdtempSync(join(tmpdir(), "k29-cc-port-"));
  try {
    const wt = join(dir, "wt");
    await run("git", ["init", "-q", wt]);
    writeFileSync(join(wt, "needed.txt"), "x");
    if (thinPath) writeFileSync(join(wt, "kiln.skeleton.yaml"), `thin_path: "${thinPath}"\n`);
    await git(wt, "add", "-A");
    await git(wt, "commit", "-q", "-m", "init");
    const store = new WorkshopStore(join(dir, "workshop"));
    store.createWorktree("f1", wt, Date.now());
    store.close();
    return await body(dir, wt);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}
const commands = async () => ({ build: ["test -f needed.txt"], test: ["true"] });

test("a committed skeleton with a declared thin path passes; head() is the committed head", async () => {
  await withSkeleton("echo walked", async (hostDir, wt) => {
    const port = makeRealCleanClonePort(hostDir, "f1", commands);
    const r = await port.run("skeleton");
    assert.deepEqual(r.steps.map((s) => [s.name, s.ok]), [["build", true], ["test", true], ["thin-path", true]]);
    assert.equal(r.commit, await port.head());
    assert.equal(r.commit, (await run("git", ["rev-parse", "HEAD"], { cwd: wt })).stdout.trim());
  });
});

test("an uncommitted file the build needs fails the check; a missing kiln.skeleton.yaml fails the thin-path step honestly", async () => {
  await withSkeleton(undefined, async (hostDir, wt) => {
    const port = makeRealCleanClonePort(hostDir, "f1", async () => ({ build: ["test -f only-in-worktree.txt"], test: ["true"] }));
    writeFileSync(join(wt, "only-in-worktree.txt"), "x");
    const r = await port.run("skeleton");
    assert.equal(r.steps[0].ok, false);
    const noThin = await makeRealCleanClonePort(hostDir, "f1", commands).run("skeleton");
    assert.deepEqual(noThin.steps.at(-1)!.tail, "no kiln.skeleton.yaml thin_path declared");
  });
});

test("a factory with no registered worktree fails honestly and its head is null", async () => {
  const dir = mkdtempSync(join(tmpdir(), "k29-cc-port-none-"));
  try {
    const port = makeRealCleanClonePort(dir, "nope", commands);
    assert.equal(await port.head(), null);
    const r = await port.run("skeleton");
    assert.equal(r.steps[0].ok, false);
    assert.match(r.steps[0].tail, /no worktree/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
