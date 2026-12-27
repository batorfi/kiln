import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { copyAt, CopyError, mainOf, makeCopy, ownFolderOf, removeCopy, shortName } from "#workshop/copies.ts";

const git = (cwd: string, ...a: string[]): string => execFileSync("git", ["-c", "user.name=T", "-c", "user.email=t@example.invalid", "-c", "commit.gpgsign=false", ...a], { cwd, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }).trim();
async function project(fn: (p: { repo: string; place: string; dir: string }) => Promise<void>): Promise<void> {
  const dir = realpathSync(mkdtempSync(join(tmpdir(), "kiln-copies-"))), repo = join(dir, "repo");
  try { mkdirSync(join(repo, "specs/007-old"), { recursive: true }); git(dir, "init", "-q", "-b", "main", repo); writeFileSync(join(repo, "a.txt"), "a\n"); writeFileSync(join(repo, "specs/007-old/spec.md"), "x"); git(repo, "add", "-A"); git(repo, "commit", "-qm", "first"); await fn({ repo, place: join(dir, "copies/shop/retry"), dir }); }
  finally { rmSync(dir, { recursive: true, force: true }); }
}
const what = { feature: "r1", title: "Retry a failed card payment" };

test("a name for a branch is short, plain and never empty", () => {
  assert.equal(shortName("Retry a failed card payment", "r1"), "retry-a-failed-card-payment"); assert.equal(shortName("  Fizetés: újra!  ", "r1"), "fizetes-ujra"); assert.equal(shortName("支払い", "r1"), "r1"); assert.equal(shortName("..", "/"), "feature");
  const long = shortName("a very long title that somebody wrote without thinking about names of branches", "r1"); assert.ok(long.length <= 48 && !long.endsWith("-")); assert.equal(shortName("x".repeat(80), "r1").length, 48);
});

test("the person's folder is not touched, and the copy stands on its own branch from main", () => project(async ({ repo, place }) => {
  git(repo, "switch", "-qc", "mine"); writeFileSync(join(repo, "a.txt"), "changed\n"); writeFileSync(join(repo, "new.txt"), "n");
  const before = git(repo, "status", "--porcelain"), c = await makeCopy(repo, place, what);
  assert.deepEqual([c.branch, c.baseName, c.documents], ["retry-a-failed-card-payment", "main", "specs/008-retry-a-failed-card-payment"]); assert.equal(c.base, git(repo, "rev-parse", "main"));
  assert.equal(readFileSync(join(place, "a.txt"), "utf8"), "a\n"); assert.equal(git(place, "symbolic-ref", "--short", "HEAD"), c.branch);
  assert.equal(git(repo, "status", "--porcelain"), before); assert.equal(git(repo, "symbolic-ref", "--short", "HEAD"), "mine");
}));

test("asked twice, and cut off at each step, there is one copy and one branch", () => project(async ({ repo, place }) => {
  const c = await makeCopy(repo, place, what), one = (): void => { assert.equal(git(repo, "branch", "--list", "retry*").split("\n").length, 1); assert.equal(git(repo, "worktree", "list").split("\n").length, 2); };
  assert.deepEqual(await makeCopy(repo, place, what), c); one();
  git(repo, "worktree", "remove", "--force", place); assert.deepEqual(await makeCopy(repo, place, what), c); one(); // the plan and the branch are there, the folder is not
  git(repo, "worktree", "remove", "--force", place); git(repo, "branch", "-D", c.branch); mkdirSync(place); writeFileSync(join(place, "half"), "x"); assert.deepEqual(await makeCopy(repo, place, what), c); one(); assert.equal(existsSync(join(place, "half")), false); // only the plan, and half a folder
}));

test("a branch or a folder of somebody else is never taken", () => project(async ({ repo, place }) => {
  git(repo, "branch", "retry-a-failed-card-payment"); const c = await makeCopy(repo, place, what); assert.equal(c.branch, "retry-a-failed-card-payment-2");
  const other = `${place}-other`; mkdirSync(other); writeFileSync(join(other, "theirs"), "x"); await assert.rejects(makeCopy(repo, other, what), CopyError); assert.ok(existsSync(join(other, "theirs")));
  writeFileSync(join(place, "b.txt"), "b"); git(place, "add", "-A"); git(place, "commit", "-qm", "work"); git(repo, "worktree", "remove", place); await assert.rejects(makeCopy(repo, place, what), /other work/);
}));

test("the copy is taken away only when nothing in it is unsaved, and the branch stays", () => project(async ({ repo, place }) => {
  const c = await makeCopy(repo, place, what); mkdirSync(ownFolderOf(place)); writeFileSync(join(place, "b.txt"), "b");
  assert.deepEqual(await removeCopy(repo, place), { removed: false, unsaved: ["b.txt"] }); assert.ok(existsSync(join(place, "b.txt")));
  git(place, "add", "-A"); git(place, "commit", "-qm", "work"); assert.equal((await removeCopy(repo, place)).removed, true);
  assert.equal(existsSync(place) || existsSync(ownFolderOf(place)) || copyAt(place) !== null, false); assert.ok(git(repo, "rev-parse", c.branch)); assert.equal((await removeCopy(repo, place)).removed, true);
}));

test("main is what the code host has, or the person's own when that is further; a host that does not answer is said", () => project(async ({ repo, dir }) => {
  assert.equal((await mainOf(repo)).asked, null);
  const host = join(dir, "host.git"), other = join(dir, "other"); git(dir, "clone", "-q", "--bare", repo, host); git(repo, "remote", "add", "origin", host); git(dir, "clone", "-q", host, other);
  writeFileSync(join(other, "c.txt"), "c"); git(other, "add", "-A"); git(other, "commit", "-qm", "theirs"); git(other, "push", "-q", "origin", "main");
  assert.deepEqual(await mainOf(repo), { name: "main", commit: git(other, "rev-parse", "HEAD"), asked: true });
  git(repo, "merge", "-q", "--ff-only", "origin/main"); writeFileSync(join(repo, "d.txt"), "d"); git(repo, "add", "-A"); git(repo, "commit", "-qm", "mine"); assert.equal((await mainOf(repo)).commit, git(repo, "rev-parse", "HEAD"));
  rmSync(host, { recursive: true }); assert.equal((await mainOf(repo)).asked, false);
}));

test("no hook of the project runs, and a project without a commit is refused in words", () => project(async ({ repo, place, dir }) => {
  writeFileSync(join(repo, ".git/hooks/post-checkout"), `#!/bin/sh\necho ran > '${dir}/ran'\n`); chmodSync(join(repo, ".git/hooks/post-checkout"), 0o755);
  await makeCopy(repo, place, what); assert.equal(existsSync(join(dir, "ran")), false);
  const empty = join(dir, "empty"); git(dir, "init", "-q", "-b", "main", empty); await assert.rejects(mainOf(empty), /no commit yet/); await assert.rejects(mainOf(dir), /not kept in Git/);
}));
