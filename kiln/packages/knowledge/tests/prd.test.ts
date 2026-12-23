// r59 T028 (FR-040–FR-043, research.md R10): a requirement's id is given once and never comes to mean another.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readConcept, readPrd } from "#durable/concept/documents.ts";
import { showRecord } from "#durable/record/tools.ts";
import { approveConcept, reviewDraft } from "#knowledge/concepts/approve.ts";
import { checkPrd, compareRequirements, numberRequirements, readRequirements } from "#knowledge/concepts/prd.ts";
import { loadSet } from "#knowledge/concepts/set.ts";
import { ANA, approve, doc, draft, VISION, withVault, type Place } from "./support/concepts.ts";

const NONE = { requirements: [], highest: {}, retired: [] };
const prd = (...items: string[]) => `# Product requirements\n\n## Goals\n\n- No inspection waits for a signal, as the [[vision]] says.\n\n## Requirements\n\n${items.join("\n")}\n\n**In one sentence:** What it must do.\n`;
const codes = (text: string, given = NONE, others: { path: string; part: "doc" | "vision" }[] = [{ path: "pages/concept/docs/offline-capture.md", part: "doc" }]) => checkPrd(text, given, others).map((f) => `${f.code}${f.stops ? "!" : ""}`);

test("KILN gives the numbers: after every one that was given out, retired or typed", () => {
  const text = numberRequirements(prd("- **CAP** (Must) Records without a signal. → [[offline-capture]] ^i4", "- **CAP-7** (Should) Photos. ^i5", "- **CAP-?** (Could) Sound. ^i6", "- **SYNC** (Must) Sends later. ^i7"), { ...NONE, highest: { CAP: 3 }, retired: ["CAP-3"] });
  assert.deepEqual(readRequirements(text).map((r) => [r.id, r.priority, r.link]), [["CAP-8", "Must", "offline-capture"], ["CAP-7", "Should", null], ["CAP-9", "Could", null], ["SYNC-1", "Must", null]]);
  assert.match(text, /\*\*CAP-8\*\* \(Must\) Records without a signal\. → \[\[offline-capture\]\] \^i4/);
  assert.equal(numberRequirements(text, NONE), text, "done twice, nothing more changes");
  assert.equal(readRequirements(text)[0].text, "Records without a signal.");
});

test("areas may have headings of their own, and a list elsewhere is no requirement", () => {
  const text = "# P\n\n## Goals\n\n- Fast, see [[vision]].\n\n## Requirements\n\n### Capture\n\n- **CAP-1** (Must) Records.\n\n### Sending\n\n- **SYNC-1** (Must) Sends.\n\n## Later\n\n- **X-1** (Must) Not one.\n";
  assert.deepEqual(readRequirements(text).map((r) => r.id), ["CAP-1", "SYNC-1"]);
});

test("what stops an approval: no requirement, no form, no priority, an id used twice or used before, a goal that rests on nothing", () => {
  assert.deepEqual(codes(prd("- **CAP-1** (Must) Records. → [[offline-capture]]")), []);
  assert.deepEqual(codes(prd("- **CAP-1** (Must) Records.")), ["requirement-concept"]);
  assert.deepEqual(codes(prd("- **CAP-1** (Must) Records. → [[vision]]")), ["requirement-concept"]);
  assert.deepEqual(codes(prd("Nothing yet.")), ["no-requirements!"]);
  assert.deepEqual(codes(prd("- It records.")), ["requirement-form!"]);
  assert.deepEqual(codes(prd("- **CAP-1** (Soon) Records. → [[offline-capture]]")), ["requirement-priority!"]);
  assert.deepEqual(codes(prd("- **CAP-1** (Must) Records. → [[offline-capture]]", "- **CAP-001** (Must) Sends. → [[offline-capture]]")), ["requirement-twice!"]);
  assert.deepEqual(codes(prd("- **CAP-2** (Must) Records. → [[offline-capture]]"), { ...NONE, retired: ["CAP-02"] }), ["requirement-retired!"]);
  assert.deepEqual(codes(prd("- **CAP-1** (Must) Records. → [[offline-capture]]").replace(", as the [[vision]] says", "")), ["goal-link!"]);
});

