// r59 T015 (FR-008, FR-016, FR-030–FR-034, SC-008): one approval, one version — whatever happens in between.
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { readConcept } from "#durable/concept/documents.ts";
import { showRecord } from "#durable/record/tools.ts";
import { approveConcept, ConceptError, handOver, reviewDraft, shareDraft } from "#knowledge/concepts/approve.ts";
import { loadSet } from "#knowledge/concepts/set.ts";
import { ensureVault, filesInCommit, writeVaultFile } from "#knowledge/vault.ts";
import { ANA, approve, doc, draft, withVault, type Place } from "./support/concepts.ts";

const TEXT = doc("Offline capture", "Nothing an inspector records is lost.");
const BEN = { by: "human@ben", decider: false };
const PAGE = "pages/concept/docs/offline-capture.md";
const types = async (p: Place) => (await showRecord(p.store)).map((e) => e.type).filter((t) => /^(concept|brief)\./.test(t));

test("the page, its line in the index and the map are one commit; the record names it and holds no text", () => withVault(async (p) => {
  const a = await approve(p, draft("offline-capture", TEXT));
  assert.deepEqual((await filesInCommit(p.vault, a.commit)).sort(), ["index.md", "pages/concept/concept-map.md", PAGE]);
  assert.match(readFileSync(join(p.vault, PAGE), "utf8"), /^---\ntype: concept\nconcept: offline-capture\nstatus: approved\nowner: human@ana\nversion: 1\napproved-by: human@ana\n/);
  assert.match(readFileSync(join(p.vault, "index.md"), "utf8"), /- \[\[offline-capture\]\] — Offline capture: Offline capture in one line\. \(pages\/concept\/docs\/offline-capture\.md\)/);
  assert.equal((await readConcept(p.writer.snapshot, "offline-capture"))!.versions[0].commit, a.commit);
  assert.deepEqual(await types(p), ["concept.approved"]);
  assert.doesNotMatch(JSON.stringify(await showRecord(p.store)), /inspector/);
}));

test("ended at any step and done again, there is one version, one commit and one event", async () => {
  for (const step of ["page-written", "committed", "recorded"]) {
    await withVault(async (p) => {
      const d = draft("offline-capture", TEXT);
      const { digest } = await reviewDraft(p.d, d, ANA.by);
      await assert.rejects(approveConcept({ ...p.d, at: (s) => { if (s === step) throw new Error("ended here"); } }, d, ANA, digest), /ended here/);
      const a = await approveConcept(p.d, d, ANA, digest);
      assert.equal(a.version, 1);
      const c = (await readConcept(p.writer.snapshot, "offline-capture"))!;
      assert.deepEqual([c.versions.length, c.versions[0].commit], [1, a.commit]);
      assert.deepEqual(await types(p), ["concept.approved"]);
      assert.equal((await approveConcept(p.d, d, ANA, digest)).repeated, true);
    });
  }
});

test("only the text that was shown, made from the version in force, by its owner or a Decider", () => withVault(async (p) => {
  const d = draft("offline-capture", TEXT);
  const { digest } = await reviewDraft(p.d, d, ANA.by);
  const changed = draft("offline-capture", TEXT.replace("lost", "gone"));
  await assert.rejects(approveConcept(p.d, changed, ANA, digest), /not the one you were shown/);
  await assert.rejects(approveConcept(p.d, d, ANA, ""), /not the one you were shown/);
  await assert.rejects(approve(p, draft("offline-capture", TEXT.replace("lost", "TODO"))), (e: ConceptError) => e.findings.some((f) => f.code === "placeholder"));
  assert.ok(!existsSync(join(p.vault, PAGE)), "nothing was written");
  await approve(p, d);
  await assert.rejects(approve(p, { ...changed, baseVersion: 1 }, BEN), /only its owner \(human@ana\) or a Decider/);
  await assert.rejects(approve(p, changed), /version 1 now, and this draft was made from version 0/);
  const second = await approve(p, { ...changed, baseVersion: 1 }, { ...BEN, decider: true });
  assert.equal(second.version, 2);
  assert.match(readFileSync(join(p.vault, PAGE), "utf8"), /owner: human@ana\nversion: 2\napproved-by: human@ben/);
  assert.deepEqual(await types(p), ["concept.approved", "concept.approved", "concept.superseded"]);
}));

