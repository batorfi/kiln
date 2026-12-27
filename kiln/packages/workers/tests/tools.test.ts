// r16 T007 — the two hand-declared tools: read-file/write-file, their replay-safety classification, and workspace scoping.
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { TOOLS, WorkspaceEscapeError } from "#workers/tools.ts";
import { TOOL_DECLS } from "#contracts/tools.ts";

function withWorkspace(fn: (workspace: string) => Promise<void> | void) {
  const workspace = mkdtempSync(join(tmpdir(), "kiln-tools-"));
  return Promise.resolve(fn(workspace)).finally(() => rmSync(workspace, { recursive: true, force: true }));
}

test("read-file returns a file's content", () =>
  withWorkspace(async (workspace) => {
    const { writeFileSync } = await import("node:fs");
    writeFileSync(join(workspace, "notes.md"), "hello");
    const result = await TOOLS["read-file"].run({ path: "notes.md" }, { workspace });
    assert.equal(result.content, "hello");
    assert.equal(result.isError, false);
  }));

test("write-file writes the content", () =>
  withWorkspace(async (workspace) => {
    const result = await TOOLS["write-file"].run({ path: "out.md", content: "written" }, { workspace });
    assert.equal(result.isError, false);
    assert.equal(readFileSync(join(workspace, "out.md"), "utf8"), "written");
  }));

test("a path resolving outside the workspace is refused by name, for both tools", () =>
  withWorkspace(async (workspace) => {
    await assert.rejects(() => TOOLS["read-file"].run({ path: "../../etc/passwd" }, { workspace }), WorkspaceEscapeError);
    await assert.rejects(() => TOOLS["write-file"].run({ path: "/etc/passwd", content: "x" }, { workspace }), WorkspaceEscapeError);
  }));

test("replay-safety is a declared field, never inferred from the tool's name or a call's outcome", () => {
  assert.equal(TOOLS["read-file"].replaySafe, true);
  assert.equal(TOOLS["write-file"].replaySafe, false);
  // declared, not computed: the field exists independent of any invocation
  assert.equal(typeof TOOLS["read-file"].replaySafe, "boolean");
  assert.equal(typeof TOOLS["write-file"].replaySafe, "boolean");
});

test("replaySafe/schema are the SAME values contracts/src/tools.ts exports (r17, T009) — not a parallel copy", () => {
  assert.equal(TOOLS["read-file"].replaySafe, TOOL_DECLS["read-file"].replaySafe);
  assert.equal(TOOLS["write-file"].replaySafe, TOOL_DECLS["write-file"].replaySafe);
  assert.equal(TOOLS["read-file"].schema, TOOL_DECLS["read-file"].schema);
  assert.equal(TOOLS["write-file"].schema, TOOL_DECLS["write-file"].schema);
});

test("neither tool can open a conversation (WORK-3): no reference to pi-ai or conversation.ts in this module's declared surface", () => {
  for (const tool of Object.values(TOOLS)) {
    assert.equal(typeof tool.run, "function");
    assert.ok(!("stream" in tool) && !("complete" in tool) && !("runTurn" in tool));
  }
});

// ── r63 T004 (research R17) ──
const files = async (workspace: string, all: Record<string, string>): Promise<void> => { const fs = await import("node:fs"); for (const [p, c] of Object.entries(all)) { fs.mkdirSync(join(workspace, p, ".."), { recursive: true }); fs.writeFileSync(join(workspace, p), c); } };

test("write-file makes the folder that is missing", () => withWorkspace(async (workspace) => {
  assert.equal((await TOOLS["write-file"].run({ path: "specs/001-x/spec.md", content: "a" }, { workspace })).isError, false);
  assert.equal(readFileSync(join(workspace, "specs/001-x/spec.md"), "utf8"), "a");
}));

