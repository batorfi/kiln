// r34 T014: the search other privacy tests rely on really finds what was planted — in each form, in a live database, and after a delete.
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { openGuardedSqlite } from "#durable/simple-sqlite.ts";
import { filesContaining } from "./support/leak.ts";

const PHRASE = 'the "zebra" plan – étude';
function withFolder(run: (dir: string) => void): void {
  const dir = mkdtempSync(join(tmpdir(), "k34leak-"));
  try { run(dir); } finally { rmSync(dir, { recursive: true, force: true }); }
}

test("found as plain text, JSON, UTF-16, base64 at every alignment, and in a file name", () => withFolder((dir) => {
  mkdirSync(join(dir, "deep"));
  const planted: Record<string, string | Buffer> = { "a.txt": `x ${PHRASE} y`, "b.json": JSON.stringify({ q: PHRASE }), "c.bin": Buffer.from(PHRASE, "utf16le") };
  for (const pad of ["", "a", "ab", "abc"]) planted[`64-${pad.length}.txt`] = Buffer.from(`${pad}${PHRASE} and more`).toString("base64");
  for (const [name, data] of Object.entries(planted)) writeFileSync(join(dir, "deep", name), data);
  writeFileSync(join(dir, `${PHRASE}.md`), "");
  writeFileSync(join(dir, "clean.txt"), "nothing here");
  assert.equal(filesContaining(PHRASE, [dir]).length, Object.keys(planted).length + 1);
}));

test("found in an open database, and still found after an ordinary delete", () => withFolder((dir) => {
  const db = openGuardedSqlite(join(dir, "x.db"));
  db.exec("PRAGMA secure_delete = OFF; CREATE TABLE t (v TEXT)");
  db.prepare("INSERT INTO t VALUES (?)").run(PHRASE);
  assert.equal(filesContaining(PHRASE, [dir]).length, 1);
  db.exec("DELETE FROM t");
  assert.equal(filesContaining(PHRASE, [dir]).length, 1, "a row that was only unlinked is still a leak");
  db.close();
}));

test("a search of nothing fails instead of passing", () => withFolder((dir) => {
  assert.throws(() => filesContaining(PHRASE, [dir]), /no files/);
  assert.throws(() => filesContaining(PHRASE, [join(dir, "missing")]), /does not exist/);
  assert.throws(() => filesContaining("short", [dir]), /longer phrase/);
}));
