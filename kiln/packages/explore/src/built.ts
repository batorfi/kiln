// r60 T044 (research.md R11): what one feature built. The factory has one worktree, it is rebased while a feature is made, and other people's commits come in with that: so not "what differs between two commits", but the
// commits that are this feature's, and of the approved code the lines that came from them.
import { git } from "#scan/git.ts";

export interface Span { head: string | null; admitted: string | null; base: string | null }
export interface BuiltFile { file: string; /** Lines of the approved commit that this feature wrote, in runs, counted from 1. */ runs: { from: number; to: number }[] }
/** `more`: files that were not looked at, because there were too many. */
export type Built = { commits: string[]; files: BuiltFile[]; deleted: string[]; more: number } | { unknown: string };

const ID = /^[0-9a-f]{40,64}$/;
/** Where a feature's own commits are, and the files they touched, also those that are gone since. */
export async function ownNames(repo: string, s: Span): Promise<{ commits: string[]; names: string[] } | { unknown: string }> {
  if (s.head === null) return { unknown: "it was not recorded which commit was approved: this factory had no worktree then" };
  if (s.admitted === null) return { unknown: "it was not recorded where the feature began" };
  const has = async (c: string): Promise<boolean> => ID.test(c) && (await git(repo, ["cat-file", "-e", `${c}^{commit}`]).then(() => true, () => false));
  if (!(await has(s.head))) return { unknown: `the approved commit ${s.head.slice(0, 8)} is not in the repository at ${repo}` };
  if (!(await has(s.admitted))) return { unknown: `the commit where the feature began, ${s.admitted.slice(0, 8)}, is not in the repository any more, so its own changes cannot be told from others` };
  // a base that has the approved commit already would leave nothing
  const base = s.base !== null && (await has(s.base)) && !(await git(repo, ["merge-base", "--is-ancestor", s.head, s.base]).then(() => true, () => false)) ? [`^${s.base}`] : [];
  const commits = (await git(repo, ["log", "--cherry-pick", "--right-only", "--no-merges", "--format=%H", `${s.admitted}...${s.head}`, ...base, "--"])).split("\n").filter(Boolean), names = new Set<string>();
  for (const c of commits) for (const n of (await git(repo, ["show", "--format=", "--name-only", "--no-renames", "--root", "-z", c])).split("\0")) if (n.trim() !== "") names.add(n.replace(/^\n/, ""));
  return { commits, names: [...names] };
}

export async function builtBy(repo: string, s: Span, wanted: (file: string) => boolean = () => true, most = 400): Promise<Built> {
  const own = await ownNames(repo, s);
  if ("unknown" in own) return own;
  const { commits } = own, names = new Set(own.names), mine = new Set(commits), head = s.head!;
  if (commits.length === 0) return { commits, files: [], deleted: [], more: 0 };
  const there = new Set((await git(repo, ["ls-tree", "-r", "-z", "--name-only", head])).split("\0")), files: BuiltFile[] = [];
  const chosen = [...names].filter((n) => there.has(n) && wanted(n)).sort();
  for (const file of chosen.slice(0, most)) {
    const lines: number[] = [];
    for (const m of (await git(repo, ["blame", "--incremental", "--no-textconv", "-w", head, "--", file]).catch(() => "")).matchAll(/^([0-9a-f]{40,64}) \d+ (\d+) (\d+)$/gm)) if (mine.has(m[1])) for (let i = 0; i < Number(m[3]); i++) lines.push(Number(m[2]) + i);
    const runs: BuiltFile["runs"] = [];
    for (const l of lines.sort((a, b) => a - b)) { const last = runs.at(-1); if (last && l <= last.to + 1) last.to = Math.max(last.to, l); else runs.push({ from: l, to: l }); }
    files.push({ file, runs });
  }
  return { commits, files, deleted: [...names].filter((n) => !there.has(n)).sort(), more: Math.max(0, chosen.length - most) };
}
