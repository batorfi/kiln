// r67 T019: the page as parts, and as a file.
import { test } from "node:test";
import assert from "node:assert/strict";
import { changes, inOrder, numbering, renderMeaning, renderPage, type PageFacts } from "#bench/deep/page.ts";
import type { Finding, Part } from "#bench/deep/records.ts";

const p = (id: string, text: string, more: Partial<Part> = {}): Part => ({ id, text, findings: [], by: "kiln", ...more });
const f = (n: number, source: number): Finding => ({ n, section: 1, text: "t", source, quote: "q", questions: [], dropped: null });
const meta = (title: string, kind: "industrial" | "academic", more = {}) => ({ title, by: "B. Olsen", date: "2024", kind, why: "", abstractOnly: false, address: `https://${title.toLowerCase()}.example/`, readAt: 0, ...more });
const facts: PageFacts = {
  title: "Without a connection", brief: { questions: ["Which ways?", "What fails?"], audience: "e" }, findings: [f(1, 5), f(2, 2), f(3, 5), f(4, 7)], metas: new Map([[5, meta("Five", "industrial")], [2, meta("Two", "academic", { abstractOnly: true })], [7, meta("Seven", "industrial")]]),
  method: { on: "2026-12-28", searches: 3, dropped: 1, notRead: [{ what: "x", why: "y" }], wanted: ["industrial", "academic"], model: "gem", open: ["Costs"] },
};
const parts: Part[] = [
  p("not-found/1", "What it costs."), p("chapter-1/2", "The clock is wrong [F2]."), p("chapter-1/title", "Ways"), p("chapter-1/1", "Merging by field [F1] is enough. More [F3][F2].", { passages: [{ words: "Merging by field is enough", for: "insights/1" }, { words: "More", for: "meaning/1" }] }),
  p("answers/2", "Clocks [F2].", { sure: "less sure", why: "one source" }), p("insights/1", "Merge by field."), p("answers/1", "Four [F1]."), p("summary", "Fields are enough."), p("meaning/1", "SECRET-POINT for billing [F4].", { title: "Clocks", rests: { part: "chapter-1/1", page: "arch", title: "Architecture", version: 6, words: "the device clock", against: true } }), p("disagree/1", "They differ [F1][F2]."),
];

test("the parts stand in the order of the template, and sources are numbered as they are cited", () => {
  assert.deepEqual(inOrder(parts).map((x) => x.id), ["summary", "insights/1", "answers/1", "answers/2", "chapter-1/title", "chapter-1/1", "chapter-1/2", "meaning/1", "disagree/1", "not-found/1"]);
  assert.deepEqual(numbering(parts, facts.findings).sources, [5, 2], "a source that only the factory's part uses is not in the page");
});
test("the file has every part of the template, highlights with their insight, and nothing about the factory", () => {
  const text = renderPage(parts, facts);
  assert.deepEqual(text.match(/^#+ .*$/gm), ["# Without a connection", "## Summary", "## Key insights", "## Answers", "### Which ways?", "### What fails?", "## Ways", "## Where sources disagree", "## What was not found", "## How it was researched", "## Sources"]);
  assert.match(text, /^==Merging by field \[1\] is enough==\. More \[1\]\[2\]\. \^chapter-1-1$/m);
  assert.match(text, /^- Merge by field\. \(\[the passage\]\(#\^chapter-1-1\)\)$/m);
  assert.match(text, /^\*less sure: one source\*$/m);
  assert.match(text, /^2\. \[Two\]\(<https:\/\/two\.example\/>\)\. B\. Olsen, 2024; academic, abstract only, read 1970-01-01$/m);
  assert.match(text, /3 searches and 2 sources, 1 industrial and 1 academic\..*Not researched, because the limit was reached: Costs\./);
  assert.doesNotMatch(text, /SECRET-POINT|billing|Architecture|meaning/);
});
test("the factory's page has the points with what they rest on, and says what speaks against a decision", () => {
  const text = renderMeaning(parts, facts, { factory: "billing", page: "without-a-connection" })!;
  assert.match(text, /## Clocks\n\n\*\*It speaks against something that was decided\.\*\*\n\nSECRET-POINT for billing\.\n\n> More\n\nRests on arch, version 6: "the device clock"/);
  assert.equal(renderMeaning(parts.filter((x) => x.id !== "meaning/1"), facts, { factory: "b", page: "x" }), null);
});
test("nothing in a text can become a heading, a link, an image or a mark of its own", () => {
  const text = renderPage([p("summary", "# Big\n![x](https://evil.example/?q=1) [[secret-page]] [a](javascript:x) <img src=x> ==y=="), p("chapter-1/title", "T"), p("chapter-1/1", "x ^summary")], facts);
  assert.doesNotMatch(text, /^# Big|(?<!\\)!\[|(?<!\\)\[\[|\]\((?:https|javascript)|(?<!\\)<img|(?<!\\)==| \^summary/m);
});
test("two versions are compared part by part", () => {
  const next = [...parts.filter((x) => x.id !== "chapter-1/2" && x.id !== "answers/1"), p("answers/1", "Five [F1]."), p("chapter-1/3", "New.")];
  assert.deepEqual(changes(parts, next).map((c) => [c.id, c.before?.text ?? null, c.after?.text ?? null]), [["answers/1", "Four [F1].", "Five [F1]."], ["chapter-1/2", "The clock is wrong [F2].", null], ["chapter-1/3", null, "New."]]);
});

test("code cannot end its own frame, and the title of a section that was not researched is text", () => {
  const text = renderPage([p("summary", "s"), p("chapter-1/title", "T"), p("chapter-1/1", "a\n  ```\n![x](https://evil.example/)", { kind: "code" }), p("chapter-1/2", "[a]( https://evil.example/)")], { ...facts, method: { ...facts.method, open: ["![x](https://evil.example/)"] } });
  assert.match(text, /^````text\na\n {2}```\n!\[x\]\(https:\/\/evil\.example\/\)\n````$/m);
  assert.match(text, /limit was reached: \\!\[x\]\\\(https/); assert.match(text, /\[a\]\\\( https/);
});
