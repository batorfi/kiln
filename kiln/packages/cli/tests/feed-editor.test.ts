// r54 T022 (FR-040, R12): lines of a file from an editor, with where they are and which commit they belong to.
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { codeLines } from "#bench/capture.ts";
import { git } from "./support/acts.ts";
import { json, kiln } from "./support/kiln.ts";

const FILE = "one\ntwo\nthree\n\ntwo\nthree\nlast\n";
async function withShop(run: (x: { repo: string; file: string; out: string; feed(...a: string[]): ReturnType<typeof kiln>; items(): Promise<any[]> }) => Promise<void>): Promise<void> {
  const root = mkdtempSync(join(tmpdir(), "kiln-editor-")), repo = join(root, "a shop"), file = join(repo, "src", "le ase.ts"), out = join(root, "out.ts"), at = ["--by", "human@ana", "--host-dir", join(root, "host"), "--config-dir", join(root, "config")];
  mkdirSync(join(repo, "src"), { recursive: true }); mkdirSync(join(root, "config")); writeFileSync(file, FILE); writeFileSync(out, FILE);
  git(repo, "init", "-q"); git(repo, "add", "-A"); git(repo, "-c", "user.name=t", "-c", "user.email=t@example.invalid", "commit", "-q", "-m", "a");
  const feed = (...a: string[]) => kiln(["feed", ...a, ...at]);
  try { await run({ repo, file, out, feed, items: async () => json(await feed("list", "--json")) }); } finally { rmSync(root, { recursive: true, force: true }); }
}

test("lines, their file, commit and repository; and that they were changed since the commit", () => withShop(async ({ repo, file, feed }) => {
  const a = json(await feed("capture", "--code", `${file}:2-3`, "--json")), head = git(repo, "rev-parse", "HEAD").trim(); assert.deepEqual(a.origin, { file: "src/le ase.ts", lines: "2-3", commit: head, repo: "a shop" });
  const shown = await feed("item", "--id", a.id); assert.match(shown.stdout, new RegExp(`From a shop, src/le ase\\.ts, lines 2 to 3, at ${head.slice(0, 7)}\n`)); assert.match(shown.stdout, /The original\n {2}two\n {2}three\n/);
  writeFileSync(file, FILE.replace("last", "LAST")); assert.equal(json(await feed("capture", "--code", `${file}:1`, "--json")).origin.uncommitted, undefined, "these lines are as they were committed");
  const b = json(await feed("capture", "--code", `${file}:7`, "--json")); assert.equal(b.origin.uncommitted, true); assert.match((await feed("item", "--id", b.id)).stdout, /with changes that were not committed/);
}));

test("an editor that knows only the line of the cursor: the selection nearest to it, whichever end it is at", () => withShop(async ({ file }) => {
  const at = (row: number, selected: string): string => codeLines(`${file}:${row}`, selected).lines;
  assert.equal(at(2, "two\nthree"), "2-3"); assert.equal(at(4, "two\nthree\n"), "2-3"); assert.equal(at(5, "two\nthree"), "5-6"); assert.equal(at(6, "wo\nthr"), "5-6"); assert.equal(at(7, "\r\nlast\r\n"), "7-7"); assert.equal(at(3, "  "), "3-3");
  assert.equal(codeLines(`${file}:6`, "wo\nthr").text, "two\nthree\n", "whole lines");
}));

test("what cannot be is said, and nothing is fed", () => withShop(async ({ repo, file, out, feed, items }) => {
  symlinkSync(out, join(repo, "link.ts"));
  for (const [args, why] of [[[`${file}:8`], /7 lines/], [[`${file}:3-2`], /not a part/], [[`${file}:0`], /not a part/], [[file], /<file>:<first line>/], [[`${repo}/none.ts:1`], /not a file/], [[`${out}:1`], /in no repository/], [[`${repo}/link.ts:1`], /in no repository/], [[`${file}:1`, "--selected", "unsaved"], /save the file first/]] as [string[], RegExp][]) {
    const r = await feed("capture", "--code", ...args); assert.equal(r.code, 1, args.join()); assert.match(r.stderr, why);
  }
  assert.equal((await feed("capture", "--text", "a", "--selected", "b")).code, 2); assert.equal((await feed("capture", "--text", "a", "--code", `${file}:1`)).code, 2);
  assert.deepEqual(await items(), []);
}));
