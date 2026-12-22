// r31 (BROWN-2, data-model.md §2): an always-failing command classifies "failing" (runsFailed === runsTotal), an
// intermittent one "flaky" (0 < runsFailed < runsTotal), and build warnings/lint findings/untested areas pass
// through unchanged (exercised at the task layer, not here — this file is `runBaseline` alone, the pure
// execution primitive).
import { test } from "node:test";
import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { promisify } from "node:util";
import { runBaseline } from "#durable/tasks/baseline.ts";

const run = promisify(execFile);

async function gitRepo(): Promise<string> {
  const dir = mkdtempSync(join(tmpdir(), "k31-baseline-"));
  await run("git", ["init", "-q"], { cwd: dir });
  await run("git", ["-c", "user.email=t@t", "-c", "user.name=t", "commit", "--allow-empty", "-q", "-m", "init"], { cwd: dir });
  return dir;
}

test("a command that always exits 0 classifies passing", async () => {
  const dir = await gitRepo();
  try {
    const result = await runBaseline(dir, { testCommands: ["exit 0"] });
    assert.equal(result.tests.length, 1);
    assert.equal(result.tests[0].status, "passing");
    assert.equal(result.tests[0].runsFailed, 0);
    assert.equal(result.tests[0].runsTotal, 3);
    assert.ok(/^[0-9a-f]{40}$/.test(result.commit));
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("a command that always exits 1 classifies failing", async () => {
  const dir = await gitRepo();
  try {
    const result = await runBaseline(dir, { testCommands: ["exit 1"] });
    assert.equal(result.tests[0].status, "failing");
    assert.equal(result.tests[0].runsFailed, 3);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("a command that fails on its first run only classifies flaky", async () => {
  const dir = await gitRepo();
  const counter = join(dir, "counter.txt");
  writeFileSync(counter, "0");
  try {
    // fails exactly once (when the counter reads "0"), passes thereafter — "some but not all runs fail".
    const command = `node -e "const fs=require('node:fs'); const n=fs.readFileSync('${counter}','utf8'); fs.writeFileSync('${counter}', String(Number(n)+1)); process.exit(n==='0' ? 1 : 0);"`;
    const result = await runBaseline(dir, { testCommands: [command] });
    assert.equal(result.tests[0].status, "flaky");
    assert.equal(result.tests[0].runsFailed, 1);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("build warnings, lint findings and untested areas pass through unchanged", async () => {
  const dir = await gitRepo();
  try {
    const result = await runBaseline(dir, { testCommands: [], buildWarnings: ["w1"], lintFindings: ["l1"], untestedAreas: ["packages/x"] });
    assert.deepEqual(result.tests, []);
    assert.deepEqual(result.buildWarnings, ["w1"]);
    assert.deepEqual(result.lintFindings, ["l1"]);
    assert.deepEqual(result.untestedAreas, ["packages/x"]);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
