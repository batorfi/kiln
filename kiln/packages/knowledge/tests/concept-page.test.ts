// r59 T008 (data-model.md §3): the example a person was shown is a page KILN can read and would write the same way.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { parseBlocks } from "#knowledge/concepts/blocks.ts";
import { labelsOf, parsePage, renderPage, type ConceptPage, type IdeaRow } from "#knowledge/concepts/page.ts";

const EXAMPLE = readFileSync(new URL("../../../../specs/039-concept-engineering-part-1/contracts/example-concept.md", import.meta.url), "utf8");

test("the example page is read and written back unchanged, and every idea in it has a row", () => {
  const p = parsePage(EXAMPLE)!;
  assert.equal(renderPage(p), EXAMPLE);
  assert.deepEqual(parseBlocks(p.body).blocks.filter((b) => b.idea).map((b) => b.id).sort(), p.ideas.map((i) => i.id).sort());
  assert.equal(p.ideas.find((i) => i.id === "i3")!.assumption, true);
  assert.equal(p.ideas.find((i) => i.id === "i9")!.citations.length, 1);
});

test("origins, wording and sources survive, whatever characters they hold", () => {
  const ideas: IdeaRow[] = [
    { id: "i10", origins: [{ kind: "you", by: "ana" }, { kind: "research", by: "ben" }], assumption: false, wording: { by: "concept-maker", acceptedBy: "ana", writtenUp: true }, citations: [{ ref: "https://a.example/x?a=1", at: "2026-12-23", quote: "a | b; \\ and more" }, { ref: "code:src/a.ts", at: "0f1e2d3" }] },
    { id: "i2", origins: [{ kind: "imported", by: "ana", file: "old prd.md" }], assumption: true, wording: { by: "old prd.md" }, citations: [] },
  ];
  const page: ConceptPage = { concept: "vision", status: "draft", owner: "human@ana", version: 0, lastIdea: 12, title: "Vision", body: "Text. ^i10", ideas, oneSentence: "" };
  const back = parsePage(renderPage(page))!;
  assert.deepEqual(back, { ...page, ideas: [ideas[1], ideas[0]] });
  assert.deepEqual(labelsOf(ideas), ["external", "human research"]);
});

test("text that is not a concept page is not read as one", () => {
  for (const t of ["", "# Hello\n", EXAMPLE.replace("type: concept", "type: note"), EXAMPLE.replace("status: approved", "status: great")]) assert.equal(parsePage(t), null);
});

test("words a model wrote and a person then changed name both, on the page and read back", () => {
  const wording = { by: "concept-maker", acceptedBy: "ana", writtenUp: true, changedBy: "ben" };
  const page = { concept: "x", status: "draft" as const, owner: "human@ana", version: 0, lastIdea: 1, title: "X", body: "One idea. ^i1", oneSentence: "", ideas: [{ id: "i1", origins: [{ kind: "you" as const, by: "ana" }], assumption: false, wording, citations: [] }] };
  const text = renderPage(page);
  assert.match(text, /\| written up by concept-maker, accepted by ana, changed by ben \|/);
  assert.deepEqual(parsePage(text)!.ideas[0].wording, wording);
});
