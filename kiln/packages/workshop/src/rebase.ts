// `workshop/src/rebase.ts` (r31, BROWN-8, research.md R4): base drift — rebasing a feature's own worktree onto
// the branch's current tip at defined points (before the Implementation gate, before opening the pull
// request), reusing `record/src/config/diff-facts.ts`'s own `DiffFacts`-adjacent `git diff --name-status` seam
// for "which touched files drifted," rather than inventing a second diff mechanism. Shells to the system's own
// `git` binary — the SAME precedent `worktree.ts`/`overlap.ts` above already follow.
import { execFile } from "node:child_process";
import { promisify } from "node:util";

const run = promisify(execFile);

export class RebaseGitError extends Error {
  override name = "RebaseGitError";
}

async function git(worktreeDir: string, args: string[]): Promise<string> {
  try {
    return (await run("git", args, { cwd: worktreeDir })).stdout;
  } catch (e) {
    throw new RebaseGitError(`git ${args.join(" ")} failed in ${worktreeDir}: ${(e as Error).message}`);
  }
}

export type RebasePoint = "pre-implementation" | "pre-pull-request";
export type RebaseOutcome =
  | { outcome: "clean" }
  | { outcome: "drifted"; drifted: string[] }
  | { outcome: "conflict"; conflicted: string[] };

const names = (out: string) => out.split("\n").map((l) => l.trim()).filter(Boolean);

/** Rebases `worktreeDir` onto `baseRef`'s current tip, then reports which files the feature's OWN commits
 * touched (since diverging from `baseRef`) are ALSO among the files `baseRef` itself picked up since that same
 * divergence point — the actual overlap BROWN-8 calls "drift in touched files," computed from both sides of
 * the merge-base before the rebase ever runs. A conflict leaves the rebase paused (`git rebase --abort` is the
 * caller's own decision, never done here) for a person to resolve, never a worker (BROWN-8's own text). */
export async function rebaseAt(worktreeDir: string, baseRef: string): Promise<RebaseOutcome> {
  const ownTouched = new Set(names(await git(worktreeDir, ["diff", "--name-only", `${baseRef}...HEAD`])));
  const upstreamChanged = new Set(names(await git(worktreeDir, ["diff", "--name-only", `HEAD...${baseRef}`])));
  try {
    await run("git", ["rebase", baseRef], { cwd: worktreeDir });
  } catch (e) {
    const conflicted = names(await gitQuiet(worktreeDir, ["diff", "--name-only", "--diff-filter=U"]));
    if (conflicted.length > 0) return { outcome: "conflict", conflicted };
    throw new RebaseGitError(`git rebase ${baseRef} failed in ${worktreeDir} with no conflicted paths reported: ${(e as Error).message}`);
  }
  const drifted = [...ownTouched].filter((p) => upstreamChanged.has(p));
  return drifted.length > 0 ? { outcome: "drifted", drifted } : { outcome: "clean" };
}

async function gitQuiet(worktreeDir: string, args: string[]): Promise<string> {
  try {
    return (await run("git", args, { cwd: worktreeDir })).stdout;
  } catch {
    return "";
  }
}
