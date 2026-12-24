// r59 (FR-022, SC-003): an idea is the person's when KILN finds that they said it — never because a model says so, and not when the claim has changed.
import { test } from "node:test";
import assert from "node:assert/strict";
import { saidBefore } from "#bench/concept/said.ts";
import { accept, describeSuggestion } from "#bench/concept/suggestions.ts";
import { conceptHandler } from "#bench/concept/session.ts";
import { TEXT, withDraft } from "./support/concept.ts";

// messages and suggestions of the first session with a real model
const VISION = "It is for building inspectors who walk through basements, roofs and plant rooms all day, and for the office people who answer for what was found. I believe an inspector must never have to stop because of us. It is not project management software and not a chat.";
const LOST = "Same building part and same day is enough to put them side by side for the office. What worries me more: a phone gets lost in a shaft before it reached the network. The record is gone and nobody knows. And this is not a chat tool or a general file store.";

test("what they said, taken down, is theirs", () => {
  for (const [text, message] of [
    ["The product is for building inspectors who walk through basements, roofs and plant rooms all day, and for the office people who answer for what was found.", VISION],
    ["An inspector must never have to stop because of us.", VISION], ["The product is not project management software and not a chat.", VISION], ["The system is not a chat tool or a general file store.", LOST],
  ]) assert.ok(saidBefore(text, ["something else", message]), text);
});

test("a changed claim, an addition, a doubt left out, a question or pieces put together are not", () => {
  for (const [text, message] of [
    ["An inspector must have to stop because of us.", VISION], ["An inspector must always have to stop because of us.", VISION], ["The product is project management software and a chat.", VISION],
    ["The office decides which record is right.", "The inspector decides which record is right."], ["The inspector decides, not the office.", "The office decides, not the inspector."],
    ["A record stays on the phone for 30 days.", "A record stays on the phone for 20 days."], ["A record stays on the phone for 30 days.", "Maybe a record stays on the phone for 30 days."], ["A record stays on the phone for 30 days.", "I think a record stays on the phone for 30 days."],
    ["The office settles every conflict between inspectors.", "Should the office settle every conflict between inspectors?"],
    ["The phone keeps photos encrypted for the office and deletes them after sending.", "The phone keeps photos for the office."],
    ["Phones delete records.", "Phones are heavy and get lost, we all know that from the last ten years of field work. Inspectors never delete anything. Paper records are worse."],
    ["Phones lost.", "Phones get lost."],
    ["The system does not automatically merge records that appear to describe the same defect; the office decides how to handle them.", "Two inspectors sometimes record the same defect. I don't want the app to merge them silently; the office should decide."],
  ]) assert.ok(!saidBefore(text, [message]), text);
});

test("a taken-down idea is shown as theirs before the accept, and is from them after it; one the model only claims is theirs stays a suggestion", () => withDraft(TEXT, async (d) => {
  const h = conceptHandler({ ...d.a, model: () => ({ model: "m", locality: "local" }), contextOf: () => 8192, others: async () => ({ concepts: [], names: [] }) });
  const s = d.a.store.addConceptTurn(d.id, { task: "talk" }, "This is not a chat tool or a general file store.");
  await h.finish(s, JSON.stringify({ say: "ok", proposals: [
    { op: "add", section: "What it is not", text: "It is not a chat tool or a general file store." },
    { op: "add", section: "Principles", text: "As you said, photos are encrypted at rest.", origin: "you", yours: true },
  ] }), { answers: 0, reads: 0 });
  const [own, claimed] = d.read().suggestions;
  assert.match(describeSuggestion(own, []), /you said this yourself/);
  assert.doesNotMatch(describeSuggestion(claimed, []), /you said this yourself/);
  const { draft } = accept(d.a, d.id, [1, 2]);
  const of = (id: string) => draft.ideas.find((i) => i.id === id)!;
  assert.deepEqual([of("i4").origins, of("i4").wording], [[{ kind: "you", by: "ana" }], { by: "concept-maker", acceptedBy: "ana" }]);
  assert.equal(of("i5").origins[0].kind, "suggested");
}));

test("a condition said after the words that were kept is not lost", () => {
  assert.ok(!saidBefore("A record leaves the phone after one day.", ["A record leaves the phone after one day only if the office confirmed it."]));
  assert.ok(!saidBefore("A record leaves the phone after one day.", ["A record leaves the phone after one day, unless the office is closed."]));
});

test("a restricted concept is worked on with a model on this machine only (r56)", () => withDraft(TEXT, async (d) => {
  const h = (model: string) => conceptHandler({ ...d.a, model: () => ({ model, locality: "local" }), contextOf: () => 8192, others: async () => ({ concepts: [], names: [] }), restricted: async () => true });
  const s = d.a.store.addConceptTurn(d.id, { task: "talk" }, "Go on.");
  await assert.rejects(async () => h("x:cloud").prepare(s, { answers: 0, reads: 0 }), { name: "EgressBlockedError" });
  assert.ok((await h("m").prepare(s, { answers: 0, reads: 0 })).brief.length > 0);
}));
