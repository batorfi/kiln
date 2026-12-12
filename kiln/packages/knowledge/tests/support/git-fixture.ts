// A throwaway, KILN-shaped git repository — never the real monorepo — for `code.ts` and the drift check (r24
// research.md R9/data-model.md §9): real `git`, a real working tree, never mocked, same standing practice as
// `tests/vault.test.ts`'s own header comment.
import { execFile } from "node:child_process";
import { mkdtemp, mkdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { promisify } from "node:util";

const run = promisify(execFile);

async function git(cwd: string, args: string[]): Promise<string> {
  const { stdout } = await run("git", args, { cwd });
  return stdout.trim();
}

export interface GitFixture {
  root: string;
  /** The commit hash right after the file's FIRST content landed. */
  firstCommit: string;
  /** The commit hash right after the file's content changed (a later commit touching the same path). */
  secondCommit: string;
  path: string;
}

/** Creates a repo with one file, committed twice with different content at the same path — the minimal shape
 * a drift check needs to tell "the cited commit" apart from "the current commit". */
export async function withGitFixture(run_: (fx: GitFixture) => Promise<void>): Promise<void> {
  const root = await mkdtemp(join(tmpdir(), "k24-git-"));
  try {
    await git(root, ["init", "-q"]);
    await git(root, ["config", "user.email", "fixture@kiln.test"]);
    await git(root, ["config", "user.name", "KILN fixture"]);
    const path = "src/lane.ts";
    await mkdir(join(root, "src"), { recursive: true });
    await writeFile(join(root, path), "export function lane() {\n  return 1;\n}\n", "utf8");
    await git(root, ["add", path]);
    await git(root, ["commit", "-q", "-m", "first"]);
    const firstCommit = await git(root, ["rev-parse", "HEAD"]);
    await writeFile(join(root, path), "export function lane() {\n  return 2; // changed\n}\n", "utf8");
    await git(root, ["add", path]);
    await git(root, ["commit", "-q", "-m", "second"]);
    const secondCommit = await git(root, ["rev-parse", "HEAD"]);
    await run_({ root, firstCommit, secondCommit, path });
  } finally {
    await rm(root, { recursive: true, force: true });
  }
}
