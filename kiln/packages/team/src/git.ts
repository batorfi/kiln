// `packages/team/src/git.ts` (r38, research.md R2): the ONE seam to the system's own `git` binary for the
// team-space repository — mirroring `packages/knowledge/src/vault.ts`'s own local-only `git()` helper shape,
// extended with the real remote operations (`clone`/`pull`/push) that module never needed. No new npm
// dependency: `git` is already a hard prerequisite of working in this repository at all.
import { execFile } from "node:child_process";
import { promisify } from "node:util";

const run = promisify(execFile);

export class TeamGitError extends Error {
  override name = "TeamGitError";
}

async function git(cwd: string, args: string[]): Promise<string> {
  try {
    const { stdout } = await run("git", args, { cwd });
    return stdout;
  } catch (e) {
    throw new TeamGitError(`git ${args.join(" ")} failed in ${cwd}: ${(e as Error).message}`);
  }
}

/** Initializes a brand-new, empty, BARE team-space repository at `path` (the founder's own genesis act,
 * data-model.md §4) — bare because this path is the shared remote every workshop, the founder's own included,
 * clones a real WORKING copy from (team-space.md §3 C6: "nothing more than a git repository" — one every
 * member reaches the exact same way, never a distinguished "founder's own copy is special" exception). `path`
 * must not already exist. */
export async function init(path: string): Promise<void> {
  await git(".", ["init", "-q", "--bare", path]);
}

/** Clones an existing team space from `remote` into `path` (`kiln team join`, FR-003 — nothing more than an
 * ordinary git remote, reachable the same way any other one already is). */
export async function clone(remote: string, path: string): Promise<void> {
  await git(".", ["clone", "-q", remote, path]);
}

/** Pulls the latest commits into an already-cloned team space at `path` (`kiln team subscribe`, FR-020). */
export async function pull(path: string): Promise<void> {
  await git(path, ["pull", "-q"]);
}

/** Every path (relative to `path`), untracked or modified, not yet committed — what `kiln team publish`
 * (FR-023) considers "pending" and checks against this workshop's own policy before committing+pushing any
 * of it. */
export async function pendingFiles(path: string): Promise<string[]> {
  const out = await git(path, ["status", "--porcelain"]);
  return out
    .split("\n")
    .filter((l) => l.trim() !== "")
    .map((l) => l.slice(3).trim());
}

/** Stages, commits, and pushes `files` (paths relative to `path`) as one signed-content commit (the signature
 * itself is a detached file already among `files` — data-model.md §2 — never a git-level commit signature).
 * Surfaces a push rejected by a concurrent remote update as a named conflict (FR-025) rather than throwing
 * `TeamGitError` indistinguishably from every other git failure. */
export async function commitAndPush(path: string, files: string[], message: string): Promise<{ status: "pushed" } | { status: "conflict"; detail: string }> {
  await git(path, ["add", ...files]);
  await git(path, ["commit", "-q", "-m", message]);
  try {
    await git(path, ["push", "-q"]);
    return { status: "pushed" };
  } catch (e) {
    // a rejected push (the remote moved since our own last pull) is the one git failure this row expects to
    // happen in the ordinary course of two workshops publishing near-simultaneously — surfaced by name, not
    // thrown, so the caller (publish.ts) can report a conflict instead of an opaque TeamGitError (FR-025).
    const detail = (e as Error).message;
    if (/rejected|non-fast-forward|fetch first/i.test(detail)) return { status: "conflict", detail };
    throw e;
  }
}

/** r34: `commitAndPush`, for a publication that may have been ended half way: what is already committed is only pushed. */
export async function publishFiles(path: string, files: string[], message: string): Promise<{ status: "pushed" } | { status: "conflict"; detail: string }> {
  const changed = (await git(path, ["status", "--porcelain", "--", ...files])).trim() !== "";
  if (changed) return commitAndPush(path, files, message);
  try {
    await git(path, ["push", "-q"]);
    return { status: "pushed" };
  } catch (e) {
    const detail = (e as Error).message;
    if (/rejected|non-fast-forward|fetch first/i.test(detail)) return { status: "conflict", detail };
    throw e;
  }
}

/** The most recent commit's own time that touched `pathspec` (relative to `path`) — `null` when nothing in
 * `path`'s own history ever touched it (r39, TEAM-7, FR-043: `team-port.ts`'s own `knowledgeUpdatedAfter`).
 * Never throws `TeamGitError` for "no such commit" — an empty `git log` is the ordinary, ever-untouched case. */
export async function lastCommitTime(path: string, pathspec: string): Promise<number | null> {
  const out = (await git(path, ["log", "-1", "--format=%ct", "--", pathspec])).trim();
  if (!out) return null;
  return Number(out) * 1000;
}
