// `packages/scan/src/profile.ts` (r30, spec.md US1, FR-001-004): against a REAL, throwaway `git init`'d temp
// directory — never mocked, this project's own standing practice (`knowledge/tests/vault.test.ts`'s own header).
import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { buildProfile, recordCorrection } from "#scan/profile.ts";

function withRepo(run: (repoPath: string) => Promise<void>): Promise<void> {
  const dir = mkdtempSync(join(tmpdir(), "r30-profile-"));
  execFileSync("git", ["init", "-q"], { cwd: dir });
  execFileSync("git", ["config", "user.email", "t@example.com"], { cwd: dir });
  execFileSync("git", ["config", "user.name", "T"], { cwd: dir });
  mkdirSync(join(dir, "src"), { recursive: true });
  writeFileSync(join(dir, "src", "index.ts"), "export const x = 1;\nexport const y = 2;\n");
  writeFileSync(join(dir, ".gitignore"), "node_modules/\n");
  writeFileSync(join(dir, "package.json"), JSON.stringify({ name: "fixture", scripts: { build: "tsc", test: "node --test" } }));
  writeFileSync(join(dir, "CONTRIBUTING.md"), "# Contributing\n");
  mkdirSync(join(dir, "node_modules", "left-pad"), { recursive: true });
  writeFileSync(join(dir, "node_modules", "left-pad", "index.js"), "module.exports = 1;\n");
  execFileSync("git", ["add", "-A"], { cwd: dir });
  execFileSync("git", ["commit", "-q", "-m", "init"], { cwd: dir });
  return run(dir).finally(() => rmSync(dir, { recursive: true, force: true }));
}

test("buildProfile populates every named category and never writes to the repository (FR-001, SC-001)", () => withRepo(async (repoPath) => {
  const profile = await buildProfile(repoPath);
  assert.ok(profile.shape.languages.includes("TypeScript"));
  assert.ok(profile.shape.modules.includes("src"));
  assert.ok(profile.buildAndTest.buildCommands.some((c) => c.includes("tsc")));
  assert.ok(profile.buildAndTest.testCommands.some((c) => c.includes("node --test")));
  assert.ok(profile.existingGuidance.some((g) => g.path === "CONTRIBUTING.md" && g.kind === "contributing"));
  assert.deepEqual(profile.corrections, []);
  const status = execFileSync("git", ["status", "--porcelain"], { cwd: repoPath }).toString();
  assert.equal(status.trim(), ""); // read-only — nothing in the repository changed
}));

test("buildProfile excludes .gitignore'd paths from its own file walk (FR-020 groundwork)", () => withRepo(async (repoPath) => {
  const profile = await buildProfile(repoPath);
  assert.ok(!profile.shape.modules.includes("node_modules"));
}));

test("a secrets-like finding reports only its location, never the matched text (FR-002, SC-004)", () => withRepo(async (repoPath) => {
  writeFileSync(join(repoPath, "src", "config.ts"), `export const token = "${"a".repeat(40)}";\n`);
  execFileSync("git", ["add", "-A"], { cwd: repoPath });
  execFileSync("git", ["commit", "-q", "-m", "config"], { cwd: repoPath }); // r43: only what is committed is read
  const profile = await buildProfile(repoPath);
  const found = profile.risks.find((r) => r.kind === "secrets-like");
  assert.ok(found, "expected a secrets-like risk finding");
  assert.ok(found!.location.startsWith("src/config.ts:"));
  assert.ok(!found!.location.includes("a".repeat(40)));
}));

test("recordCorrection is append-only — an earlier correction's own history is never lost (FR-003, SC-005)", async () => {
  const empty = { shape: { languages: [], sizeLines: 0, modules: [], entryPoints: [], generatedOrVendored: [] }, buildAndTest: { buildCommands: [], testCommands: [], ciConfig: [] }, conventions: { codeOwners: [] }, existingGuidance: [], historyFirstRead: { activeAreas: [], staleAreas: [], maintainers: {} }, risks: [], corrections: [] };
  const once = recordCorrection(empty, "shape.sizeLines", "123", "zsolt");
  const twice = recordCorrection(once, "shape.sizeLines", "456", "zsolt");
  assert.equal(twice.corrections.length, 2);
  assert.equal(twice.corrections[0].correctedValue, "123");
  assert.equal(twice.corrections[1].correctedValue, "456");
});
