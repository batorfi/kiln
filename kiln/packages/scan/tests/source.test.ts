// r43 T003 (FR-004): the scan reads a commit, never the folder.
import { test } from "node:test";
import assert from "node:assert/strict";
import { symlinkSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { withSource } from "#scan/source.ts";
import { runInventory } from "#scan/inventory.ts";
import { commitAll, put, withRepo } from "./support/repo.ts";

test("content comes from the commit, and what is not committed is counted but never read", () => withRepo({ "src/a.ts": "committed\n", "src/b.ts": "b\n" }, async (dir, commit) => {
  put(dir, { "src/a.ts": "UNSAVED\n", "src/new.ts": "UNTRACKED\n" });
  await withSource(dir, {}, async (s) => {
    assert.equal(s.commit, commit);
    assert.equal(await s.text("src/a.ts"), "committed\n");
    assert.equal(await s.text("src/new.ts"), null);
    assert.ok(!s.entries.some((e) => e.relPath === "src/new.ts"));
    assert.deepEqual(s.uncommitted, { changed: 1, untracked: 1 });
  });
}));

test("a source opened at an earlier commit stays there when the branch moves on", () => withRepo({ "a.ts": "one\n" }, async (dir, first) => {
  put(dir, { "a.ts": "two\n", "b.ts": "b\n" });
  commitAll(dir);
  await withSource(dir, { commit: first }, async (s) => {
    assert.equal(await s.text("a.ts"), "one\n");
    assert.deepEqual(s.entries.map((e) => e.relPath), ["a.ts"]);
  });
}));

test("many files, empty and large ones, are read in any order and at the same time", async () => {
  const files: Record<string, string> = { "empty.txt": "", "big.txt": "x".repeat(3_000_000), "last.txt": "no newline" };
  for (let i = 0; i < 300; i++) files[`d/${i}.txt`] = `file ${i}\n`.repeat(i % 7);
  await withRepo(files, async (dir) => withSource(dir, {}, async (s) => {
    const read = await Promise.all(Object.keys(files).map(async (p) => [p, await s.text(p)] as const));
    for (const [p, text] of read) assert.equal(text, files[p], p);
  }));
});

test("a folder inside a repository is read with its own paths", () => withRepo({ "app/src/a.ts": "a\n", "other/b.ts": "b\n" }, async (dir) => {
  await withSource(join(dir, "app"), {}, async (s) => {
    assert.deepEqual(s.entries.filter((e) => !e.isDir).map((e) => e.relPath), ["src/a.ts"]);
    assert.equal(await s.text("src/a.ts"), "a\n");
  });
}));

test("links, excluded files and folders are left out with their reason; .kilnignore counts before it is committed", () => withRepo({ "a.ts": "a\n", "gen/x.ts": "x\n", "keep/y.ts": "y\n" }, async (dir) => {
  symlinkSync("a.ts", join(dir, "link.ts"));
  commitAll(dir);
  writeFileSync(join(dir, ".kilnignore"), "gen/\n");
  await withSource(dir, { exclude: ["keep"] }, async (s) => {
    const r = await runInventory(s);
    assert.deepEqual(r.files.map((f) => f.relPath), ["a.ts"]);
    assert.deepEqual(r.skipped, [{ relPath: "gen", reason: "kilnignore" }, { relPath: "keep", reason: "excluded" }, { relPath: "link.ts", reason: "link" }]);
  });
}));

test("a file kept elsewhere by git LFS is listed as not read", () => withRepo({ "model.bin": "version https://git-lfs.github.com/spec/v1\noid sha256:abc\nsize 12345\n" }, async (dir) => {
  await withSource(dir, {}, async (s) => assert.ok((await runInventory(s)).skipped.some((x) => x.relPath === "model.bin" && x.reason === "large-file")));
}));
