// `kiln scan profile|correct` (r30, contracts/codebase-scan.md, spec.md US1): run as a real subprocess
// (`kiln()`/`json()` from `./support/kiln.ts`, the same helper every other command's own tests already use),
// against a real, throwaway `git init`'d repository and a real, throwaway durable store.
import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync, spawn } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { fileURLToPath } from "node:url";
import { join } from "node:path";
import { readVaultFile } from "#knowledge/vault.ts";
import { CODEBASE_UNDERSTANDING_ROLE_TEMPLATE } from "#server/setup/knowledge.ts";
import { kiln, json } from "./support/kiln.ts";

const UNDERSTANDING_SUBPROCESS = fileURLToPath(new URL("../../scan/tests/support/understanding-subprocess.ts", import.meta.url));

function withFixture(run: (repoPath: string, storeDir: string, vaultPath: string) => Promise<void>): Promise<void> {
  const root = mkdtempSync(join(tmpdir(), "r30-scan-cli-"));
  const repoPath = join(root, "repo");
  const storeDir = join(root, "store");
  const vaultPath = join(root, "vault");
  mkdirSync(repoPath, { recursive: true });
  execFileSync("git", ["init", "-q"], { cwd: repoPath });
  execFileSync("git", ["config", "user.email", "t@example.com"], { cwd: repoPath });
  execFileSync("git", ["config", "user.name", "T"], { cwd: repoPath });
  mkdirSync(join(repoPath, "src"), { recursive: true });
  writeFileSync(join(repoPath, "src", "index.ts"), "export const x = 1;\n");
  execFileSync("git", ["add", "-A"], { cwd: repoPath });
  execFileSync("git", ["commit", "-q", "-m", "init"], { cwd: repoPath });
  return run(repoPath, storeDir, vaultPath).finally(() => rmSync(root, { recursive: true, force: true }));
}

test("kiln scan profile writes the first page of the knowledge base and commits codebase.profiled (FR-001, FR-004)", () => withFixture(async (repoPath, storeDir, vaultPath) => {
  const r = await kiln(["scan", "profile", "--store", storeDir, "--repo-path", repoPath, "--vault-path", vaultPath, "--json"]);
  assert.equal(r.code, 0, r.stderr);
  const profile = json(r);
  assert.ok(profile.shape.modules.includes("src"));
}));

test("kiln scan correct persists through a later kiln scan profile re-read, never silently overwritten (FR-003, SC-005)", () => withFixture(async (repoPath, storeDir, vaultPath) => {
  const first = await kiln(["scan", "profile", "--store", storeDir, "--repo-path", repoPath, "--vault-path", vaultPath]);
  assert.equal(first.code, 0, first.stderr);
  const corrected = await kiln(["scan", "correct", "shape.sizeLines", "999", "--store", storeDir, "--by", "zsolt"]);
  assert.equal(corrected.code, 0, corrected.stderr);
  const second = await kiln(["scan", "profile", "--store", storeDir, "--repo-path", repoPath, "--vault-path", vaultPath, "--json"]);
  assert.equal(second.code, 0, second.stderr);
  const profile = json(second);
  assert.equal(profile.corrections.length, 1);
  assert.equal(profile.corrections[0].field, "shape.sizeLines");
  assert.equal(profile.corrections[0].correctedValue, "999");
  assert.ok(profile.corrections[0].by.includes("zsolt"));
}));

test("kiln scan profile never changes the scanned repository itself (FR-001)", () => withFixture(async (repoPath, storeDir, vaultPath) => {
  const r = await kiln(["scan", "profile", "--store", storeDir, "--repo-path", repoPath, "--vault-path", vaultPath]);
  assert.equal(r.code, 0, r.stderr);
  const status = execFileSync("git", ["status", "--porcelain"], { cwd: repoPath }).toString();
  assert.equal(status.trim(), "");
}));

