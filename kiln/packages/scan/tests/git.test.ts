// r43 T002 (R1): git's output is read whole, whatever its size, and a failure says why instead of looking like "nothing found".
import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { currentCommit, git, GitFailure, gitLines } from "#scan/git.ts";
import { runRepository } from "#scan/repository.ts";
import { withRepo } from "./support/repo.ts";

/** Many commits at once: `git fast-import` makes them in one process. */
function importCommits(dir: string, count: number, filesEach: number): void {
  const now = Math.floor(Date.now() / 1000) - 86_400;
  const out: string[] = [];
  for (let c = 0; c < count; c++) {
    out.push(`commit refs/heads/big\ncommitter Ana <ana@example.com> ${now} +0000\ndata 1\nx`);
    for (let f = 0; f < filesEach; f++) out.push(`M 100644 inline src/a/rather/long/folder/name/to/fill/the/log/file-${f}.ts\ndata <<END\n${c}\nEND`);
    out.push("");
  }
  execFileSync("git", ["fast-import", "--quiet"], { cwd: dir, input: out.join("\n") });
  execFileSync("git", ["symbolic-ref", "HEAD", "refs/heads/big"], { cwd: dir });
}

test("a log of more than 1 MiB is read whole", () => withRepo({ "a.txt": "a\n" }, async (dir) => {
  importCommits(dir, 600, 40);
  const args = ["log", "--format=%H", "--name-only"];
  assert.ok((await git(dir, args)).length > (1 << 20), "the log is larger than node's own limit of 1 MiB");
  const r = await runRepository(dir, ["src"]);
  assert.equal(r.churn["src/a/rather/long/folder/name/to/fill/the/log/file-0.ts"], 600);
  assert.equal(r.failed, undefined);
}));

test("a failure carries git's own reason, and is never an empty result", async () => {
  const dir = mkdtempSync(join(tmpdir(), "r43-nogit-"));
  try {
    await assert.rejects(git(dir, ["log"]), (e: unknown) => e instanceof GitFailure && /not a git repository/.test(e.reason));
    await assert.rejects(gitLines(dir, ["log"]), GitFailure);
    const r = await runRepository(dir, ["src"]);
    assert.match(r.failed ?? "", /not a git repository/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("a repository with no commits is named as such", async () => {
  const dir = mkdtempSync(join(tmpdir(), "r43-empty-"));
  try {
    execFileSync("git", ["init", "-q"], { cwd: dir });
    await assert.rejects(currentCommit(dir), /no commits yet/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("a file name with accents is reported as it is", () => withRepo({ "src/árvíz.ts": "1\n" }, async (dir) => {
  assert.equal((await runRepository(dir, ["src"])).churn["src/árvíz.ts"], 1);
}));
