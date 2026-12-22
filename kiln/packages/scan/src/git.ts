// The one seam to the system's own `git` binary for the scan package (r30) — the SAME precedent
// `knowledge/src/vault.ts`/`code.ts` already set (checks/network-allowlist.json): shells out, read-only here,
// against the scanned repository's own local checkout only; no npm dependency, no URL or network literal.
import { execFile } from "node:child_process";
import { promisify } from "node:util";

const run = promisify(execFile);

/** Empty string on any git failure (not a repository, no commits yet, …) — callers treat that as "nothing to
 * report" rather than throwing, since a profile/scan must still finish on a repository with no git history. */
export async function git(repoPath: string, args: string[]): Promise<string> {
  try {
    const { stdout } = await run("git", args, { cwd: repoPath });
    return stdout;
  } catch {
    return "";
  }
}

export const gitLines = async (repoPath: string, args: string[]): Promise<string[]> =>
  (await git(repoPath, args)).split("\n").map((l) => l.trim()).filter((l) => l !== "");

export async function currentCommit(repoPath: string): Promise<string> {
  const sha = await git(repoPath, ["rev-parse", "HEAD"]);
  return sha.trim() || "unknown";
}
