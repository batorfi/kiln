// r60 T023, T027, T028 (FR-023 to FR-025, research.md R7, data-model.md §5): a page of how the code is today beside a page of how it should be.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { partOf, readConcept, viewOf } from "#durable/concept/documents.ts";
import { ConceptError, reviewDraft } from "#knowledge/concepts/approve.ts";
import { contentDigest, labelsOf, parsePage, renderPage, type ConceptPage, type IdeaRow } from "#knowledge/concepts/page.ts";
import { loadSet } from "#knowledge/concepts/set.ts";
import { ANA, approve, doc, draft, withVault } from "./support/concepts.ts";

const COMMIT = "4f2a91c0d1e2";
const IDEAS: IdeaRow[] = [
  { id: "i1", origins: [{ kind: "code", by: "", label: "measured" }], assumption: false, wording: { by: "KILN" }, citations: [{ ref: "src/payments/index.ts:3", at: COMMIT.slice(0, 12) }] },
  { id: "i2", origins: [{ kind: "code", by: "ana", label: "inferred" }], assumption: false, wording: { by: "concept-maker", acceptedBy: "ana" }, citations: [{ ref: "src/payments/retry.ts:12-19", at: COMMIT.slice(0, 12), quote: "for (let n = 0; n < 3; n++) { try { pay(\"x\"); } | }" }] },
  { id: "i3", origins: [{ kind: "you", by: "ana", replaces: 'Refunds are "manual"; always | so.' }], assumption: false, wording: { by: "ana" }, citations: [] },
];
const PAGE: ConceptPage = {
  concept: "as-is-payments", status: "approved", owner: "human@ana", version: 1, approvedBy: "human@ana", approvedAt: "2026-12-24", lastIdea: 3, view: "as-is", commit: COMMIT, title: "Payments, as it is",
  body: "Payments uses the module accounts. ^i1\n\nIt retries a failed charge three times. ^i2\n\nRefunds go back to the card. ^i3", ideas: IDEAS, oneSentence: "",
};

test("an as-is page is read and written back unchanged, with both labels, both places and what a person's words stand in for", () => {
  const text = renderPage(PAGE);
  assert.deepEqual(parsePage(text), PAGE);
  assert.equal(renderPage(parsePage(text)!), text);
  assert.match(text, /\nview: as-is\ncommit: 4f2a91c0/);
  assert.match(text, /\| i1 \| read from the code, measured \| KILN \| src\/payments\/index\.ts:3, at 4f2a91c0d1e2 \|/);
  assert.match(text, /\| i2 \| read from the code, inferred, accepted by ana \| concept-maker, accepted by ana \| src\/payments\/retry\.ts:12-19, at/);
  assert.match(text, /\| i3 \| from you \(ana\), in place of "Refunds are/);
  assert.deepEqual(labelsOf(IDEAS), ["factory-produced", "human research"]);
});

test("a page without a view is as it should be, and keeps the digest it was approved with", () => {
  const { view: _v, commit: _c, ...toBe } = PAGE;
  assert.equal(parsePage(renderPage(toBe))!.view, undefined);
  assert.notEqual(contentDigest(toBe), contentDigest(PAGE));
  assert.equal(contentDigest({ ...PAGE, commit: "another" }), contentDigest(PAGE), "the commit alone is no change of the text");
  const old = readFileSync(new URL("../../../../specs/039-concept-engineering-part-1/contracts/example-concept.md", import.meta.url), "utf8");
  assert.equal(contentDigest(parsePage(old)!), "2ff74ab40514fd269d1cb7c3145ad4317dc4bcb2adc7043bb3ae88e1fa0004ce", "as r59 computed it");
});

test("the name says which it is, unless the concept was recorded before the name meant anything", () => {
  assert.deepEqual([partOf("as-is-map"), partOf("as-is-vocabulary"), partOf("as-is-payments"), partOf("map")], ["map", "vocabulary", "doc", "map"]);
  assert.deepEqual([viewOf("as-is-payments"), viewOf("payments"), viewOf("as-is-old", { version: 1 }), viewOf("as-is-new", { version: 1, view: "as-is" })], ["as-is", undefined, undefined, "as-is"]);
});

const code: Partial<IdeaRow> = { origins: [{ kind: "code", by: "", label: "measured" }], wording: { by: "KILN" }, citations: [{ ref: "src/a.ts:1", at: COMMIT.slice(0, 12) }] };
test("an as-is map and a to-be map stand in one set, approved, versioned and linked alike, and each says which it is", () => withVault(async (p) => {
  const block = (t: string) => doc(t, "## Building blocks\n\n- Payments takes the money.");
  await approve(p, draft("map", block("System map")));
  await approve(p, draft("as-is-map", block("System map, as it is"), { row: code, commit: COMMIT }));
  await approve(p, draft("as-is-payments", doc("Payments, as it is", "Payments is part of [[as-is-map]]."), { row: code, commit: COMMIT }));
  await approve(p, draft("payments", doc("Payments", "Payments goes on without a signal. See [[as-is-payments]]."), { departsFrom: "as-is-payments" }));
  const set = await loadSet(p.vault, p.writer.snapshot);
  assert.deepEqual(set.map((x) => [x.conceptId, x.part, x.view, x.path]).sort(), [
    ["as-is-map", "map", "as-is", "pages/concept/as-is/as-is-map.md"], ["as-is-payments", "doc", "as-is", "pages/concept/as-is/as-is-payments.md"], ["map", "map", undefined, "pages/concept/map.md"], ["payments", "doc", undefined, "pages/concept/docs/payments.md"],
  ]);
  assert.deepEqual([(await readConcept(p.writer.snapshot, "as-is-map"))!.view, (await readConcept(p.writer.snapshot, "payments"))!.departsFrom], ["as-is", "as-is-payments"]);
  const map = readFileSync(join(p.vault, "pages/concept/concept-map.md"), "utf8"), index = readFileSync(join(p.vault, "index.md"), "utf8");
  assert.match(map, /\[\[as-is-payments\]\] · \*as it is\*\. Approved, version 1/);
  assert.match(map, /\[\[payments\]\] · \*as it should be\*, and departs from \[\[as-is-payments\]\]\. Approved/);
  assert.match(index, /\[\[as-is-map\]\] — System map, as it is \(as it is\):/);
}));

test("a statement read from code needs its place, and a page can only depart from one that says how the product is", () => withVault(async (p) => {
  const codes = async (d: Parameters<typeof reviewDraft>[1]) => (await reviewDraft(p.d, d, ANA.by)).findings.filter((f) => f.stops).map((f) => f.code);
  assert.deepEqual(await codes(draft("as-is-payments", doc("P", "It uses accounts."), { row: { ...code, citations: [] } })), ["no-citation"]);
  await approve(p, draft("vision-notes", doc("Notes", "Something else.")));
  assert.deepEqual(await codes(draft("payments", doc("Payments", "Text. [[vision-notes]]"), { departsFrom: "vision-notes" })), ["departs-from"]);
  await assert.rejects(approve(p, draft("payments", doc("Payments", "Text."), { departsFrom: "as-is-payments" })), ConceptError);
}));
