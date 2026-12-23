// Pass 3 — Repository (r30 T028, spec.md FR-014, FR-022): the 2-year detailed-history boundary — a commit
// inside the window counts toward churn/co-change/code owners; a commit older than the window is summarised
// only (commit count + distinct authors), never shown in churn or co-change. Against a real, throwaway repo
// with real, artificially dated commits (`GIT_AUTHOR_DATE`/`GIT_COMMITTER_DATE`).
import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { runRepository } from "#scan/repository.ts";

function commit(dir: string, file: string, content: string, isoDate: string, author: string): void {
  writeFileSync(join(dir, file), content);
  execFileSync("git", ["add", "-A"], { cwd: dir });
  execFileSync("git", ["commit", "-q", "-m", `${file} @ ${isoDate}`, "--author", `${author} <${author}@example.com>`], {
    cwd: dir,
    env: { ...process.env, GIT_AUTHOR_DATE: isoDate, GIT_COMMITTER_DATE: isoDate },
  });
}

function withRepo(run: (repoPath: string) => Promise<void>): Promise<void> {
  const dir = mkdtempSync(join(tmpdir(), "r30-repository-"));
  execFileSync("git", ["init", "-q"], { cwd: dir });
  execFileSync("git", ["config", "user.email", "t@example.com"], { cwd: dir });
  execFileSync("git", ["config", "user.name", "T"], { cwd: dir });
  mkdirSync(join(dir, "src"), { recursive: true });
  // 3 years ago — outside the default 2-year window: summarised only.
  commit(dir, "src/old.ts", "export const old = 1;\n", "2023-12-21T00:00:00", "Old Author");
  commit(dir, "src/old.ts", "export const old = 2;\n", "2023-12-22T00:00:00", "Old Author");
  // 1 month ago — inside the window: churn, co-change (co-change needs the SAME pair in >=2 commits), code owners.
  commit(dir, "src/a.ts", "export const a = 1;\n", "2026-11-21T00:00:00", "New Author");
  for (const [n, isoDate] of [[1, "2026-11-22T00:00:00"], [2, "2026-11-23T00:00:00"]] as const) {
    writeFileSync(join(dir, "src", "a.ts"), `export const a = ${n + 1};\n`);
    writeFileSync(join(dir, "src", "b.ts"), `export const b = ${n};\n`);
    execFileSync("git", ["add", "-A"], { cwd: dir });
    execFileSync("git", ["commit", "-q", "-m", `touch a and b together #${n}`, "--author", "New Author <na@example.com>"], {
      cwd: dir,
      env: { ...process.env, GIT_AUTHOR_DATE: isoDate, GIT_COMMITTER_DATE: isoDate },
    });
  }
  return run(dir).finally(() => rmSync(dir, { recursive: true, force: true }));
}

test("runRepository keeps the 2-year window's own churn/co-change/code-owners detail and summarises everything older by commit count and distinct authors only (FR-014, FR-022)", () => withRepo(async (repoPath) => {
  const result = await runRepository(repoPath, ["src"], 2);
  assert.equal(result.churn["src/old.ts"], undefined, "a file touched only outside the window carries no churn count");
  assert.ok(result.churn["src/a.ts"] >= 1 && result.churn["src/b.ts"] >= 1, "files touched inside the window have a churn count");
  assert.ok(result.coChange.some((p) => p.files.includes("src/a.ts") && p.files.includes("src/b.ts")), "a and b, touched in the same commit inside the window, co-change");
  assert.ok(result.codeOwners.src.includes("New Author"), "the window's own author shows up as a code owner");
  assert.ok(!result.codeOwners.src.includes("Old Author"), "an author active only outside the window is never a code owner");
  assert.equal(result.olderSummary.src.commits, 2, "the two pre-window commits are counted, never shown in detail");
  assert.deepEqual(result.olderSummary.src.authors, ["Old Author"]);
}));

test("a commit with more than 50 files counts as a change of each file but makes no pairs, and the number of such commits is stated (r43 T004)", async () => {
  const dir = mkdtempSync(join(tmpdir(), "r43-bulk-"));
  try {
    execFileSync("git", ["init", "-q"], { cwd: dir });
    execFileSync("git", ["config", "user.email", "t@example.com"], { cwd: dir });
    execFileSync("git", ["config", "user.name", "T"], { cwd: dir });
    mkdirSync(join(dir, "src"));
    const recent = new Date(Date.now() - 5 * 86_400_000).toISOString();
    for (const round of [1, 2]) {
      for (let i = 0; i < 51; i++) writeFileSync(join(dir, "src", `f${i}.ts`), `${round}\n`);
      commit(dir, "src/f0.ts", `${round}\n`, recent, "New Author");
    }
    const r = await runRepository(dir, ["src"]);
    assert.equal(r.churn["src/f1.ts"], 2);
    assert.deepEqual(r.coChange, []);
    assert.equal(r.bulkCommits, 2);
    assert.equal(r.period?.commits, 2);
    assert.equal(r.period?.shallow, false);
    const copy = `${dir}-shallow`;
    execFileSync("git", ["clone", "-q", "--depth", "1", `file://${dir}`, copy]);
    try {
      assert.equal((await runRepository(copy, ["src"])).period?.shallow, true, "a history that was cut short says so");
    } finally {
      rmSync(copy, { recursive: true, force: true });
    }
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
