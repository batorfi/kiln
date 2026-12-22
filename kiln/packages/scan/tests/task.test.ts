// `kiln.scan`'s own checkpointed resumability (r30 T029, spec.md SC-002): a real `kiln scan start`, run as a
// real subprocess against a real fixture repo deep enough in history that its structural passes take enough
// wall time to interrupt mid-run, SIGKILLed partway through, and resumed — it must finish with every pass run
// exactly once, never re-running a pass already committed, and never duplicating the `kiln.scan` task itself.
// Timing found by direct experiment against this exact fixture shape (80 commits): a full run takes ~700ms: a
// 500ms kill lands reliably somewhere between "repository" and "reconciliation", well past both process
// startup and the task's own creation — never so early that `kiln scan status` still reports `started: false`.
import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync, spawn } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { fileURLToPath } from "node:url";
import { join } from "node:path";
import { withReader } from "#durable/record/tools.ts";

const MAIN = fileURLToPath(new URL("../../cli/src/main.ts", import.meta.url));

function withFixture(run: (repoPath: string, storeDir: string, vaultPath: string, configDir: string) => Promise<void>): Promise<void> {
  const root = mkdtempSync(join(tmpdir(), "r30-scan-task-"));
  const repoPath = join(root, "repo");
  mkdirSync(repoPath, { recursive: true });
  execFileSync("git", ["init", "-q"], { cwd: repoPath });
  execFileSync("git", ["config", "user.email", "t@example.com"], { cwd: repoPath });
  execFileSync("git", ["config", "user.name", "T"], { cwd: repoPath });
  mkdirSync(join(repoPath, "src"), { recursive: true });
  for (let i = 1; i <= 80; i++) {
    writeFileSync(join(repoPath, "src", "index.ts"), `export const v${i} = ${i};\n`, { flag: "a" });
    execFileSync("git", ["add", "-A"], { cwd: repoPath });
    execFileSync("git", ["commit", "-q", "-m", `commit ${i}`], { cwd: repoPath });
  }
  return run(repoPath, join(root, "store"), join(root, "vault"), join(root, "config")).finally(() => rmSync(root, { recursive: true, force: true }));
}

function startScan(repoPath: string, storeDir: string, vaultPath: string, configDir: string) {
  return spawn(process.execPath, [MAIN, "scan", "start", "--store", storeDir, "--repo-path", repoPath, "--vault-path", vaultPath, "--config-dir", configDir, "--factory-id", "task-test", "--model", "fake:1"], {
    env: { ...process.env, NODE_TEST_CONTEXT: undefined },
    stdio: ["ignore", "pipe", "pipe"],
  });
}

async function statusOf(storeDir: string): Promise<{ started: boolean; status?: string }> {
  const out = execFileSync(process.execPath, [MAIN, "scan", "status", "--store", storeDir, "--json"]).toString();
  return JSON.parse(out.trim());
}

test("kiln scan start, killed mid-run, resumes and finishes with every pass run exactly once, never duplicating the task (SC-002)", () => withFixture(async (repoPath, storeDir, vaultPath, configDir) => {
  mkdirSync(storeDir, { recursive: true });
  const proc = startScan(repoPath, storeDir, vaultPath, configDir);
  await new Promise((r) => setTimeout(r, 500));
  proc.kill("SIGKILL");
  await new Promise<void>((resolve) => proc.once("exit", () => resolve()));

  const mid = await statusOf(storeDir);
  assert.equal(mid.started, true, "the task was created before the kill landed");
  assert.notEqual(mid.status, "terminal", "the kill landed before the scan finished on its own");

  const resumed = execFileSync(process.execPath, [MAIN, "scan", "start", "--store", storeDir, "--repo-path", repoPath, "--vault-path", vaultPath, "--config-dir", configDir, "--factory-id", "task-test", "--model", "fake:1", "--json"]).toString();
  const result = JSON.parse(resumed.trim());
  assert.deepEqual(result.passesRun, ["inventory", "structure", "repository", "build-ci", "understanding", "reconciliation", "synthesis"]);
  assert.equal(result.pagesWritten.length, 14);

  const tasks = await withReader(storeDir, (r) => r.tasks({ kind: "kiln.scan" }));
  assert.equal(tasks.length, 1, "the resumed run continued the SAME task, never created a second one");
  assert.equal(tasks[0]!.status, "terminal");
}));
