// r60 T064 (FR-041–FR-043, research.md R18): a source with its sentence is one idea; what is checked before an approval; other code stays what it was.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readConcepts } from "#durable/concept/documents.ts";
import { pagesOf } from "#durable/concept/pin.ts";
import { addBlock, changeBlock, inWords, parseBlocks, pictureText, sameWords, withoutIds, writeIds } from "#knowledge/concepts/blocks.ts";
import { checkConcept, type CheckInput } from "#knowledge/concepts/checks.ts";
import { sentenceOf, type SetPage } from "#knowledge/concepts/links.ts";
import { makeConceptsPort } from "#knowledge/concepts/port.ts";
import { approve, draft, withVault } from "./support/concepts.ts";

const SOURCE = 'flowchart LR\n  capture["Capture"] --> sync["Sync"]';
const PIC = pictureText("mermaid", SOURCE, "A note is captured first and synchronised later.");
const PAGE = `# Capture\n\nA note is never lost, whatever happens to the signal.\n\n## How it works\n\n${PIC}\n\nThen a person looks at it.\n\n**In one sentence:** Nothing is lost.\n`;
const other = (conceptId: string, title: string, over: Partial<SetPage> = {}): SetPage => ({ conceptId, part: "doc", path: `pages/concept/docs/${conceptId}.md`, status: "approved", version: 1, owner: "human@ana", title, body: "Text. ^i1", oneSentence: "", ...over });
function check(text: string, over: Partial<CheckInput> = {}): { stops: string[]; shows: string[]; text: string } {
  const d = draft("capture", text), f = checkConcept({ conceptId: d.conceptId, part: "doc", markdown: d.markdown, ideas: d.ideas, suggestions: [], others: [], otherPages: [], ...over });
  return { stops: f.filter((x) => x.stops).map((x) => x.code), shows: f.filter((x) => !x.stops).map((x) => x.code), text: f.map((x) => x.text).join("\n") };
}

test("a source and its sentence are one idea, with its number at the end of the sentence", () => {
  const p = parseBlocks(PAGE), b = p.blocks[1];
  assert.deepEqual(p.blocks.map((x) => [x.idea, x.section, x.picture !== undefined]), [[true, "", false], [true, "How it works", true], [true, "How it works", false]]);
  assert.deepEqual([b.text, b.picture!.source, inWords(b), PAGE.split("\n")[b.picture!.line]], [PIC, SOURCE, "A note is captured first and synchronised later.", "flowchart LR"]);
  const numbered = writeIds(PAGE, new Map([[b, "i7"]]));
  assert.match(numbered, /synchronised later\. \^i7\n/);
  assert.equal(parseBlocks(numbered).blocks[1].id, "i7");
  assert.equal(parseBlocks(numbered).blocks[1].text, PIC);
  assert.equal(withoutIds(numbered), PAGE);
  assert.equal(parseBlocks(PAGE.replace("```\n**Pic", "```\n\n**Pic")).blocks[1].text, PIC, "an empty line between them changes nothing");
});
test("it is added, changed and taken away like any idea", () => {
  const added = addBlock("# Capture\n\nText. ^i1\n", "How it works", PIC, "paragraph", "i2");
  assert.equal(parseBlocks(added).blocks[1].id, "i2");
  const changed = changeBlock(added, "i2", PIC.replace("-->", "-.->"));
  assert.match(changed, /capture\["Capture"\] -\.-> sync/);
  assert.equal(changeBlock(changed, "i2", null).trim(), "# Capture\n\nText. ^i1\n\n## How it works");
});
test("every sign of a source counts, and its spacing does not", () => {
  assert.notEqual(sameWords(PIC), sameWords(PIC.replace("-->", "-.->")));
  assert.equal(sameWords(PIC), sameWords(PIC.replace('"] -->', '"]   -->')));
  assert.equal(sameWords("It *never* waits."), sameWords("it never waits"));
});
test("other code is no idea, as before", () => {
  const p = parseBlocks("# T\n\nText.\n\n```ts\nconst a = 1;\n```\n\n~~~\nplain\n~~~\n\nMore.\n");
  assert.deepEqual(p.blocks.map((b) => b.text), ["Text.", "More."]);
});

