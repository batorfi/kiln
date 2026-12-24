// r23 T034/T035, extended r24 T050-T054: `evidence.addsToKnowledge` (full-brief.ts's `addsToKnowledgeOf`)
// reads real `wiki.*` events straight from the record, filtered to the gate's own feature — `durable` never
// imports `knowledge` to get this (checks/boundaries.json); the wiki's own facts are already events in the
// SAME record this file always reads fresh (constitution IX). r24 lifts the old "Merge gate only" restriction
// (research.md R11) and extends the shape from a bare query list to `{queries, storyPage, pages, learnings,
// workshopNewerVersionExists}`.
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { briefRef } from "#durable/canonical.ts";
import { openFactory, type Factory } from "#durable/factory.ts";
import { appendEvent } from "#durable/record/append.ts";
import { commitAnswerFiled, commitConformanceFailed, commitDigestAdded, commitFindingResolved, commitLearningRecorded, commitLintFinding, commitPageDrifted, commitWorkshopUpdated } from "#knowledge/store.ts";

/** As it was written before r56, which keeps a question private: nothing writes it now, and a brief still reads it. */
const answeredBefore = (f: Factory, unit: string, question: string, featureId: string, citedPages = ["pages/checkout.md"]): Promise<unknown> => f.commands.run(`old:${unit}`, "wiki.query-answered", { unit }, async (tx) => {
  await appendEvent(tx, { type: "wiki.query-answered", subject: `wiki-unit:${unit}`, at: Date.now(), actor: "human@test", cause: `old:${unit}`, data: { unit, question, answerRef: `kiln.wiki-query:${unit}#answer`, answerDigest: "d".repeat(64), citedPages, featureId } });
  return null;
});

/** r34: replaced by the test that needs it. */
const port: { describe: (pages: string[]) => Promise<Record<string, string>> } = { describe: async () => ({}) };

async function withFactory(run: (f: Factory) => Promise<void>): Promise<void> {
  const dir = mkdtempSync(join(tmpdir(), "k23-full-brief-wiki-"));
  const store = join(dir, "s");
  const f = await openFactory({ store, labels: { describe: (p) => port.describe(p) } });
  try {
    await f.ready;
    await run(f);
  } finally {
    await f.close().catch(() => {});
    rmSync(dir, { recursive: true, force: true });
  }
}

test("the Merge gate's brief names every wiki query answered for its own feature, with the page it was filed to", () => withFactory(async (f) => {
  const gateId = "gate:feat1:9-pr:1";
  const opened = await f.gates.open("k", { gateId, gateKey: "9-pr", flow: "v1", brief: {}, openedBy: "factory" });
  assert.equal(opened.status, "opened");

  await answeredBefore(f, "5", "how does checkout work?", "feat1");
  await answeredBefore(f, "6", "how does billing work?", "feat1");
  const filed = { commit: "deadbeef", by: "human@test", digest: "d", scope: "factory" as const };
  await commitAnswerFiled(f.commands, { ...filed, unit: "6", page: "billing" }, "human@test");
  // r56: filed for this feature, for another one, and for none
  await commitAnswerFiled(f.commands, { ...filed, unit: "answer-s-1", page: "refunds", feature: "feat1" }, "human@test");
  await commitAnswerFiled(f.commands, { ...filed, unit: "answer-s-2", page: "other", feature: "feat2" }, "human@test");
  await commitAnswerFiled(f.commands, { ...filed, unit: "answer-s-3", page: "none" }, "human@test");
  // a query answered for a DIFFERENT feature must never show up on feat1's own brief
  await answeredBefore(f, "7", "unrelated question", "feat2");

  const brief = await f.brief(gateId);
  const addsToKnowledge = (brief as { evidence: { addsToKnowledge: { queries: { unit: string; question: string | null; filedPage: string | null }[] } } }).evidence.addsToKnowledge.queries;
  assert.equal(addsToKnowledge.length, 3);
  assert.deepEqual(addsToKnowledge[2], { unit: "answer-s-1", question: null, citedPages: [], filedPage: "refunds" });
  const byUnit = new Map(addsToKnowledge.map((q) => [q.unit, q]));
  assert.equal(byUnit.get("5")?.filedPage, null);
  assert.equal(byUnit.get("6")?.filedPage, "billing");
  assert.equal(byUnit.has("7"), false);
}));

test("a gate other than the Merge gate carries the SAME addsToKnowledge shape (r24 T050, research.md R11: no longer Merge-only)", () => withFactory(async (f) => {
  const gateId = "gate:feat1:1-concept:1";
  await f.gates.open("k", { gateId, gateKey: "1-concept", flow: "v1", brief: {}, openedBy: "factory" });
  const brief = await f.brief(gateId);
  const addsToKnowledge = (brief as { evidence: { addsToKnowledge: { queries: unknown[] } } }).evidence.addsToKnowledge;
  assert.deepEqual(addsToKnowledge.queries, []);
}));

