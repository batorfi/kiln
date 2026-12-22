// r29 (T011, FR-002..FR-006): the pure framing checks — hand-written and drafted documents face the same ones.
import { test } from "node:test";
import assert from "node:assert/strict";
import { BRIEF_HEADINGS, checkBrief, checkCharter, checkConstitutionPrinciples, checkDesignSystem, checkFramingOutput, sectionsOf } from "#director/framing-checks.ts";

const fullBrief = BRIEF_HEADINGS.map((h) => `## ${h}\n- something about ${h.toLowerCase()}\n`).join("\n");

test("a brief with all seven non-empty sections passes", () => {
  assert.deepEqual(checkBrief(fullBrief), []);
});

test("a brief missing a section, or with an empty one, is refused naming the section", () => {
  const missing = fullBrief.replace(/## Non-goals[\s\S]*?(?=## Constraints)/, "");
  assert.deepEqual(checkBrief(missing).map((f) => f.code), ["brief-missing-section"]);
  assert.match(checkBrief(missing)[0].detail, /Non-goals/);
  const empty = fullBrief.replace("- something about users", "");
  assert.deepEqual(checkBrief(empty).map((f) => f.code), ["brief-empty-section"]);
});

test("every constitution principle must cite its origin; an empty constitution is refused", () => {
  assert.deepEqual(checkConstitutionPrinciples([{ text: "Test first", citedFrom: "Quality attributes" }]), []);
  assert.deepEqual(checkConstitutionPrinciples([{ text: "Test first" }]).map((f) => f.code), ["constitution-uncited"]);
  assert.deepEqual(checkConstitutionPrinciples([]).map((f) => f.code), ["constitution-empty"]);
});

test("a charter needs its six parts", () => {
  const ok = ["Users", "Principles", "Journeys", "Screen map", "Voice", "Accessibility floor"].map((h) => `## ${h}\ntext\n`).join("\n");
  assert.deepEqual(checkCharter(ok), []);
  assert.equal(checkCharter("## Users\nx\n").length, 5);
});

test("a design system needs its parts and all three token tiers named", () => {
  const ok = "## Foundations\nx\n## Tokens\nprimitive, semantic and component tokens\n## Core components\nx\n## Specimen page\nx\n";
  assert.deepEqual(checkDesignSystem(ok), []);
  const noTier = ok.replace("primitive, semantic and component", "just colours");
  assert.equal(checkDesignSystem(noTier).filter((f) => f.code === "design-system-missing-tier").length, 3);
});

test("checkFramingOutput dispatches by kind; an empty open-choices draft is refused", () => {
  assert.deepEqual(checkFramingOutput({ kind: "brief", markdown: fullBrief, citations: [] }), []);
  assert.deepEqual(checkFramingOutput({ kind: "open-choices", markdown: "  ", citations: [] }).map((f) => f.code), ["open-choices-empty"]);
});

test("sectionsOf reads ## and ### headings case-insensitively and ignores text before the first heading", () => {
  const s = sectionsOf("intro\n## A One\nbody\n### B\nmore\n");
  assert.equal(s.get("a one"), "body");
  assert.equal(s.get("b"), "more");
});
