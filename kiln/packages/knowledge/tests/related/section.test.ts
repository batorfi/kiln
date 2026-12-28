// r64 T003 (FR-001, FR-002, FR-004, research R4): the section "Related" is read as it stands, and a line goes in and out without another letter changing.
import { test } from "node:test";
import assert from "node:assert/strict";
import { isPhrase, kindOf, KINDS_OF_RELATION, lineText, otherWay, PHRASES, readRelated, relatedPart, withLine, withoutLines, withoutRelated, type RelatedLine } from "#knowledge/related/section.ts";

const bank: RelatedLine = { phrase: "rests on", link: "bank-rules", reason: "The bank allows three tries in a day." }, old: RelatedLine = { phrase: "replaces", link: "card-rules-2024", reason: "The new rules hold from January." };
const is = (l: RelatedLine) => (x: RelatedLine): boolean => x.link === l.link;

test("six kinds, ten phrases, and each read from the other page and back is the same", () => {
  assert.equal(KINDS_OF_RELATION.length, 6); assert.equal(PHRASES.length, 10);
  for (const p of PHRASES) { assert.equal(otherWay(otherWay(p)), p); assert.equal(kindOf(otherWay(p)), kindOf(p)); assert.ok(isPhrase(p)); }
  assert.equal(otherWay("rests on"), "is the ground for"); assert.equal(otherWay("see also"), "see also"); assert.equal(kindOf("is replaced by"), "replaces"); assert.ok(!isPhrase("causes"));
});

const FILES: Record<string, string> = {
  "one line end": "# A\n\nText.\n", "no line end": "# A\n\nText.", "two line ends": "# A\n\nText.\n\n", "five line ends": "# A\n\nText.\n\n\n\n\n", "front matter": "---\ntitle: A\n---\n# A\n\nText.\n", "front matter alone": "---\ntitle: A\n---\n",
  "code at its end": "# A\n\n```sh\nls\n## Related\n```\n", "a list at its end": "# A\n\n- one\n- two", "a table at its end": "# A\n\n| a | b |\n|---|---|\n| 1 | 2 |\n", "Windows line ends": "# A\r\n\r\nText.\r\n", "Windows, no line end": "# A\r\n\r\nText.", "nothing in it": "",
};
for (const [what, text] of Object.entries(FILES)) test(`a page with ${what}: two lines in, and out in either order, leave it letter for letter`, () => {
  const one = withLine(text, bank)!, two = withLine(one.text, old)!;
  assert.ok(one.text.startsWith(text)); assert.equal(two.ended, undefined, "only the first line brings the heading");
  assert.deepEqual(readRelated(two.text), { lines: [bank, old], other: [] });
  assert.equal(two.text.match(/^## Related/gm)!.length, text.includes("## Related") ? 2 : 1);
  assert.equal(withoutLines(two.text, is(old), one.ended), one.text);
  assert.equal(withoutLines(withoutLines(two.text, is(bank), one.ended), is(old), one.ended), text);
  assert.equal(withoutLines(two.text, () => true, one.ended), text);
});

test("it looks as the specification shows it", () => {
  assert.equal(withLine("# A\n\nText.\n", bank)!.text, "# A\n\nText.\n\n## Related\n\n- Rests on [[bank-rules]]: The bank allows three tries in a day.\n");
  assert.equal(lineText(old), "- Replaces [[card-rules-2024]]: The new rules hold from January.");
});

test("a section that a person wrote keeps its heading and every line of theirs", () => {
  const theirs = "# A\n\nText.\n\n## Related\n- see the wiki of the bank\n- Part of [[payments]]\n\nMore words.\n", more = withLine(theirs, bank)!;
  assert.equal(more.ended, undefined);
  assert.deepEqual(readRelated(more.text), { lines: [{ phrase: "part of", link: "payments", reason: "" }, bank], other: ["- see the wiki of the bank", "More words."] });
  assert.equal(withoutLines(more.text, is(bank)), theirs);
  const bare = "# A\n\n## Related\n"; assert.equal(withoutLines(withLine(bare, bank)!.text, is(bank)), bare);
});

test("a line is read with other words on the link, a part of the page, or a capital letter; other phrases are a person's own words", () => {
  assert.deepEqual(readRelated("## Related\n\n- RESTS ON [[pages/bank-rules|the bank]]: why\n- See also [[b#part]]\n- Causes [[c]]: x\n* See also [[d]]: x\n").lines.map((l) => [l.phrase, l.link]), [["rests on", "pages/bank-rules"], ["see also", "b"]]);
});

test("a section in the middle of a page stays there, and what follows it is not touched", () => {
  const text = "# A\n\n## Related\n\n- See also [[b]]: x\n\n## Notes\n\n- See also [[c]]: y\n", more = withLine(text, bank)!;
  assert.deepEqual(readRelated(more.text).lines.map((l) => l.link), ["b", "bank-rules"]); assert.ok(more.text.endsWith("\n\n## Notes\n\n- See also [[c]]: y\n"));
  assert.equal(withoutLines(more.text, is(bank)), text);
  assert.equal(withoutRelated(text), "# A\n\n## Notes\n\n- See also [[c]]: y\n"); assert.equal(relatedPart(text), "## Related\n\n- See also [[b]]: x\n\n");
  const own = withLine("# A\n\nText.\n", bank)!; assert.equal(withoutLines(`${own.text}\n## Later\n\nWords.\n`, is(bank), own.ended), "# A\n\nText.\n\n## Later\n\nWords.\n");
});

test("a page that ends within code gets no line, and one without the section loses nothing", () => {
  assert.equal(withLine("# A\n\n```\nnobody closed this\n", bank), null);
  assert.equal(withoutLines("# A\n", () => true, "\n"), "# A\n"); assert.equal(withoutRelated("# A\n"), "# A\n"); assert.deepEqual(readRelated("```\n## Related\n- See also [[b]]: x\n```\n").lines, []);
});
