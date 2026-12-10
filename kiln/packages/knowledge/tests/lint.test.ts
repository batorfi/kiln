// r23 T026: `lintMechanical` against a real, throwaway vault — the deterministic half of the vault contract
// (FR-030-035), no model call.
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { ensureVault, writeVaultFile } from "#knowledge/vault.ts";
import { lintMechanical } from "#knowledge/lint.ts";

const run = promisify(execFile);

async function withVault(run: (vaultPath: string) => Promise<void>): Promise<void> {
  const dir = mkdtempSync(join(tmpdir(), "k23-lint-"));
  const vaultPath = join(dir, "vault");
  try {
    await ensureVault(vaultPath);
    await run(vaultPath);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

test("a freshly scaffolded vault has no mechanical findings", () => withVault(async (vaultPath) => {
  assert.deepEqual(await lintMechanical(vaultPath), []);
}));

test("a CRLF page is flagged", () => withVault(async (vaultPath) => {
  await writeVaultFile(vaultPath, "pages/a.md", "# a\r\nsomething\r\n");
  const findings = await lintMechanical(vaultPath);
  assert.ok(findings.some((f) => f.text.includes("CRLF") && f.page === "pages/a.md"));
}));

test("a BOM-prefixed page is flagged", () => withVault(async (vaultPath) => {
  await writeFile(join(vaultPath, "pages", "b.md"), Buffer.concat([Buffer.from([0xef, 0xbb, 0xbf]), Buffer.from("# b\n")]));
  const findings = await lintMechanical(vaultPath);
  assert.ok(findings.some((f) => f.text.includes("BOM") && f.page === "pages/b.md"));
}));

test("front-matter with a nested mapping is flagged", () => withVault(async (vaultPath) => {
  await writeVaultFile(vaultPath, "pages/c.md", "---\nname: c\nnested:\n  deep: value\n---\n# c\n");
  const findings = await lintMechanical(vaultPath);
  assert.ok(findings.some((f) => f.text.includes("front-matter") && f.page === "pages/c.md"));
}));

test("a name reused across raw/ and pages/ is flagged as non-unique", () => withVault(async (vaultPath) => {
  await writeVaultFile(vaultPath, "raw/dup.md", "# raw dup\n");
  await writeVaultFile(vaultPath, "pages/dup.md", "# page dup\n");
  const findings = await lintMechanical(vaultPath);
  assert.ok(findings.some((f) => f.text.includes('"dup.md"') && f.text.includes("globally unique")));
}));

test("a raw/ file committed a second time (rewritten after it first landed) is flagged (FR-011/T021)", () => withVault(async (vaultPath) => {
  await writeVaultFile(vaultPath, "raw/s1.md", "first\n");
  await run("git", ["add", "-A"], { cwd: vaultPath });
  await run("git", ["commit", "-q", "-m", "ingest: s1"], { cwd: vaultPath });
  await writeVaultFile(vaultPath, "raw/s1.md", "rewritten\n");
  await run("git", ["add", "-A"], { cwd: vaultPath });
  await run("git", ["commit", "-q", "-m", "curator: rewrite s1"], { cwd: vaultPath });
  const findings = await lintMechanical(vaultPath);
  assert.ok(findings.some((f) => f.page === "raw/s1.md" && f.text.includes("never rewritten")));
}));

test("a raw/ file committed exactly once is never flagged as rewritten", () => withVault(async (vaultPath) => {
  await writeVaultFile(vaultPath, "raw/s2.md", "only once\n");
  await run("git", ["add", "-A"], { cwd: vaultPath });
  await run("git", ["commit", "-q", "-m", "ingest: s2"], { cwd: vaultPath });
  const findings = await lintMechanical(vaultPath);
  assert.ok(!findings.some((f) => f.page === "raw/s2.md"));
}));
