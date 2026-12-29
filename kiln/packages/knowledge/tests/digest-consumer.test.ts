// `packages/knowledge/src/digest-consumer.ts` (r24): against a REAL Factory and a REAL, throwaway vault — never
// mocked (this project's own standing practice) — with a FAKE `WorkersApi` standing in for a live model, the
// SAME precedent `knowledge/tests/ingest.test.ts` already set for `runIngest`.
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { briefRef } from "#durable/canonical.ts";
import { openFactory, type Factory } from "#durable/factory.ts";
import type { LaneApi, TurnInput, TurnResult, WorkersApi } from "#durable/types.ts";
import { collect, fromReader, readRecord } from "#durable/record/read.ts";
import { withReader } from "#durable/record/tools.ts";
import { execFileSync } from "node:child_process";
import { appendEvent } from "#durable/record/append.ts";
import { makeStoryConsumer } from "#knowledge/story.ts";
import { assembleDigest, makeDigestConsumer, makeLearningConsumer, passes } from "#knowledge/digest-consumer.ts";
import { runRevert } from "#knowledge/operations.ts";
import { commitsTouching, commitUnitWork, ensureVault, listVaultFiles, readVaultFile, writeVaultFile } from "#knowledge/vault.ts";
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

test("the digest consumer ingests a settled gate's own digest, for the overview of the feature", () =>
  withLiveFactoryAndVault(fakeWorkers(() => ({
    kind: "done",
    result: { label: "wiki-ingest", results: [JSON.stringify({ operation: "ingest", pagesWritten: ["pages/feat1-overview.md"], summary: "wrote the overview", pageTypes: { "pages/feat1-overview.md": "overview" } })] },
  })), async (f, vaultPath, store) => {
    const gateId = "gate:feat1:6-review:1";
    await settleAGate(f, gateId, "6-review");
    const settled = await lastSettledEvent(store, gateId);
    // the fake worker never calls write-file itself — pre-writing the page is the test's stand-in for what a
    // real keeper's own write-file tool call would already have put on disk before its final message.
    await writeVaultFile(vaultPath, "pages/feat1-overview.md", "# feat1\n\nHow it is built.\n");
    const consumer = makeDigestConsumer(f, store, vaultPath, () => "a-model");
    await consumer.deliver!([settled], new AbortController().signal);

    const { raw } = await listVaultFiles(vaultPath);
    assert.ok(raw.includes(`record/${gateId.replace(/:/g, "-")}.md`), `expected a digest source under raw/record/, got: ${raw.join(", ")}`);

    const all = await withReader(store, (reader) => collect(readRecord(fromReader(reader))));
    assert.ok(all.some((e) => e.type === "wiki.digest-proposed" && e.subject === `wiki-gate:${gateId}`));
    const added = all.find((e) => e.type === "wiki.digest-added" && e.subject === `wiki-gate:${gateId}`);
    assert.ok(added, "wiki.digest-added was never committed");
    assert.deepEqual((added!.data as { pagesWritten: string[] }).pagesWritten, ["pages/feat1-overview.md"]);
  }));

test("redelivering the SAME gate.settled batch twice ingests exactly once (effect-mode idempotency, research.md R5)", () =>
  withLiveFactoryAndVault(fakeWorkers(() => ({
    kind: "done",
    result: { label: "wiki-ingest", results: [JSON.stringify({ operation: "ingest", pagesWritten: ["pages/feat1-overview.md"], summary: "wrote the overview" })] },
  })), async (f, vaultPath, store) => {
    const gateId = "gate:feat1:6-review:1";
    await settleAGate(f, gateId, "6-review");
    const settled = await lastSettledEvent(store, gateId);
    await writeVaultFile(vaultPath, "pages/feat1-overview.md", "# feat1\n\nHow it is built.\n");
    const consumer = makeDigestConsumer(f, store, vaultPath, () => "a-model");
    await consumer.deliver!([settled], new AbortController().signal);
    await consumer.deliver!([settled], new AbortController().signal); // the SAME batch, delivered again

    const all = await withReader(store, (reader) => collect(readRecord(fromReader(reader))));
    const added = all.filter((e) => e.type === "wiki.digest-added" && e.subject === `wiki-gate:${gateId}`);
    assert.equal(added.length, 1, "a redelivery must never produce a second wiki.digest-added");
  }));

