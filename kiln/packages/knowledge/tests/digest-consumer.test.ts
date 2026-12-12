// `packages/knowledge/src/digest-consumer.ts` (r24): against a REAL Factory and a REAL, throwaway vault — never
// mocked (this project's own standing practice) — with a FAKE `WorkersApi` standing in for a live model, the
// SAME precedent `knowledge/tests/ingest.test.ts` already set for `runIngest`.
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { briefRef } from "#durable/canonical.ts";
import { openFactory, type Factory } from "#durable/factory.ts";
import type { LaneApi, TurnInput, TurnResult, WorkersApi } from "#durable/types.ts";
import { collect, fromReader, readRecord } from "#durable/record/read.ts";
import { withReader } from "#durable/record/tools.ts";
import { assembleDigest, makeDigestConsumer, makeLearningConsumer } from "#knowledge/digest-consumer.ts";
import { runRevert } from "#knowledge/operations.ts";
import { commitsTouching, ensureVault, listVaultFiles, writeVaultFile } from "#knowledge/vault.ts";
import { withGitFixture } from "./support/git-fixture.ts";

function fakeLane(): LaneApi {
  const held = new Set<number>();
  return {
    async acquire(step) { held.add(step); return { holder: step, since: Date.now() }; },
    async release(step) { held.delete(step); },
    holds(step) { return held.has(step); },
  };
}

function fakeWorkers(turnsOf: (input: TurnInput) => TurnResult | Promise<TurnResult>): WorkersApi {
  return { runTurn: (input) => Promise.resolve(turnsOf(input)) };
}

async function withLiveFactoryAndVault(workers: WorkersApi, run: (f: Factory, vaultPath: string, storeDir: string) => Promise<void>): Promise<void> {
  const dir = mkdtempSync(join(tmpdir(), "k24-digest-"));
  const store = join(dir, "s");
  const vaultPath = join(dir, "vault");
  const f = await openFactory({ store, lane: fakeLane(), workers });
  try {
    await f.ready;
    await ensureVault(vaultPath);
    await run(f, vaultPath, store);
  } finally {
    await f.close().catch(() => {});
    rmSync(dir, { recursive: true, force: true });
  }
}

/** Opens and settles a real gate0-shaped gate (no judge, so "approve" settles outright) — `gateId` already
 * parses a feature id the same way a real feature gate's own id would (`featureOf`'s `/^gate:([^:]+):/`). */
async function settleAGate(f: Factory, gateId: string, gateKey: string, decidedBy = "human@test"): Promise<void> {
  const brief = { title: "a brief" };
  // open/submit keys are derived from `gateId` (already unique per call) rather than hardcoded "o1"/"m1" —
  // a test settling more than one gate for the same Factory would otherwise collide on the SAME command key.
  const opened = await f.gates.open(`o:${gateId}`, { gateId, gateKey, flow: "v2", brief, openedBy: "factory" });
  assert.equal(opened.status, "opened");
  const shown = await f.brief(gateId);
  const outcome = await f.gates.submit(gateId, `m:${gateId}`, { kind: "approve", decidedBy, briefRef: briefRef(brief), stateVersion: shown!.stateVersion } as never);
  assert.equal(outcome.status, "committed");
}

async function lastSettledEvent(storeDir: string, gateId: string) {
  const all = await withReader(storeDir, (reader) => collect(readRecord(fromReader(reader))));
  const e = all.find((x) => x.type === "gate.settled" && x.subject === gateId);
  assert.ok(e, "no gate.settled event was found");
  return e!;
}

test("assembleDigest's text names the decision, decider, and the gate's own work", () => withLiveFactoryAndVault(fakeWorkers(() => ({ kind: "done", result: { label: "x", results: ["{}"] } })), async (f, _vaultPath, store) => {
  const gateId = "gate:feat1:gate0:1";
  await settleAGate(f, gateId, "gate0", "human@test");
  const settled = await lastSettledEvent(store, gateId);
  const d = settled.data as { move?: string; decidedBy?: string };
  const { featureId, text } = await assembleDigest(store, gateId, "gate0", String(d.move ?? ""), String(d.decidedBy ?? ""));
  assert.equal(featureId, "feat1");
  assert.match(text, /Decision: approve, decided by human@test\./);
}));

test("assembleDigest bakes a labelled code excerpt into a code-cited gate's own digest (T029, research.md R9)", () =>
  withGitFixture((fx) => withLiveFactoryAndVault(fakeWorkers(() => ({ kind: "done", result: { label: "x", results: ["{}"] } })), async (f, _vaultPath, store) => {
    const gateId = "gate:feat1:6-review:1";
    await settleAGate(f, gateId, "6-review", "human@test");
    const settled = await lastSettledEvent(store, gateId);
    const d = settled.data as { move?: string; decidedBy?: string };
    const { text } = await assembleDigest(store, gateId, "6-review", String(d.move ?? ""), String(d.decidedBy ?? ""), fx.root);
    assert.match(text, /Code citations:/);
    assert.match(text, new RegExp(`\`${fx.path}\`@${fx.secondCommit}`));
    assert.match(text, /return 2; \/\/ changed/);
  })));

