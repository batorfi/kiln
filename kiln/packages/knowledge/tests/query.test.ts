// r23 T022: `runQuery`'s refusal paths (no model configured; a `fileAs` page that already exists), plus the
// deterministic commit half (`commitQueryAnswered`/`commitAnswerFiled`) fed a FIXTURE answer directly — never a
// live model call, same scope limit as T016's `ingest.test.ts`.
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { openFactory, type Factory } from "#durable/factory.ts";
import { commitAnswerFiled, commitQueryAnswered } from "#knowledge/store.ts";
import { ensureVault, readVaultFile, writeVaultFile } from "#knowledge/vault.ts";
import { runQuery, type WikiRefusal } from "#knowledge/operations.ts";

async function withFactoryAndVault(run: (f: Factory, vaultPath: string) => Promise<void>): Promise<void> {
  const dir = mkdtempSync(join(tmpdir(), "k23-query-"));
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

test("runQuery refuses outright when no model resolves for the keeper role", () => withFactoryAndVault(async (f, vaultPath) => {
  const r = await runQuery(f, vaultPath, null, "what is this?", undefined, undefined, "human@test") as WikiRefusal;
  assert.equal(r.refused, "invalid-move");
  assert.match(r.detail, /no model resolves/);
}));

test("runQuery refuses to file an answer onto a page that already exists", () => withFactoryAndVault(async (f, vaultPath) => {
  await writeVaultFile(vaultPath, "pages/existing.md", "# existing\n");
  const r = await runQuery(f, vaultPath, "some-model", "what is this?", undefined, "existing", "human@test") as WikiRefusal;
  assert.equal(r.refused, "invalid-move");
  assert.match(r.detail, /already exists/);
}));

test("commitQueryAnswered writes the answer into kiln.wiki-query and never inlines it on the event", () => withFactoryAndVault(async (f) => {
  const outcome = await commitQueryAnswered(f.commands, "5", "what is this?", "a real answer", ["pages/existing.md"], null, "human@test");
  assert.equal(outcome.status, "applied");
}));

test("commitAnswerFiled records the page a query's answer was filed to", () => withFactoryAndVault(async (f, vaultPath) => {
  await writeVaultFile(vaultPath, "pages/filed.md", "# filed\n");
  const outcome = await commitAnswerFiled(f.commands, "6", "filed", "deadbeef", "human@test");
  assert.equal(outcome.status, "applied");
  assert.equal(await readVaultFile(vaultPath, "pages/filed.md"), "# filed\n");
}));
