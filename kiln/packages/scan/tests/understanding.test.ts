// Pass 5 — Understanding (r30 T035, spec.md US3, FR-030-032, FR-040-043): run in-process against a FAKE
// `WorkersApi`/`LaneApi` — the SAME precedent `knowledge/tests/ingest.test.ts` and `director/tests/planner.test.ts`
// already set — never a live model, exactly like every other role's test without a running Ollama. T029's own
// `task.test.ts` already proves whole-scan resumability via a real subprocess `kill -9`; this file proves
// pass 5's own two distinguishing behaviours a subprocess kill cannot show deterministically: yielding to
// already-waiting lane work (SC-008), and resuming mid-module without re-processing a finished one (SC-002).
import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync, spawn } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { fileURLToPath } from "node:url";
import { join } from "node:path";
import { openFactory, type Factory } from "#durable/factory.ts";
import { showRecord, withReader } from "#durable/record/tools.ts";
import type { LaneApi, TaskId, TurnInput, TurnResult, WorkersApi } from "#durable/types.ts";
import { ensureVault, readVaultFile } from "#knowledge/vault.ts";
import { scanKind, type ScanResult } from "#scan/task.ts";

const SUBPROCESS = fileURLToPath(new URL("./support/understanding-subprocess.ts", import.meta.url));

/** Unlike `knowledge/tests/ingest.test.ts`'s own `fakeLane()` (which never actually serializes — nothing there
 * ever contends with anything else), this one is a REAL single-holder queue: `acquire` for a second step while
 * another already holds it does not resolve until `release` frees it. Needed to prove SC-008 for real, rather
 * than merely exercising the happy path. */
function queuedFakeLane(): LaneApi {
  let holder: TaskId | undefined;
  const queue: { step: TaskId; resolve: () => void }[] = [];
  function pump() {
    if (holder === undefined && queue.length > 0) {
      const next = queue.shift()!;
      holder = next.step;
      next.resolve();
    }
  }
  return {
    acquire(step) {
      return new Promise((resolve) => {
        queue.push({ step, resolve: () => resolve({ holder: step, since: Date.now() }) });
        pump();
      });
    },
    async release(step) {
      if (holder === step) holder = undefined;
      pump();
    },
    holds(step) {
      return holder === step;
    },
  };
}

function fakeWorkers(turnsOf: (input: TurnInput) => TurnResult | Promise<TurnResult>): WorkersApi {
  return { runTurn: (input) => Promise.resolve(turnsOf(input)) };
}

function moduleOf(input: TurnInput): string {
  return /module: (\S+)/.exec(input.inputs[0]?.ref ?? "")?.[1] ?? "?";
}

/** Writes `module.md` into the unit's own staged workspace (what a real conversation's `write-file` tool call
 * would have done) and returns the SAME structured end-of-run message `kiln.config/agents/codebase-understanding.md`
 * asks a real model for. */
function doneTurn(input: TurnInput, label: "measured" | "inferred", openQuestions: string[] = []): TurnResult {
  const module = moduleOf(input);
  writeFileSync(join(input.workspace, "module.md"), `# ${module}\n\nWhat this module does, cited from its own staged files.\n`);
  return { kind: "done", result: { label: "codebase-understanding", results: [JSON.stringify({ operation: "understand", module, pageWritten: "module.md", label, openQuestions })] } };
}

function initGitRepo(repoPath: string, modules: Record<string, string>): void {
  mkdirSync(repoPath, { recursive: true });
  execFileSync("git", ["init", "-q"], { cwd: repoPath });
  execFileSync("git", ["config", "user.email", "t@example.com"], { cwd: repoPath });
  execFileSync("git", ["config", "user.name", "T"], { cwd: repoPath });
  for (const [mod, file] of Object.entries(modules)) {
    mkdirSync(join(repoPath, mod), { recursive: true });
    writeFileSync(join(repoPath, mod, "index.ts"), file);
  }
  execFileSync("git", ["add", "-A"], { cwd: repoPath });
  execFileSync("git", ["commit", "-q", "-m", "init"], { cwd: repoPath });
}

async function until(cond: () => Promise<boolean> | boolean, what: string, tries = 2000): Promise<void> {
  for (let i = 0; i < tries; i++) {
    if (await cond()) return;
    await new Promise((r) => setTimeout(r, 5));
  }
  throw new Error(`timed out waiting for ${what}`);
}

function withFixture(modules: Record<string, string>, run: (repoPath: string, vaultPath: string, storeDir: string) => Promise<void>): Promise<void> {
  const root = mkdtempSync(join(tmpdir(), "r30-understanding-"));
  const repoPath = join(root, "repo");
  const vaultPath = join(root, "vault");
  const storeDir = join(root, "store");
  initGitRepo(repoPath, modules);
  return run(repoPath, vaultPath, storeDir).finally(() => rmSync(root, { recursive: true, force: true }));
}

async function openScanFactory(storeDir: string, vaultPath: string, lane: LaneApi, workers: WorkersApi): Promise<Factory> {
  await ensureVault(vaultPath);
  const f = await openFactory({ store: storeDir, tasks: (s) => [scanKind(s)], lane, workers, vaultPath });
  await f.ready;
  return f;
}

