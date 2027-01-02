// r63 T038 (FR-036, US7.9): keys and private paths in what would be pushed are found in every commit and in the text, and only their place is said.
import { test } from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdtempSync, rmSync } from "node:fs";
import { homedir, tmpdir } from "node:os";
import { join } from "node:path";
import { privateIn } from "../src/private-search.ts";
import { git, put } from "./support/real-build.ts";

// put together here, so that no search of this repository takes them for real ones
const KEY = ["ghp", "a1B2".repeat(9)].join("_"), HOME = ["", "Users", "mara.k", "work/shop"].join("/"), CLEAN = { title: "Try again", text: "What changes.\n" };
async function repo(run: (dir: string, commit: (files: Record<string, string>, message?: string) => string) => Promise<void>): Promise<void> {
  const dir = mkdtempSync(join(tmpdir(), "k63s-")); try { git(dir, "init", "-q", "-b", "main"); const commit = (files: Record<string, string>, message = "a change"): string => { put(dir, files); git(dir, "add", "-A"); git(dir, "commit", "-qm", message); return git(dir, "rev-parse", "HEAD"); }; commit({ "a.ts": "one\n" }); await run(dir, commit); } finally { rmSync(dir, { recursive: true, force: true }); }
}
test("a key that a later commit took out is still found in the commit that has it, by file and line, and its value is nowhere", () => repo(async (dir, commit) => {
  const at = commit({ "src/pay.ts": `const a = 1;\nconst b = 2;\nconst t = "${KEY}";\n` }, "Pay"); commit({ "src/pay.ts": "const a = 1;\n" }, "Clean"); const r = await privateIn(dir, CLEAN);
  assert.deepEqual(r.found.map(({ id: _, ...x }) => x), [{ kind: "key", where: "file", commit: at, subject: "Pay", file: "src/pay.ts", line: 3 }]); assert.equal(r.commits, 3); assert.ok(!JSON.stringify(r).includes(KEY)); assert.equal((await privateIn(dir, CLEAN)).found[0]!.id, r.found[0]!.id);
}));
test("a path of somebody's computer is found in the text, in a message and in a file; those of examples are not", () => repo(async (dir, commit) => {
  commit({ "notes.md": `see ${HOME}/a.ts\n`, "Dockerfile": "WORKDIR /home/node/app\n", "docs.md": "open /Users/you/shop\n" }, `Look at ${homedir()}/x`); const r = await privateIn(dir, { title: "Try", text: `Fine.\nRead ${HOME}\n` });
  assert.deepEqual(r.found.map((f) => [f.where, f.kind, f.file ?? "", f.line]), [["text", "path", "", 3], ["message", "path", "", 1], ["file", "path", "notes.md", 1]]);
}));
test("what the code host has already is not searched again, and a line that looks like a head of a diff hides nothing", () => repo(async (dir, commit) => {
  const old = commit({ "old.ts": `const t = "${KEY}";\n` }); git(dir, "update-ref", "refs/remotes/origin/main", old); assert.deepEqual((await privateIn(dir, CLEAN)).found, []);
  commit({ "b.patch": `diff --git a/x b/x\n+++ /dev/null\n@@ -1,5 +0,0 @@\ntoken = "${KEY}"\n` }); assert.deepEqual((await privateIn(dir, CLEAN)).found.map((f) => [f.file, f.line]), [["b.patch", 4]]);
}));
test("the checksum of a file that goes out in the same commit is no key, and any other one still is", () => repo(async (dir, commit) => {
  const sum = (text: string): string => createHash("sha256").update(text).digest("hex"), plan = "Write the plan.\n", list = (x: string): string => `{\n  "files": {\n    ".pi/plan.md": "${x}"\n  }\n}\n`;
  commit({ ".pi/plan.md": plan, "right.json": list(sum(plan)) }); assert.deepEqual((await privateIn(dir, CLEAN)).found, []);
  commit({ ".pi/plan.md": "Write another plan.\n", "wrong.json": list(sum("something that is in no file")), "both.json": `{ "sha256": "${sum("Write another plan.\n")}", "token": "${KEY}" }\n` });
  assert.deepEqual((await privateIn(dir, CLEAN)).found.map((f) => [f.file, f.line]).sort(), [["both.json", 1], ["wrong.json", 3]]);
}));