test("kiln scan start --estimate-only shows scope and passes but never starts the scan (FR-010)", () => withFixture(async (repoPath, storeDir, vaultPath) => {
  const r = await kiln(["scan", "start", "--estimate-only", "--store", storeDir, "--repo-path", repoPath, "--vault-path", vaultPath, "--config-dir", storeDir, "--factory-id", "t", "--model", "fake:1", "--json"]);
  assert.equal(r.code, 0, r.stderr);
  const estimate = json(r);
  assert.deepEqual(estimate.passes, ["inventory", "structure", "repository", "build-ci", "understanding", "reconciliation", "synthesis"]);
  const status = await kiln(["scan", "status", "--store", storeDir, "--json"]);
  assert.equal(json(status).started, false, "--estimate-only never creates the scan task");
}));

test("kiln scan start runs the full scan end to end and kiln scan status/report read back its own real result (US2)", () => withFixture(async (repoPath, storeDir, vaultPath) => {
  const start = await kiln(["scan", "start", "--store", storeDir, "--repo-path", repoPath, "--vault-path", vaultPath, "--config-dir", storeDir, "--factory-id", "t", "--model", "fake:1", "--json"]);
  assert.equal(start.code, 0, start.stderr);
  const result = json(start);
  assert.deepEqual(result.passesRun, ["inventory", "structure", "repository", "build-ci", "understanding", "reconciliation", "synthesis"]);
  assert.ok(result.pagesWritten.length > 0);

  const status = await kiln(["scan", "status", "--store", storeDir, "--json"]);
  assert.equal(status.code, 0, status.stderr);
  assert.equal(json(status).status, "terminal");

  const report = await kiln(["scan", "report", "--store", storeDir, "--json"]);
  assert.equal(report.code, 0, report.stderr);
  const reported = json(report);
  assert.equal(reported.commit, result.commit);
  assert.deepEqual(reported.pagesWritten, result.pagesWritten);
}));

test("T041 (FR-003, Edge Cases): a person's profile correction that later disagrees with a full-scan finding is recorded as a contradiction, never a silent overwrite", () => withFixture(async (repoPath, storeDir, vaultPath) => {
  const profile = await kiln(["scan", "profile", "--store", storeDir, "--repo-path", repoPath, "--vault-path", vaultPath, "--json"]);
  assert.equal(profile.code, 0, profile.stderr);

  // A person corrects the profile's own module list to include "legacy-widgets" — real at profile time,
  // in the person's own judgment. FR-003: this correction stays in force no matter what a LATER full scan
  // measures (it is never reverted here, nor anywhere else in this row's own code).
  const correct = await kiln(["scan", "correct", "shape.modules", "legacy-widgets", "--store", storeDir, "--by", "alice", "--json"]);
  assert.equal(correct.code, 0, correct.stderr);

  // The full scan, reading the real repository, finds only "src" — disagreeing with the person's own
  // correction. The disagreement must be a recorded, visible contradiction, never silently dropped, and
  // never silently overwriting what the person said.
  const start = await kiln(["scan", "start", "--store", storeDir, "--repo-path", repoPath, "--vault-path", vaultPath, "--config-dir", storeDir, "--factory-id", "t", "--model", "fake:1", "--json"]);
  assert.equal(start.code, 0, start.stderr);

  const openQuestions = await readVaultFile(vaultPath, "pages/codebase/Open questions.md");
  assert.ok(openQuestions?.includes('shape.modules corrected to "legacy-widgets"'), "the person's own correction is named in the contradiction, not silently dropped");
  assert.ok(openQuestions?.includes('pass 2 found no module named "legacy-widgets"'), "the full scan's own disagreeing finding is shown alongside it, both sides visible");

  // The correction itself is never overwritten: a fresh `kiln scan profile` still replays it on top of
  // the newly-read profile (FR-003's own "corrections.win", proven at the profile layer by profile.test.ts's
  // own "recordCorrection is append-only" unit test; proven here end to end, after a real full scan ran).
  const reprofiled = await kiln(["scan", "profile", "--store", storeDir, "--repo-path", repoPath, "--vault-path", vaultPath, "--json"]);
  assert.equal(reprofiled.code, 0, reprofiled.stderr);
  const reprofile = json(reprofiled);
  assert.ok(reprofile.corrections.some((c: { field: string; correctedValue: string }) => c.field === "shape.modules" && c.correctedValue === "legacy-widgets"), "the correction still stands after the full scan ran");
}));