/** Opens and settles a real gate0-shaped gate (no judge, so "approve" settles outright) — mirrors
 * `knowledge/tests/digest-consumer.test.ts`'s own `settleAGate` helper, duplicated here rather than
 * imported: `durable`'s own tests never import `knowledge`'s test helpers either. */
async function settleAGate(f: Factory, gateId: string, gateKey: string): Promise<void> {
  const brief = { title: "a brief" };
  const opened = await f.gates.open(`o:${gateId}`, { gateId, gateKey, flow: "v2", brief, openedBy: "factory" });
  assert.equal(opened.status, "opened");
  const shown = await f.brief(gateId);
  const outcome = await f.gates.submit(gateId, `m:${gateId}`, { kind: "approve", decidedBy: "human@test", briefRef: briefRef(brief), stateVersion: shown!.stateVersion } as never);
  assert.equal(outcome.status, "committed");
}

test("r24 T052/T053: the feature story page is named first and labelled distinctly from a one-off page, each carrying its own still-open drift/conformance flag", () => withFactory(async (f) => {
  await settleAGate(f, "gate:feat3:1-concept:1", "1-concept");
  await commitDigestAdded(f.commands, "gate:feat3:1-concept:1", "feat3", "u1", ["pages/feat3-story.md"], "c1");
  await settleAGate(f, "gate:feat3:2-architecture:1", "2-architecture");
  await commitDigestAdded(f.commands, "gate:feat3:2-architecture:1", "feat3", "u2", ["pages/feat3-story.md", "pages/feat3-overview.md"], "c2");

  await commitPageDrifted(f.commands, "pages/feat3-overview.md", "c2", "c3", "finding-1");
  await commitLintFinding(f.commands, "finding-1", "pages/feat3-overview.md", "code moved on", "factory");

  await f.gates.open("k", { gateId: "gate:feat3:3-spec:1", gateKey: "3-spec", flow: "v1", brief: {}, openedBy: "factory" });
  const brief = (await f.brief("gate:feat3:3-spec:1"))!;
  const addsToKnowledge = (brief.evidence as { addsToKnowledge: { storyPage: string | null; pages: { page: string; type: string; openFindings: string[] }[] } }).addsToKnowledge;
  assert.equal(addsToKnowledge.storyPage, "pages/feat3-story.md", "the page extended at BOTH gates is the one and only story page");
  assert.equal(addsToKnowledge.pages[0].page, "pages/feat3-story.md", "the story page renders first");
  assert.equal(addsToKnowledge.pages[0].type, "feature story");
  const overview = addsToKnowledge.pages.find((p) => p.page === "pages/feat3-overview.md")!;
  assert.equal(overview.type, "technical overview");
  assert.deepEqual(overview.openFindings, ["code moved on"], "the overview's own still-open drift finding is shown alongside it");
  assert.deepEqual(addsToKnowledge.pages[0].openFindings, [], "the story page itself carries no finding of its own");
}));

test("r24 T053: a RESOLVED drift finding no longer shows as an open flag on its own page", () => withFactory(async (f) => {
  await settleAGate(f, "gate:feat4:2-architecture:1", "2-architecture");
  await commitDigestAdded(f.commands, "gate:feat4:2-architecture:1", "feat4", "u1", ["pages/feat4-overview.md"], "c1");
  await commitConformanceFailed(f.commands, "code-grounded-claims", "pages/feat4-overview.md", "finding-2");
  await commitLintFinding(f.commands, "finding-2", "pages/feat4-overview.md", "an unverifiable claim", "factory");
  await commitFindingResolved(f.commands, "finding-2", "human@test");

  await f.gates.open("k", { gateId: "gate:feat4:6-review:1", gateKey: "6-review", flow: "v1", brief: {}, openedBy: "factory" });
  const brief = (await f.brief("gate:feat4:6-review:1"))!;
  const addsToKnowledge = (brief.evidence as { addsToKnowledge: { pages: { page: string; openFindings: string[] }[] } }).addsToKnowledge;
  assert.deepEqual(addsToKnowledge.pages[0].openFindings, [], "a resolved finding is never shown as an open flag");
}));

