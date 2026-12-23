// r59 T012 (SC-004, FR-011, FR-012, FR-021, research.md R4): the draft is the person's. Nothing changes it without their accept, and nothing they wrote is lost.
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { change, DraftError, readDraft, startDraft } from "#bench/concept/draft.ts";
import { accept, applySuggestion, describeSuggestion, drop } from "#bench/concept/suggestions.ts";
import { sha256 } from "#bench/store.ts";
import { TEXT, withDraft } from "./support/concept.ts";

test("a draft is a private file; starting it again finds it", () => withDraft(TEXT, (d) => {
  assert.equal(statSync(d.path).mode & 0o777, 0o600);
  assert.match(d.text(), /never waits\. \^i2\n/);
  const again = startDraft(d.a, "alpha", "offline-capture");
  assert.deepEqual([again.resumed, again.draft.draft.id], [true, d.id]);
}));

test("accepting puts in what was suggested, marked as suggested; dropping puts in nothing", () => withDraft(TEXT, (d) => {
  const [add, edit, remove, question, one] = d.suggest([
    { op: "add", section: "How it works", text: "Ana photographs a valve.", reason: "example" }, { op: "change", idea: "i1", text: "Nothing an inspector records on site is lost.", reason: "scope" },
    { op: "remove", idea: "i3", reason: "later" }, { op: "add", section: "Open questions", text: "Who pays?" }, { op: "add", section: "In one sentence", text: "Nothing is lost." },
  ]);
  assert.match(describeSuggestion(d.read().suggestions[1], d.read().ideas), /change i1:\n  - Nothing an inspector records is lost\.\n  \+ Nothing an inspector records on site is lost\.\n  why: scope/);
  drop(d.a, d.id, [remove]);
  const r = accept(d.a, d.id, [add, edit, question, one]);
  assert.deepEqual([r.accepted, r.outdated], [[add, edit, question, one], []]);
  assert.equal(d.text(), "# Offline capture\n\nNothing an inspector records on site is lost. ^i1\n\n## Principles\n\n- Recording never waits. ^i2\n- A person settles a conflict. ^i3\n\n## How it works\n\nAna photographs a valve. ^i4\n\n## Open questions\n\n- Who pays?\n\n**In one sentence:** Nothing is lost.\n");
  const of = (id: string) => r.draft.ideas.find((i) => i.id === id)!;
  assert.deepEqual([of("i4").origins, of("i4").wording], [[{ kind: "suggested", by: "ana" }], { by: "concept-maker", acceptedBy: "ana" }]);
  assert.deepEqual(of("i1").origins.map((o) => o.kind), ["you", "suggested"]);
  assert.throws(() => accept(d.a, d.id, [add]), /was accepted before/);
  assert.throws(() => accept(d.a, d.id, [remove]), /was dropped before/);
}));

test("a suggestion for words the person has changed since is outdated and is not applied", () => withDraft(TEXT, (d) => {
  const [n] = d.suggest([{ op: "change", idea: "i2", text: "Capture is instant.", reason: "" }]);
  d.edit((t) => t.replace("Recording never waits.", "Recording  never waits"));
  assert.equal(d.read().suggestions.length, 1, "only spacing and punctuation changed");
  d.edit((t) => t.replace("Recording  never waits", "Recording waits for nobody."));
  assert.deepEqual(accept(d.a, d.id, [n]), { accepted: [], outdated: [n], draft: d.read() });
  assert.match(d.text(), /Recording waits for nobody\. \^i2/);
}));

test("an edit made in another program while KILN works is never written over", () => withDraft(TEXT, (d) => {
  const o = d.read();
  d.edit((t) => t.replace("is lost", "is ever lost"));
  assert.throws(() => change(d.a, o.draft, o.text, "mine\n", o.ideas, 3), (e) => e instanceof DraftError && /changed in another program/.test(e.message));
  assert.match(d.text(), /is ever lost/);
}));

test("ended between the store and the file, the change is finished; written over by the person since, theirs stays and the model's words are still the model's", async () => {
  for (const personWrote of [false, true]) {
    await withDraft(TEXT, (d) => {
      d.suggest([{ op: "add", section: "Principles", text: "The phone answers for a record." }]);
      const o = d.read();
      const next = applySuggestion({ text: o.text, ideas: o.ideas, lastIdea: 3 }, o.suggestions[0], "doc", "ana");
      writeFileSync(`${d.path}.${sha256(o.text)}.next`, next.text);
      d.a.store.saveIdeas(d.id, sha256(next.text), next.lastIdea, next.ideas, [{ n: 1, state: "accepted" }]);
      if (personWrote) writeFileSync(d.path, `${o.text}- The phone answers for a record.\n- My own.\n`);
      const now = readDraft(d.a, d.id);
      const kind = (t: string) => now.ideas.find((i) => !i.removed && i.text === t)?.origins[0].kind;
      assert.equal(kind("The phone answers for a record."), "suggested");
      assert.equal(kind("Recording never waits."), "you");
      if (personWrote) assert.equal(kind("My own."), "you");
      assert.ok(!existsSync(`${d.path}.${sha256(o.text)}.next`));
    });
  }
});

test("words copied from a suggestion into the file by hand are still a suggestion", () => withDraft(TEXT, (d) => {
  d.suggest([{ op: "add", section: "Principles", text: "The phone answers for a record.", assumption: true }]);
  d.edit((t) => `${t}\n- The phone answers for a record.\n`);
  const i = d.read().ideas.find((x) => x.id === "i4")!;
  assert.deepEqual([i.origins, i.assumption, i.wording.by], [[{ kind: "suggested", by: "ana" }], true, "concept-maker"]);
}));

test("a draft whose file is gone says so", () => withDraft(TEXT, (d) => {
  assert.ok(readFileSync(d.path).length > 0);
  rmSync(d.path);
  assert.throws(() => d.read(), /file is gone/);
}));
