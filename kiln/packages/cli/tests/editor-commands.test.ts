// r44 T008: `kiln editor open` as a person types it, with a stand-in for Zed. No home of KILN is opened or made for it.
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, mkdtempSync, readdirSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { commitAll, gitIn } from "../../explore/tests/support/world.ts";
import { playedZed } from "./support/editor.ts";
import { kiln } from "./support/kiln.ts";

test("a place opens from the terminal; with a commit KILN says first what is different; and a wrong word is told", async () => {
  const root = realpathSync(mkdtempSync(join(tmpdir(), "kiln-editor-"))), zed = playedZed(root), repo = join(root, "shop"); (await import("node:fs")).mkdirSync(repo);
  try {
    writeFileSync(join(repo, "a.ts"), "one\ntwo\nthree\n"); gitIn(repo, "init", "-q"); commitAll(repo, "first"); const open = (...a: string[]) => kiln(["editor", "open", ...a, "--in", repo], { KILN_ZED: zed.command, NODE_TEST_CONTEXT: "" });
    let r = await open("a.ts:2"); assert.deepEqual([r.code, r.stdout], [0, "a.ts:2 is open in Zed.\n"], r.stderr); assert.deepEqual(zed.starts(), [[repo, join(repo, "a.ts") + ":2"]]);
    writeFileSync(join(repo, "a.ts"), "zero\none\ntwo\nthree\n"); r = await open("a.ts:2-3", "--as-of", "HEAD"); assert.equal(r.code, 1); assert.match(r.stderr, /now begins at line 3\. Nothing was opened\. .*--anyway/); assert.equal(zed.starts().length, 1);
    r = await open("a.ts:2-3", "--as-of", "HEAD", "--anyway"); assert.equal(r.code, 0); assert.deepEqual(zed.starts().at(-1), [repo, join(repo, "a.ts") + ":3"]);
    writeFileSync(join(repo, "a.ts"), "one\n2\nthree\n"); r = await open("a.ts:2", "--as-of", "HEAD"); assert.match(r.stderr, /has changed since that commit[\s\S]*Then:\n {2}two\nNow:\n {2}2\n/);
    for (const [a, code, says] of [[["b.ts"], 1, /no such file/], [["../zed"], 1, /outside/], [["a.ts", "--as-of", "nowhere"], 1, /no commit "nowhere"/], [["a.ts", "--as-of", "--output=x"], 2, /is no commit/], [[], 2, /usage: kiln editor open/], [["a.ts", "--quick"], 2, /unknown option/]] as const) { const x = await open(...a); assert.equal(x.code, code, a.join(" ")); assert.match(x.stderr, says); }
    const no = await kiln(["editor", "open", "a.ts", "--in", join(root, "nowhere")], { KILN_ZED: zed.command, NODE_TEST_CONTEXT: "" }); assert.deepEqual([no.code, no.stderr], [1, "There is no such folder.\n"]);
    assert.equal(zed.starts().length, 2); assert.ok(!existsSync(join(root, "host"))); assert.deepEqual(readdirSync(repo).sort(), [".git", "a.ts"]);
  } finally { rmSync(root, { recursive: true, force: true }); }
});