test("the digest consumer never schedules anything when no model resolves for \"keeper\"", () =>
  withLiveFactoryAndVault(fakeWorkers(() => ({ kind: "done", result: { label: "x", results: ["{}"] } })), async (f, vaultPath, store) => {
    const gateId = "gate:feat1:6-review:1";
    await settleAGate(f, gateId, "6-review");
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

test("the story of a feature is written without a model: one entry for each decision with what the person said, and nothing on the page is replaced", () =>
  withLiveFactoryAndVault(fakeWorkers(() => { throw new Error("no model is asked"); }), async (f, vaultPath, store) => {
    const consumer = makeStoryConsumer(f, store, vaultPath), page = "pages/feat1-story.md", settle = async (gateId: string, key: string, move: object) => {
      const brief = { title: gateId }; assert.equal((await f.gates.open(`o:${gateId}`, { gateId, gateKey: key, flow: "v2", brief, openedBy: "factory" })).status, "opened");
      const r = await f.gates.submit(gateId, `m:${gateId}`, { decidedBy: "human@test", briefRef: briefRef(brief), stateVersion: (await f.brief(gateId))!.stateVersion, ...move } as never); assert.equal(r.status, "committed", JSON.stringify(r)); return lastSettledEvent(store, gateId);
    };
    const first = await settle("gate:feat1:1-concept:1", "1-concept", { kind: "revise", note: "Say who pays.\n## Not a heading" }), second = await settle("gate:feat1:1-concept:2", "1-concept", { kind: "approve" });
    await consumer.deliver!([second], new AbortController().signal); // the first was missed, and is told with it
    let text = (await readVaultFile(vaultPath, page))!; assert.match(text, /# feat1\n[\s\S]*## Concept, round 1: sent back for changes\n\n\d{4}-\d\d-\d\d, decided by human@test\.\n\n> Say who pays\.\n> ## Not a heading\n\n## Concept, round 2: approved\n/);
    await writeVaultFile(vaultPath, page, text.replace("> Say who pays.", "> Say who pays. (Ben: done)"));
    const third = await settle("gate:feat1:2-architecture:1", "2-architecture", { kind: "approve", note: "sk-ant-abcdefghijklmnopqrstuvwxyz" });
    await consumer.deliver!([first, second, third, third], new AbortController().signal); text = (await readVaultFile(vaultPath, page))!;
    assert.equal(text.match(/^## /gm)!.length, 3); assert.match(text, /\(Ben: done\)/); assert.match(text, /## Architecture, round 1: approved[\s\S]*seems to hold a key/); assert.doesNotMatch(text, /sk-ant/);
    assert.equal((await commitsTouching(vaultPath, page)).length, 3); assert.match((await readVaultFile(vaultPath, "index.md"))!, /- \[\[feat1-story\]\]: feat1\n/);
    const factory = await settle("gate:default:gate0:1", "gate0", { kind: "approve" }); await consumer.deliver!([factory], new AbortController().signal); assert.equal(await readVaultFile(vaultPath, "pages/default-story.md"), undefined);
  }));

test("the keeper gets the approved document, the page that exists and what changed in the code; one that fails holds up nothing and is asked once more", () =>
  withGitFixture((fx) => { const asked: string[] = []; let fail = true, write = async (): Promise<void> => {}; return withLiveFactoryAndVault(fakeWorkers(async (input) => {
    asked.push(JSON.stringify(input.input ?? input)); if (fail) return { kind: "failed", reason: "no credit" } as never; await write(); return { kind: "done", result: { label: "k", results: [JSON.stringify({ operation: "ingest", pagesWritten: ["pages/feat1-overview.md", "pages/feat1-story.md"], summary: "s" })] } };
  }), async (f, vaultPath, store) => {
    const put = (type: string, data: object, n: number) => f.commands.run(`t${n}`, type, {}, async (tx) => { await appendEvent(tx as never, { type, subject: "feat1", at: Date.now(), actor: "factory", cause: `t${n}`, data, correlation: "run:feat1" } as never); return null; });
    const last = async (type: string) => (await withReader(store, (r) => collect(readRecord(fromReader(r))))).filter((e) => e.type === type).at(-1)!, signal = new AbortController().signal;
    execFileSync("mkdir", ["-p", join(fx.root, "specs/1")]); writeFileSync(join(fx.root, "specs/1/design.md"), "# Design\n\nOne lane, because two would race.\n"); writeFileSync(join(fx.root, "src/hidden.ts"), "export const hidden = 1;\n");
    execFileSync("git", ["add", "-A"], { cwd: fx.root }); execFileSync("git", ["commit", "-q", "-m", "design"], { cwd: fx.root }); const commit = execFileSync("git", ["rev-parse", "HEAD"], { cwd: fx.root, encoding: "utf8" }).trim();
    const consumer = makeDigestConsumer(f, store, vaultPath, () => "a-model", fx.root, async (p) => p === "src/hidden.ts"), source = async (key: string) => (await readVaultFile(vaultPath, `raw/record/gate-feat1-${key}-1.md`))!;
    await put("feature.begun", { feature: "feat1", gate: "gate:default:gate0:1", base: fx.firstCommit }, 1);
    for (const key of ["1-concept", "2-architecture"]) { await settleAGate(f, `gate:feat1:${key}:1`, key); await consumer.deliver!([await lastSettledEvent(store, `gate:feat1:${key}:1`)], signal); } assert.equal(asked.length, 0); // after Concept there is nothing to explain, and the design is not in Git yet
    await put("document.committed", { feature: "feat1", gate: "2-architecture", round: 1, commit, files: ["specs/1/design.md"] }, 2); await consumer.deliver!([await last("document.committed")], signal);
    assert.equal(asked.length, 1); assert.match(await source("2-architecture"), /The approved document:[\s\S]*specs\/1\/design\.md`@[0-9a-f]{40}:\n```\n# Design\n\nOne lane, because two would race\./);
    fail = false; write = async () => { await writeVaultFile(vaultPath, "pages/feat1-overview.md", "# How the lane works\n"); await writeVaultFile(vaultPath, "pages/feat1-story.md", "# Mine now\n"); };
    await writeVaultFile(vaultPath, "pages/feat1-story.md", "# The story\n"); await commitUnitWork(vaultPath, "story:x", ["pages/feat1-story.md"], "story");
    await put("task.committed", { feature: "feat1", gate: "6-review", task: "T001", of: 1, files: 1, repairs: 0, commit }, 3); await settleAGate(f, "gate:feat1:6-review:1", "6-review"); await consumer.deliver!([await lastSettledEvent(store, "gate:feat1:6-review:1")], signal);
    assert.equal(asked.length, 3); assert.match(asked[2]!, /These pages about it exist: pages\/feat1-overview\.md/); const code = await source("6-review");
    assert.match(code, /What changed in the code:[\s\S]*src\/lane\.ts`@[0-9a-f]{40}:\n```diff\n@@[\s\S]*\+ {2}return 2; \/\/ changed/); assert.doesNotMatch(code, /hidden|design\.md/);
    assert.equal(await readVaultFile(vaultPath, "pages/feat1-story.md"), "# The story\n"); assert.match((await readVaultFile(vaultPath, "index.md"))!, /- \[\[feat1-overview\]\]: How the lane works\n/);
    const added = (await withReader(store, (r) => collect(readRecord(fromReader(r))))).filter((e) => e.type === "wiki.digest-added").map((e) => [e.subject, (e.data as { pagesWritten: string[] }).pagesWritten]); assert.deepEqual(added, [["wiki-gate:gate:feat1:2-architecture:1", ["pages/feat1-overview.md"]], ["wiki-gate:gate:feat1:6-review:1", ["pages/feat1-overview.md"]]]);
  }); }));

test("a failure that only says that there was no credit, or that a model was slow, is no learning; a fault of the work is", () => {
  for (const r of ["the credit at openrouter does not cover the most that this request can cost", "is unreachable: 402: {}", "generation exceeded its tier's timeout (120000 ms)", "the model had not finished its reply after 8 minutes, the longest that KILN waits for one", "your key for openrouter has reached the limit that was set for the key there", "openrouter does not accept the key that KILN has for it", "429 too many requests"]) assert.ok(passes(r), r);
  for (const r of ["is unreachable: 400: Invalid parameter: messages.[37].tool_call_id", "the task changed a file that is not its own", "egress.blocked: secret-shaped content"]) assert.ok(!passes(r), r);
});

test("kiln wiki revert (r23's own runRevert, unmodified) reverts a digest's own ingest (T018, FR-003)", () =>
  withLiveFactoryAndVault(fakeWorkers(() => ({
    kind: "done",
    result: { label: "wiki-ingest", results: [JSON.stringify({ operation: "ingest", pagesWritten: ["pages/feat1-overview.md"], summary: "wrote the overview" })] },
  })), async (f, vaultPath, store) => {
    const gateId = "gate:feat1:6-review:1";
    await settleAGate(f, gateId, "6-review");
    const settled = await lastSettledEvent(store, gateId);
    await writeVaultFile(vaultPath, "pages/feat1-overview.md", "# feat1\n\nin progress at gate0.\n");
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
