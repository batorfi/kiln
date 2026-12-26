// r63 T039 to T041 (FR-036 to FR-039): push, one pull request, its state, main that moved, and merging. "GitHub" is a folder on this machine and a played `gh`: nothing leaves it.
import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { chmodSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { commitTask, setAside } from "#workshop/commit.ts";
import { makeCopy, type Copy } from "#workshop/copies.ts";
import { bringMain, checkAgain, HostError, hostOf, mainIn, mainNow, mergeHere, mergeThere, openConflicts, openRequest, outputOf, pushBranch, stateOf, takeTheirs, toSend } from "#workshop/publish.ts";
import { playGh, type Played } from "./support/gh.ts";

const g = (cwd: string, ...a: string[]): string => execFileSync("git", a, { cwd, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }).trim();
interface World { c: Copy; repo: string; remote: string; gh: Played; commit(file: string, text: string, at?: string): string }
async function world(run: (w: World) => Promise<void>, host = true): Promise<void> {
  const dir = mkdtempSync(join(tmpdir(), "k63p-")), repo = join(dir, "repo"), remote = join(dir, "remote.git"), path = process.env.PATH; mkdirSync(repo);
  try {
    g(repo, "init", "-q", "-b", "main"); for (const [k, v] of [["user.name", "Anna"], ["user.email", "anna@example.com"], ["commit.gpgsign", "false"]]) g(repo, "config", k!, v!);
    const commit = (file: string, text: string, at = repo): string => { writeFileSync(join(at, file), text); g(at, "add", "."); g(at, "commit", "-qm", `change ${file}`); return g(at, "rev-parse", "HEAD"); }; commit("a.txt", "one\n");
    const gh = playGh(dir, remote);
    if (host) { g(dir, "clone", "-q", "--bare", repo, remote); const ssh = join(dir, "ssh"); writeFileSync(ssh, `#!/bin/sh\nfor x; do last="$x"; done\nexec \${last%% *} '${remote}'\n`); chmodSync(ssh, 0o755); g(repo, "config", "core.sshCommand", ssh); g(repo, "remote", "add", "origin", "git@github.com:example/shop.git"); g(repo, "fetch", "-q", "origin"); process.env.PATH = `${gh.bin}:${path}`; }
    await run({ c: await makeCopy(repo, join(dir, "features/retry"), { feature: "retry", title: "Retry" }), repo, remote, gh, commit });
  } finally { process.env.PATH = path; rmSync(dir, { recursive: true, force: true }); }
}
const TEXT = { title: "Try a failed card payment again", text: "What changes.\n" };

test("the address of the project is read without the password in it, and a project without one has no code host", async () => {
  await world(async ({ c, repo }) => {
    assert.deepEqual(await hostOf(c.place), { name: "github.com/example/shop", repo: "github.com/example/shop" });
    g(repo, "remote", "set-url", "origin", "https://anna:hunter2@github.com/example/shop.git"); assert.deepEqual(await hostOf(c.place), { name: "github.com/example/shop", repo: "github.com/example/shop" });
    g(repo, "remote", "set-url", "--push", "origin", "git@github.com:example/shop.git"); assert.equal((await hostOf(c.place))!.repo, "github.com/example/shop");
    g(repo, "remote", "set-url", "--push", "origin", "git@github.com:other/shop.git"); await assert.rejects(hostOf(c.place), /another place/);
  });
  await world(async ({ c }) => assert.equal(await hostOf(c.place), null), false);
});
test("all commits of the branch are pushed and one pull request is opened with the approved text; again, and after a lost answer, it is the same one", () => world(async ({ c, remote, gh, commit, repo }) => {
  commit("b.txt", "b\n", c.place); const head = commit("c.txt", "c\n", c.place); assert.deepEqual((await toSend(c)).map((x) => [x.subject, x.ofFeature]), [["change c.txt", true], ["change b.txt", true]]);
  await pushBranch(c, head); assert.equal(g(remote, "rev-parse", "retry"), head); assert.equal(g(remote, "rev-parse", "main"), c.base); assert.deepEqual(await toSend(c), []);
  gh.set((s) => { s.fail["pr create"] = { says: "error connecting to api.github.com", after: true }; }); const one = await openRequest(c, TEXT); assert.deepEqual(one, { number: 214, url: "https://github.com/example/shop/pull/214", made: true });
  await pushBranch(c, head); const two = await openRequest(c, TEXT); assert.deepEqual(two, { ...one, made: false }); assert.equal(gh.state().prs.length, 1); assert.equal(gh.state().prs[0].body, TEXT.text); assert.equal(gh.calls("pr edit").length, 0);
  await openRequest(c, { ...TEXT, text: "Another.\n", number: 214 }); assert.equal(gh.state().prs[0].body, "Another.\n"); gh.set((s) => { s.prs[0].state = "CLOSED"; }); await openRequest(c, { ...TEXT, number: 214 }); assert.equal(gh.state().prs[0].state, "OPEN"); assert.equal(gh.state().prs.length, 1);
  commit("mine.txt", "x\n", repo); // what is only on the person's own main is named as such
}));
test("a pull request of the same branch name from somebody's fork is not taken for this one", () => world(async ({ c, gh, commit }) => {
  gh.set((s) => { s.prs.push({ number: 7, url: "https://github.com/example/shop/pull/7", state: "OPEN", title: "x", body: "", branch: "retry", baseRefName: "main", isCrossRepository: true }); }); await pushBranch(c, commit("b.txt", "b\n", c.place)); assert.equal((await openRequest(c, TEXT)).number, 214);
}));
test("a push never goes over what others pushed, and each refusal says of which kind it is", () => world(async ({ c, repo, remote, gh, commit }) => {
  const other = g(repo, "commit-tree", "HEAD^{tree}", "-p", "HEAD", "-m", "theirs"); g(repo, "push", "-q", "origin", `${other}:refs/heads/retry`); const head = commit("b.txt", "b\n", c.place);
  await assert.rejects(pushBranch(c, head), (e: HostError) => e.kind === "refused"); assert.equal(g(remote, "rev-parse", "retry"), other); await assert.rejects(pushBranch(c, "main"), /names the commit/);
  gh.set((s) => { s.fail["pr list"] = { says: "To get started with GitHub CLI, please run:  gh auth login" }; }); await assert.rejects(openRequest(c, TEXT), (e: HostError) => e.kind === "sign-in");
  gh.set((s) => { s.fail["pr list"] = { says: "error connecting to api.github.com" }; }); await assert.rejects(openRequest(c, TEXT), (e: HostError) => e.kind === "no-answer");
  g(repo, "remote", "set-url", "origin", "https://anna:hunter2@127.0.0.1:1/example/shop.git"); await assert.rejects(pushBranch(c, head), (e: HostError) => e.kind === "no-answer" && !/hunter2/.test(e.message));
}));
test("merging is only possible when GitHub names nothing as missing, and what cannot be read counts as missing", () => world(async ({ c, gh, commit }) => {
  const head = commit("b.txt", "b\n", c.place); await pushBranch(c, head); await openRequest(c, TEXT); const now = (x: object): Promise<string[]> => { gh.set((s) => Object.assign(s.prs[0], { mergeable: "MERGEABLE", mergeStateStatus: "CLEAN", reviewDecision: "", isDraft: false, statusCheckRollup: [], ...x })); return stateOf(c, 214).then((s) => s.missing); };
  assert.deepEqual(await now({}), []); assert.deepEqual(await now({ mergeStateStatus: "UNSTABLE" }), []); assert.deepEqual(await now({ mergeable: "UNKNOWN", mergeStateStatus: "UNKNOWN" }), ["GitHub does not say yet whether it conflicts with main"]);
  assert.deepEqual(await now({ mergeStateStatus: "BLOCKED", reviewDecision: "REVIEW_REQUIRED", statusCheckRollup: [{ __typename: "CheckRun", name: "test", status: "COMPLETED", conclusion: "FAILURE" }, { name: "build", status: "IN_PROGRESS" }] }), ["somebody has to review it", "a check failed: test", "checks still run: build"]);
  assert.deepEqual(await now({ mergeStateStatus: "BLOCKED" }), ["GitHub requires something that it does not name"]); assert.deepEqual(await now({ mergeStateStatus: "SOMETHING_NEW" }), ["GitHub does not say yet whether it can be merged"]); assert.deepEqual(await now({ isDraft: true, mergeStateStatus: "DRAFT" }), ["it is a draft"]); assert.deepEqual(await now({ mergeable: "CONFLICTING", mergeStateStatus: "DIRTY" }), ["it conflicts with main"]);
  gh.set((s) => { s.fail.api = { says: "HTTP 502" }; }); assert.deepEqual(await now({}), ["GitHub does not say how this project is merged"]);
}));
test("checks, reviews and remarks are read with who wrote them and where, and a failed check can be read and started again", () => world(async ({ c, gh, commit }) => {
  await pushBranch(c, commit("b.txt", "b\n", c.place)); await openRequest(c, TEXT); const url = "https://github.com/example/shop/actions/runs/55/job/77";
  gh.set((s) => { Object.assign(s.prs[0], { statusCheckRollup: [{ name: "test", status: "COMPLETED", conclusion: "FAILURE", startedAt: "2026-12-26T18:00:00Z", completedAt: "2026-12-26T18:02:10Z", detailsUrl: url }, { context: "ci/other", state: "SUCCESS", targetUrl: "javascript:alert(1)" }], reviews: [{ id: "1", author: { login: "mara" }, state: "CHANGES_REQUESTED", body: "See below", submittedAt: "2026-12-26T19:00:00Z" }, { id: "2", author: { login: "mara" }, state: "APPROVED", body: "", submittedAt: "2026-12-26T19:20:00Z" }], comments: [{ id: "9", author: { login: "ben" }, body: "Nice", createdAt: "2026-12-26T18:30:00Z" }] }); s.lines = [{ id: 5, user: { login: "mara" }, body: "Please log when the bank answers late.", created_at: "2026-12-26T18:50:00Z", path: "src/retry.ts", line: 61 }]; s.log = "1 of 157 tests failed"; });
  const s = await stateOf(c, 214); assert.deepEqual(s.checks, [{ name: "test", state: "failed", url, ms: 130_000 }, { name: "ci/other", state: "passed", url: null, ms: null }]); assert.deepEqual(s.reviews.map((r) => [r.by, r.state]), [["mara", "approved"]]); assert.deepEqual(s.remarks.map((r) => [r.by, r.file ?? "", r.line ?? 0]), [["ben", "", 0], ["mara", "src/retry.ts", 61], ["mara", "", 0]]);
  assert.equal(await outputOf(c, url), "1 of 157 tests failed"); await checkAgain(c, url); assert.match(gh.calls("run rerun")[0]!, /^run rerun 55 --failed/); await assert.rejects(checkAgain(c, null), /does not run on GitHub itself/);
}));
test("only the approved commit is merged, never past what is required", () => world(async ({ c, repo, remote, gh, commit }) => {
  const head = commit("b.txt", "b\n", c.place); await pushBranch(c, head); await openRequest(c, TEXT); const more = g(repo, "commit-tree", `${head}^{tree}`, "-p", head, "-m", "theirs"); g(repo, "push", "-q", "origin", `${more}:refs/heads/retry`);
  await assert.rejects(mergeThere(c, { number: 214, commit: head, way: "merge" }), (e: HostError) => /modified/.test(e.message)); assert.equal(g(remote, "rev-parse", "main"), c.base);
  assert.deepEqual((await takeTheirs(c, "retry")).took.map((x) => x.subject), ["theirs"]); assert.equal(g(c.place, "rev-parse", "HEAD"), more); await mergeThere(c, { number: 214, commit: more, way: "merge" }); const s = await stateOf(c, 214); assert.equal(s.state, "merged"); assert.equal(s.merged!.by, "anna"); assert.ok(gh.calls("pr merge").every((x) => !/--admin|--auto|--delete-branch/.test(x)));
}));
test("main that moved is brought in with a commit that has both as parents, and what was approved stays in the branch", () => world(async ({ c, repo, commit }) => {
  const mine = commit("b.txt", "b\n", c.place); writeFileSync(join(c.place, "pr.md"), "not committed\n"); assert.equal((await bringMain(c, { feature: "retry" })).brought, false); const main = commit("z.txt", "z\n", repo);
  assert.deepEqual([(await mainNow(c)).ahead, (await mainNow(c)).conflicts], [1, []]); const r = await bringMain(c, { feature: "retry" }); assert.deepEqual([r.brought, r.conflicts], [true, []]); assert.equal(g(c.place, "log", "-1", "--format=%P"), `${mine} ${main}`); assert.equal(await mainIn(c), main); assert.equal(readFileSync(join(c.place, "pr.md"), "utf8"), "not committed\n"); assert.equal(g(repo, "rev-parse", "main"), main);
}, false));
test("a conflict changes nothing by itself; given to a worker, its commit takes the place of the one with both sides, and not before it is settled", () => world(async ({ c, repo, commit }) => {
  const mine = commit("a.txt", "mine\n", c.place), main = commit("a.txt", "theirs\n", repo); assert.deepEqual((await bringMain(c, { feature: "retry" })).conflicts, ["a.txt"]); assert.equal(g(c.place, "rev-parse", "HEAD"), mine);
  await bringMain(c, { feature: "retry", mark: true }); assert.deepEqual(await openConflicts(c.place), ["a.txt"]); assert.match(readFileSync(join(c.place, "a.txt"), "utf8"), /<<<<<<< /); assert.equal((await bringMain(c, { feature: "retry", mark: true })).brought, true);
  const step = { subject: "Settle it", feature: "retry", step: "task:retry:1:R1" }; await assert.rejects(commitTask(c, step, () => true), /not settled/); writeFileSync(join(c.place, "a.txt"), "both\n"); const r = await commitTask(c, step, () => true); assert.equal(r.made, true); assert.deepEqual(await openConflicts(c.place), []);
  assert.equal(g(c.place, "log", "-1", "--format=%P"), `${mine} ${main}`); assert.equal(await mainIn(c), main); assert.equal(g(c.place, "rev-list", "--count", "--first-parent", `${c.base}..HEAD`), "2"); assert.equal((await commitTask(c, step, () => true)).made, false);
}, false));
test("work that is on the code host is taken back by a new commit, and what main brought stays", () => world(async ({ c, repo, commit }) => {
  const safe = commit("plan.md", "plan\n", c.place), built = commit("b.txt", "b\n", c.place); commit("z.txt", "z\n", repo); await bringMain(c, { feature: "retry" }); const head = g(c.place, "rev-parse", "HEAD");
  for (let i = 0; i < 2; i++) { await setAside(c, { to: safe, name: "retry-1", feature: "retry", published: true }); assert.equal(g(c.place, "log", "-1", "--format=%P"), head); assert.equal(g(c.place, "ls-files"), "a.txt\nplan.md\nz.txt"); } assert.equal(g(repo, "rev-parse", "refs/kiln/retry-1"), head); g(c.place, "merge-base", "--is-ancestor", built, "HEAD");
}, false));
test("without a code host the approved commit goes into the local main, once, with the person's own folder", () => world(async ({ c, repo, commit }) => {
  const head = commit("b.txt", "b\n", c.place), o = { commit: head, feature: "retry", title: "Try again" }; writeFileSync(join(repo, "b.txt"), "in the way\n"); await assert.rejects(mergeHere(c, o), /cannot be changed/); assert.equal(g(repo, "rev-parse", "main"), c.base); assert.equal(readFileSync(join(repo, "b.txt"), "utf8"), "in the way\n"); rmSync(join(repo, "b.txt"));
  writeFileSync(join(repo, "notes.txt"), "mine\n"); const r = await mergeHere(c, o); assert.equal(r.state, "merged"); assert.equal(readFileSync(join(repo, "b.txt"), "utf8"), "b\n"); assert.equal(g(repo, "log", "-1", "--format=%P|%s"), `${c.base} ${head}|Try again`); assert.equal(g(repo, "status", "--porcelain"), "?? notes.txt"); assert.deepEqual(await mergeHere(c, o), { ...r, made: false });
}, false));
test("a local main that moved is not merged over, and one that no folder has open is moved alone", () => world(async ({ c, repo, commit }) => {
  const head = commit("b.txt", "b\n", c.place), o = { commit: head, feature: "retry", title: "Try again" }; g(repo, "checkout", "-q", "-b", "elsewhere"); assert.equal((await mergeHere(c, o)).state, "merged"); assert.equal(g(repo, "ls-files"), "a.txt"); assert.equal(g(repo, "ls-tree", "--name-only", "main"), "a.txt\nb.txt");
  g(repo, "checkout", "-q", "main"); commit("z.txt", "z\n", repo); assert.deepEqual(await mergeHere(c, { ...o, commit: commit("d.txt", "d\n", c.place) }), { state: "moved" });
}, false));
