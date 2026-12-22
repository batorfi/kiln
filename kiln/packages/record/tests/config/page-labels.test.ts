// r34 T005 (data-model.md §5): reading, combining and writing a page's origin and maturity.
import { test } from "node:test";
import assert from "node:assert/strict";
import { combinePageLabels, describePageLabels, readPageLabels, writePageLabels } from "#record/config/page-labels.ts";

const page = (front: string, body = "# Leases\n\ntext\n") => `---\n${front}\n---\n${body}`;

test("a written page reads back the same labels, and writing twice changes nothing more", () => {
  const labels = { origins: ["human research" as const, "research step" as const], maturity: "validated" as const, checkedAgainst: 'code: src/lease.ts@abc "x"', promotedFrom: ["private note (zsolt, n-42)"] };
  const once = writePageLabels("# Leases\n\n---\n\ntext\n", labels);
  assert.deepEqual(readPageLabels(once), labels);
  assert.equal(writePageLabels(once, labels), once);
  assert.ok(once.endsWith("---\n# Leases\n\n---\n\ntext\n"), "a page without front matter keeps its whole body, horizontal rules included");
});

test("missing, unknown or unreadable values read as not labelled, never as a guess", () => {
  for (const text of ["# no front matter\n", page("title: x"), page("origins: [external]"), page("maturity: decided"), page("origins: []\nmaturity: decided"), page("origins: [gossip]\nmaturity: decided"), page("origins: [external, gossip]\nmaturity: decided"), page("origins: [external]\nmaturity: certain"), page("origins: external\nmaturity: decided"), page("a: [unclosed\norigins: [external]"), "text\n---\norigins: [external]\nmaturity: decided\n---\n"]) {
    assert.equal(readPageLabels(text), null, text);
  }
  assert.equal(describePageLabels(null), "not labelled");
  assert.equal(describePageLabels({ origins: ["external"], maturity: "decided" }), "external · decided");
});

test("writing replaces a model's own claim, in list form too, and leaves every other line untouched", () => {
  const before = page('title: "Leases: how"\norigins:\n  - spike-measured\n- external\nsources: ["a@1"]\nmaturity: decided\n# a comment\nrestricted: true\norigin: person\nchecked-against: nothing');
  const after = writePageLabels(before, { origins: ["external"], maturity: "exploratory" });
  assert.equal(after, page('title: "Leases: how"\nsources: ["a@1"]\n# a comment\nrestricted: true\norigin: person\norigins: ["external"]\nmaturity: exploratory'));
});

test("combining: origins are joined, the lower maturity wins, and what was checked is kept only while it still holds", () => {
  const validated = { origins: ["external" as const], maturity: "validated" as const, checkedAgainst: "code: a@1", promotedFrom: ["n-1"] };
  assert.deepEqual(combinePageLabels(validated, { origins: ["research step"], maturity: "exploratory", promotedFrom: ["n-2"] }), { origins: ["external", "research step"], maturity: "exploratory", promotedFrom: ["n-1", "n-2"] });
  assert.deepEqual(combinePageLabels(validated, { origins: ["factory-produced"], maturity: "decided" }), { origins: ["external", "factory-produced"], maturity: "validated", checkedAgainst: "code: a@1", promotedFrom: ["n-1"] });
});

test("combining with a page that was not labelled gives exploratory: its older text was never judged", () => {
  assert.deepEqual(combinePageLabels(null, { origins: ["factory-produced"], maturity: "decided" }), { origins: ["factory-produced"], maturity: "exploratory" });
});

test("a validated page that names nothing, or a page with no origin, cannot be written", () => {
  assert.throws(() => writePageLabels("x", { origins: ["external"], maturity: "validated" }), /checked against/);
  assert.throws(() => writePageLabels("x", { origins: [], maturity: "exploratory" }), /origin/);
});