test("the understanding pass yields to lane work already waiting, then runs once it is free (US3 Acceptance Scenario 2, SC-008)", () => withFixture({ a: "export const a = 1;\n" }, async (repoPath, vaultPath, storeDir) => {
  const calls: string[] = [];
  const lane = queuedFakeLane();
  const workers = fakeWorkers((input) => { calls.push(moduleOf(input)); return doneTurn(input, "measured"); });
  const f = await openScanFactory(storeDir, vaultPath, lane, workers);
  try {
    // a gate-like step takes the lane first and holds it — the understanding unit's own `acquire` call must
    // queue behind it, never cut ahead, exactly like any other ordinary caller of the SAME lane.
    const gateStep = 999999 as TaskId;
    await lane.acquire(gateStep);
    const created = await f.tasks.create("kiln-scan", "kiln.scan", { repoPath, vaultPath, model: "fake:1" }, { kind: "factory" });
    if (created.status === "refused") throw new Error(`refused: ${created.reason}`);
    // give the scan every chance to reach understanding-run and ask for the lane — it must still be blocked
    // behind the gate the whole time, so no module call has happened yet.
    await new Promise((r) => setTimeout(r, 200));
    assert.deepEqual(calls, [], "the understanding pass ran ahead of gate work already waiting on the lane");
    await lane.release(gateStep);
    await until(async () => (await f.tasks.list()).find((t) => t.id === created.id)?.status === "terminal", "the scan to finish once the lane frees up");
    assert.deepEqual(calls, ["a"]);
  } finally {
    await f.close().catch(() => {});
  }
}));

test("pausing mid-module and resuming continues at the next unfinished module, never re-processing a finished one (US3 Acceptance Scenario 3, SC-002)", () => withFixture({ a: "export const a = 1;\n", b: "export const b = 1;\n" }, async (repoPath, vaultPath, storeDir) => {
  mkdirSync(storeDir, { recursive: true });
  const first = spawn(process.execPath, [SUBPROCESS, repoPath, vaultPath, storeDir], { env: { ...process.env, HANG_ON_B: "1" }, stdio: ["ignore", "pipe", "pipe"] });
  let sawB = false;
  first.stderr.on("data", (d: Buffer) => { if (d.toString().includes("RUNTURN:b")) sawB = true; });
  await until(() => sawB, "module b's own unit to have started in the first (soon-to-be-killed) process");
  await new Promise((r) => setTimeout(r, 50)); // let its own commit (module a's page + checkpoint advance) actually land before the kill
  first.kill("SIGKILL");
  await new Promise((r) => first.once("exit", r));

  const second = spawn(process.execPath, [SUBPROCESS, repoPath, vaultPath, storeDir], { stdio: ["ignore", "pipe", "pipe"] });
  let stdout = "";
  second.stdout.on("data", (d: Buffer) => { stdout += d.toString(); });
  const code: number = await new Promise((resolve) => second.once("exit", (c) => resolve(c ?? 1)));
  assert.equal(code, 0, stdout);
  const outcome = JSON.parse(stdout.trim());
  assert.equal(outcome.status, "completed");
  const result = outcome.result as ScanResult;
  assert.equal(result.modulesWritten, 2, "both modules, including the one killed mid-unit, are eventually written");

  const events = await showRecord(storeDir);
  const moduleWritten = events.filter((e) => e.type === "scan.module-written") as { type: string; data: { module: string } }[];
  assert.equal(moduleWritten.filter((e) => e.data.module === "a").length, 1, "module a, already finished before the kill, is reported exactly once");
  assert.equal(moduleWritten.filter((e) => e.data.module === "b").length, 1, "module b is reported exactly once once it actually finishes");

  const pageA = await readVaultFile(vaultPath, "pages/codebase/modules/a.md");
  const pageB = await readVaultFile(vaultPath, "pages/codebase/modules/b.md");
  assert.ok(pageA?.includes("a"));
  assert.ok(pageB?.includes("b"));

  const scans = await withReader(storeDir, (r) => r.tasks({ kind: "kiln.scan" }));
  assert.equal(scans.length, 1, "the scan task itself is never duplicated by the resume");
}));

test("a claim pass 5 could not settle is labelled inferred, with its open question recorded onto the module page's raw fact (US3 Acceptance Scenario 4)", () => withFixture({ a: "export const a = 1;\n" }, async (repoPath, vaultPath, storeDir) => {
  const workers = fakeWorkers((input) => doneTurn(input, "inferred", ["is this module's own entry point the only one in real use?"]));
  const f = await openScanFactory(storeDir, vaultPath, queuedFakeLane(), workers);
  try {
    const created = await f.tasks.create("kiln-scan", "kiln.scan", { repoPath, vaultPath, model: "fake:1" }, { kind: "factory" });
    if (created.status === "refused") throw new Error(`refused: ${created.reason}`);
    await until(async () => (await f.tasks.list()).find((t) => t.id === created.id)?.status === "terminal", "the scan to finish");
    const page = await readVaultFile(vaultPath, "pages/codebase/modules/a.md");
    assert.ok(page?.startsWith("---\n") && /label: inferred/.test(page), "the module page's own frontmatter carries the inferred label pass 5 reported");
    const openQuestions = await readVaultFile(vaultPath, "pages/codebase/Open questions.md");
    assert.ok(openQuestions?.includes("is this module's own entry point the only one in real use?"), "FR-025: the open question reaches the Open questions page");
  } finally {
    await f.close().catch(() => {});
  }
}));