test("a new version says what it adds, changes and retires; spacing is no change", () => {
  const [a, b] = [readRequirements(prd("- **CAP-1** (Must) Records.", "- **CAP-2** (Must) Photos.", "- **CAP-3** (Must) Sound.")), readRequirements(prd("- **CAP-1** (Must) Records  !", "- **CAP-2** (Should) Photos.", "- **CAP-4** (Must) Maps."))];
  assert.deepEqual(compareRequirements(a, b), { added: ["CAP-4"], changed: ["CAP-2"], retired: ["CAP-3"] });
});

const events = async (p: Place) => (await showRecord(p.store)).filter((e) => e.type.startsWith("prd."));
test("approved, the record knows ids, priorities and concepts, and no sentence; a retired id stays retired", () => withVault(async (p) => {
  await approve(p, draft("vision", VISION));
  await approve(p, draft("offline-capture", doc("Offline capture", "Nothing is lost.")));
  await approve(p, draft("prd", prd("- **CAP-1** (Must) Records unseen. → [[offline-capture]]", "- **CAP-2** (Could) Sound.")));
  const next = { ...draft("prd", prd("- **CAP-1** (Must) Records everywhere. → [[offline-capture]]", "- **CAP-3** (Must) Photos.")), baseVersion: 1 };
  assert.deepEqual((await reviewDraft(p.d, next, ANA.by)).requirements, { added: ["CAP-3"], changed: ["CAP-1"], retired: ["CAP-2"] });
  await approve(p, next);
  assert.deepEqual(await readPrd(p.writer.snapshot), { requirements: [{ state: "active", id: "CAP-1", priority: "Must", conceptId: "offline-capture" }, { state: "active", id: "CAP-3", priority: "Must", conceptId: null }], highest: { CAP: 3 }, retired: ["CAP-2"] });
  assert.deepEqual((await events(p)).map((e) => [e.type, (e.data as { version: number }).version]), [["prd.approved", 1], ["prd.approved", 2], ["prd.amended", 2]]);
  assert.doesNotMatch(JSON.stringify(await showRecord(p.store)), /unseen|everywhere/);
  const again = { ...draft("prd", prd("- **CAP-2** (Must) Something else.")), baseVersion: 2 };
  await assert.rejects(approve(p, again), /cannot be approved yet/);
}));

test("a vision's page can hold the brief as well: both are approved, on one page, version by version", () => withVault(async (p) => {
  const both = VISION.replace("\n**In one", `\n${["Problem", "Users", "Outcomes", "Non-goals", "Constraints", "Quality attributes", "Success measures"].map((h) => `## ${h}\n\nText of ${h}.\n`).join("\n")}\n**In one`);
  const one = { ...draft("vision", both), also: ["brief" as const], interface: true };
  assert.deepEqual((await reviewDraft(p.d, { ...draft("vision", VISION), also: ["brief" as const], interface: true }, ANA.by)).findings.filter((f) => f.stops).length, 7);
  const a = await approve(p, one);
  const brief = (await readConcept(p.writer.snapshot, "brief"))!;
  assert.deepEqual([brief.version, brief.versions[0].page, brief.versions[0].commit], [1, "vision", a.commit]);
  assert.deepEqual((await loadSet(p.vault, p.writer.snapshot)).map((x) => x.conceptId), ["vision"], "one page, listed once");
  assert.deepEqual((await showRecord(p.store)).map((e) => e.type).filter((t) => /approved/.test(t)), ["concept.approved", "concept.approved", "brief.approved"]);
  const second = { ...one, markdown: one.markdown.replace("Text of Users", "People"), baseVersion: 1 };
  await approve(p, second);
  assert.equal((await readConcept(p.writer.snapshot, "brief"))!.version, 2);
  const { digest } = await reviewDraft(p.d, second, ANA.by);
  assert.equal((await approveConcept(p.d, second, ANA, digest)).repeated, true);
}));

test("r59 T061: two requirements in one item stop the approval", () => {
  const found = checkPrd("# P\n\n## Requirements\n\n- **CAP-1** (Must) Records offline. **SYNC** (Must) Sends later.\n", { requirements: [], highest: {}, retired: [] }, []);
  assert.match(found.filter((f) => f.stops).map((f) => f.text).join("\n"), /more than one requirement in one item/);
});
