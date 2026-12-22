// Pass 3 — Repository (r30, BROWN-11, spec.md FR-014, FR-022): the full git history in scope — the most
// recent 2 years (configurable) read in commit-level detail (churn, co-change), everything older summarised
// per module — plus code owners, tags, and branches. Extends `scan/src/git.ts`'s own seam; no model, no network.
import { git, gitLines } from "./git.ts";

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
}

// `git log --format=<literal>` rejects a plain literal with no `%` placeholder outright ("invalid --pretty
// format") — found by T028's own repository.test.ts, which caught `commitsWithFiles` silently returning `[]`
// for every repo (`git.ts`'s own `git()` swallows the resulting error), so churn/co-change/older-summary were
// ALWAYS empty. `%H` (the commit hash, otherwise unused here) is the cheapest valid placeholder to append.
const COMMIT_MARKER = "@@KILN-SCAN-COMMIT@@";
const COMMIT_MARKER_RE = /@@KILN-SCAN-COMMIT@@[0-9a-f]+\n?/g;

/** One entry per commit in the window, each with the files it touched — the shape co-change needs, that a
 * flat `--name-only` list (file-per-line, no commit boundaries) cannot provide. */
async function commitsWithFiles(repoPath: string, sinceISO?: string, untilISO?: string): Promise<string[][]> {
  const args = ["log", `--format=${COMMIT_MARKER}%H`, "--name-only"];
  if (sinceISO) args.push(`--since=${sinceISO}`);
  if (untilISO) args.push(`--until=${untilISO}`);
  const raw = await git(repoPath, args);
  if (!raw.trim()) return [];
  return raw.split(COMMIT_MARKER_RE).slice(1).map((block) => block.split("\n").map((l) => l.trim()).filter((l) => l !== ""));
}

/** FR-014/FR-022: churn and co-change within the detailed window (default 2 years, `years` configurable). */
export async function runRepository(repoPath: string, modules: string[], years = 2): Promise<RepositoryResult> {
  const cutoff = new Date();
  cutoff.setFullYear(cutoff.getFullYear() - years);
  const detailedSinceISO = cutoff.toISOString().slice(0, 10);

  const recentCommits = await commitsWithFiles(repoPath, detailedSinceISO);
  const churn: Record<string, number> = {};
  const pairCounts = new Map<string, { files: [string, string]; count: number }>();
  for (const files of recentCommits) {
    for (const f of files) churn[f] = (churn[f] ?? 0) + 1;
    for (let i = 0; i < files.length; i++) {
      for (let j = i + 1; j < files.length; j++) {
        const key = files[i] < files[j] ? `${files[i]}\u0000${files[j]}` : `${files[j]}\u0000${files[i]}`;
        const prev = pairCounts.get(key);
        if (prev) prev.count++;
        else pairCounts.set(key, { files: files[i] < files[j] ? [files[i], files[j]] : [files[j], files[i]], count: 1 });
      }
    }
  }
  const coChange = [...pairCounts.values()].filter((p) => p.count >= 2).sort((a, b) => b.count - a.count).slice(0, 50);

  const codeOwners: Record<string, string[]> = {};
  const olderSummary: Record<string, OlderSummary> = {};
  for (const mod of modules) {
    const recentAuthors = await gitLines(repoPath, ["log", "--format=%an", `--since=${detailedSinceISO}`, "--", mod]);
    const recentCounts = new Map<string, number>();
    for (const a of recentAuthors) recentCounts.set(a, (recentCounts.get(a) ?? 0) + 1);
    codeOwners[mod] = [...recentCounts.entries()].sort((a, b) => b[1] - a[1]).slice(0, 5).map(([name]) => name);

    const olderAuthors = await gitLines(repoPath, ["log", "--format=%an", `--until=${detailedSinceISO}`, "--", mod]);
    olderSummary[mod] = { commits: olderAuthors.length, authors: [...new Set(olderAuthors)] };
  }
  const tags = await gitLines(repoPath, ["tag"]);
  const branches = await gitLines(repoPath, ["branch", "--format=%(refname:short)"]);

  return { historyWindow: { detailedSinceISO, years }, churn, coChange, codeOwners, olderSummary, tags, branches };
}