test("a page with a sound picture passes; a name the set does not know is shown", () => {
  const others = [other("sync", "Sync"), other("vocabulary", "Vocabulary", { part: "vocabulary", body: "**Lease**: a hold. ^i1" })];
  assert.deepEqual(check(PAGE.replace("Then a person", "See [[sync]]. Then a person"), { others }).shows, []);
  const r = check(PAGE.replace('sync["Sync"]', 'x["Lease"] --> y["Archive"]').replace("Then a person", "See [[sync]]. Then a person"), { others });
  assert.deepEqual([r.stops, r.shows], [[], ["picture-name"]]);
  assert.match(r.text, /neither a page nor a term of the set: "Archive"$/);
});
test("a picture that cannot be drawn, has no sentence, or is an unmarked mock-up stops the approval", () => {
  const bad = check(PAGE.replace("-->", "-->|https://a.example|"));
  assert.deepEqual(bad.stops, ["picture"]);
  assert.match(bad.text, /the picture i2 cannot be drawn\. Line 2 of its source: an address is not allowed/);
  const mute = check(PAGE.replace(/\*\*Picture:.*\n/, ""));
  assert.deepEqual(mute.stops, ["picture-sentence"]);
  assert.match(mute.text, /the picture under "How it works" has no sentence/);
  const mock = PAGE.replace(PIC, pictureText("kiln-mockup", "screen: Save", "One button."));
  assert.match(mock, /\*\*Picture \(illustrative mock-up\):\*\* One button\./);
  assert.deepEqual(check(mock).stops, []);
  assert.deepEqual(check(mock.replace(" (illustrative mock-up)", "")).stops, ["picture-mark"]);
  assert.deepEqual(check(PAGE.slice(0, PAGE.indexOf("\n```\n**Picture"))).stops, ["picture-sentence"], "a fence that is never closed");
});
test("a source is not judged as prose, and is not what a page is said to be about", () => {
  assert.doesNotMatch(check(PAGE.replace('"Sync"', '"The SLA"')).text, /SLA" is not explained/);
  assert.equal(sentenceOf({ body: PIC, oneSentence: "" }), "A note is captured first and synchronised later.");
});
test("an approved page keeps its picture, and a change to the source is a change of that idea", () => withVault(async (p) => {
  await approve(p, draft("capture", PAGE));
  await approve(p, { ...draft("capture", PAGE.replace("-->", "-.->")), baseVersion: 1 });
  const concepts = await readConcepts(p.writer.snapshot), [one, two] = [1, 2].map((version) => pagesOf([{ id: "capture", version }], concepts)[0]);
  assert.equal(await makeConceptsPort(p.vault).compare(one, two), "1 idea changed");
}));
test("T066: what is handed on says first that a mock-up is only an illustration, and that it was added is recorded without a word of it", () => withVault(async (p) => {
  const mock = pictureText("kiln-mockup", "screen: Save\n  button: Go", "One button.");
  await approve(p, draft("capture", `${PAGE.trimEnd()}\n`.replace("Then a person looks at it.", mock)));
  const concepts = await readConcepts(p.writer.snapshot), pages = pagesOf([{ id: "capture", version: 1 }], concepts);
  const { text } = await makeConceptsPort(p.vault).background({ pages, requirements: [] }, 10_000);
  assert.match(text, /\(Illustrative mock-up, not an approved design: One button\. It shows: screen: Save; button: Go\)/);
  assert.match(text, /\(Picture: A note is captured first and synchronised later\. It shows: Capture → Sync\)/);
  assert.doesNotMatch(text, /```/);
}));
