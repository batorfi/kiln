// r29 (T030, FR-023..FR-026): the clean-clone run against a REAL temporary git repository — the whole point is
// that a file present in the worktree but never committed must make the clone fail.
import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { existsSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { cloneAndRun } from "#workshop/clean-clone.ts";

const git = (cwd: string, ...args: string[]) => execFileSync("git", args, { cwd, stdio: "pipe" }).toString();
function repo(files: Record<string, string>, commit = true): string {
  const dir = mkdtempSync(join(tmpdir(), "k29-cc-repo-"));
  git(dir, "init", "-q");
  git(dir, "config", "user.email", "t@example.test");
  git(dir, "config", "user.name", "t");
  for (const [n, c] of Object.entries(files)) writeFileSync(join(dir, n), c);
  if (commit) {
    git(dir, "add", "-A");
    git(dir, "commit", "-q", "-m", "init");
  }
  return dir;
}
const cleanClones = () => readdirSync(tmpdir()).filter((n) => n.startsWith("kiln-clean-clone-"));
const cmds = (over: object = {}) => async () => ({ build: ["test -f needed.txt"], test: ["echo tests ok"], thinPath: "echo walked", ...over });

test("a committed project passes build, test and the thin path in the clone", async () => {
  const dir = repo({ "needed.txt": "x" });
  try {
    const r = await cloneAndRun(dir, cmds());
    assert.deepEqual(r.steps.map((s) => [s.name, s.ok]), [["build", true], ["test", true], ["thin-path", true]]);
    assert.equal(r.commit, git(dir, "rev-parse", "HEAD").trim());
    assert.match(r.steps[1].tail, /tests ok/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("a file in the worktree that was never committed makes the clone's build fail, and later steps are 'not run'", async () => {
  const dir = repo({ "other.txt": "x" });
  writeFileSync(join(dir, "needed.txt"), "only in the worktree");
  try {
    const r = await cloneAndRun(dir, cmds());
    assert.deepEqual(r.steps.map((s) => [s.name, s.ok, s.tail === "not run"]), [["build", false, false], ["test", false, true], ["thin-path", false, true]]);
    assert.equal(r.steps[0].exitCode, 1);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("a missing thin path fails honestly; a repository with no commit fails honestly; nothing discovered fails", async () => {
  const dir = repo({ "needed.txt": "x" });
  const empty = repo({}, false);
  try {
    const noThin = await cloneAndRun(dir, cmds({ thinPath: undefined }));
    assert.deepEqual(noThin.steps.at(-1), { name: "thin-path", command: "(none)", ok: false, exitCode: 1, tail: "no kiln.skeleton.yaml thin_path declared" });
    const none = await cloneAndRun(empty, cmds());
    assert.deepEqual([none.commit, none.steps[0].ok, none.steps[0].tail], ["none", false, "nothing committed"]);
    const nothing = await cloneAndRun(dir, async () => ({ build: [], test: [] }));
    assert.equal(nothing.steps[0].ok, false);
    assert.match(nothing.steps[0].tail, /no build or test command/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
    rmSync(empty, { recursive: true, force: true });
  }
});

test("the temporary clone directory is removed on both outcomes, and the clone path is what resolve() sees", async () => {
  const dir = repo({ "needed.txt": "x" });
  const before = cleanClones().length;
  let seen = "";
  try {
    await cloneAndRun(dir, async (clone) => ((seen = clone), { build: ["true"], test: ["false"], thinPath: "true" }));
    await cloneAndRun(dir, cmds());
    assert.equal(cleanClones().length, before);
    assert.ok(seen.includes("kiln-clean-clone-") && !existsSync(seen));
    assert.equal(existsSync(join(dir, ".git")), true, "the original repository is untouched");
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
