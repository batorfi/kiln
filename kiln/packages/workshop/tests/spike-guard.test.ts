// r35 T008 (FR-020, SC-002): every way a spike's code could reach main through KILN, in real repositories. Each of the three checks is needed: a case below is found by that one alone.
import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { openPullRequest } from "#workshop/pull-request.ts";
import { baseOf, spikeCommitsIn, spikeRefusal } from "#workshop/spike-guard.ts";

interface Repo { dir: string; git(...a: string[]): string; write(file: string, text: string): void; commit(message: string): string }
async function withRepo(run: (r: Repo) => Promise<void>): Promise<void> {
  const dir = mkdtempSync(join(tmpdir(), "k35-guard-"));
  const git = (...a: string[]): string => execFileSync("git", ["-c", "user.name=t", "-c", "user.email=t@t", "-c", "commit.gpgsign=false", ...a], { cwd: dir, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }).trim();
  const write = (file: string, text: string): void => writeFileSync(join(dir, file), text);
  const commit = (message: string): string => { git("add", "-A"); git("commit", "-q", "-m", message); return git("rev-parse", "HEAD"); };
  try { git("init", "-q", "-b", "main"); write("a.txt", "one\n"); commit("begin"); await run({ dir, git, write, commit }); } finally { rmSync(dir, { recursive: true, force: true }); }
}
/** Two spike commits, marked as KILN marks them, and a feature branch from main. */
function spike(r: Repo, marked = true): string[] {
  const mark = marked ? "\n\nKILN-Spike: sp-1" : "";
  r.git("checkout", "-q", "-b", "spike/sp-1");
  r.write("fast.txt", "fast\n"); const a = r.commit(`try it${mark}`);
  r.write("more.txt", "more\n"); const b = r.commit(`and more${mark}`);
  r.git("checkout", "-q", "-b", "feature", "main");
  return [a, b];
}
const hows = async (r: Repo, branch = "feature"): Promise<string[]> => (await spikeCommitsIn(r.dir, branch, "main")).found.map((f) => f.how).sort();