test("kiln scan status --json reports waitingOnLane and moduleIndex correctly while the understanding pass is mid-run (US3/T036)", () => withFixture(async (repoPath, storeDir, vaultPath) => {
  mkdirSync(join(repoPath, "other"), { recursive: true });
  writeFileSync(join(repoPath, "other", "index.ts"), "export const other = 1;\n");
  execFileSync("git", ["add", "-A"], { cwd: repoPath });
  execFileSync("git", ["commit", "-q", "-m", "second module"], { cwd: repoPath });
  mkdirSync(storeDir, { recursive: true });
  // The real `kiln scan start`/`status` CLI reads and writes the SAME durable store format regardless of which
  // process created a task — this support script drives the scan with a FAKE lane/workers (never a real
  // model, scan/tests/understanding.test.ts's own precedent) so module "other" can be held mid-run on demand,
  // long enough for a real `kiln scan status` call to observe it waiting.
  const proc = spawn(process.execPath, [UNDERSTANDING_SUBPROCESS, repoPath, vaultPath, storeDir], { env: { ...process.env, HANG_ON_B: "1" }, stdio: ["ignore", "ignore", "pipe"] });
  try {
    let sawOther = false;
    proc.stderr.on("data", (d: Buffer) => { if (d.toString().includes("RUNTURN:b")) sawOther = true; });
    for (let i = 0; i < 2000 && !sawOther; i++) await new Promise((r) => setTimeout(r, 5));
    assert.ok(sawOther, "module other's own unit should have started");
    await new Promise((r) => setTimeout(r, 50)); // let the checkpoint transition into understanding-collect actually commit
    const status = await kiln(["scan", "status", "--store", storeDir, "--json"]);
    assert.equal(status.code, 0, status.stderr);
    const parsed = json(status);
    assert.equal(parsed.started, true);
    assert.equal(parsed.phase, "understanding-collect");
    assert.equal(parsed.waitingOnLane, true, "a scan parked on a module's own unit reports waitingOnLane");
    // module order (`walkFiles`' own directory-read order) is not itself a contract this test should pin down —
    // only that `moduleIndex` names one of the two real modules this fixture has.
    assert.ok(parsed.moduleIndex === 0 || parsed.moduleIndex === 1, `moduleIndex should be 0 or 1, got ${parsed.moduleIndex}`);
  } finally {
    proc.kill("SIGKILL");
    await new Promise((r) => proc.once("exit", r));
  }
}));

test("the default role for module pages is this repository's own (r43 T006)", () => {
  assert.equal(CODEBASE_UNDERSTANDING_ROLE_TEMPLATE, readFileSync(new URL("../../../../kiln.config/agents/codebase-understanding.md", import.meta.url), "utf8"));
});

test("a repository with no commits is said to have none, by both commands (r43 T002)", async () => {
  const root = mkdtempSync(join(tmpdir(), "r43-scan-empty-"));
  try {
    execFileSync("git", ["init", "-q", "repo"], { cwd: root });
    const at = ["--store", join(root, "store"), "--repo-path", join(root, "repo"), "--vault-path", join(root, "vault")];
    for (const args of [["scan", "profile", ...at], ["scan", "start", ...at, "--config-dir", join(root, "config"), "--factory-id", "x", "--model", "fake:1"]]) {
      const r = await kiln(args);
      assert.equal(r.code, 1);
      assert.match(r.stderr, /no commits yet, so there is nothing to read/);
    }
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});
