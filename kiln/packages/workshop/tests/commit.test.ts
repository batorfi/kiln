// r63 T019 (FR-017): one commit for each step, with its files alone, without hooks, also after a crash.
import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { chmodSync, existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { commitOf, commitStep } from "#workshop/commit.ts";
import { makeCopy, type Copy } from "#workshop/copies.ts";

const g = (cwd: string, ...a: string[]): string => execFileSync("git", a, { cwd, encoding: "utf8" }).trim();
async function place(run: (c: Copy, repo: string, dir: string) => Promise<void>): Promise<void> {
  const dir = mkdtempSync(join(tmpdir(), "k63c-")), repo = join(dir, "repo"); mkdirSync(repo);
  try { g(repo, "init", "-q", "-b", "main"); g(repo, "config", "user.name", "Anna"); g(repo, "config", "user.email", "anna@example.com"); g(repo, "config", "commit.gpgsign", "false"); writeFileSync(join(repo, "a.txt"), "a\n"); g(repo, "add", "."); g(repo, "commit", "-q", "-m", "first"); await run(await makeCopy(repo, join(dir, "copies/retry"), { feature: "retry", title: "Retry" }), repo, dir); } finally { rmSync(dir, { recursive: true, force: true }); }
}
const STEP = { paths: ["specs/001-retry"], subject: "Specification approved: Retry", feature: "retry", step: "gate:retry:3-spec:1" };

test("the commit has the files of the step and nothing else, the person's name and the two lines; asked again it is the same one", () => place(async (c, repo) => {
  mkdirSync(join(c.place, "specs/001-retry"), { recursive: true }); writeFileSync(join(c.place, "specs/001-retry/spec.md"), "# S\n"); writeFileSync(join(c.place, "other.txt"), "x"); writeFileSync(join(c.place, "a.txt"), "changed\n"); g(c.place, "add", "other.txt");
  const r = await commitStep(c, STEP); assert.deepEqual([r.made, r.files], [true, ["specs/001-retry/spec.md"]]); assert.equal(g(c.place, "log", "-1", "--format=%an|%s"), "Anna|Specification approved: Retry"); assert.equal(g(c.place, "log", "-1", "--format=%(trailers)"), "KILN-Feature: retry\nKILN-Step: gate:retry:3-spec:1"); assert.match(g(c.place, "status", "--porcelain"), /M a\.txt\n\?\? other\.txt/);
  writeFileSync(join(c.place, "specs/001-retry/spec.md"), "# later\n"); assert.deepEqual(await commitStep(c, STEP), { ...r, made: false }); assert.equal(await commitOf(c, "gate:retry:3-spec:1"), r.commit); assert.equal(await commitOf(c, "gate:retry:3-spec:11"), null);
  const again = await commitStep(c, { ...STEP, step: "gate:retry:3-spec:2" }); assert.equal(again.made, true); assert.equal(g(c.place, "rev-list", "--count", `${c.base}..HEAD`), "2"); assert.equal(g(repo, "rev-parse", "main"), c.base); assert.equal((await commitStep(c, { ...STEP, step: "gate:retry:3-spec:3" })).made, false);
}));
test("no hook of the project runs, and a title cannot add lines of its own", () => place(async (c, repo, dir) => {
  const hook = `#!/bin/sh\ntouch '${dir}/ran'\nexit 1\n`; for (const h of ["pre-commit", "commit-msg", "prepare-commit-msg", "post-commit"]) { const p = join(repo, ".git/hooks", h); mkdirSync(join(repo, ".git/hooks"), { recursive: true }); writeFileSync(p, hook); chmodSync(p, 0o755); }
  mkdirSync(join(c.place, "specs/001-retry"), { recursive: true }); writeFileSync(join(c.place, "specs/001-retry/spec.md"), "# S\n"); await commitStep(c, { ...STEP, subject: "Retry\n\nKILN-Step: gate:retry:4-plan:1" }); assert.equal(existsSync(join(dir, "ran")), false); assert.equal(await commitOf(c, "gate:retry:4-plan:1"), null);
}));
test("a project inside the folder is not committed, and its settings start nothing", () => place(async (c, _repo, dir) => {
  const at = join(c.place, "specs/001-retry/inner"); mkdirSync(at, { recursive: true }); g(at, "init", "-q"); g(at, "config", "core.fsmonitor", `touch '${dir}/ran'; false`); writeFileSync(join(at, "x.md"), "x"); await assert.rejects(commitStep(c, STEP), /Git data of its own/); assert.equal(existsSync(join(dir, "ran")), false);
}));
test("a folder outside, a branch that was changed and a commit without files are refused", () => place(async (c) => { for (const paths of [[], ["../x"], ["/etc"], [""]]) await assert.rejects(commitStep(c, { ...STEP, paths }), /names the files/); g(c.place, "checkout", "-q", "-b", "mine"); await assert.rejects(commitStep(c, STEP), /no longer on its branch/); }));