test("r59 T060: what looks like a secret is neither approved nor shared, and no part of it is committed; a sentence about passwords is", () => withVault(async (p) => {
  const key = `sk-${"a1B2".repeat(6)}`;
  for (const line of [`The key is ${key} for now.`, "password: hunter2hunter2"]) {
    const d = draft("offline-capture", TEXT.replace("Nothing an inspector records is lost.", line));
    const stopped = (e: ConceptError): boolean => e.findings.some((f) => f.code === "secret" && f.stops && !f.text.includes(key) && !f.text.includes("hunter2"));
    await assert.rejects(approve(p, d), stopped);
    await assert.rejects(shareDraft(p.d, d, ANA), stopped);
  }
  assert.ok(!existsSync(join(p.vault, PAGE)) && !existsSync(join(p.vault, "pages/concept/drafts/offline-capture.md")));
  assert.equal((await approve(p, draft("offline-capture", TEXT.replace("Nothing an inspector records is lost.", "Password: people choose their own, and nobody else sees it.")))).version, 1);
}));

test("an edit made outside KILN is not in force", () => withVault(async (p) => {
  await approve(p, draft("offline-capture", TEXT));
  writeFileSync(join(p.vault, PAGE), readFileSync(join(p.vault, PAGE), "utf8").replace("is lost", "is certain"));
  assert.match((await loadSet(p.vault, p.writer.snapshot))[0].body, /is lost/);
}));

test("a shared draft shows as a draft, leaves the version in force alone, and ends with its approval", () => withVault(async (p) => {
  const d = draft("offline-capture", TEXT);
  const s = await shareDraft(p.d, d, ANA);
  assert.equal(s.path, "pages/concept/drafts/offline-capture.md");
  assert.equal((await shareDraft(p.d, d, ANA)).commit, s.commit);
  assert.match(readFileSync(join(p.vault, "pages/concept/concept-map.md"), "utf8"), /Draft, not approved/);
  await approve(p, d);
  assert.ok(!existsSync(join(p.vault, s.path)));
  const next = await shareDraft(p.d, { ...draft("offline-capture", TEXT.replace("lost", "gone")), baseVersion: 1 }, ANA);
  assert.equal(next.path, "pages/concept/drafts/offline-capture-draft.md");
  assert.deepEqual((await loadSet(p.vault, p.writer.snapshot)).map((x) => [x.status, /lost/.test(x.body)]), [["approved", true], ["draft", false]]);
  await assert.rejects(shareDraft(p.d, d, BEN), /only its owner/);
  assert.deepEqual(await types(p), ["concept.draft-shared", "concept.approved", "concept.draft-shared"]);
}));

test("a name another page has is refused; a brief needs its interface answered and stays r29's record; an owner can hand on", () => withVault(async (p) => {
  await ensureVault(p.vault);
  await writeVaultFile(p.vault, "pages/offline-capture.md", "# Another\n");
  await assert.rejects(approve(p, draft("offline-capture", TEXT)), (e: ConceptError) => e.findings[0].code === "name-taken");
  const brief = draft("brief", `# Product brief\n${["Problem", "Users", "Outcomes", "Non-goals", "Constraints", "Quality attributes", "Success measures"].map((h) => `\n## ${h}\n\nSomething true.\n`).join("")}`);
  await assert.rejects(approve(p, brief), (e: ConceptError) => e.findings[0].code === "interface");
  const a = await approve(p, { ...brief, interface: true });
  assert.equal(a.path, "pages/product-brief.md");
  assert.deepEqual((({ digest, hasInterface, origin }) => ({ digest, hasInterface, origin }))((await p.writer.snapshot<Record<string, unknown>>("kiln.product-brief", "brief"))!), { digest: a.digest, hasInterface: true, origin: "written" });
  assert.deepEqual(await types(p), ["concept.approved", "brief.approved"]);
  await assert.rejects(handOver(p.d, "brief", BEN.by, BEN), /only its owner/);
  assert.deepEqual(await handOver(p.d, "brief", BEN.by, ANA), { from: ANA.by, to: BEN.by });
  assert.equal((await readConcept(p.writer.snapshot, "brief"))!.owner, BEN.by);
}));
