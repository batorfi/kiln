// r44 T004 to T007 (FR-002 to FR-005, FR-007, SC-002): a place opens in the right copy at its line, or KILN says first what is different. Nothing but what KILN cited can be opened. Zed is a stand-in.
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, realpathSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fingerprint } from "../../explore/tests/support/fingerprint.ts";
import { commitAll, gitIn } from "../../explore/tests/support/world.ts";
import { findZed } from "../src/editor.ts";
import { markOf, ownCopyOf, PlaceService, type Cite, type Origin } from "../src/place-service.ts";
import { playedZed, type PlayedZed } from "./support/editor.ts";

const ODD = "ünnep $(touch x) #1;'q'.ts", LOANS = ["// agreed", "export const LOAN_DAYS = 21;", "export const MAX = 5;", "}", "}", 'const password = "hunter2-zebra-9931";', ""];
interface At { root: string; repo: string; zed: PlayedZed; s: PlaceService; from: Origin; commit: string; open(c: Partial<Cite>, anyway?: boolean, o?: Partial<Origin>): Promise<any>; last(): string[] | undefined }
async function room(run: (x: At) => Promise<void>, exit = 0): Promise<void> {
  const root = realpathSync(mkdtempSync(join(tmpdir(), "kiln-place-"))), repo = join(root, "my shop"); mkdirSync(join(repo, "src"), { recursive: true });
  try {
    writeFileSync(join(repo, "src/loans.ts"), LOANS.join("\n")); writeFileSync(join(repo, "src", ODD), "one\ntwo\n"); gitIn(repo, "init", "-q"); commitAll(repo, "first");
    const zed = playedZed(root, exit), s = new PlaceService({ hostDir: join(root, "host"), me: () => "human@ana", zed: () => zed.command }), commit = gitIn(repo, "rev-parse", "HEAD").trim(), from: Origin = { about: "space:a", repo, own: repo, copy: "own" };
    await run({ root, repo, zed, s, from, commit, last: () => zed.starts().at(-1), open: (c, anyway, o) => s.open(s.at({ ...from, ...o }, { file: "src/loans.ts", from: 2, to: 2, commit, ...c }).seal, anyway) });
  } finally { rmSync(root, { recursive: true, force: true, maxRetries: 5 }); }
}
const put = (x: At, lines: string[]): void => writeFileSync(join(x.repo, "src/loans.ts"), lines.join("\n"));