test("assembleDigest never cites code for a gate outside Architecture/Code-review/Verification/Merge", () =>
  withGitFixture((fx) => withLiveFactoryAndVault(fakeWorkers(() => ({ kind: "done", result: { label: "x", results: ["{}"] } })), async (f, _vaultPath, store) => {
    const gateId = "gate:feat1:gate0:1";
    await settleAGate(f, gateId, "gate0", "human@test");
    const settled = await lastSettledEvent(store, gateId);
    const d = settled.data as { move?: string; decidedBy?: string };
    const { text } = await assembleDigest(store, gateId, "gate0", String(d.move ?? ""), String(d.decidedBy ?? ""), fx.root);
    assert.doesNotMatch(text, /Code citations:/);
  })));

test("the digest consumer ingests a settled gate's own digest, extending the feature's story page", () =>
  withLiveFactoryAndVault(fakeWorkers(() => ({
    kind: "done",
    result: { label: "wiki-ingest", results: [JSON.stringify({ operation: "ingest", pagesWritten: ["pages/feat1-story.md"], summary: "opened the story", pageTypes: { "pages/feat1-story.md": "story" } })] },
  })), async (f, vaultPath, store) => {
    const gateId = "gate:feat1:gate0:1";
    await settleAGate(f, gateId, "gate0");
    const settled = await lastSettledEvent(store, gateId);
    // the fake worker never calls write-file itself — pre-writing the page is the test's stand-in for what a
    // real keeper's own write-file tool call would already have put on disk before its final message.
    await writeVaultFile(vaultPath, "pages/feat1-story.md", "# feat1\n\nin progress at gate0.\n");
    const consumer = makeDigestConsumer(f, store, vaultPath, () => "a-model");
    await consumer.deliver!([settled], new AbortController().signal);

    const { raw } = await listVaultFiles(vaultPath);
    assert.ok(raw.includes(`record/${gateId.replace(/:/g, "-")}.md`), `expected a digest source under raw/record/, got: ${raw.join(", ")}`);

    const all = await withReader(store, (reader) => collect(readRecord(fromReader(reader))));
    assert.ok(all.some((e) => e.type === "wiki.digest-proposed" && e.subject === `wiki-gate:${gateId}`));
    const added = all.find((e) => e.type === "wiki.digest-added" && e.subject === `wiki-gate:${gateId}`);
    assert.ok(added, "wiki.digest-added was never committed");
    assert.deepEqual((added!.data as { pagesWritten: string[] }).pagesWritten, ["pages/feat1-story.md"]);
  }));

test("redelivering the SAME gate.settled batch twice ingests exactly once (effect-mode idempotency, research.md R5)", () =>
  withLiveFactoryAndVault(fakeWorkers(() => ({
    kind: "done",
    result: { label: "wiki-ingest", results: [JSON.stringify({ operation: "ingest", pagesWritten: ["pages/feat1-story.md"], summary: "opened the story" })] },
  })), async (f, vaultPath, store) => {
    const gateId = "gate:feat1:gate0:1";
    await settleAGate(f, gateId, "gate0");
    const settled = await lastSettledEvent(store, gateId);
    await writeVaultFile(vaultPath, "pages/feat1-story.md", "# feat1\n\nin progress at gate0.\n");
    const consumer = makeDigestConsumer(f, store, vaultPath, () => "a-model");
    await consumer.deliver!([settled], new AbortController().signal);
    await consumer.deliver!([settled], new AbortController().signal); // the SAME batch, delivered again

    const all = await withReader(store, (reader) => collect(readRecord(fromReader(reader))));
    const added = all.filter((e) => e.type === "wiki.digest-added" && e.subject === `wiki-gate:${gateId}`);
    assert.equal(added.length, 1, "a redelivery must never produce a second wiki.digest-added");
  }));

test("the digest consumer never schedules anything when no model resolves for \"keeper\"", () =>
  withLiveFactoryAndVault(fakeWorkers(() => ({ kind: "done", result: { label: "x", results: ["{}"] } })), async (f, vaultPath, store) => {
    const gateId = "gate:feat1:gate0:1";
    await settleAGate(f, gateId, "gate0");
    const settled = await lastSettledEvent(store, gateId);
    const consumer = makeDigestConsumer(f, store, vaultPath, () => null);
    await consumer.deliver!([settled], new AbortController().signal);
    const all = await withReader(store, (reader) => collect(readRecord(fromReader(reader))));
    assert.equal(all.filter((e) => e.type === "wiki.digest-proposed").length, 0);
  }));

