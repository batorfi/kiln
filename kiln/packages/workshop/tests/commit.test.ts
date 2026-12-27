// r63 T019 (FR-017): one commit for each step, with its files alone, without hooks, also after a crash.
import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { commitOf, commitsOf, commitStep, commitTask, setAside } from "#workshop/commit.ts";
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
test("a task's commit holds what the task may write, with a name for each step in it; everything else is put back and named", () => place(async (c) => {
  const w = (p: string, t: string): void => { mkdirSync(join(c.place, p, ".."), { recursive: true }); writeFileSync(join(c.place, p), t); }, has = (p: string): string | null => (existsSync(join(c.place, p)) ? readFileSync(join(c.place, p), "utf8") : null);
  w("src/a.ts", "a\n"); w("src/old.ts", "old\n"); await commitStep(c, { ...STEP, step: "s0", paths: ["src"] }); w("src/a.ts", "b\n"); w("src/old.ts", "changed by a test\n"); w("coverage/deep/x.html", "x"); w("odd [name].txt", "x");
  const T = { feature: "retry", subject: "Try again", body: "Task 2 of 3", step: "t2", also: ["t1"] }, r = await commitTask(c, T, (p) => p === "src/a.ts"); assert.deepEqual([r.made, r.files, r.putBack.sort()], [true, ["src/a.ts"], ["coverage/deep/x.html", "odd [name].txt", "src/old.ts"]]); assert.equal(has("src/old.ts"), "old\n"); assert.equal(has("coverage/deep/x.html"), null); assert.equal(has("odd [name].txt"), null); assert.equal(g(c.place, "status", "--porcelain"), "");
  assert.deepEqual(await commitsOf(c, ["t1", "t2", "t3"]), { t1: r.commit, t2: r.commit }); w("src/a.ts", "later\n"); const again = await commitTask(c, T, () => true); assert.deepEqual([again.commit, again.made], [r.commit, false]); assert.equal(has("src/a.ts"), "later\n", "what came after it is left alone");
  g(c.place, "checkout", "src/a.ts"); const none = await commitTask(c, { ...T, step: "t4", also: [] }, () => true); assert.deepEqual([none.made, none.files, none.commit], [false, [], r.commit]);
}));
test("an attempt that is set aside stays readable, also what was not committed; ignored files stay; done again it changes nothing", () => place(async (c, repo) => {
  const w = (p: string, t: string): void => { mkdirSync(join(c.place, p, ".."), { recursive: true }); writeFileSync(join(c.place, p), t); }; w(".gitignore", "node_modules/\n"); w("src/a.ts", "a\n"); await commitStep(c, { ...STEP, step: "s0", paths: [".gitignore", "src"] }); const safe = g(c.place, "rev-parse", "HEAD");
  w("src/a.ts", "b\n"); const done = await commitTask(c, { feature: "retry", subject: "x", step: "t1" }, () => true); w("src/half.ts", "half\n"); w("node_modules/p/i.js", "p");
  await setAside(c, { to: safe, name: "retry-1" }); await setAside(c, { to: safe, name: "retry-1" }); assert.equal(g(c.place, "rev-parse", "HEAD"), safe); assert.equal(g(c.place, "status", "--porcelain"), ""); assert.equal(existsSync(join(c.place, "src/half.ts")), false); assert.ok(existsSync(join(c.place, "node_modules/p/i.js"))); assert.equal(g(c.place, "symbolic-ref", "--short", "HEAD"), c.branch);
  assert.equal(g(repo, "show", "refs/kiln/retry-1:src/half.ts"), "half"); assert.equal(g(repo, "rev-parse", "refs/kiln/retry-1~1"), done.commit); await assert.rejects(setAside(c, { to: done.commit, name: "x" }), /not on the branch/);
}));
test("what KILN adds to a task's commit goes in only when the task changed something, and is found again after a crash", () => place(async (c) => {
  const w = (p: string, t: string): void => { mkdirSync(join(c.place, p, ".."), { recursive: true }); writeFileSync(join(c.place, p), t); }, T = { feature: "retry", subject: "Try again", step: "t1" }, mine = (p: string): boolean => p.startsWith("src/"), tick = async (): Promise<string[]> => { w("docs/tasks.md", "[x]\n"); return ["docs/tasks.md"]; };
  w("docs/tasks.md", "[ ]\n"); await commitStep(c, { ...STEP, step: "s0", paths: ["docs"] }); assert.equal((await commitTask(c, T, mine, tick)).made, false); assert.equal(g(c.place, "status", "--porcelain"), "");
  w("docs/tasks.md", "half\n"); w("src/a.ts", "a\n"); const r = await commitTask(c, T, mine, tick); assert.deepEqual([r.made, r.files.sort(), r.putBack], [true, ["docs/tasks.md", "src/a.ts"], ["docs/tasks.md"]]); assert.equal(g(c.place, "show", "HEAD:docs/tasks.md"), "[x]"); assert.equal(g(c.place, "status", "--porcelain"), "");
}));
