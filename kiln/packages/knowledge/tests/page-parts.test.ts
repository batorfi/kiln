// r56 T008 (FR-004): what an ordinary page holds becomes parts, and what is not known is a paragraph and never lost.
import { test } from "node:test";
import assert from "node:assert/strict";
import { linksIn, pageParts } from "#knowledge/page-parts.ts";

test("headings, paragraphs, lists in lists, tables, code, quotations, pictures and rules", () => {
  const md = "---\na: 1\n---\n# T\n\nOne\ntwo.\n\n## H ##\n\n- a\n  goes on\n  1. b\n  2) c\n    - d\n- e\n\n| A | B \\| C |\n|---|:-:|\n| 1 |  |\n\n```ts x\nconst a = 1;\n\n| not a table |\n```\n\n> said\n> more\n\n***\n\n```mermaid\nflowchart LR\n  a --> b\n```\n";
  assert.deepEqual(pageParts(md), [
    { kind: "heading", level: 1, text: "T" }, { kind: "paragraph", text: "One\ntwo." }, { kind: "heading", level: 2, text: "H" },
    { kind: "item", depth: 0, ordered: false, mark: "-", text: "a\ngoes on" }, { kind: "item", depth: 1, ordered: true, mark: "1.", text: "b" }, { kind: "item", depth: 1, ordered: true, mark: "2)", text: "c" }, { kind: "item", depth: 2, ordered: false, mark: "-", text: "d" }, { kind: "item", depth: 0, ordered: false, mark: "-", text: "e" },
    { kind: "table", rows: [["A", "B | C"], ["1", ""]] }, { kind: "code", language: "ts", text: "const a = 1;\n\n| not a table |" }, { kind: "quote", text: "said\nmore" }, { kind: "rule" }, { kind: "picture", fence: "mermaid", source: "flowchart LR\n  a --> b" },
  ]);
});
test("no word of a page is lost, however odd it is", () => {
  const md = "<div onclick=x>raw</div>\n\n[^1]: a note\n\n    indented code\n\n<!-- a remark -->\n\nTerm\n: meaning\n\n```\nnever closed\nlast\n";
  const all = JSON.stringify(pageParts(md)); for (const w of ["<div onclick=x>raw</div>", "a note", "indented code", "a remark", "Term", "meaning", "never closed", "last"]) assert.ok(all.includes(w), w);
  assert.deepEqual(pageParts(""), []); assert.deepEqual(pageParts("---\nbroken: [\nno end"), [{ kind: "rule" }, { kind: "paragraph", text: "broken: [\nno end" }]);
});
test("links are read from text and tables, not from code", () => {
  assert.deepEqual(linksIn(pageParts("See [[a|A page]] and `[[no]]`.\n\n| [[b#part]] |\n\n```\n[[never]]\n```\n- [[a]]\n")), ["a", "b"]);
});
