// r23 T016: the deterministic half of ingest — finalize + the event/document commit — fed a FIXTURE
// `IngestOutput` directly (never a live model call, same scope limit every other role's test has without a
// running Ollama). Against a real Factory and a real, throwaway vault — never mocked.
//
// r23 T040 (a real `kill -9` mid-ingest, manually verified against a live model): `lookupIngestState`'s own
// four branches, and `finalAnswer`'s real-model-shaped code-fence fix, driven through `runIngest` end to end
// with a FAKE `WorkersApi` (the SAME precedent `director/tests/planner.test.ts` already set) rather than
// Ollama — the one thing this precedent lets a test control that a live model never would: a conversation
// that fails outright, or one whose final answer is fenced, on command.
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { openFactory, type Factory } from "#durable/factory.ts";
import type { LaneApi, TurnInput, TurnResult, WorkersApi } from "#durable/types.ts";
import { finalizeKeeperWork } from "#knowledge/keeper.ts";
import { lookupIngestState, runIngest } from "#knowledge/operations.ts";
import { commitIngestCompleted, commitIngestStarted } from "#knowledge/store.ts";
import { routeLabels } from "#knowledge/labels.ts";
import { addRawSource, commitUnitWork, ensureVault, findCommitForUnit, inTurn, readVaultFile, writeVaultFile } from "#knowledge/vault.ts";

