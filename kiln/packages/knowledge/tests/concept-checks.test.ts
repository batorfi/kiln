// r59 T014 (data-model.md §6, FR-031, FR-032): what stops an approval, and what is only shown.
import { test } from "node:test";
import assert from "node:assert/strict";
import { checkConcept, type CheckInput } from "#knowledge/concepts/checks.ts";
import type { SetPage } from "#knowledge/concepts/links.ts";
import { OUTLINE } from "#knowledge/concepts/outline.ts";
import { doc, draft, VISION } from "./support/concepts.ts";

const GOOD = doc("Offline capture", "An inspector can record a defect without a connection, and nothing is lost.");
const other = (conceptId: string, body = "Text. ^i4", over: Partial<SetPage> = {}): SetPage => ({ conceptId, part: "doc", path: `pages/concept/docs/${conceptId}.md`, status: "approved", version: 1, owner: "human@ana", title: conceptId, body, oneSentence: "", ...over });
function check(text: string, over: Partial<CheckInput> & { row?: object } = {}): { stops: string[]; shows: string[]; text: string } {
  const { row, ...rest } = over;
  const d = draft(over.conceptId ?? "offline-capture", text, { row });
  const f = checkConcept({ conceptId: d.conceptId, part: "doc", markdown: d.markdown, ideas: d.ideas, suggestions: [], others: [], otherPages: [], ...rest });
  const codes = (stops: boolean): string[] => [...new Set(f.filter((x) => x.stops === stops).map((x) => x.code))];
  return { stops: codes(true), shows: codes(false), text: f.map((x) => x.text).join("\n") };
}

test("a short, whole concept passes with nothing to say", () => assert.deepEqual(check(GOOD), { stops: [], shows: [], text: "" }));

test("a missing or empty part, text to be filled in and a missing title stop it", () => {
  const vision = { conceptId: "vision", part: "vision" as const };
  assert.deepEqual(check(VISION, vision).stops, []);
  assert.match(check(VISION.replace("## What we believe", "## Beliefs"), vision).text, /the vision needs a section "What we believe"/);
  assert.deepEqual(check(VISION.replace("An inspection never waits.\n", ""), vision).stops, ["empty-section"]);
  assert.deepEqual(check(GOOD.replace("nothing is lost", "TBD")).stops, ["placeholder"]);
  assert.deepEqual(check(GOOD.replace("nothing is lost", "[describe the limits]")).stops, ["placeholder"]);
  assert.deepEqual(check("\n").stops, ["no-title", "empty"]);
  for (const o of Object.values(OUTLINE)) assert.ok(o.required.every((r) => o.sections.includes(r)));
});

test("a link to nothing stops it; a link into the set, to one idea, or to other knowledge does not", () => {
  const others = [other("access")];
  const say = (link: string) => check(GOOD.replace("nothing", link), { others, otherPages: ["lease"] });
  assert.deepEqual([say("[[access]]"), say("[[access#^i4]]"), say("[[lease]] and [[access]]")].map((r) => [...r.stops, ...r.shows]), [[], [], []]);
  assert.deepEqual([say("[[nowhere]]").stops, say("[[access#^i9]]").stops], [["broken-link"], ["broken-link"]]);
  assert.deepEqual(say("access").shows, ["no-links", "mention"]);
  assert.deepEqual(check(GOOD, { nameTaken: "pages/offline-capture.md" }).stops, ["name-taken"]);
});

test("research without its source stops it; an assumption, an unanswered suggestion and an open question do not", () => {
  assert.deepEqual(check(GOOD, { row: { origins: [{ kind: "research", by: "ana" }] } }).stops, ["no-citation"]);
  assert.deepEqual(check(GOOD, { ideas: [] }).stops, ["no-origin"]);
  const r = check(GOOD.replace("\n\n**In", "\n\n## Open questions\n\n- Who pays?\n\n**In"), { row: { assumption: true }, suggestions: [3, 5] });
  assert.deepEqual([r.stops, r.shows], [[], ["assumption", "suggestions", "open-questions"]]);
  assert.match(r.text, /2 suggestions are not answered and stay out of the page: 3, 5/);
});

