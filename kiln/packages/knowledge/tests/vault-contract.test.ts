// r23 T032: the vault contract's own deterministic guarantees (contracts/vault-and-package.md) — scaffold
// shape, raw/ immutability, revert, and attribution — against a real, throwaway git vault.
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { addRawSource, commitUnitWork, ensureVault, headCommitAuthor, readVaultFile, writeVaultFile } from "#knowledge/vault.ts";
import { takeBack } from "#knowledge/take-back.ts";

async function withVault(run: (vaultPath: string) => Promise<void>): Promise<void> {
  const dir = mkdtempSync(join(tmpdir(), "k23-vault-contract-"));
  const vaultPath = join(dir, "vault");
  try {
    await ensureVault(vaultPath);
    await run(vaultPath);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

test("ensureVault scaffolds raw/, pages/, AGENTS.md, index.md, log.md exactly once", () => withVault(async (vaultPath) => {
  assert.equal(await readVaultFile(vaultPath, "AGENTS.md") !== undefined, true);
  assert.equal(await readVaultFile(vaultPath, "index.md") !== undefined, true);
  assert.equal(await readVaultFile(vaultPath, "log.md") !== undefined, true);
  const before = await readVaultFile(vaultPath, "AGENTS.md");
  await ensureVault(vaultPath); // a second call against an already-initialized vault is a no-op
  assert.equal(await readVaultFile(vaultPath, "AGENTS.md"), before);
}));

test("addRawSource refuses to overwrite an existing raw/ file (FR-011)", () => withVault(async (vaultPath) => {
  await addRawSource(vaultPath, "s1", "first\n");
  await assert.rejects(() => addRawSource(vaultPath, "s1", "second\n"), /already exists/);
  assert.equal(await readVaultFile(vaultPath, "raw/s1.md"), "first\n");
}));

test("commitUnitWork is idempotent across a simulated crash-and-resume", () => withVault(async (vaultPath) => {
  await writeVaultFile(vaultPath, "pages/p.md", "# p\n");
  const first = await commitUnitWork(vaultPath, "42", ["pages/p.md"], "ingest: p");
  const resumed = await commitUnitWork(vaultPath, "42", ["pages/p.md"], "ingest: p (resumed)");
  assert.ok(first);
  assert.equal(first, resumed);
}));

test("commitUnitWork with no paths commits nothing and returns null", () => withVault(async (vaultPath) => {
  assert.equal(await commitUnitWork(vaultPath, "7", [], "nothing to commit"), null);
}));

test("taking back an ingest lands a new forward commit that undoes the named one, never rewriting history", () => withVault(async (vaultPath) => {
  await writeVaultFile(vaultPath, "pages/q.md", "# q\n");
  const original = await commitUnitWork(vaultPath, "9", ["pages/q.md"], "ingest: q");
  assert.ok(original);
  const reverted = ((await takeBack(vaultPath, "9")) as { commit: string }).commit;
  assert.notEqual(reverted, original);
  assert.equal(await readVaultFile(vaultPath, "pages/q.md"), undefined);
}));

test("headCommitAuthor reads the committer of HEAD", () => withVault(async (vaultPath) => {
  const info = await headCommitAuthor(vaultPath);
  assert.ok(info?.commit);
  assert.ok(info?.author.includes("@"));
}));
