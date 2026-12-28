// `packages/knowledge/src/reference.ts` (r24 T031-T033): against a REAL throwaway git fixture and vault —
// never mocked.
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { execFile } from "node:child_process";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { promisify } from "node:util";
import { briefRef } from "#durable/canonical.ts";
import { openFactory, type Factory } from "#durable/factory.ts";
import { collect, fromReader, readRecord } from "#durable/record/read.ts";
import { withReader } from "#durable/record/tools.ts";
import { makeDigestConsumer } from "#knowledge/digest-consumer.ts";
import { generateReference, makeReferenceConsumer } from "#knowledge/reference.ts";
import { ensureVault, readVaultFile, writeVaultFile } from "#knowledge/vault.ts";
import { withGitFixture } from "./support/git-fixture.ts";
import type { LaneApi, TurnInput, TurnResult, WorkersApi } from "#durable/types.ts";

const run = promisify(execFile);

test("generateReference extracts exported symbols from the touched files at the merge commit", () =>
  withGitFixture(async (fx) => {
    const text = await generateReference(fx.root, "feat1", fx.secondCommit, [fx.path]);
    assert.match(text, /# feat1 — reference/);
    assert.match(text, new RegExp(`\`${fx.path}\``));
    assert.match(text, /function `lane`/);
    assert.match(text, new RegExp(`code: \\["${fx.path}@${fx.secondCommit}"\\]`));
  }));

test("generateReference skips a non-.ts touched file and a path absent at the given commit", () =>
  withGitFixture(async (fx) => {
    const text = await generateReference(fx.root, "feat1", fx.secondCommit, [fx.path, "README.md", "src/missing.ts"]);
    assert.doesNotMatch(text, /README\.md/);
    assert.doesNotMatch(text, /missing\.ts/);
  }));

async function withLiveFactoryAndVault(run_: (f: Factory, vaultPath: string, storeDir: string) => Promise<void>): Promise<void> {
  const dir = mkdtempSync(join(tmpdir(), "k24-reference-"));
  const store = join(dir, "s");
  const vaultPath = join(dir, "vault");
  const f = await openFactory({ store });
  try {
    await f.ready;
    await ensureVault(vaultPath);
    await run_(f, vaultPath, store);
  } finally {
    await f.close().catch(() => {});
    rmSync(dir, { recursive: true, force: true });
  }
}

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

async function withLiveFactoryWorkersAndVault(workers: WorkersApi, run_: (f: Factory, vaultPath: string, storeDir: string) => Promise<void>): Promise<void> {
  const dir = mkdtempSync(join(tmpdir(), "k24-reference-live-"));
  const store = join(dir, "s");
  const vaultPath = join(dir, "vault");
  const f = await openFactory({ store, lane: fakeLane(), workers });
  try {
    await f.ready;
    await ensureVault(vaultPath);
    await run_(f, vaultPath, store);
  } finally {
    await f.close().catch(() => {});
    rmSync(dir, { recursive: true, force: true });
  }
}

async function settleAGate(f: Factory, gateId: string, gateKey: string): Promise<void> {
  const brief = { title: "a brief" };
  const opened = await f.gates.open(`o:${gateId}`, { gateId, gateKey, flow: "v2", brief, openedBy: "factory" });
  assert.equal(opened.status, "opened");
  const shown = await f.brief(gateId);
  const outcome = await f.gates.submit(gateId, `m:${gateId}`, { kind: "approve", decidedBy: "human@test", briefRef: briefRef(brief), stateVersion: shown!.stateVersion } as never);
  assert.equal(outcome.status, "committed");
}

test("the reference consumer writes and commits a reference page at the Merge gate's own settling, with no kiln.unit task (T032)", () =>
  withGitFixture((fx) => withLiveFactoryAndVault(async (f, vaultPath, store) => {
    const gateId = "gate:feat1:9-pr:1";
    await settleAGate(f, gateId, "9-pr");
    const consumer = makeReferenceConsumer(store, vaultPath, fx.root);
    const settled = { type: "gate.settled", subject: gateId, data: {} } as never;
    await consumer.deliver!([settled], new AbortController().signal);
    const page = await readVaultFile(vaultPath, "pages/feat1-reference.md");
    assert.ok(page, "the reference page was never written");
    assert.match(page!, /# feat1 — reference/);
    assert.match(page!, /function `lane`/);
    assert.equal(f.reports.length, 0, "no kiln.unit task was ever scheduled for a reference page");
  })));

test("a feature whose code exports nothing that can be named gets no reference page, no line in the index and no commit", () =>
  withGitFixture((fx) => withLiveFactoryAndVault(async (f, vaultPath, store) => {
    await run("git", ["rm", "-q", fx.path], { cwd: fx.root }); await run("git", ["-c", "user.name=Anna", "-c", "user.email=anna@example.invalid", "commit", "-qm", "gone"], { cwd: fx.root });
    const gateId = "gate:feat1:9-pr:1", log = async (): Promise<string> => (await run("git", ["log", "--oneline", "--all"], { cwd: vaultPath }).catch(() => ({ stdout: "" }))).stdout, before = await log(); await settleAGate(f, gateId, "9-pr");
    await makeReferenceConsumer(store, vaultPath, fx.root).deliver!([{ type: "gate.settled", subject: gateId, data: {} } as never], new AbortController().signal);
    assert.ok(!(await readVaultFile(vaultPath, "pages/feat1-reference.md"))); assert.doesNotMatch((await readVaultFile(vaultPath, "index.md")) ?? "", /feat1-reference/); assert.equal(await log(), before);
  })));

test("redelivering the same Merge gate's own gate.settled regenerates nothing a second time (effect-mode idempotency)", () =>
  withGitFixture((fx) => withLiveFactoryAndVault(async (f, vaultPath, store) => {
    const gateId = "gate:feat1:9-pr:1";
    await settleAGate(f, gateId, "9-pr");
    const consumer = makeReferenceConsumer(store, vaultPath, fx.root);
    const settled = { type: "gate.settled", subject: gateId, data: {} } as never;
    await consumer.deliver!([settled], new AbortController().signal);
    const firstLog = (await run("git", ["log", "--oneline"], { cwd: vaultPath })).stdout;
    await consumer.deliver!([settled], new AbortController().signal);
    const secondLog = (await run("git", ["log", "--oneline"], { cwd: vaultPath })).stdout;
    assert.equal(firstLog, secondLog, "a redelivery must never produce a second commit");
  })));

test("a LATER Merge settling for the SAME feature regenerates the SAME page in place, never a second one (T033)", () =>
  withGitFixture((fx) => withLiveFactoryAndVault(async (f, vaultPath, store) => {
    const gate1Id = "gate:feat1:9-pr:1";
    await settleAGate(f, gate1Id, "9-pr");
    const consumer = makeReferenceConsumer(store, vaultPath, fx.root);
    await consumer.deliver!([{ type: "gate.settled", subject: gate1Id, data: {} } as never], new AbortController().signal);
    const first = await readVaultFile(vaultPath, "pages/feat1-reference.md");

    const gate2Id = "gate:feat1:9-pr:2";
    await settleAGate(f, gate2Id, "9-pr");
    await consumer.deliver!([{ type: "gate.settled", subject: gate2Id, data: {} } as never], new AbortController().signal);
    const second = await readVaultFile(vaultPath, "pages/feat1-reference.md");

    assert.ok(first && second);
    assert.notEqual(first, second, "the page's own `updated` front-matter is bumped on regeneration");
    const { stdout: pageFiles } = await run("git", ["log", "--all", "--name-only", "--format="], { cwd: vaultPath });
    assert.ok(!pageFiles.includes("feat1-reference-2.md"), "regeneration never creates a second reference page");
  })));

test("T034: walking Architecture -> Code review -> Verification -> Merge produces an overview, explainer, how-to, and a reference page with no kiln.unit task", () =>
  withGitFixture((fx) => {
    const pagesWrittenByGate: Record<string, { pagesWritten: string[]; pageTypes: Record<string, string> }> = {
      "2-architecture": { pagesWritten: ["pages/feat1-overview.md"], pageTypes: { "pages/feat1-overview.md": "overview" } },
      "6-review": { pagesWritten: ["pages/feat1-overview.md", "pages/feat1-explainer-lane.md"], pageTypes: { "pages/feat1-overview.md": "overview", "pages/feat1-explainer-lane.md": "explainer" } },
      "7-verification": { pagesWritten: ["pages/feat1-howto.md"], pageTypes: { "pages/feat1-howto.md": "howto" } },
    };
    let lastGateKey = "";
    return withLiveFactoryWorkersAndVault(fakeWorkers(() => {
      const spec = pagesWrittenByGate[lastGateKey] ?? { pagesWritten: [], pageTypes: {} };
      return { kind: "done", result: { label: "wiki-ingest", results: [JSON.stringify({ operation: "ingest", ...spec, summary: `digest for ${lastGateKey}` })] } };
    }), async (f, vaultPath, store) => {
      const digestConsumer = makeDigestConsumer(f, store, vaultPath, () => "a-model", fx.root);
      const referenceConsumer = makeReferenceConsumer(store, vaultPath, fx.root);
      for (const gateKey of ["2-architecture", "6-review", "7-verification", "9-pr"]) {
        lastGateKey = gateKey;
        const gateId = `gate:feat1:${gateKey}:1`;
        await settleAGate(f, gateId, gateKey);
        const settled = { type: "gate.settled", subject: gateId, data: {} } as never;
        // the fake worker never calls write-file itself — pre-writing each claimed page is this test's stand-in
        // for what a real keeper's own write-file tool call would already have put on disk.
        for (const page of pagesWrittenByGate[gateKey]?.pagesWritten ?? []) await writeVaultFile(vaultPath, page, `# ${page} (as of ${gateKey})\n`);
        await digestConsumer.deliver!([settled], new AbortController().signal);
        await referenceConsumer.deliver!([settled], new AbortController().signal);
      }
      assert.ok(await readVaultFile(vaultPath, "pages/feat1-overview.md"), "overview page was never written");
      assert.ok(await readVaultFile(vaultPath, "pages/feat1-explainer-lane.md"), "explainer page was never written");
      assert.ok(await readVaultFile(vaultPath, "pages/feat1-howto.md"), "how-to page was never written");
      assert.ok(await readVaultFile(vaultPath, "pages/feat1-reference.md"), "reference page was never written");

      const all = await withReader(store, (reader) => collect(readRecord(fromReader(reader))));
      const referenceUnitEvents = all.filter((e) => e.type.startsWith("unit.") && e.subject === "gate:feat1:9-pr:1");
      assert.equal(referenceUnitEvents.length, 0, "no kiln.unit task is ever tied to the reference page's own commit");
    });
  }));
