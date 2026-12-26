// r34 T016 (FR-001, FR-002): the notebook's folder — KILN's own, or part of a vault the person already keeps, which it must leave as it found it.
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, mkdirSync, readFileSync, readdirSync, renameSync, symlinkSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { NotebookError, OWN_FILE } from "#bench/notebook.ts";
import { captureText } from "#bench/capture.ts";
import { sha256 } from "#bench/store.ts";
import { gitIn, repository, withDesk, write } from "./support/notes.ts";

const everything = (dir: string): Record<string, string> =>
  Object.fromEntries((readdirSync(dir, { recursive: true, withFileTypes: true })).filter((e) => e.isFile()).map((e) => join(e.parentPath, e.name)).map((p) => [p, sha256(readFileSync(p))]));

test("the default notebook is made on first use, is plain markdown, and keeps the history of what its owner changed too", () => withDesk(({ home, notebook, store }) => {
  const note = captureText(notebook, "leases are renewed every 10 s\n");
  const file = join(home, "notebook", note.path);
  assert.match(readFileSync(file, "utf8"), /^---\ncaptured: .+\nfrom: cli-text\n---\nleases are renewed every 10 s\n$/);
  writeFileSync(file, readFileSync(file, "utf8") + "and by whom?\n");
  captureText(notebook, "another");
  assert.match(gitIn(join(home, "notebook"), "log", "-p", "--", note.path), /\+and by whom\?/);
  assert.equal(notebook.historyProblem, null);
  assert.equal(notebook.read(note.id).note.digest, sha256(readFileSync(file)), "the change is known");
  assert.equal(store.notes().length, 2);
}));

test("a file its owner wrote is a note too; a renamed note keeps what is known about it; a link is not followed", () => withDesk(({ root, home, notebook }) => {
  const note = captureText(notebook, "token: abcdefgh12345678");
  assert.equal(note.secretFlag, "secret-key");
  write(join(home, "notebook"), { "ideas/mine.md": "# an idea\n" });
  write(root, { "outside.md": "not a note" });
  symlinkSync(join(root, "outside.md"), join(home, "notebook", "link.md"));
  renameSync(join(home, "notebook", note.path), join(home, "notebook", "leases.md"));
  const notes = notebook.list();
  assert.deepEqual(notes.map((n) => [n.path, n.source]).sort(), [["ideas/mine.md", OWN_FILE], ["leases.md", "cli-text"]]);
  assert.equal(notes.find((n) => n.path === "leases.md")!.id, note.id);
}));

test("a note written just before KILN was ended is found again under its own identifier", () => withDesk(({ home, notebook }) => {
  notebook.folder();
  write(join(home, "notebook"), { "2026-12-22-n-0123456789.md": "---\ncaptured: 2026-12-22T00:00:00.000Z\nfrom: kiln-item\nvault: factory\nrestricted: true\n---\ntext" });
  const [n] = notebook.list();
  assert.deepEqual([n.id, n.source, n.sourceVault, n.restricted], ["n-0123456789", "kiln-item", "factory", true]);
}));

