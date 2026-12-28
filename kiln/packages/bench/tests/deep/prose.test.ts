// r67 T018: what KILN sees in a text without asking a model.
import { test } from "node:test";
import assert from "node:assert/strict";
import { factFaults, locate, oneForm, paragraphsOf, refsOf, sentences, styleFaults } from "#bench/deep/prose.ts";

const grounds = new Map([[1, { text: "It keeps 400 changes.", quote: "keeps 400 changes", source: "The store keeps 400 changes. In 2024 nobody lost one, they say." }], [2, { text: "x", quote: "y", source: "Version 2.1 came later." }]]);
const p = (text: string, kind: "prose" | "list" = "prose") => ({ text, kind });

test("references are read in each form and written in one", () => {
  assert.equal(oneForm("a [F1, F2] b [ F3 ]"), "a [F1][F2] b [F3]");
  assert.deepEqual(refsOf("a [F1][F2] and [F1]"), [1, 2]);
});
test("a statement names a finding that there is, with its numbers and quotations", () => {
  assert.deepEqual(factFaults("It keeps 400 changes [F1].", grounds), []);
  assert.deepEqual(factFaults('They say that "nobody lost one" in 2024 [F1].', grounds), []);
  assert.match(factFaults("It keeps many.", grounds)[0]!, /names no finding/);
  assert.match(factFaults("It keeps many [F9].", grounds)[0]!, /no finding F9/);
  assert.match(factFaults("It keeps 500 [F1].", grounds)[0]!, /number 500/);
  assert.match(factFaults("Version 2.1 has it [F1].", grounds)[0]!, /number 2\.1/, "it stands in another finding");
  assert.match(factFaults('It is "the best of all stores" [F1].', grounds)[0]!, /not in a source/);
  assert.deepEqual(factFaults("This suggests that it is enough.", grounds), []);
});
test("signs of poor prose: lists, single sentences, the same beginning, unexplained abbreviations", () => {
  assert.deepEqual(styleFaults([p("One thing leads to another. It also holds for the next.")]), []);
  assert.match(styleFaults([p("One. Two."), p("- a\n- b\n- c", "list")]).join(), /more lines in lists/);
  assert.match(styleFaults([p("One."), p("Two."), p("Three. And more.")]).join(), /only one sentence/);
  assert.match(styleFaults([p("The app stores. The app sends. The app waits.")]).join(), /begin with "the app"/);
  assert.match(styleFaults([p("A CRDT merges. It is used.")]).join(), /CRDT is used without/);
  assert.deepEqual(styleFaults([p("A replicated data type (CRDT) merges. A CRDT is used.")]), []);
  assert.deepEqual(styleFaults([p("A CRDT merges. It is used.")], ["CRDT"]), []);
});
test("a passage is found over references, spaces and other quotation marks", () => {
  const text = "The first rule [F1] keeps  the “last” change. More.", at = locate(text, 'rule keeps the "last" change.')!;
  assert.equal(text.slice(at.from, at.to), "rule [F1] keeps  the “last” change");
  assert.equal(locate(text, "no such words"), null); assert.equal(locate(text, " "), null);
});
test("paragraphs are text only, and sentences end where they end", () => {
  assert.deepEqual(paragraphsOf([{ text: " a\nb ", kind: "odd" }, { text: "- x\n- y", kind: "list" }, {}, "c"]).map((x) => [x.text, x.kind]), [["a b", "prose"], ["- x\n- y", "list"], ["c", "prose"]]);
  assert.deepEqual(sentences("It keeps 1.5 of them [F1]. The next one. Last"), ["It keeps 1.5 of them [F1].", "The next one.", "Last"]);
});
