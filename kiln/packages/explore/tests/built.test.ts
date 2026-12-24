// r60 T039 (research.md R11): what one feature built, with other people's work around it.
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, rmSync } from "node:fs";
import { join } from "node:path";
import { builtBy, type BuiltFile } from "#explore/built.ts";
import { commitAll, gitIn, put, withRepo } from "../../scan/tests/support/repo.ts";

const at = (repo: string, ref = "HEAD"): string => gitIn(repo, "rev-parse", ref).trim();
const files = async (repo: string, s: { admitted: string | null; base: string | null }, head = at(repo)): Promise<Record<string, BuiltFile["runs"]>> => { const b = await builtBy(repo, { head, ...s }); assert.ok(!("unknown" in b), JSON.stringify(b)); return Object.fromEntries(b.files.map((f) => [f.file, f.runs])); };
const START = { "a.js": "one\ntwo\nthree\n", "b.js": "bee\n", "gone.js": "x\n", "old/name.js": "alpha\nbeta\ngamma\ndelta\n" };

test("only the lines this feature wrote, as they are in the approved commit", () => withRepo(START, async (repo, first) => {
  gitIn(repo, "checkout", "-q", "-b", "feature");
  put(repo, { "a.js": "one\nTWO\nthree\nfour\n", "new file.js": "fresh\n" });
  commitAll(repo);
  assert.deepEqual(await files(repo, { admitted: first, base: first }), { "a.js": [{ from: 2, to: 2 }, { from: 4, to: 4 }], "new file.js": [{ from: 1, to: 1 }] });
}));

test("after a rebase, other people's commits are not this feature's; nor are those of an earlier feature on the same branch", () => withRepo(START, async (repo, first) => {
  gitIn(repo, "checkout", "-q", "-b", "feature");
  put(repo, { "earlier.js": "earlier\n" }); commitAll(repo, "an earlier feature");
  const admitted = at(repo);
  put(repo, { "a.js": "one\ntwo\nthree\nmine\n" }); commitAll(repo, "mine");
  gitIn(repo, "checkout", "-q", "main");
  put(repo, { "b.js": "bee\ntheirs\n" }); commitAll(repo, "theirs");
  const base = at(repo);
  gitIn(repo, "checkout", "-q", "feature"); gitIn(repo, "rebase", "-q", "main");
  assert.notEqual(at(repo), first);
  assert.deepEqual(await files(repo, { admitted, base }), { "a.js": [{ from: 4, to: 4 }] });
  const head = at(repo);
  gitIn(repo, "checkout", "-q", "main"); gitIn(repo, "merge", "-q", "--no-ff", "-m", "merge", "feature");
  assert.deepEqual(await files(repo, { admitted, base }, head), { "a.js": [{ from: 4, to: 4 }] }, "and still so when it has been merged");
}));

test("a renamed file has only the lines that were changed or moved; a deleted one is named as deleted", () => withRepo(START, async (repo, first) => {
  gitIn(repo, "checkout", "-q", "-b", "feature");
  gitIn(repo, "mv", "old/name.js", "new-name.js"); commitAll(repo, "rename");
  put(repo, { "new-name.js": "alpha\nbeta\nGAMMA\ndelta\n" }); rmSync(join(repo, "gone.js")); commitAll(repo, "change");
  const b = await builtBy(repo, { head: at(repo), admitted: first, base: first });
  assert.ok(!("unknown" in b));
  assert.deepEqual(b.files, [{ file: "new-name.js", runs: [{ from: 3, to: 3 }] }]);
  assert.deepEqual(b.deleted, ["gone.js", "old/name.js"]);
}));

test("what cannot be told is said, not guessed", () => withRepo(START, async (repo, first) => {
  const why = async (s: { head?: string | null; admitted?: string | null }): Promise<string> => { const b = await builtBy(repo, { head: first, admitted: first, base: null, ...s }); return "unknown" in b ? b.unknown : "known"; };
  assert.match(await why({ admitted: "f".repeat(40) }), /is not in the repository any more/);
  assert.match(await why({ admitted: null }), /not recorded where the feature began/);
  assert.match(await why({ head: null }), /not recorded which commit was approved/);
  assert.match(await why({ head: "--output=x" }), /is not in the repository/);
  assert.equal(await why({}), "known");
}));

test("a converter named in the repository's settings is not run, and a very large merge has a limit that is said", () => withRepo(START, async (repo, first) => {
  gitIn(repo, "checkout", "-q", "-b", "feature");
  const trace = join(repo, ".git", "ran");
  gitIn(repo, "config", "diff.evil.textconv", `sh -c 'touch "${trace}"; cat "$1"' -`);
  put(repo, { ".gitattributes": "*.js diff=evil\n", ...Object.fromEntries(Array.from({ length: 6 }, (_, i) => [`m${i}.js`, "x\n"])) });
  commitAll(repo);
  const b = await builtBy(repo, { head: at(repo), admitted: first, base: null }, (f) => f.endsWith(".js"), 4);
  assert.ok(!("unknown" in b));
  assert.deepEqual([b.files.length, b.more, existsSync(trace)], [4, 2, false]);
}));
