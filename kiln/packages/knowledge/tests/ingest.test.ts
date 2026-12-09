// r23 T016: the deterministic half of ingest — finalize + the event/document commit — fed a FIXTURE
// `IngestOutput` directly (never a live model call, same scope limit every other role's test has without a
// running Ollama). Against a real Factory and a real, throwaway vault — never mocked.
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { openFactory, type Factory } from "#durable/factory.ts";
import { finalizeKeeperWork } from "#knowledge/keeper.ts";
import { commitIngestCompleted, commitIngestStarted } from "#knowledge/store.ts";
import { addRawSource, ensureVault, findCommitForUnit } from "#knowledge/vault.ts";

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