test("signs of poor writing are shown and never stop it", () => {
  const long = `It ${"really ".repeat(50)}works.`;
  const r = check(`# Capture\n\n## Principles\n\n- Fast.\n- Safe.\n- Simple.\n\n## How it works\n\n${long} The SLA is known.\n`);
  assert.deepEqual([r.stops, r.shows], [[], ["writing"]]);
  assert.match(r.text, /does not open with the whole idea[\s\S]*"Principles" is only a list[\s\S]*a sentence of 52 words[\s\S]*"SLA" is not explained[\s\S]*one sentence/);
  assert.doesNotMatch(check(GOOD.replace("lost.", "lost. A service level agreement (SLA) says so. The SLA holds.")).text, /SLA/);
});

test("words the vocabulary avoids, and its names written differently, are shown", () => {
  const others = [other("vocabulary", "- **Defect**: something wrong. Avoid: issue, bug. ^i1\n- **GitHub**: a site. ^i2", { part: "vocabulary" })];
  const r = check(GOOD.replace("a defect", "an issue on github, for a [[vocabulary|term]]"), { others });
  assert.deepEqual([r.stops, r.shows], [[], ["vocabulary"]]);
  assert.match(r.text, /it says "issue"; the vocabulary's word is "Defect"\n"GitHub" is written differently here/);
});

test("a sentence said again in another section is shown; the opening may sum the page up, and related sentences are left alone", () => {
  const found = (text: string) => checkConcept({ conceptId: "x", part: "doc", markdown: text, ideas: [], suggestions: [], others: [], otherPages: [] }).filter((f) => / repeats what /.test(f.text)).map((f) => f.text);
  const page = (second: string) => `# X\n\nAn inspector must never have to stop their work because of the tool.\n\n## What we believe\n\nAn inspector must never have to stop their work because of the tool.\n\n## What it is not\n\nIt is no chat. ${second}\n`;
  assert.deepEqual(found(page("This is because an inspector must never have to stop their work because of the tool.")), ["\"What it is not\" repeats what \"What we believe\" says: \"This is because an inspector must never have to stop their w…\""]);
  assert.deepEqual(found(page("An inspector uses the tool beside their own planning software.")), []);
});

test("r59 T061: a page that holds the vision and the brief is asked for each thing once, by the brief's heading; a vision alone needs its own", () => {
  const stops = (markdown: string, also: "brief"[] = []) => checkConcept({ conceptId: "vision", part: "vision", also, markdown, ideas: [], suggestions: [], others: [], otherPages: [] }).filter((f) => f.code === "missing-part").map((f) => f.text);
  const page = (...names: string[]) => `# Vision\n\n${names.map((n) => `## ${n}\n\nText.\n`).join("\n")}`;
  assert.deepEqual(stops(page("What we believe", ...OUTLINE.brief.sections), ["brief"]), []);
  assert.deepEqual(stops(page("Who it is for", "What we believe", ...OUTLINE.brief.sections.filter((n) => n !== "Users")), ["brief"]), ['the product brief needs a section "Users": rename "Who it is for", which says the same']);
  assert.equal(stops(page("What we believe", ...OUTLINE.brief.sections)).length, 3);
});

test("r60 T077: what nobody can see stops it, and its line is named; letters of every script and joined emoji do not", () => {
  for (const c of ["\u202e", "\u200b", "\u0007", "\u{e0041}", "\ufeff"]) { const r = check(GOOD.replace("nothing is lost", `nothing ${c}is lost`)); assert.deepEqual(r.stops, ["unseen"], c.codePointAt(0)!.toString(16)); assert.match(r.text, /in line \d+: ".*·/); }
  assert.deepEqual(check(GOOD.replace("nothing is lost", "semmi sem veszik el: ő, ű, é, 日本, عربي, 👩\u200d🔧")).stops, []);
});
