// r59 T007 (research.md R3, FR-020, FR-022, FR-024): what becomes of an idea's origin when a person edits the file.
import { test } from "node:test";
import assert from "node:assert/strict";
import { reconcile, type Idea } from "#bench/concept/ideas.ts";
import { addBlock, changeBlock, parseBlocks, withoutIds } from "#knowledge/concepts/blocks.ts";

const DRAFT = `# Offline capture

An inspector can record a defect without a connection.

*Scope: the phone only.*

## Principles

- Recording never waits.
- The phone keeps a record until the office has it.

## Open questions

- What if a phone is lost?

**In one sentence:** nothing is lost.
`;
const first = reconcile(DRAFT, [], 0, "ana");
const suggested = (i: Idea): Idea => ({ ...i, origins: [{ kind: "suggested", by: "ana" }], wording: { by: "concept-maker", acceptedBy: "ana" } });
const again = (edit: (s: string) => string, before = first.ideas) => reconcile(edit(first.markdown), before, first.lastIdea, "ben");
const by = (r: { ideas: Idea[] }, id: string) => r.ideas.find((i) => i.id === id)!;

test("each paragraph and item gets an id; scope, questions, headings and the last sentence do not", () => {
  assert.deepEqual(first.ideas.map((i) => [i.id, i.section, i.origins[0].kind]), [["i1", "", "you"], ["i2", "Principles", "you"], ["i3", "Principles", "you"]]);
  assert.match(first.markdown, /never waits\. \^i2\n/);
  assert.equal(withoutIds(first.markdown), DRAFT);
  assert.deepEqual(reconcile(first.markdown, first.ideas, first.lastIdea, "ben"), first, "nothing was edited: nothing changes");
});

test("spacing, punctuation and moving a block change nothing about it", () => {
  const ideas = first.ideas.map(suggested);
  const r = again((s) => s.replace("- Recording never waits. ^i2\n", "").replace("without a connection. ^i1", "without a\nconnection! ^i1").replace("## Principles\n", "## Principles\n\n- Recording  never waits ^i2\n"), ideas);
  assert.deepEqual(r.ideas.map((i) => [i.id, i.origins[0].kind, i.wording.by]), [["i1", "suggested", "concept-maker"], ["i2", "suggested", "concept-maker"], ["i3", "suggested", "concept-maker"]]);
});

test("a reworded idea keeps its origin and names who worded it; one written anew is its writer's", () => {
  const ideas = first.ideas.map(suggested);
  const some = by(again((s) => s.replace("Recording never waits.", "Recording never waits for signal."), ideas), "i2");
  assert.deepEqual([some.origins[0].kind, some.wording], ["suggested", { by: "concept-maker", acceptedBy: "ana", changedBy: "ben" }]);
  const all = by(again((s) => s.replace("Recording never waits.", "Speed matters most to our inspectors in winter."), ideas), "i2");
  assert.deepEqual([all.origins, all.wording], [[{ kind: "you", by: "ben" }], { by: "ben" }]);
});

test("a removed idea stays removed and its id is not given out again; a copy or an invented id gets its own", () => {
  const r = again((s) => s.replace("- The phone keeps a record until the office has it. ^i3\n", "- A new thought about batteries.\n"));
  assert.equal(by(r, "i3").removed, true);
  assert.equal(by(r, "i4").text, "A new thought about batteries.");
  const copy = again((s) => s.replace("## Open", "- Recording never waits for anyone at all, ever, anywhere. ^i2\n- Typed with an id. ^i99\n\n## Open"));
  assert.equal(by(copy, "i2").text, "Recording never waits.");
  assert.deepEqual(copy.ideas.map((i) => i.id), ["i1", "i2", "i3", "i4", "i5"]);
});

test("an id a person deleted by accident comes back with the words; a split leaves one part with the id", () => {
  const back = again((s) => s.replace(" ^i2", ""), first.ideas.map(suggested));
  assert.deepEqual([by(back, "i2").origins[0].kind, back.ideas.length], ["suggested", 3]);
  const split = again((s) => s.replace("The phone keeps a record until the office has it. ^i3", "The phone keeps a record.\n- Until the office has it. ^i3"), first.ideas.map(suggested));
  assert.equal(split.ideas.filter((i) => !i.removed).length, 4);
});

test("adding, changing and removing a block leaves every other line as it was", () => {
  const added = addBlock(first.markdown, "Principles", "A person settles a conflict.", "item", "i4");
  assert.match(added, /has it\. \^i3\n- A person settles a conflict\. \^i4\n\n## Open questions/);
  assert.match(addBlock(first.markdown, "What it is not", "It is no archive.", "paragraph", "i4"), /\n## What it is not\n\nIt is no archive\. \^i4\n\n## Open questions/);
  assert.match(addBlock(first.markdown, "", "Second paragraph.", "paragraph", "i4"), /only\.\*\n\nSecond paragraph\. \^i4\n\n## Principles/);
  assert.match(addBlock(first.markdown, "Open questions", "Who pays?", "item", null), /lost\?\n- Who pays\?\n\n\*\*In one sentence/);
  assert.equal(changeBlock(added, "i4", null), first.markdown);
  assert.match(changeBlock(first.markdown, "i2", "Capture never waits."), /\n- Capture never waits\. \^i2\n/);
  assert.deepEqual(parseBlocks(addBlock("# T\n", "Why it is needed", "Because.", "paragraph", "i1")).blocks.map((b) => [b.section, b.id]), [["Why it is needed", "i1"]]);
});

test("r60: a picture keeps its number and origin when its source is edited by hand, and an arrow of another kind is an edit", () => {
  const PIC = '```mermaid\nflowchart LR\n  a["Capture"] --> b["Sync"]\n```\n**Picture:** Captured first, then synchronised.';
  const one = reconcile(`# T\n\n${PIC}\n`, [], 0, "ana"), before = one.ideas.map(suggested);
  assert.deepEqual(one.ideas.map((i) => [i.id, i.text]), [["i1", PIC]]);
  assert.deepEqual(reconcile(one.markdown, one.ideas, 1, "ben"), one);
  const two = reconcile(one.markdown.replace("-->", "-.->"), before, 1, "ben");
  assert.deepEqual([two.ideas[0].id, two.ideas[0].origins[0].kind, two.ideas[0].wording.changedBy], ["i1", "suggested", "ben"]);
  const mute = reconcile("# T\n\n```mermaid\nflowchart LR\n  a --> b\n```\n", [], 0, "ana");
  assert.deepEqual(reconcile(mute.markdown, mute.ideas, mute.lastIdea, "ana"), mute, "without a sentence it stays one idea, however often the draft is read");
});
