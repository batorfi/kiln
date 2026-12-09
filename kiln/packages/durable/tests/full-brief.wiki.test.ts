// r23 T034/T035: the Merge gate's own `evidence.addsToKnowledge` (full-brief.ts's `addsToKnowledgeOf`) reads
// real `wiki.query-answered`/`wiki.answer-filed` events straight from the record, filtered to the gate's own
// feature — `durable` never imports `knowledge` to get this (checks/boundaries.json); the wiki's own facts are
// already events in the SAME record this file always reads fresh (constitution IX).
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { openFactory, type Factory } from "#durable/factory.ts";
import { commitAnswerFiled, commitQueryAnswered } from "#knowledge/store.ts";

async function withFactory(run: (f: Factory) => Promise<void>): Promise<void> {
  const dir = mkdtempSync(join(tmpdir(), "k23-full-brief-wiki-"));
  const store = join(dir, "s");
  const f = await openFactory({ store });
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

  await commitQueryAnswered(f.commands, "5", "how does checkout work?", "an answer about checkout", ["pages/checkout.md"], "feat1", "human@test");
  await commitQueryAnswered(f.commands, "6", "how does billing work?", "an answer about billing", ["pages/billing.md"], "feat1", "human@test");
  await commitAnswerFiled(f.commands, "6", "billing", "deadbeef", "human@test");
  // a query answered for a DIFFERENT feature must never show up on feat1's own brief
  await commitQueryAnswered(f.commands, "7", "unrelated question", "an unrelated answer", ["pages/other.md"], "feat2", "human@test");

  const brief = await f.brief(gateId);
  const addsToKnowledge = (brief as { evidence: { addsToKnowledge: { unit: string; question: string; filedPage: string | null }[] } }).evidence.addsToKnowledge;
  assert.equal(addsToKnowledge.length, 2);
  const byUnit = new Map(addsToKnowledge.map((q) => [q.unit, q]));
  assert.equal(byUnit.get("5")?.filedPage, null);
  assert.equal(byUnit.get("6")?.filedPage, "billing");
  assert.equal(byUnit.has("7"), false);
}));

test("a gate other than the Merge gate never carries addsToKnowledge at all", () => withFactory(async (f) => {
  const gateId = "gate:feat1:1-concept:1";
  await f.gates.open("k", { gateId, gateKey: "1-concept", flow: "v1", brief: {}, openedBy: "factory" });
  const brief = await f.brief(gateId);
  assert.equal((brief as { evidence: Record<string, unknown> }).evidence.addsToKnowledge, undefined);
}));
