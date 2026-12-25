// r35 T011 (FR-002, FR-004, FR-023, SC-007): a spike has a folder and a branch of its own, and the person's clone stays as it was.
import { test } from "node:test";
import assert from "node:assert/strict";
import { chmodSync, existsSync, mkdirSync, rmSync, truncateSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { addWorktree, beginAt, branchName, changedSince, deleteBranch, MARK, removeWorktree, save, sizeOf, spikeBranches } from "#bench/spike/worktree.ts";
import { runGit, withLab, type Lab } from "./support/spike.ts";

const look = (l: Lab): string[] => [l.git(l.repo, "status", "--porcelain"), l.git(l.repo, "rev-parse", "HEAD"), l.git(l.repo, "symbolic-ref", "HEAD"), l.git(l.repo, "stash", "list"), l.git(l.repo, "rev-parse", "main")];

test("the clone keeps its branch, its files and its uncommitted changes, from the start to the end of a spike", () => withLab(async (l) => {
  writeFileSync(join(l.repo, "a.txt"), "changed\n"); writeFileSync(join(l.repo, "mine.txt"), "mine\n");
  const before = look(l), begin = await beginAt(l.repo); assert.deepEqual([begin.baseName, begin.uncommitted], ["main", 2]);
  const s = await l.begin(); assert.equal(existsSync(join(s.folder, "mine.txt")), false);
  writeFileSync(join(s.folder, "a.txt"), "spike\n"); await save(s.folder, s.branch, s.id, "try");
  await removeWorktree(l.repo, s.folder);
  assert.equal(existsSync(s.folder), false); assert.deepEqual(look(l), before);
  assert.equal(l.git(l.repo, "show", `${s.branch}:a.txt`), "spike", "the branch stays");
}));
test("what is saved: everything git does not ignore, marked, without hooks, in the person's name, and nothing twice", () => withLab(async (l) => {
  mkdirSync(join(l.repo, ".git/hooks"), { recursive: true });
  for (const h of ["pre-commit", "commit-msg", "post-commit", "post-checkout"]) { writeFileSync(join(l.repo, ".git/hooks", h), `#!/bin/sh\ntouch "${l.root}/hook-ran"\nexit 1\n`); chmodSync(join(l.repo, ".git/hooks", h), 0o755); }
  const s = await l.begin(); mkdirSync(join(s.folder, "ignored")); writeFileSync(join(s.folder, "ignored/x"), "x"); writeFileSync(join(s.folder, "new file.txt"), "n"); rmSync(join(s.folder, "a.txt"));
  assert.deepEqual(await changedSince(s.folder, s.base), ["a.txt", "new file.txt"]);
  const one = await save(s.folder, s.branch, s.id, "before a run"); assert.deepEqual([one.files, one.leftOut], [2, []]);
  assert.equal(existsSync(join(l.root, "hook-ran")), false);
  assert.equal(l.git(s.folder, "log", "-1", `--format=%an|%(trailers:key=${MARK},valueonly)`).trim(), `Ana|${s.id}`);
  assert.deepEqual(await save(s.folder, s.branch, s.id, "again"), { commit: one.commit, files: 0, leftOut: [] });
}));
test("a very large file is not put into the repository, and is named", () => withLab(async (l) => {
  const s = await l.begin(); writeFileSync(join(s.folder, "big[1].bin"), ""); truncateSync(join(s.folder, "big[1].bin"), 21 * 1024 * 1024); writeFileSync(join(s.folder, "small.txt"), "s");
  const r = await save(s.folder, s.branch, s.id, "x"); assert.deepEqual([r.files, r.leftOut], [1, ["big[1].bin"]]);
  assert.equal(sizeOf(s.folder) > 21 * 1024 * 1024, true);
}));
test("on another branch nothing is committed; a folder that was deleted by hand loses only what was not committed", () => withLab(async (l) => {
  const s = await l.begin(); writeFileSync(join(s.folder, "n.txt"), "n"); await save(s.folder, s.branch, s.id, "x");
  l.git(s.folder, "switch", "-q", "-c", "elsewhere"); await assert.rejects(save(s.folder, s.branch, s.id, "x"), /no longer on its branch.*elsewhere/); l.git(s.folder, "switch", "-q", s.branch);
  rmSync(s.folder, { recursive: true }); await assert.rejects(save(s.folder, s.branch, s.id, "x"), /folder is gone.*is on the branch/);
  await removeWorktree(l.repo, s.folder); await removeWorktree(l.repo, s.folder);
  assert.doesNotMatch(l.git(l.repo, "worktree", "list"), new RegExp(s.id)); assert.equal(l.git(l.repo, "show", `${s.branch}:n.txt`), "n");
}));
test("a repository without a commit, without a main branch, or none at all says so; a name is always below spike/", () => withLab(async (l) => {
  const empty = join(l.root, "empty"); runGit(".", "init", "-q", "-b", "main", empty);
  await assert.rejects(beginAt(empty), /no commits yet/); await assert.rejects(beginAt(l.home), /not a git repository/);
  l.git(l.repo, "branch", "-m", "main", "trunk"); await assert.rejects(beginAt(l.repo), /neither a main nor a master/); l.git(l.repo, "branch", "-m", "trunk", "main");
  assert.equal(await branchName(l.repo, "fast export".replace(" ", "-")), "spike/fast-export"); assert.equal(await branchName(l.repo, "spike/x"), "spike/x");
  await assert.rejects(branchName(l.repo, "a b"), /cannot be a branch/); await assert.rejects(branchName(l.repo, "-x..y"), /cannot be/);
  await addWorktree(l.repo, join(l.root, "w"), "spike/x", "main"); await assert.rejects(branchName(l.repo, "x"), /already/);
}));
test("kept branches are listed with their age and size, and only a spike's branch can be deleted", () => withLab(async (l) => {
  const s = await l.begin(); writeFileSync(join(s.folder, "r.bin"), Buffer.from(Array.from({ length: 40_000 }, (_, i) => (i * 7919) % 251))); await save(s.folder, s.branch, s.id, "x"); await removeWorktree(l.repo, s.folder);
  const [b] = await spikeBranches(l.repo); assert.deepEqual([b!.branch, b!.commits], [s.branch, 1]); assert.ok(b!.bytes > 200 && b!.at > Date.now() - 600_000);
  await assert.rejects(deleteBranch(l.repo, "main"), /not a spike's/); await deleteBranch(l.repo, s.branch); assert.deepEqual(await spikeBranches(l.repo), []);
}));