async function withFactoryAndVault(run: (f: Factory, vaultPath: string) => Promise<void>): Promise<void> {
  const dir = mkdtempSync(join(tmpdir(), "k23-ingest-"));
  const store = join(dir, "s");
  const vaultPath = join(dir, "vault");
  const f = await openFactory({ store });
  try {
    await f.ready;
    await ensureVault(vaultPath);
    await run(f, vaultPath);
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

async function withLiveFactoryAndVault(workers: WorkersApi, run: (f: Factory, vaultPath: string, storeDir: string) => Promise<void>): Promise<void> {
  const dir = mkdtempSync(join(tmpdir(), "k23-ingest-live-"));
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

test("finalize lands exactly one commit naming the ingested paths; completed event records it", () => withFactoryAndVault(async (f, vaultPath) => {
  await addRawSource(vaultPath, "s1", "# a source\n");
  await commitIngestStarted(f.commands, "1", "s1", "human@test");
  const commit = await finalizeKeeperWork(vaultPath, "1", ["raw/s1.md"], "ingest: s1");
  assert.ok(commit);
  const outcome = await commitIngestCompleted(f.commands, "1", ["raw/s1.md"], commit, "human@test");
  assert.equal(outcome.status, "applied");
}));

test("a second finalize for the same unit after a simulated crash does not create a second commit", () => withFactoryAndVault(async (_f, vaultPath) => {
  await addRawSource(vaultPath, "s1", "# a source\n");
  const first = await finalizeKeeperWork(vaultPath, "1", ["raw/s1.md"], "ingest: s1");
  const resumed = await finalizeKeeperWork(vaultPath, "1", ["raw/s1.md"], "ingest: s1 (resumed)");
  assert.equal(first, resumed);
  assert.equal(await findCommitForUnit(vaultPath, "1"), first);
}));

test("lookupIngestState is \"fresh\" when no unit has ever started for a source", () => withLiveFactoryAndVault(fakeWorkers(() => ({ kind: "done", result: { label: "x", results: ["{}"] } })), async (f, _vaultPath, store) => {
  assert.deepEqual(await lookupIngestState(f, store, "never-seen"), { kind: "fresh" });
}));

test("runIngest: a fresh source with a model that fences its final JSON in ```json still parses and finalizes", () =>
  withLiveFactoryAndVault(fakeWorkers(() => ({
    kind: "done",
    result: { label: "wiki-ingest", results: ["```json\n" + JSON.stringify({ operation: "ingest", pagesWritten: [], summary: "ok", contradictions: [] }) + "\n```"] },
  })), async (f, vaultPath, store) => {
    const before = await lookupIngestState(f, store, "s-fresh");
    assert.deepEqual(before, { kind: "fresh" });
    const r = await runIngest(f, vaultPath, store, "a-model", "s-fresh", "# a source\n", undefined, "human@test");
    assert.ok(!("refused" in r), JSON.stringify(r));
    assert.deepEqual((r as { pagesWritten: string[] }).pagesWritten, []);
    assert.ok((r as { commit: string | null }).commit);
    assert.deepEqual(await lookupIngestState(f, store, "s-fresh"), { kind: "done" });
  }));

test("runIngest: once a source is done, a second ingest for the SAME source refuses (FR-011), never re-scheduling", () =>
  withLiveFactoryAndVault(fakeWorkers(() => ({
    kind: "done",
    result: { label: "wiki-ingest", results: [JSON.stringify({ operation: "ingest", pagesWritten: [], summary: "ok", contradictions: [] })] },
  })), async (f, vaultPath, store) => {
    const first = await runIngest(f, vaultPath, store, "a-model", "s-done", "# a source\n", undefined, "human@test");
    assert.ok(!("refused" in first));
    const second = await runIngest(f, vaultPath, store, "a-model", "s-done", "# a source\n", undefined, "human@test");
    assert.ok("refused" in second);
    assert.match((second as { detail: string }).detail, /FR-011/);
  }));

test("runIngest: a unit that genuinely fails (e.g. an undeclared tool call) is a dead end — lookupIngestState says \"retry\", and the NEXT ingest schedules a fresh unit rather than replaying the dead one forever", () => {
  let calls = 0;
  return withLiveFactoryAndVault(fakeWorkers(() => {
    calls++;
    if (calls === 1) throw new Error('the model called "write_file", which is not in "keeper\'s declared tools');
    return { kind: "done", result: { label: "wiki-ingest", results: [JSON.stringify({ operation: "ingest", pagesWritten: [], summary: "ok", contradictions: [] })] } };
  }), async (f, vaultPath, store) => {
    await assert.rejects(runIngest(f, vaultPath, store, "a-model", "s-retry", "# a source\n", undefined, "human@test"));
    assert.deepEqual(await lookupIngestState(f, store, "s-retry"), { kind: "retry" });
    const second = await runIngest(f, vaultPath, store, "a-model", "s-retry", "# a source\n", undefined, "human@test");
    assert.ok(!("refused" in second), JSON.stringify(second));
    assert.equal(calls, 2);
  });
});

// r56 (specs/042, research R1). `x:cloud` is a model elsewhere by its name alone.
test("restricted material is not given to a keeper elsewhere: KILN refuses, or writes what a person confirmed itself, once", () => {
  let asked = 0;
  return withLiveFactoryAndVault(fakeWorkers(() => { asked++; return { kind: "done", result: { label: "keeper", results: [JSON.stringify({ operation: "ingest", pagesWritten: [], summary: "s" })] } }; }), async (f, vault, storeDir) => {
    const refused = await runIngest(f, vault, storeDir, "x:cloud", "memo", "---\nrestricted: true\n---\nPLANTED\n", undefined, "human@test");
    assert.match((refused as { detail: string }).detail, /marked restricted, and the keeper's model \(x:cloud\) does not run on this machine — nothing was sent/);
    assert.equal(await readVaultFile(vault, "raw/memo.md"), undefined);
    const stamp = { labels: { origins: ["human research" as const], maturity: "exploratory" as const }, restricted: true, fallbackPage: "pages/takeaways-p1.md" };
    const again = async () => { const r = await runIngest(f, vault, storeDir, "x:cloud", "takeaways-src", "PLANTED\n", undefined, "human@test", stamp); assert.ok("pagesWritten" in r); return r; };
    const first = await again(), second = await again();
    assert.deepEqual([first.pagesWritten, second.pagesWritten, second.commit, asked], [["pages/takeaways-p1.md"], ["pages/takeaways-p1.md"], first.commit, 0]);
    for (const p of ["pages/takeaways-p1.md", "raw/takeaways-src.md"]) assert.match((await readVaultFile(vault, p))!, /^---\nrestricted: true\n[\s\S]*PLANTED/, p);
    // r35: a promotion's source has a slash in its name, and was refused by the record
    const promoted = await runIngest(f, vault, storeDir, "x:cloud", "bench/p-0123456789", "PLANTED\n", undefined, "human@test", { ...stamp, fallbackPage: "pages/takeaways-p2.md" });
    assert.deepEqual([(promoted as { pagesWritten?: string[] }).pagesWritten, asked], [["pages/takeaways-p2.md"], 0]);
    const report = await runIngest(f, vault, storeDir, null, "bench/p-1123456789", "# A report\n\n41 ms\n", undefined, "human@test", { labels: stamp.labels, fallbackPage: "pages/spike-report-p3.md", asWritten: true });
    assert.deepEqual([(report as { pagesWritten?: string[] }).pagesWritten, asked], [["pages/spike-report-p3.md"], 0], "a report is written as it is, by no model");
    assert.match((await readVaultFile(vault, "index.md"))!, /- \[\[spike-report-p3\]\]: A report/);
    await runIngest(f, vault, storeDir, "here", "memo", "---\nrestricted: true\n---\nPLANTED\n", undefined, "human@test");
    assert.equal(asked, 1, "a keeper on this machine gets it");
  });
});

// r66 T007 (research.md R9): two keepers at one page.
const bothAt = (kind: "touching" | "apart"): Promise<void> => {
  let vault = ""; const lines = (...x: string[]): string => `# Limits\n\n${x.join("\n\n")}\n`, was = ["one", "two", "three", "four"];
  const turn = async (): Promise<TurnResult> => {
    // meanwhile another factory committed the same page, and this keeper writes it from what it had read before
    await inTurn(vault, async () => { await writeVaultFile(vault, "pages/limits.md", `---\norigins: [factory]\n---\n${lines(...(kind === "apart" ? ["one, by the other", "two", "three", "four"] : ["one", "two", "three", "four", "five, by the other"]))}`); await commitUnitWork(vault, "other", ["pages/limits.md"], "other"); });
    await writeVaultFile(vault, "pages/limits.md", lines(...(kind === "apart" ? ["one", "two", "three", "four, by me"] : [...was, "five, by me"])));
    return { kind: "done", result: { label: "x", results: [JSON.stringify({ operation: "ingest", pagesWritten: ["pages/limits.md"], summary: "s" })] } };
  };
  return withLiveFactoryAndVault(fakeWorkers(turn), async (f, vaultPath, store) => {
    vault = vaultPath;
    await writeVaultFile(vault, "pages/limits.md", lines(...was)); await commitUnitWork(vault, "first", ["pages/limits.md"], "first");
    const done = await runIngest(f, vault, store, "fake-model", "s1", "# a source\n", undefined, "human@test", { labels: routeLabels("ingest") });
    assert.ok(!("refused" in done) && done.commit);
    const now = (await readVaultFile(vault, "pages/limits.md"))!;
    for (const w of kind === "apart" ? ["one, by the other", "two", "three", "four, by me"] : ["five, by the other", "five, by me"]) assert.equal(now.split(`${w}\n`).length, 2, `${w}, once in:\n${now}`);
    assert.equal(now.match(/^---$/gm)?.length, 2, "one front matter"); assert.doesNotMatch(now, /<<<<|>>>>/);
  });
};
test("r66: two keepers changed one page at different places, and both changes are in it", () => bothAt("apart"));
test("r66: where both wrote at one place, both texts stay", () => bothAt("touching"));