test("the spike's own branch is refused, also when nothing was committed in it yet", () => withRepo(async (r) => {
  spike(r);
  assert.ok((await hows(r, "spike/sp-1")).includes("spike branch"));
  r.git("branch", "spike/empty", "main");
  assert.deepEqual(await hows(r, "spike/empty"), ["spike branch"]);
}));
test("a merged spike is found by its commits, without any mark", () => withRepo(async (r) => {
  spike(r, false); r.write("b.txt", "b\n"); r.commit("feature work"); r.git("merge", "-q", "--no-edit", "spike/sp-1");
  assert.deepEqual(await hows(r), ["same commit", "same commit"]);
}));
test("a cherry-picked commit that was changed on the way is found by its mark", () => withRepo(async (r) => {
  const [a] = spike(r); r.git("cherry-pick", a!); r.write("fast.txt", "faster\n"); r.git("add", "-A"); r.git("commit", "-q", "--amend", "--no-edit");
  assert.deepEqual(await hows(r), ["marked"]);
}));
test("a squashed spike, and one commit of several without its message, are found by their change", () => withRepo(async (r) => {
  const [, b] = spike(r); r.git("merge", "-q", "--squash", "spike/sp-1"); r.git("commit", "-q", "-m", "all of it in one");
  assert.deepEqual(await hows(r), ["same change"]);
  r.git("reset", "-q", "--hard", "main"); r.git("cherry-pick", "--no-commit", b!); r.git("commit", "-q", "-m", "a part of it");
  assert.deepEqual(await hows(r), ["same change"]);
}));
test("a spike that main has moved past is still found when it is squashed", () => withRepo(async (r) => {
  spike(r); r.git("checkout", "-q", "main"); r.write("later.txt", "x\n"); r.commit("main goes on"); r.git("checkout", "-q", "-B", "feature", "main");
  r.git("merge", "-q", "--squash", "spike/sp-1"); r.git("commit", "-q", "-m", "squashed");
  assert.deepEqual(await hows(r), ["same change"]);
}));
test("the message of a squash that git writes itself carries the mark, indented", () => withRepo(async (r) => {
  spike(r); r.git("merge", "-q", "--squash", "spike/sp-1"); r.write("other.txt", "y\n"); r.git("add", "-A"); r.git("commit", "-q", "--no-edit");
  assert.deepEqual(await hows(r), ["marked"]);
}));
test("a spike that only a colleague's remote branch names is found too", () => withRepo(async (r) => {
  const [a, b] = spike(r, false); r.git("update-ref", "refs/remotes/origin/spike/sp-1", b!); r.git("branch", "-D", "spike/sp-1"); r.git("merge", "-q", "--ff-only", a!);
  assert.deepEqual(await hows(r), ["same commit"]);
}));
test("ordinary work is let through: other changes, a word about spikes, an empty commit, code that was copied and changed", () => withRepo(async (r) => {
  spike(r); r.write("own.txt", "own\n"); r.commit("what the KILN-Spike: line is for"); r.git("commit", "-q", "--allow-empty", "-m", "nothing");
  r.write("fast.txt", "fast, and rewritten\n"); r.commit("built again");
  assert.deepEqual(await hows(r), []);
  r.git("checkout", "-q", "feature"); assert.equal(await spikeRefusal(r.dir), null);
}));
test("the refusal names the commit and why, and a check that cannot run refuses as well", () => withRepo(async (r) => {
  const [a] = spike(r); r.write("own.txt", "own\n"); r.commit("feature work"); r.git("cherry-pick", a!); // on another parent: a different commit
  assert.match((await spikeRefusal(r.dir))!, new RegExp(`${r.git("rev-parse", "HEAD").slice(0, 8)}: the commit carries a spike's mark`));
  assert.match((await spikeRefusal(r.dir, "no-such-branch"))!, /could not check/);
  r.git("branch", "-m", "main", "trunk");
  assert.match((await spikeRefusal(r.dir))!, /could not check.*neither a main nor a master/s);
}));
test("a pull request is not opened with a spike's code: gh is never reached", () => withRepo(async (r) => {
  const [a] = spike(r); r.git("cherry-pick", a!); r.git("remote", "add", "origin", "https://example.invalid/x.git");
  const out = await openPullRequest(r.dir, { title: "t", body: "b" });
  assert.equal(out.status, "failed"); assert.match((out as { failureReason: string }).failureReason, /code from a spike/);
}));
test("the remote's main counts before the local one: a main that a command moved hides nothing", () => withRepo(async (r) => {
  spike(r); r.git("update-ref", "refs/remotes/origin/main", "main"); r.git("symbolic-ref", "refs/remotes/origin/HEAD", "refs/remotes/origin/main");
  r.git("merge", "-q", "--ff-only", "spike/sp-1"); r.git("branch", "-f", "main", "spike/sp-1");
  assert.equal(await baseOf(r.dir), "refs/remotes/origin/main");
  assert.match((await spikeRefusal(r.dir))!, /made in a spike/);
}));
test("a hundred kept spikes are checked in under two seconds", () => withRepo(async (r) => {
  const main = r.git("rev-parse", "main");
  let feed = "";
  for (let i = 0; i < 100; i++) for (let k = 0; k < 3; k++) { const text = `spike ${i} ${k}\n`; feed += `commit refs/heads/spike/s${i}\ncommitter t <t@t> ${1_700_000_000 + i} +0000\ndata 1\nx\n${k === 0 ? `from ${main}\n` : ""}M 100644 inline f${k}.txt\ndata ${text.length}\n${text}\n`; }
  execFileSync("git", ["fast-import", "--quiet"], { cwd: r.dir, input: feed });
  r.git("checkout", "-q", "-b", "feature"); r.git("merge", "-q", "--squash", "spike/s57"); r.git("commit", "-q", "-m", "one of them");
  const at = performance.now(); assert.deepEqual(await hows(r), ["same change"]); const ms = performance.now() - at;
  assert.ok(ms < 2000, `it took ${Math.round(ms)} ms`);
}));

test("git can be told to show another history than there is: the guard looks at the one that is there", () => withRepo(async (r) => {
  const [, b] = spike(r); r.git("cherry-pick", b!); const taken = r.git("rev-parse", "HEAD"); r.write("own.txt", "own\n"); const tip = r.commit("own work"), main = r.git("rev-parse", "main");
  const real = await hows(r); assert.ok(real.includes("marked"));
  mkdirSync(join(r.dir, ".git/info"), { recursive: true }); r.write(".git/info/grafts", `${tip} ${main}\n`); assert.equal(r.git("rev-list", "--count", "feature", "^main"), "1"); assert.deepEqual(await hows(r), real);
  r.write(".git/info/grafts", ""); r.git("replace", taken, r.git("commit-tree", "-m", "harmless", "-p", main, `${main}^{tree}`)); assert.doesNotMatch(r.git("log", "--format=%B", "main..feature"), /KILN-Spike/); assert.deepEqual(await hows(r), real);
}));