test("a place that still reads as it was cited opens at its line, whatever its file is called, and nothing changes", () => room(async (x) => {
  const before = fingerprint(x.repo);
  assert.deepEqual(await x.open({}), { state: "opened", line: 2, copy: "own" }); assert.deepEqual(x.last(), [x.repo, join(x.repo, "src/loans.ts") + ":2"]);
  assert.equal((await x.open({ file: `src/${ODD}`, from: 1, to: 2 })).state, "opened"); assert.deepEqual(x.last(), [x.repo, join(x.repo, "src", ODD) + ":1"], "one argument, and no shell reads it");
  assert.equal((await x.open({ from: 0, to: 0 })).line, 1, "the whole file"); assert.equal((await x.open({ file: "", from: 0, to: 0 })).state, "opened"); assert.deepEqual(x.last(), [x.repo], "the folder");
  assert.deepEqual(fingerprint(x.repo), before);
}));
test("KILN says first that lines have moved, changed or gone, and that it cannot compare", () => room(async (x) => {
  put(x, ["// new", "// new", ...LOANS]); assert.deepEqual(await x.open({}), { state: "moved", line: 4 }); assert.equal(x.zed.starts().length, 0, "nothing was opened yet"); assert.equal((await x.open({}, true)).line, 4);
  put(x, ["// x", ...LOANS]); assert.equal((await x.open({ from: 5, to: 5 })).state, "opened", "the same line at the same number"); assert.equal((await x.open({ from: 4, to: 4 })).state, "changed", "two lines read like it, so none is guessed");
  put(x, LOANS.map((l) => l.replace("21", "28"))); assert.deepEqual(await x.open({}), { state: "changed", then: ["export const LOAN_DAYS = 21;"], now: ["export const LOAN_DAYS = 28;"] }); assert.equal((await x.open({ from: 0, to: 0 })).state, "changed", "a whole file too"); assert.equal((await x.open({}, true)).line, 2);
  assert.equal((await x.open({ commit: "a".repeat(40) })).state, "cannot compare"); assert.equal((await x.open({ commit: undefined, mark: markOf([LOANS[2]!]) , from: 3, to: 3 })).state, "opened", "lines that no commit holds");
  assert.equal((await x.open({ commit: undefined, mark: markOf(["export const LOAN_DAYS = 21;"]) })).state, "changed");
  rmSync(join(x.repo, "src/loans.ts")); assert.deepEqual(await x.open({}, true), { state: "gone" });
}));
test("windows line ends are no difference, and what looks like a secret is not shown", () => room(async (x) => {
  writeFileSync(join(x.repo, "src/loans.ts"), LOANS.join("\r\n")); assert.equal((await x.open({})).state, "opened");
  const seal = x.s.at(x.from, { file: "src/loans.ts", from: 6, to: 6, commit: x.commit }).seal, l = await x.s.lines(seal) as any; assert.equal(l.first, 1); assert.equal(l.commit, x.commit.slice(0, 8)); assert.doesNotMatch(JSON.stringify(l), /zebra/);
  put(x, LOANS.map((t) => t.replace("9931", "9932"))); const c = await x.s.open(seal); assert.equal(c.state, "changed"); assert.doesNotMatch(JSON.stringify(c), /zebra/);
}));
test("nothing leads out of the repository, and a page cannot name a file", () => room(async (x) => {
  writeFileSync(join(x.root, "outside.txt"), "no\n"); symlinkSync(join(x.root, "outside.txt"), join(x.repo, "link.md")); symlinkSync(x.root, join(x.repo, "up"));
  for (const file of ["link.md", "up/outside.txt", "../outside.txt", join(x.root, "outside.txt"), ".git/config", "src/../../outside.txt", "a\nb"]) assert.deepEqual(await x.open({ file, from: 1, to: 1, commit: undefined }, true), { state: "outside" }, file);
  const seal = x.s.at(x.from, { file: "src/loans.ts", from: 2, to: 2 }).seal, bent = seal.slice(0, -3) + (seal.endsWith("AAA") ? "BBB" : "AAA");
  for (const s of [bent, "", "abc", Buffer.from(JSON.stringify({ file: "/etc/passwd" })).toString("base64url"), new PlaceService({ hostDir: x.root, me: () => "human@ana" }).at(x.from, { file: "src/loans.ts", from: 1, to: 1 }).seal]) await assert.rejects(x.s.open(s), (e: any) => e.status === 409 && /Read the page again/.test(e.message));
  assert.equal(x.zed.starts().length, 0); assert.doesNotMatch(Buffer.from(seal, "base64url").toString("latin1"), /loans|my shop/, "a page does not learn the folder");
}));
test("work opens in the factory's copy, knowledge in the person's, and what is merged in the person's too", () => room(async (x) => {
  const work = join(x.root, "factories/f/worktree"); mkdirSync(join(x.root, "factories/f"), { recursive: true }); gitIn(x.repo, "worktree", "add", "-q", "-b", "kiln/f", work); assert.equal(await ownCopyOf(work), x.repo, "the copy knows where it came from");
  const o = { repo: work }; assert.equal((await x.open({}, false, { ...o, copy: "work" })).copy, "work"); assert.equal(x.last()![0], work); assert.equal((await x.open({}, false, o)).copy, "own"); assert.equal(x.last()![0], x.repo);
  rmSync(work, { recursive: true }); assert.equal((await x.open({}, true, { ...o, copy: "work" })).copy, "own"); assert.equal(x.last()![0], x.repo);
  const made = join(x.root, "factories/g-origin"); mkdirSync(made); gitIn(made, "init", "-q"); assert.equal(await ownCopyOf(made), null, "a copy that KILN made itself is nobody's");
}));
test("a person names their copy once, and only a copy of the same repository is taken", () => room(async (x) => {
  const none = { own: null }; assert.deepEqual(await x.open({}, true, none), { state: "no copy" }); const seal = x.s.at({ ...x.from, ...none }, { file: "src/loans.ts", from: 2, to: 2, commit: x.commit }).seal;
  const other = join(x.root, "other"), clone = join(x.root, "clone"); mkdirSync(other); gitIn(other, "init", "-q"); writeFileSync(join(other, "a"), "a"); commitAll(other, "x"); gitIn(x.root, "clone", "-q", x.repo, clone);
  for (const [f, why] of [["shop", /whole path/], [join(x.root, "nowhere"), /no such folder/], [x.root, /no git repository/], [other, /another repository/]] as const) await assert.rejects(x.s.name(seal, f), why);
  await x.s.name(seal, join(clone, "src")); assert.equal((await x.s.open(seal)).state, "opened"); assert.equal(x.last()![0], clone);
  assert.equal((await x.open({}, false, { own: null, about: "space:b" })).state, "no copy", "it counts for this one alone");
}));
test("without Zed nothing is offered; when it ends with an error KILN says so; and it is not given KILN's keys", async () => {
  await room(async (x) => { const s = new PlaceService({ hostDir: x.root, me: () => "human@ana", zed: () => null }); assert.deepEqual(await s.open(s.at(x.from, { file: "src/loans.ts", from: 2, to: 2 }).seal), { state: "no editor" });
    process.env.PLAYED_API_KEY = "not-a-key"; try { await x.open({}); } finally { delete process.env.PLAYED_API_KEY; } assert.match(x.zed.environment(), /^PATH=/m); assert.doesNotMatch(x.zed.environment(), /PLAYED_API_KEY/); });
  await room(async (x) => { assert.deepEqual(await x.open({}), { state: "failed", why: "it ended with an error" }); }, 1);
  assert.equal(findZed(), null, "a test never finds the Zed of this machine"); assert.equal(findZed({ KILN_ZED: "zed" }), null); assert.equal(findZed({ KILN_ZED: "/bin/sh" }), "/bin/sh");
});
