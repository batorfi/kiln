// `packages/knowledge/src/vault.ts` (r23 T015): against a REAL, throwaway `git init`'d temp directory — never
// mocked (this project's own standing practice).
import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { addRawSource, commitUnitWork, ensureVault, findCommitForUnit, listVaultFiles, writeVaultFile } from "#knowledge/vault.ts";

function withVault(run: (vaultPath: string) => Promise<void>): Promise<void> {
  const dir = mkdtempSync(join(tmpdir(), "k23-vault-"));
  return run(dir).finally(() => rmSync(dir, { recursive: true, force: true }));
}

test("ensureVault scaffolds a fresh, committed vault; a second call is a no-op", () => withVault(async (vaultPath) => {
  await ensureVault(vaultPath);
  const { raw, pages } = await listVaultFiles(vaultPath);
  assert.deepEqual(raw, []);
  assert.deepEqual(pages, []);
  await ensureVault(vaultPath); // no throw, no second commit
}));

test("r43 T053: a kill between `git init` and the first commit is made up for, and callers at the same moment share one run", () => withVault(async (vaultPath) => {
  execFileSync("git", ["init", "-q"], { cwd: vaultPath });
  writeFileSync(join(vaultPath, "index.md"), "# Index\n\nkept\n");
  await Promise.all([ensureVault(vaultPath), ensureVault(vaultPath), ensureVault(vaultPath)]);
  const say = (...a: string[]): string => execFileSync("git", a, { cwd: vaultPath, encoding: "utf8" }).trim();
  assert.deepEqual([say("rev-list", "--count", "HEAD"), say("status", "--porcelain"), readFileSync(join(vaultPath, "index.md"), "utf8")], ["1", "", "# Index\n\nkept\n"]);
}));

test("commitUnitWork lands exactly one commit for the named paths, keyed by unit id", () => withVault(async (vaultPath) => {
  await ensureVault(vaultPath);
  await addRawSource(vaultPath, "s1", "# a source\n");
  await writeVaultFile(vaultPath, "pages/s1-summary.md", "# s1 summary\n\ncites [[raw/s1]].\n");
  const commit = await commitUnitWork(vaultPath, "42", ["raw/s1.md", "pages/s1-summary.md"], "ingest: s1");
  assert.ok(commit && commit.length > 0);
  assert.equal(await findCommitForUnit(vaultPath, "42"), commit);
}));

test("commitUnitWork is idempotent: a second call for the same unit id does not create a second commit", () => withVault(async (vaultPath) => {
  await ensureVault(vaultPath);
  await addRawSource(vaultPath, "s1", "# a source\n");
  const first = await commitUnitWork(vaultPath, "7", ["raw/s1.md"], "ingest: s1");
  const second = await commitUnitWork(vaultPath, "7", ["raw/s1.md"], "ingest: s1 (retry after a simulated crash)");
  assert.equal(first, second);
}));

test("addRawSource refuses to overwrite an existing raw/ file", () => withVault(async (vaultPath) => {
  await ensureVault(vaultPath);
  await addRawSource(vaultPath, "s1", "# original\n");
  await assert.rejects(() => addRawSource(vaultPath, "s1", "# rewritten\n"), /already exists/);
}));

test("commitUnitWork with no paths commits nothing and returns null", () => withVault(async (vaultPath) => {
  await ensureVault(vaultPath);
  assert.equal(await commitUnitWork(vaultPath, "1", [], "nothing to commit"), null);
}));

test("addRawSource accepts a slug with a subdirectory (r24 research.md R7)", () => withVault(async (vaultPath) => {
  await ensureVault(vaultPath);
  const path = await addRawSource(vaultPath, "record/9-pr", "# a gate's own digest\n");
  assert.match(path, /raw[/\\]record[/\\]9-pr\.md$/);
  const { raw } = await listVaultFiles(vaultPath);
  assert.ok(raw.includes("record/9-pr.md"));
}));
