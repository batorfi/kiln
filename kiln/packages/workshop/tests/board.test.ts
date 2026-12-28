// r66 T011 (research.md R1, R2, R4): the board of the features under way.
import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { cpSync, mkdirSync, mkdtempSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { OnBoard } from "#contracts/meetings.ts";
import { Board, projectOf } from "#workshop/board.ts";
import { registerFactory, retireFactory } from "#workshop/registry.ts";
import { WorkshopStore } from "#workshop/store.ts";

const inDir = async (run: (dir: string) => void | Promise<void>): Promise<void> => { const dir = mkdtempSync(join(tmpdir(), "board-")); try { await run(dir); } finally { rmSync(dir, { recursive: true, force: true }); } };
const row = (feature: string, x: Partial<OnBoard> = {}): Omit<OnBoard, "store" | "waitsFor"> => ({ feature, factory: "billing", project: "p", projectName: "shop", title: feature, repo: "/r", branch: feature, head: null, base: "b", baseName: "main", documents: `specs/001-${feature}`, gate: "5-tasks", gateName: "Work plan", place: 6, places: 12, round: 1, state: "waits", task: null, of: null, built: false, planned: [], changed: [], began: 1, since: Date.now(), at: 1, ...x });
const at = (store: string, feature: string) => ({ store, feature });
const names = (b: Board, project?: string): string[] => b.all(project).map((r) => `${r.store}:${r.feature}`);

test("each factory writes its own rows; a row is there in full, and all at a start replace what was there", () => inDir((dir) => {
  const a = new Board(dir), b = new Board(dir);
  try {
    assert.equal(statSync(join(dir, "workshop.sqlite")).mode & 0o077, 0, "closed to others on this machine");
    a.tell("/a", [row("one"), row("two", { project: "q" })]); b.tell("/b", [row("three")]);
    assert.deepEqual([names(a), names(b, "p")], [["/a:one", "/a:two", "/b:three"], ["/a:one", "/b:three"]]);
    a.tell("/a", [row("one", { changed: ["src/x.ts"], at: 2 })]); assert.deepEqual(b.one(at("/a", "one"))?.changed, ["src/x.ts"]);
    a.tell("/a", [row("one")], true); assert.deepEqual(names(b), ["/a:one", "/b:three"], "of the others none is touched");
  } finally { a.close(); b.close(); }
}));
test("a change by another process is seen, and one's own is none", () => inDir((dir) => {
  const a = new Board(dir), b = new Board(dir);
  try { const was = a.changes(); a.tell("/a", [row("one")]); assert.equal(a.changes(), was); b.tell("/b", [row("two")]); assert.notEqual(a.changes(), was); } finally { a.close(); b.close(); }
}));
test("a factory that was taken off the list, and what ended over 30 days ago, do not count", () => inDir((dir) => {
  const s = new WorkshopStore(dir), b = new Board(dir);
  try {
    registerFactory(dir, s, "billing", "/a", "billing"); b.tell("/a", [row("one")]); b.tell("/b", [row("new", { state: "merged" }), row("old", { state: "merged", since: Date.now() - 31 * 24 * 3600_000 })]);
    assert.deepEqual(names(b), ["/a:one", "/b:new"]); retireFactory(dir, s, "billing"); assert.deepEqual(names(b), ["/b:new"]);
  } finally { b.close(); s.close(); }
}));
test("a wait stands on the board until it is ended; one that closes a circle is refused, over two and over three", () => inDir((dir) => {
  const b = new Board(dir);
  try {
    b.tell("/a", [row("one"), row("two")]); b.tell("/b", [row("three"), row("gone", { state: "dropped" }), row("else", { project: "q" })]);
    assert.equal(b.wait(at("/a", "one"), at("/a", "two")), "done"); assert.equal(b.wait(at("/a", "two"), at("/b", "three")), "done");
    const no = b.wait(at("/b", "three"), at("/a", "one")); assert.ok(typeof no === "object"); assert.deepEqual(no.circle.map((r) => r.feature), ["one", "two", "three"]);
    assert.ok(typeof b.wait(at("/a", "two"), at("/a", "one")) === "object"); assert.ok(typeof b.wait(at("/b", "three"), at("/b", "three")) === "object", "itself");
    assert.equal(b.wait(at("/b", "three"), at("/b", "gone")), "over"); assert.equal(b.wait(at("/b", "three"), at("/b", "else")), "unknown"); assert.equal(b.wait(at("/b", "three"), at("/x", "y")), "unknown");
    b.tell("/a", [row("one", { at: 5 })]); assert.equal(b.one(at("/a", "one"))?.waitsFor?.feature, "two", "writing the row leaves the wait");
    b.unwait(at("/a", "one")); assert.equal(b.one(at("/a", "one"))?.waitsFor, null); assert.equal(b.wait(at("/b", "three"), at("/a", "one")), "done");
    b.tell("/b", [row("three", { state: "merged" })]); assert.equal(b.one(at("/b", "three"))?.waitsFor, null, "what is over waits for nobody");
  } finally { b.close(); }
}));
test("a path that needs no warning is one of its project, and can be taken back", () => inDir((dir) => {
  const b = new Board(dir); try { b.setQuiet("p", "package.json", true, "human@anna"); assert.deepEqual([b.quiet("p").map((q) => [q.path, q.by]), b.quiet("q")], [[["package.json", "human@anna"]], []]); b.setQuiet("p", "package.json", false, "human@anna"); assert.deepEqual(b.quiet("p"), []); } finally { b.close(); }
}));
test("the last trial of two is there for both of them", () => inDir((dir) => {
  const b = new Board(dir), one = at("/a", "one"), two = at("/b", "two");
  try { b.putResult({ project: "p", by: one, other: two, at: 1, result: { state: "fails" } }); b.putResult({ project: "p", by: two, other: one, at: 2, result: { state: "fits" } }); for (const f of [one, two]) assert.deepEqual(b.resultsOf(f).map((r) => [r.at, r.by.feature]), [[2, "two"]]); assert.deepEqual(b.resultsOf(at("/a", "x")), []); } finally { b.close(); }
}));

const git = (cwd: string, ...a: string[]): void => { execFileSync("git", ["-c", "user.name=T", "-c", "user.email=t@example.com", ...a], { cwd, stdio: "ignore" }); };
test("one project in a folder, its worktree and its clones; two projects from one template are two", () => inDir(async (dir) => {
  const shop = join(dir, "shop"); mkdirSync(shop); git(shop, "init", "-q", "-b", "main"); writeFileSync(join(shop, "a"), "1"); git(shop, "add", "."); git(shop, "commit", "-qm", "first");
  cpSync(shop, join(dir, "garden"), { recursive: true }); // made from the same beginning
  git(shop, "worktree", "add", "-q", join(dir, "tree"), "-b", "x"); git(dir, "clone", "-q", shop, "clone"); git(dir, "clone", "-q", join(dir, "clone"), "clone2"); git(dir, "clone", "-q", `file://${shop}`, "clone3");
  const own = await projectOf(shop); assert.equal(own.name, "shop");
  for (const n of ["tree", "clone", "clone2", "clone3"]) assert.deepEqual(await projectOf(join(dir, n)), own, n);
  assert.notEqual((await projectOf(join(dir, "garden"))).id, own.id);
  const ids: string[] = [];
  for (const [n, url] of [["clone", "https://anna:secret@example.com/shop/web.git"], ["clone2", "git@example.com:shop/web.git"], ["clone3", "ssh://git@example.com/shop/web"], ["garden", "https://example.com/shop/garden"]] as const) { git(join(dir, n), ...(n === "garden" ? ["remote", "add"] : ["remote", "set-url"]), "origin", url); ids.push((await projectOf(join(dir, n))).id); }
  assert.deepEqual([ids[1] === ids[0], ids[2] === ids[0], ids[3] === ids[0]], [true, true, false]);
  git(shop, "remote", "add", "origin", "https://example.com/shop/web"); assert.equal((await projectOf(join(dir, "tree"))).id, ids[0], "a worktree has the address of its repository"); assert.equal((await projectOf(shop)).name, "web");
}));
