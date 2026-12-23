// Pass 3 — Repository (r30, BROWN-11, spec.md FR-014, FR-022): the full git history in scope — the most
// recent 2 years (configurable) read in commit-level detail (churn, co-change), everything older summarised
// per module — plus code owners, tags, and branches. Extends `scan/src/git.ts`'s own seam; no model, no network.
// r43 T002/T004: one pass over the log, line by line, whatever its size; very large commits make no pairs; what was read, and what could not be, is stated.
import { git, gitEachLine, gitLines, reasonOf } from "./git.ts";

export interface CoChangePair {
  files: [string, string];
  count: number;
}
export interface OlderSummary {
  commits: number;
  authors: string[];
}
export interface RepositoryResult {
  historyWindow: { detailedSinceISO: string; years: number };
  churn: Record<string, number>;
  coChange: CoChangePair[];
  codeOwners: Record<string, string[]>;
  olderSummary: Record<string, OlderSummary>;
  tags: string[];
  branches: string[];
  /** The three below are absent in facts of earlier scans. The commits read in detail, and whether the history was cut short before it reached this machine. */
  period?: { from: string | null; to: string | null; commits: number; shallow: boolean };
  /** Commits with more than 50 files. They count as changes, but not as "changed together". */
  bulkCommits?: number;
  /** Why the history could not be read. Then the lists above are empty for that reason, not because nothing happened. */
  failed?: string;
}
export type ModuleRoot = string | { name: string; root: string };
const BULK = 50;
const MARK = "\u0001"; // cannot begin a file name in git's output: such a name is quoted

interface Commit { at: number; author: string; files: string[] }
async function* commits(repoPath: string, at: string): AsyncGenerator<Commit> {
  let c: Commit | undefined;
  for await (const line of gitEachLine(repoPath, ["log", `--format=${MARK}%ct ${MARK}%an`, "--name-only", "--relative", at, "--"])) {
    if (line.startsWith(MARK)) {
      if (c) yield c;
      const [when, author] = line.slice(1).split(` ${MARK}`);
      c = { at: Number(when) * 1000, author, files: [] };
    } else if (line !== "") c?.files.push(line);
  }
  if (c) yield c;
}

/** FR-014/FR-022: churn and co-change within the detailed window (default 2 years, `years` configurable). */
export async function runRepository(repoPath: string, modules: ModuleRoot[], years = 2, commit = "HEAD"): Promise<RepositoryResult> {
  const cutoff = new Date();
  cutoff.setFullYear(cutoff.getFullYear() - years);
  const detailedSinceISO = cutoff.toISOString().slice(0, 10);
  const roots = modules.map((m) => (typeof m === "string" ? { name: m, root: m } : m)).sort((a, b) => b.root.length - a.root.length);
  const known = new Map<string, string | null>();
  /** The innermost module a path is in. Also for a path that is gone today. */
  const moduleOf = (path: string): string | null => {
    let name = known.get(path);
    if (name === undefined) known.set(path, (name = roots.find((r) => r.root === "" || path === r.root || path.startsWith(`${r.root}/`))?.name ?? null));
    return name;
  };
  const churn: Record<string, number> = Object.create(null);
  const pairs = new Map<string, number>();
  const recent = new Map<string, Map<string, number>>(roots.map((r) => [r.name, new Map()]));
  const older = new Map<string, { commits: number; authors: Set<string> }>(roots.map((r) => [r.name, { commits: 0, authors: new Set() }]));
  let bulkCommits = 0, detailed = 0, from = Infinity, to = -Infinity;
  let failed: string | undefined, shallow = false, tags: string[] = [], branches: string[] = [];
  try {
    shallow = (await git(repoPath, ["rev-parse", "--is-shallow-repository"])).trim() === "true";
    tags = await gitLines(repoPath, ["tag"]);
    branches = await gitLines(repoPath, ["branch", "--format=%(refname:short)"]);
    for await (const c of commits(repoPath, commit)) {
      const touched = new Set(c.files.map(moduleOf).filter((m): m is string => m !== null));
      if (c.at < cutoff.getTime()) {
        for (const m of touched) { const o = older.get(m)!; o.commits++; o.authors.add(c.author); }
        continue;
      }
      detailed++;
      from = Math.min(from, c.at);
      to = Math.max(to, c.at);
      for (const m of touched) { const r = recent.get(m)!; r.set(c.author, (r.get(c.author) ?? 0) + 1); }
      for (const f of c.files) churn[f] = (churn[f] ?? 0) + 1;
      if (c.files.length > BULK) { bulkCommits++; continue; }
      const files = [...c.files].sort();
      for (let i = 0; i < files.length; i++) for (let j = i + 1; j < files.length; j++) { const key = `${files[i]}\u0000${files[j]}`; pairs.set(key, (pairs.get(key) ?? 0) + 1); }
    }
  } catch (e) {
    failed = reasonOf(e);
  }
  const coChange = [...pairs].filter(([, count]) => count >= 2).sort((a, b) => b[1] - a[1]).slice(0, 50).map(([key, count]) => ({ files: key.split("\u0000") as [string, string], count }));
  const codeOwners = Object.fromEntries([...recent].map(([m, r]) => [m, [...r].sort((a, b) => b[1] - a[1]).slice(0, 5).map(([name]) => name)]));
  const olderSummary = Object.fromEntries([...older].map(([m, o]) => [m, { commits: o.commits, authors: [...o.authors] }]));
  const day = (ms: number): string | null => (Number.isFinite(ms) ? new Date(ms).toISOString().slice(0, 10) : null);
  return {
    historyWindow: { detailedSinceISO, years }, churn: { ...churn }, coChange, codeOwners, olderSummary, tags, branches,
    period: { from: day(from), to: day(to), commits: detailed, shallow }, bulkCommits, ...(failed === undefined ? {} : { failed }),
  };
}
