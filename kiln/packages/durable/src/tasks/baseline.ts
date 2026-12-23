// `durable/src/tasks/baseline.ts` (r31, BROWN-2, data-model.md §2, research.md R2): runs the repository's own
// test commands 3 times each to separate failing (every run fails) from flaky (some but not all runs fail),
// sitting directly on top of `scan/src/build-ci.ts`'s own deterministic inventory of which commands to run —
// that file's own header comment already says "the actual baseline is r31's own scope," confirming this is
// exactly where it was always meant to land. `testCommands` are full shell command lines (e.g. `"npm test"`,
// read from the repository's own config files) rather than a fixed binary+argv pair, so this shells via
// `spawn` with a shell rather than `execFile` — the one place in this codebase that genuinely needs a
// shell, since the command line itself is data, not a literal this file controls.
import { execFile, spawn } from "node:child_process";
import { promisify } from "node:util";

const runFile = promisify(execFile);

/** Asked fresh every refresh, never cached — the same "ask git directly" discipline `vault.ts`/`worktree.ts`/
 * `overlap.ts`/`team/git.ts` already follow. */
async function headCommit(repoPath: string): Promise<string> {
  const { stdout } = await runFile("git", ["rev-parse", "HEAD"], { cwd: repoPath });
  return stdout.trim();
}

export interface BaselineTestEntry {
  name: string;
  /** r43: `timed-out` when a run did not end in time. It says nothing about the tests. */
  status: "passing" | "failing" | "flaky" | "timed-out";
  runsFailed: number;
  runsTotal: number;
}
export interface BaselineResult {
  commit: string;
  tests: BaselineTestEntry[];
  buildWarnings: string[];
  lintFindings: string[];
  untestedAreas: string[];
}

const RUNS_PER_COMMAND = 3;

export interface BaselineOptions {
  /** For one run of one command. */
  timeoutMs?: number;
  /** The only variables a command gets. Default: this process's own, as before r43. */
  env?: Record<string, string>;
  /** Stops the command that is running, and everything it started; no other is begun. */
  signal?: AbortSignal;
}
const DEFAULT_TIMEOUT_MS = 30 * 60_000;

/** r43 T008: the output is thrown away, so it can have any size: with node's limit of 1 MiB a noisy command that passed was reported as failing. A command gets a process group of its own, so that
 * stopping it stops everything it started. */
function runCommandOnce(repoPath: string, command: string, o: BaselineOptions): Promise<"passed" | "failed" | "timed-out"> {
  return new Promise((resolve) => {
    const p = spawn(command, { cwd: repoPath, shell: true, detached: true, stdio: "ignore", ...(o.env ? { env: o.env } : {}) });
    let late = false;
    const stop = (): void => { try { process.kill(-p.pid!, "SIGKILL"); } catch { p.kill("SIGKILL"); } };
    const timer = setTimeout(() => { late = true; stop(); }, o.timeoutMs ?? DEFAULT_TIMEOUT_MS);
    o.signal?.addEventListener("abort", stop, { once: true });
    p.once("exit", () => o.signal?.removeEventListener("abort", stop));
    p.once("error", () => { clearTimeout(timer); resolve("failed"); });
    p.once("exit", (code) => { clearTimeout(timer); resolve(late ? "timed-out" : code === 0 ? "passed" : "failed"); });
  });
}

/** One `BaselineTestEntry` per test COMMAND (not per individual test case) — `build-ci.ts`'s own inventory
 * names commands, never individual tests, and nothing in this codebase parses an arbitrary test framework's
 * own per-test output; classifying at the command's own granularity is the honest level this row can measure
 * without assuming a framework-specific reporter. */
async function classifyCommand(repoPath: string, command: string, o: BaselineOptions): Promise<BaselineTestEntry> {
  let runsFailed = 0;
  for (let i = 0; i < RUNS_PER_COMMAND; i++) {
    o.signal?.throwIfAborted();
    const ended = await runCommandOnce(repoPath, command, o);
    o.signal?.throwIfAborted();
    if (ended === "timed-out") return { name: command, status: "timed-out", runsFailed, runsTotal: i + 1 };
    if (ended === "failed") runsFailed++;
  }
  const status = runsFailed === 0 ? "passing" : runsFailed === RUNS_PER_COMMAND ? "failing" : "flaky";
  return { name: command, status, runsFailed, runsTotal: RUNS_PER_COMMAND };
}

export interface BaselineInventory {
  testCommands: string[];
  buildWarnings?: string[];
  lintFindings?: string[];
  untestedAreas?: string[];
}

/** Runs every test command in `inventory.testCommands` 3 times each (BROWN-2's own "run repeatedly to separate
 * failing from flaky"). Build warnings/lint findings/untested areas are passed through from the caller's own
 * inventory (this row measures execution, not static analysis — `build-ci.ts`/`profile.ts` already read
 * those) rather than re-derived here. The commit is read directly from `repoPath`, never threaded through the
 * inventory, so it always names the tree these runs actually measured. */
export async function runBaseline(repoPath: string, inventory: BaselineInventory, options: BaselineOptions = {}): Promise<BaselineResult> {
  const tests: BaselineTestEntry[] = [];
  for (const command of inventory.testCommands) tests.push(await classifyCommand(repoPath, command, options));
  return {
    commit: await headCommit(repoPath),
    tests,
    buildWarnings: inventory.buildWarnings ?? [],
    lintFindings: inventory.lintFindings ?? [],
    untestedAreas: inventory.untestedAreas ?? [],
  };
}
