// `workshop/src/pull-request.ts` (r31, BROWN-5, data-model.md §5/§6, research.md R3): the first pull-request
// opener in this codebase (grepped: zero octokit/github-API clients exist anywhere). Shells to the system's
// own `gh` CLI — the SAME "no npm dependency, shell to a system binary" discipline `worktree.ts`'s own header
// comment already documents for `git` — rather than adding an HTTP/octokit client with its own credential
// surface. `hasRealRemote` is asked fresh every call, never cached (the SAME "ask git directly" discipline
// `worktree.ts`/`overlap.ts`/`team/git.ts` already follow), since a remote can be added or removed after setup
// time (`server/src/setup/registry.ts`'s own `remote-clone` source captures a URL once, at setup — too stale to
// reuse here).
import { execFile } from "node:child_process";
import { promisify } from "node:util";

const run = promisify(execFile);

/** Whether `worktreeDir`'s own `origin` remote is configured — the 2026-12-22 clarification's own condition for
 * whether the Merge gate opens a pull request at all (`"no-remote"` is the ordinary, non-error case otherwise). */
export async function hasRealRemote(worktreeDir: string): Promise<boolean> {
  try {
    const url = (await run("git", ["remote", "get-url", "origin"], { cwd: worktreeDir })).stdout.trim();
    return url.length > 0;
  } catch {
    return false;
  }
}

export interface OpenPullRequestOptions {
  title: string;
  body: string;
  base?: string;
}
export type PullRequestResult =
  | { status: "opened"; url: string }
  | { status: "no-remote" }
  | { status: "failed"; failureReason: string };

/** Opens a real pull request via `gh pr create` — an ordinary pull request on the team's own host, reviewable/
 * commentable/revertable like any other (FR-023). Never called when `hasRealRemote` is false; the caller keeps
 * today's direct-commit behavior in that case (no event, no second mechanism). */
export async function openPullRequest(worktreeDir: string, opts: OpenPullRequestOptions): Promise<PullRequestResult> {
  if (!(await hasRealRemote(worktreeDir))) return { status: "no-remote" };
  try {
    const args = ["pr", "create", "--title", opts.title, "--body", opts.body, ...(opts.base ? ["--base", opts.base] : [])];
    const { stdout } = await run("gh", args, { cwd: worktreeDir });
    const url = stdout.trim().split("\n").pop() ?? "";
    if (!url) return { status: "failed", failureReason: "gh pr create produced no URL" };
    return { status: "opened", url };
  } catch (e) {
    return { status: "failed", failureReason: (e as Error).message };
  }
}

export interface TeammateEdit {
  author: string;
  commitSha: string;
}

/** Commits on the open pull request authored by someone other than `ownAuthor` (KILN's own committer identity)
 * — a teammate's direct edit to a KILN pull request, recorded with its real author (FR-025). */
export async function teammateEdits(worktreeDir: string, prUrl: string, ownAuthor: string): Promise<TeammateEdit[]> {
  try {
    const { stdout } = await run("gh", ["pr", "view", prUrl, "--json", "commits"], { cwd: worktreeDir });
    const parsed = JSON.parse(stdout) as { commits?: { oid: string; authors?: { login?: string; name?: string }[] }[] };
    const edits: TeammateEdit[] = [];
    for (const c of parsed.commits ?? []) {
      const author = c.authors?.[0]?.login ?? c.authors?.[0]?.name ?? "unknown";
      if (author !== ownAuthor) edits.push({ author, commitSha: c.oid });
    }
    return edits;
  } catch {
    return [];
  }
}
