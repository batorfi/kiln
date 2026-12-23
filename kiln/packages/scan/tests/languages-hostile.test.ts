// r43 T009: a file's content never makes a reader throw or hang. The scan reads code that nobody checked.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { READERS } from "#scan/lang/index.ts";
import { readManifests } from "#scan/lang/manifests.ts";

const ROOT = join(import.meta.dirname, "fixtures/languages");
const all = (readdirSync(ROOT, { recursive: true }) as string[]).map((p) => join(ROOT, p)).filter((p) => statSync(p).isFile());

test("files cut off anywhere are read without an error", async () => {
  for (const r of READERS) for (const path of all.filter((p) => r.extensions.some((e) => p.endsWith(e)))) {
    const text = readFileSync(path, "utf8");
    for (let i = 0; i <= text.length; i += 3) for (const part of [text.slice(0, i), text.slice(i)]) for (const d of r.read(path, part).definitions) assert.ok(d.endLine >= d.line && d.endLine <= part.split("\n").length, `${path} at ${i}: ${JSON.stringify(d)}`);
  }
  for (const path of all.filter((p) => /\.(toml|json|mod|csproj|sln)$/.test(p) && !p.endsWith("expected.json"))) {
    const text = readFileSync(path, "utf8");
    for (let i = 0; i <= text.length; i += 5) await readManifests([path], async () => text.slice(0, i));
  }
});

test("calls: with what stands before them, over a line break, with types, and no words of the language", () => {
  const calls = (language: string, text: string): string[] => READERS.find((r) => r.languages.includes(language))!.read("a", text).calls.map((c) => `${c.name}:${c.line}`);
  assert.deepEqual(calls("TypeScript", "if (a) b?.c(d());\nnew Map<string, X[]>();\nx ? y(1) : z(2);\nf().g()\n  .h(\"i()\");"), ["b.c:1", "d:1", "Map:2", "y:3", "z:3", "f:4", "g:4", "h:5"]);
  assert.deepEqual(calls("Rust", "fn a() { stock::take(x.y()); println!(\"b()\"); }"), ["stock::take:1", "x.y:1", "println:1"]);
});

const PIECES = ["(", ")", "{", "}", "[", "<", "/", "/*", "*/", '"', "'", "`", "${", "\\", "\n", "a ", "a,", "a.", "a(", "a<", "a::", "a(b,", "a\n", " \n", "\t", "#", "r#\"", '"""', "@\"", "'''", "=", "=>", ";", ":", "import ", "from a import (", "import (", "use a::{", "using a", "type a<", "const a: b", "public a<b> c(", "public static a ", "class a", "func (", "async ", "export default ", "static static ", "name(a, b ", "require(", "\n  a(b) ", "\npublic a ", "\nlet a: b => "];
for (const r of READERS) {
  test(`${r.languages[0]}: long repetition stays quick`, () => {
    const slow: string[] = [];
    for (const piece of PIECES) for (const [start, end] of [["", ""], ["import ", "\n"], ["function a(", ") {"]]) {
      const text = start + piece.repeat(Math.ceil(60_000 / piece.length)) + end, t = performance.now();
      r.read("a", text);
      const ms = performance.now() - t;
      if (ms > 700) slow.push(`${JSON.stringify(start + piece)}: ${Math.round(ms)} ms`);
    }
    assert.deepEqual(slow, []);
  });
}
