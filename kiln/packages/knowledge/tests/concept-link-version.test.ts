// r67 T027, T028 (FR-026): one line more, approved by a person, and nothing else of a concept or of what rests on it changes.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { readConcept, readPrd } from "#durable/concept/documents.ts";
import { showRecord } from "#durable/record/tools.ts";
import { ConceptError, reviewDraft } from "#knowledge/concepts/approve.ts";
import { parseBlocks } from "#knowledge/concepts/blocks.ts";
import { approveLink, reviewLink, type LinkLine } from "#knowledge/concepts/link-version.ts";
import { joinDraft, parsePage } from "#knowledge/concepts/page.ts";
import { versionText } from "#knowledge/concepts/set.ts";
import { ANA, approve, doc, draft, VISION, withVault, type Place } from "./support/concepts.ts";

const LINE: LinkLine = { conceptId: "capture", page: "research/offline-ways", link: "offline-ways", phrase: "rests on", reason: "It compares four ways, and says when each fits." };
const SAID = "- Rests on [[offline-ways]]: It compares four ways, and says when each fits.", PAGE = "pages/concept/docs/capture.md";
const read = (p: Place) => readFileSync(join(p.vault, PAGE), "utf8");
const set = async (p: Place): Promise<void> => { await approve(p, draft("vision", VISION)); await approve(p, draft("capture", doc("Capture", "A note is kept without a signal. [[vision]]\n\nIt is sent later."))); };

test("the page is the same but for one line; ideas, origins and the versions before stay", () => withVault(async (p) => {
  await set(p); const before = read(p), r = await reviewLink(p.d, LINE, ANA.by); assert.deepEqual([r.from, r.version, r.line, r.there], [1, 2, SAID, false]); assert.equal(read(p), before, "looking changes nothing");
  await assert.rejects(approveLink(p.d, LINE, ANA, "0".repeat(64)), /not the one you were shown/);
  const a = await approveLink(p.d, LINE, ANA, r.digest); assert.equal(a.version, 2);
  const news = read(p).split("\n").filter((l) => !before.split("\n").includes(l)); assert.deepEqual(news, ["version: 2", "## Related", SAID]);
  const [x, y] = [parsePage(before)!, parsePage(read(p))!]; assert.deepEqual([y.ideas, y.lastIdea, y.oneSentence], [x.ideas, x.lastIdea, x.oneSentence]); assert.equal(parseBlocks(read(p)).blocks.filter((b) => b.idea).length, 2);
  const record = (await readConcept(p.writer.snapshot, "capture"))!; assert.deepEqual(record.versions.map((v) => [v.version, v.linkOnly]), [[1, undefined], [2, true]]); assert.equal(await versionText(p.vault, PAGE, record.versions[0]!.commit), before);
  const last = (await showRecord(p.store)).filter((e) => e.type === "concept.approved").at(-1)!; assert.equal((last.data as { linkOnly?: boolean }).linkOnly, true);
  assert.deepEqual([(await approveLink(p.d, LINE, ANA, a.digest)).version, (await readConcept(p.writer.snapshot, "capture"))!.version], [2, 2], "again it is the version it is");
}));
test("a second line stands under the same heading, and a later draft keeps both and passes its checks", () => withVault(async (p) => {
  await set(p); const other = { ...LINE, page: "research/sync", link: "sync", phrase: "see also" as const };
  for (const l of [LINE, other]) await approveLink(p.d, l, ANA, (await reviewLink(p.d, l, ANA.by)).digest);
  assert.equal(read(p).match(/## Related/g)!.length, 1); assert.match(read(p), /fits\.\n- See also \[\[sync\]\]/);
  const page = parsePage(read(p))!, next = { conceptId: "capture", markdown: joinDraft({ ...page, body: page.body.replace("It is sent later.", "It is sent at night.") }), ideas: page.ideas, lastIdea: page.lastIdea, baseVersion: 3, suggestions: [] };
  const alone = await reviewDraft(p.d, next, ANA.by); assert.deepEqual(alone.findings.filter((f) => f.stops).map((f) => f.code), ["broken-link", "broken-link"], "a page that is nowhere is still said");
  const { mkdirSync, writeFileSync } = await import("node:fs"), shop = join(p.root, "shop"); mkdirSync(join(shop, "pages", "research"), { recursive: true }); for (const n of ["offline-ways", "sync"]) writeFileSync(join(shop, "pages", "research", `${n}.md`), "# x\n");
  const r = await reviewDraft({ ...p.d, workshop: shop }, next, ANA.by); assert.deepEqual(r.findings.filter((f) => f.stops), []); assert.match(r.page.body, /Rests on \[\[offline-ways\]\]/);
}));
test("not on a shared draft, not by somebody else, not on what does not exist; and ended between the page and the record it is finished", () => withVault(async (p) => {
  await set(p); const r = await reviewLink(p.d, LINE, ANA.by);
  await assert.rejects(approveLink(p.d, LINE, { by: "human@ben", decider: false }, r.digest), ConceptError); await assert.rejects(reviewLink(p.d, { ...LINE, conceptId: "nowhere" }, ANA.by), /no approved concept/);
  await assert.rejects(approveLink({ ...p.d, at: (s) => { if (s === "committed") throw new Error("ended"); } }, LINE, ANA, r.digest), /ended/);
  assert.equal((await readConcept(p.writer.snapshot, "capture"))!.version, 1); assert.equal((await approveLink(p.d, LINE, ANA, r.digest)).version, 2);
  const { shareDraft } = await import("#knowledge/concepts/approve.ts"); await shareDraft(p.d, { ...draft("capture", doc("Capture", "Something else. [[vision]]")), baseVersion: 2 }, ANA);
  await assert.rejects(reviewLink(p.d, { ...LINE, link: "sync", page: "research/sync" }, ANA.by), /is shared/);
}));
test("the vision that holds the brief, and a PRD: the brief goes with its page, and no requirement is changed", () => withVault(async (p) => {
  const both = VISION.replace("\n**In one", `\n${["Problem", "Users", "Outcomes", "Non-goals", "Constraints", "Quality attributes", "Success measures"].map((h) => `## ${h}\n\nText of ${h}.\n`).join("\n")}\n**In one`);
  await approve(p, draft("vision", both, { also: ["brief"], interface: true })); await approve(p, draft("capture", doc("Capture", "A note is kept. [[vision]]")));
  await approve(p, draft("prd", "# PRD\n\n## Goals\n\n- Notes are kept. [[vision]]\n\n## Success measures\n\n- None is lost. [[vision]]\n\n## Requirements\n\n- **CAP-1** (Must) A note is kept. → [[capture]]\n\n**In one sentence:** Capture.\n"));
  const was = await readPrd(p.writer.snapshot), events = (await showRecord(p.store)).length;
  for (const id of ["vision", "prd"]) { const l = { ...LINE, conceptId: id }; await approveLink(p.d, l, ANA, (await reviewLink(p.d, l, ANA.by)).digest); }
  const brief = (await readConcept(p.writer.snapshot, "brief"))!, vision = (await readConcept(p.writer.snapshot, "vision"))!; assert.deepEqual([brief.version, brief.versions.at(-1)!.commit, brief.versions.at(-1)!.linkOnly], [2, vision.versions.at(-1)!.commit, true]);
  assert.deepEqual(await readPrd(p.writer.snapshot), was); assert.deepEqual([...new Set((await showRecord(p.store)).slice(events).map((e) => e.type))].filter((t) => t !== "command.accepted"), ["concept.approved", "concept.superseded"]);
}));