test("the learning consumer ingests a failed fix round as a learning, naming the revealing event", () =>
  withLiveFactoryAndVault(fakeWorkers(() => ({
    kind: "done",
    result: { label: "wiki-ingest", results: [JSON.stringify({ operation: "ingest", pagesWritten: ["pages/learning-1.md"], summary: "a surprising fix round" })] },
  })), async (f, vaultPath, store) => {
    const fakeEvent = { id: "fix-1", seq: 1, type: "walk.fix-round", schema: "walk.fix-round/1", time: new Date().toISOString(), subject: "feat1", actor: "factory", correlation: null, causation: "cmd:x", data: { kind: "mitigate", n: 1, cap: 3, verdict: "fail", pass: 1 } } as never;
    await writeVaultFile(vaultPath, "pages/learning-1.md", "# a surprising fix round\n");
    const consumer = makeLearningConsumer(f, store, vaultPath, () => "a-model");
    await consumer.deliver!([fakeEvent], new AbortController().signal);
    const { raw } = await listVaultFiles(vaultPath);
    assert.ok(raw.includes("record/learning-fix-1.md"), `expected a learning source, got: ${raw.join(", ")}`);
    const all = await withReader(store, (reader) => collect(readRecord(fromReader(reader))));
    const recorded = all.find((e) => e.type === "wiki.learning-recorded");
    assert.ok(recorded, "wiki.learning-recorded was never committed");
    assert.equal((recorded!.data as { eventRef: string }).eventRef, "fix-1");
  }));

test("the SAME feature story page is extended at each gate it settles — one commit per gate, never replaced (T016, quickstart.md step 2)", () =>
  withLiveFactoryAndVault(fakeWorkers(() => ({
    kind: "done",
    result: { label: "wiki-ingest", results: [JSON.stringify({ operation: "ingest", pagesWritten: ["pages/feat1-story.md"], summary: "extended the story" })] },
  })), async (f, vaultPath, store) => {
    const gate0Id = "gate:feat1:gate0:1";
    await settleAGate(f, gate0Id, "gate0");
    const gate0Settled = await lastSettledEvent(store, gate0Id);
    await writeVaultFile(vaultPath, "pages/feat1-story.md", "# feat1\n\nin progress at gate0.\n");
    const consumer = makeDigestConsumer(f, store, vaultPath, () => "a-model");
    await consumer.deliver!([gate0Settled], new AbortController().signal);

    const specId = "gate:feat1:1-concept:1";
    await settleAGate(f, specId, "1-concept");
    const specSettled = await lastSettledEvent(store, specId);
    await writeVaultFile(vaultPath, "pages/feat1-story.md", "# feat1\n\nin progress at gate0.\nin progress at 1-concept.\n");
    await consumer.deliver!([specSettled], new AbortController().signal);

    const commits = await commitsTouching(vaultPath, "pages/feat1-story.md");
    assert.equal(commits.length, 2, "the story page gets one commit per gate settled, never a single rewrite");

    const all = await withReader(store, (reader) => collect(readRecord(fromReader(reader))));
    const added = all.filter((e) => e.type === "wiki.digest-added" && (e.data as { featureId?: string }).featureId === "feat1");
    assert.equal(added.length, 2);
    assert.deepEqual(new Set(added.map((e) => e.subject)), new Set([`wiki-gate:${gate0Id}`, `wiki-gate:${specId}`]));
  }));

test("kiln wiki revert (r23's own runRevert, unmodified) reverts a digest's own ingest (T018, FR-003)", () =>
  withLiveFactoryAndVault(fakeWorkers(() => ({
    kind: "done",
    result: { label: "wiki-ingest", results: [JSON.stringify({ operation: "ingest", pagesWritten: ["pages/feat1-story.md"], summary: "opened the story" })] },
  })), async (f, vaultPath, store) => {
    const gateId = "gate:feat1:gate0:1";
    await settleAGate(f, gateId, "gate0");
    const settled = await lastSettledEvent(store, gateId);
    await writeVaultFile(vaultPath, "pages/feat1-story.md", "# feat1\n\nin progress at gate0.\n");
    const consumer = makeDigestConsumer(f, store, vaultPath, () => "a-model");
    await consumer.deliver!([settled], new AbortController().signal);

    const beforeRevert = await listVaultFiles(vaultPath);
    assert.ok(beforeRevert.raw.includes(`record/${gateId.replace(/:/g, "-")}.md`));

    const all = await withReader(store, (reader) => collect(readRecord(fromReader(reader))));
    const added = all.find((e) => e.type === "wiki.digest-added" && e.subject === `wiki-gate:${gateId}`);
    const unit = (added!.data as { unit: string }).unit;
    const reverted = await runRevert(f, vaultPath, unit, "human@test");
    assert.ok(!("refused" in reverted), "reverting a digest's own ingest must not be refused");

    const afterRevert = await listVaultFiles(vaultPath);
    assert.ok(!afterRevert.raw.includes(`record/${gateId.replace(/:/g, "-")}.md`), "the vault returns to its prior state after reverting a digest");
  }));