test("r24 T051: a learning recorded by a revealing event that belongs to THIS feature is named; one for a different feature is not", () => withFactory(async (f) => {
  await settleAGate(f, "gate:feat5:1-concept:1", "1-concept");
  let ownId = "", otherId = "";
  await f.commands.run("mk-event-1", "test.unit", {}, async (tx) => {
    const e = await appendEvent(tx, { type: "walk.fix-round", subject: "feat5", at: Date.now(), actor: "factory", cause: "mk-event-1", correlation: "run:feat5", data: { kind: "mitigate", n: 1, cap: 3, verdict: "fail", pass: 1 } });
    ownId = e.id;
    return {};
  });
  await f.commands.run("mk-event-2", "test.unit", {}, async (tx) => {
    const e = await appendEvent(tx, { type: "walk.fix-round", subject: "feat-other", at: Date.now(), actor: "factory", cause: "mk-event-2", correlation: "run:feat-other", data: { kind: "mitigate", n: 1, cap: 3, verdict: "fail", pass: 1 } });
    otherId = e.id;
    return {};
  });
  await commitLearningRecorded(f.commands, "learning-own", "pages/learning-own.md", ownId);
  await commitLearningRecorded(f.commands, "learning-other", "pages/learning-other.md", otherId);

  await f.gates.open("k", { gateId: "gate:feat5:2-architecture:1", gateKey: "2-architecture", flow: "v1", brief: {}, openedBy: "factory" });
  const brief = (await f.brief("gate:feat5:2-architecture:1"))!;
  const addsToKnowledge = (brief.evidence as { addsToKnowledge: { learnings: { id: string }[] } }).addsToKnowledge;
  assert.deepEqual(addsToKnowledge.learnings.map((l) => l.id), ["learning-own"], "only the learning whose revealing event's own subject is THIS feature is named");
}));

test("r24 T054: a wiki.workshop-updated event landing AFTER this feature's own gate0 admission flags a newer version; nothing before it does", () => withFactory(async (f) => {
  await settleAGate(f, "gate:feat6:gate0:1", "gate0");
  const beforeBrief = (await f.brief("gate:feat6:gate0:1"))!;
  // gate0 has already settled above, so open a later gate to read the SAME flag through
  await f.gates.open("k", { gateId: "gate:feat6:1-concept:1", gateKey: "1-concept", flow: "v1", brief: {}, openedBy: "factory" });
  const noneYet = (await f.brief("gate:feat6:1-concept:1"))!;
  assert.equal((noneYet.evidence as { addsToKnowledge: { workshopNewerVersionExists: boolean } }).addsToKnowledge.workshopNewerVersionExists, false);

  await commitWorkshopUpdated(f.commands, "u9", ["pages/x.md"], "c9", "human@test");
  const afterUpdate = (await f.brief("gate:feat6:1-concept:1"))!;
  assert.equal((afterUpdate.evidence as { addsToKnowledge: { workshopNewerVersionExists: boolean } }).addsToKnowledge.workshopNewerVersionExists, true);
  void beforeBrief;
}));

test("r24 T055 (Constitution Article X): addsToKnowledge never appears anywhere a move, a delegation, or a check actually reads from — it is evidence, read only for display", () => withFactory(async (f) => {
  // `gate/move.ts`'s own `stateVersion`/`liveFactsOf` (full-brief.ts) is the ONE function a move's own
  // staleness check calls — `addsToKnowledgeOf` is called ONLY from `assembleBrief`, never from
  // `liveFactsOf`, so it can never affect a stateVersion hash or a move's own refusal. Proved directly: a
  // digest landing between a gate's opening and its decision never changes that gate's own `stateVersion`.
  const gateId = "gate:feat7:1-concept:1";
  await f.gates.open("k", { gateId, gateKey: "1-concept", flow: "v1", brief: {}, openedBy: "factory" });
  const before = (await f.brief(gateId))!.stateVersion;
  await commitDigestAdded(f.commands, gateId, "feat7", "u1", ["pages/feat7-story.md"], "c1");
  const after = (await f.brief(gateId))!.stateVersion;
  assert.equal(before, after, "a wiki digest landing while a gate is open must never change its own stateVersion — a move decided against the ORIGINAL version must stay valid");
}));

test("r34 (FR-063, SC-009): every knowledge page a brief names carries its labels, also when the port fails or is absent", () => withFactory(async (f) => {
  await commitDigestAdded(f.commands, "gate:feat1:gate0:1", "feat1", "1", ["pages/story.md"], "c1");
  await answeredBefore(f, "5", "q?", "feat1", ["pages/a.md", "b"]);
  await commitAnswerFiled(f.commands, { unit: "5", page: "filed", commit: "deadbeef", by: "human@test", digest: "d", scope: "factory" }, "human@test");
  await f.gates.open("k", { gateId: "gate:feat1:2-architecture:1", gateKey: "2-architecture", flow: "v1", brief: {}, openedBy: "factory" });
  const names = ["b", "filed", "pages/a.md", "pages/story.md"];
  const labels = async () => ((await f.brief("gate:feat1:2-architecture:1")) as unknown as { evidence: { addsToKnowledge: { pageLabels: Record<string, string> } } }).evidence.addsToKnowledge.pageLabels;
  assert.deepEqual(await labels(), Object.fromEntries(names.map((n) => [n, "labels not available"])));
  port.describe = async (pages) => Object.fromEntries(pages.filter((p) => p !== "b").map((p) => [p, `of ${p}`]));
  assert.deepEqual(await labels(), { b: "labels not available", filed: "of filed", "pages/a.md": "of pages/a.md", "pages/story.md": "of pages/story.md" });
  port.describe = async () => { throw new Error("no vault"); };
  assert.equal((await labels()).b, "labels not available");
}));
