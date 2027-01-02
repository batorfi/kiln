// `packages/knowledge/src/code.ts` (r24 T027, research.md R9): a READ-ONLY `git()`-style seam, mirroring
// `vault.ts`'s own `git(vaultPath, args)` shape exactly (a `root` parameter, never a hardcoded path — the SAME
// reason `vault.ts`'s functions all take `vaultPath` rather than closing over one, and what lets T028's test
// point this at a throwaway fixture instead of the real repository). `DEFAULT_CODE_ROOT` is the repository
// root every real caller actually uses. The digest consumer (T029) uses this to fetch short, labelled code
// excerpts at the commit a gate's own decision was made against; the drift check (T035, US4) uses it to
// compare a page's baked-in excerpt against the SAME path's current content. The keeper itself NEVER calls
// this — its own sandbox (`workers/src/tools.ts`'s `resolveInWorkspace`) cannot reach outside its vault
// workspace at all, so every excerpt a page cites must already be baked into its raw source before the keeper
// ever sees it (kiln.config/agents/keeper.md's own "cite only code excerpts already given to you" rule).
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { DEFAULT_CODE_ROOT } from "#record/places.ts";

const run = promisify(execFile);

export class CodeGitError extends Error {
  override name = "CodeGitError";
}

export { DEFAULT_CODE_ROOT };

async function git(root: string, args: string[]): Promise<string> {
  try {
    const { stdout } = await run("git", args, { cwd: root, maxBuffer: Infinity }); // r43: a large file read as "did not exist"
    return stdout;
  } catch (e) {
    throw new CodeGitError(`git ${args.join(" ")} failed in ${root}: ${(e as Error).message}`);
  }
}

/** `path`'s content at `commit`, or `null` when that path did not exist there (a file added later). */
export async function contentAt(root: string, commit: string, path: string): Promise<string | null> {
  try {
    return await git(root, ["show", `${commit}:${path}`]);
  } catch {
    return null;
  }
}

/** `path`'s content at `root`'s current `HEAD` (the working tree's own committed state, never uncommitted
 * changes — a digest or a lint pass only ever cites what is actually in the record). */
export async function currentContentAt(root: string, path: string): Promise<string | null> {
  return contentAt(root, "HEAD", path);
}

/** r56: whether a commit can be read here at all. Without that, a file that "was not there" says nothing. */
export const hasCommit = (root: string, commit: string): Promise<boolean> => (/^[0-9a-f]{7,64}$/.test(commit) ? git(root, ["cat-file", "-e", `${commit}^{commit}`]).then(() => true, () => false) : Promise.resolve(false));

/** The files that differ between two commits, without those a commit took away. Null: one of the two cannot be read here. */
export async function changedBetween(root: string, base: string, commit: string): Promise<string[] | null> {
  if (!(await hasCommit(root, base)) || !(await hasCommit(root, commit))) return null;
  return (await git(root, ["diff", "--no-ext-diff", "--no-renames", "--diff-filter=d", "--name-only", "-z", base, commit])).split("\0").filter(Boolean);
}
/** What changed in one file, as Git shows it. */
export const changeIn = (root: string, base: string, commit: string, path: string): Promise<string> => git(root, ["diff", "--no-ext-diff", "--no-textconv", "--no-color", "--no-renames", base, commit, "--", `:(literal)${path}`]).then((t) => t.slice(Math.max(0, t.indexOf("\n@@") + 1)));

/** `root`'s current `HEAD` commit — what a freshly-baked excerpt is labelled with, and what the drift check
 * (T035) compares a page's own cited commit against. */
export async function currentCommit(root: string): Promise<string> {
  return (await git(root, ["rev-parse", "HEAD"])).trim();
}

/** A short, labelled excerpt — at most `maxLines` lines starting at `startLine` (1-indexed, inclusive) — or
 * the whole file when it is shorter. Returns `null` when the path does not exist at `commit` (contracts/
 * digests-and-pages.md "Code citations": ~15 lines, with path, lines and commit). */
export async function excerptAt(root: string, commit: string, path: string, startLine = 1, maxLines = 15): Promise<{ text: string; firstLine: number; lastLine: number } | null> {
  const content = await contentAt(root, commit, path);
  if (content === null) return null;
  const lines = content.split("\n");
  const from = Math.max(1, startLine);
  const to = Math.min(lines.length, from + maxLines - 1);
  return { text: lines.slice(from - 1, to).join("\n"), firstLine: from, lastLine: to };
}

/** Every path touched by a commit whose own commit date falls in `[sinceMs, untilMs]` — the durable record
 * carries no file-level detail for a unit of work (`unit.*`'s own catalog schema is `{unit, label, owner}`
 * only), so a gate's own code citations (T029) are found the same way a person would: the repository's real
 * commit history across the SAME time window `assembleDigest` already uses to bound a round's other events. */
export async function touchedFilesBetween(root: string, sinceMs: number, untilMs: number): Promise<string[]> {
  const out = await git(root, ["log", `--since=${new Date(sinceMs).toISOString()}`, `--until=${new Date(untilMs + 1000).toISOString()}`, "--name-only", "--format="]).catch(() => "");
  return [...new Set(out.split("\n").map((l) => l.trim()).filter((l) => l.length > 0))];
}