test("no tool follows a link out of the copy, nor touches the data of Git", () => withWorkspace(async (workspace) => {
  const fs = await import("node:fs"), out = mkdtempSync(join(tmpdir(), "kiln-outside-"));
  try {
    fs.writeFileSync(join(out, "s.txt"), "outside-word"); fs.symlinkSync(out, join(workspace, "link")); fs.symlinkSync(join(out, "s.txt"), join(workspace, "one.txt")); fs.symlinkSync(join(out, "new.txt"), join(workspace, "gone.txt")); fs.writeFileSync(join(workspace, ".git"), "gitdir: elsewhere-word");
    for (const path of ["link/s.txt", "one.txt"]) {
      await assert.rejects(async () => TOOLS["read-file"].run({ path }, { workspace }), WorkspaceEscapeError);
      await assert.rejects(async () => TOOLS["write-file"].run({ path, content: "x" }, { workspace }), WorkspaceEscapeError);
      await assert.rejects(async () => TOOLS["edit-file"].run({ path, old: "outside", new: "x" }, { workspace }), WorkspaceEscapeError);
    }
    await assert.rejects(async () => TOOLS["write-file"].run({ path: "gone.txt", content: "x" }, { workspace }), WorkspaceEscapeError);
    for (const path of [".git", ".GIT", ".git/hooks/pre-commit", "sub/../.git"]) { const r = await TOOLS["write-file"].run({ path, content: "x" }, { workspace }); assert.equal(r.isError, true, path); assert.equal((await TOOLS["read-file"].run({ path }, { workspace })).isError, true, path); }
    const found = await TOOLS["find-in-files"].run({ text: "-word" }, { workspace }); assert.doesNotMatch(found.content, /outside|elsewhere/);
    assert.doesNotMatch((await TOOLS["list-files"].run({}, { workspace })).content, /\.git|s\.txt/);
    assert.equal(fs.readFileSync(join(out, "s.txt"), "utf8"), "outside-word"); assert.equal(fs.existsSync(join(out, "new.txt")), false);
  } finally { rmSync(out, { recursive: true, force: true }); }
}));

test("list-files and find-in-files show a copy without its packages, and say what they left out", () => withWorkspace(async (workspace) => {
  await files(workspace, { "src/a.ts": "one\nretry(3)\n", "src/deep/b.ts": "retry(5)\n", "node_modules/x/i.js": "retry(9)", "big.bin": "\0retry(" });
  assert.equal((await TOOLS["list-files"].run({}, { workspace })).content, "big.bin\nsrc/a.ts\nsrc/deep/b.ts");
  assert.equal((await TOOLS["list-files"].run({ path: "src/deep" }, { workspace })).content, "src/deep/b.ts");
  assert.equal((await TOOLS["find-in-files"].run({ text: "retry(" }, { workspace })).content, "src/a.ts:2: retry(3)\nsrc/deep/b.ts:1: retry(5)");
  assert.match((await TOOLS["find-in-files"].run({ text: "nowhere" }, { workspace })).content, /not found/);
  await files(workspace, Object.fromEntries(Array.from({ length: 520 }, (_, i) => [`many/${String(i).padStart(3, "0")}.txt`, "word"])));
  assert.match((await TOOLS["list-files"].run({ path: "many" }, { workspace })).content, /20 more/);
  assert.match((await TOOLS["find-in-files"].run({ text: "word" }, { workspace })).content, /320 more/);
  assert.equal((await TOOLS["list-files"].run({ path: "none" }, { workspace })).isError, true);
}));

test("edit-file changes a text that stands there exactly once, and nothing otherwise", () => withWorkspace(async (workspace) => {
  await files(workspace, { "a.ts": "let a = 1;\nlet b = 1;\n" });
  const edit = (old: string, to: string) => TOOLS["edit-file"].run({ path: "a.ts", old, new: to }, { workspace });
  assert.equal((await edit("let a = 1;", "let a = '$&$1';")).isError, false);
  assert.equal(readFileSync(join(workspace, "a.ts"), "utf8"), "let a = '$&$1';\nlet b = 1;\n");
  for (const [old, why] of [["let ", /2 times/], ["let c", /not in/], ["", /empty/]] as const) { const r = await edit(old, "x"); assert.equal(r.isError, true); assert.match(r.content, why); }
  assert.equal(readFileSync(join(workspace, "a.ts"), "utf8"), "let a = '$&$1';\nlet b = 1;\n");
}));