test("in an existing vault KILN writes only below KILN/, and never runs git", () => withDesk(({ root, notebook }) => {
  const vault = join(root, "vault");
  repository(vault, { "Daily/today.md": "walked the dog", ".obsidian/app.json": "{}" });
  writeFileSync(join(vault, "Daily/today.md"), "walked the dog, twice"); // not committed: it must stay so
  notebook.useFolder(vault);
  const before = everything(vault);
  const note = captureText(notebook, "from the vault");
  notebook.list();
  const after = everything(vault);
  for (const [path, digest] of Object.entries(before)) assert.equal(after[path], digest, `${path} is unchanged`);
  assert.deepEqual(Object.keys(after).filter((p) => !(p in before)), [join(vault, note.path)]);
  assert.match(note.path, /^KILN\//);
  assert.equal(notebook.list().length, 2, "their own notes can be read");
}));

test("a folder others can read is refused — also through a link, and whether or not this workshop knows it", () => withDesk(({ root, home, notebook, store }) => {
  repository(join(root, "factory"), { "README.md": "x", "docs/a.md": "y" });
  repository(join(root, "elsewhere"), { ".specify/memory/constitution.md": "x", "notes/a.md": "y" });
  write(root, { "wiki/AGENTS.md": "", "wiki/index.md": "", "wiki/raw/a.md": "", "wiki/pages/a.md": "", "team/knowledge/a.md": "" });
  symlinkSync(join(root, "factory", "docs"), join(root, "innocent"));
  for (const path of ["factory", "factory/docs", "innocent", "elsewhere/notes", "wiki/pages", "team/knowledge", "."]) assert.throws(() => notebook.useFolder(join(root, path)), NotebookError, path);
  assert.throws(() => notebook.useFolder(join(root, "nowhere")), /not an existing folder/);
  assert.equal(store.setting("notebookPath"), undefined, "nothing was chosen");
  assert.ok(!existsSync(join(home, "notebook")), "nor made");
}, (root) => [{ path: join(root, "factory"), what: "a factory's repository" }, { path: join(root, "team"), what: "the team space" }]));

test("KILN/ that is a link out of the vault is refused, and so is a notebook that later moved into a shared place", () => withDesk(({ root, notebook }) => {
  mkdirSync(join(root, "vault"));
  write(root, { "wiki/AGENTS.md": "", "wiki/index.md": "", "wiki/raw/a.md": "", "wiki/pages/a.md": "" });
  symlinkSync(join(root, "wiki/pages"), join(root, "vault", "KILN"));
  notebook.useFolder(join(root, "vault"));
  assert.throws(() => captureText(notebook, "private"), /leads outside/);
  renameSync(join(root, "vault"), join(root, "old"));
  symlinkSync(join(root, "wiki/pages"), join(root, "vault"));
  assert.throws(() => captureText(notebook, "private"), NotebookError);
  assert.deepEqual(readdirSync(join(root, "wiki/pages")), ["a.md"]);
}));

test("the default folder may be inside a repository only where its git ignores it", async () => {
  await withDesk(({ home, notebook }) => {
    repository(home, { "kiln.config/tiers.yaml": "" });
    assert.throws(() => captureText(notebook, "private"), /inside a factory's repository/);
  });
  await withDesk(({ home, notebook }) => {
    repository(home, { "kiln.config/tiers.yaml": "", ".gitignore": "notebook/\n" });
    captureText(notebook, "private");
    assert.equal(gitIn(home, "status", "--porcelain", "--", "notebook"), "");
  });
});

test("KILN's own folder may be beside `kiln.config` where no repository is, as `kiln init` makes it; a folder that a person chooses there is refused as before", () => withDesk(({ home, notebook }) => {
  mkdirSync(join(home, "kiln.config")); mkdirSync(join(home, "mine"));
  const note = captureText(notebook, "private"); assert.ok(existsSync(join(home, "notebook", note.path)));
  assert.throws(() => notebook.useFolder(join(home, "mine")), /inside a factory's repository/);
}));

test("the link to a page is added to KILN's own notes only, and never over its owner's change", () => withDesk(({ home, notebook, store }) => {
  const at = (p: string): string => join(home, "notebook", p);
  const note = captureText(notebook, "body\n---\nmore");
  store.clearNote(note.id);
  assert.equal(notebook.linkPromoted(note.id, note.digest, ["workshop/leases"]), true);
  assert.match(readFileSync(at(note.path), "utf8"), /\npromoted-to: \["workshop\/leases"\]\n---\nbody\n---\nmore$/);
  assert.notEqual(notebook.read(note.id).note.clearedAt, null, "KILN's own line does not undo what its owner cleared");
  const linked = store.note(note.id)!;
  assert.equal(notebook.linkPromoted(note.id, linked.digest, ["team/leases"]), true);
  assert.match(readFileSync(at(note.path), "utf8"), /promoted-to: \["workshop\/leases","team\/leases"\]/);

  const other = captureText(notebook, "first");
  writeFileSync(at(other.path), "rewritten by its owner");
  assert.equal(notebook.linkPromoted(other.id, other.digest, ["workshop/leases"]), false);
  assert.equal(readFileSync(at(other.path), "utf8"), "rewritten by its owner");

  write(join(home, "notebook"), { "mine.md": "---\ntitle: x\n---\nmine" });
  const mine = notebook.list().find((n) => n.path === "mine.md")!;
  assert.equal(notebook.linkPromoted(mine.id, mine.digest, ["workshop/leases"]), false);
  assert.deepEqual(readdirSync(join(home, "notebook")).filter((f) => f.includes("kiln-new")), []);
}));
