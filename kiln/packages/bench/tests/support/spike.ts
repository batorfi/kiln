// r35: a repository with a main branch, a person's uncommitted change in it, and a private store, for every test of spikes.
import { execFileSync } from "node:child_process";
import { mkdtempSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { BenchStore } from "#bench/store.ts";
import type { Spike } from "#bench/spike/records.ts";
import { addWorktree, beginAt } from "#bench/spike/worktree.ts";

export interface Lab { root: string; home: string; repo: string; store: BenchStore; clock: { at: number }; git(cwd: string, ...a: string[]): string; begin(o?: Partial<Pick<Spike, "question" | "judgedBy" | "minutes">>): Promise<Spike & { folder: string }> }
export const runGit = (cwd: string, ...a: string[]): string => execFileSync("git", ["-c", "user.name=t", "-c", "user.email=t@t", "-c", "commit.gpgsign=false", ...a], { cwd, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }).trim();
export function makeRepo(repo: string): void {
  runGit(".", "init", "-q", "-b", "main", repo);
  runGit(repo, "config", "user.name", "Ana"); runGit(repo, "config", "user.email", "ana@example.invalid");
  writeFileSync(join(repo, "a.txt"), "one\n"); writeFileSync(join(repo, ".gitignore"), "ignored/\n");
  runGit(repo, "add", "-A"); runGit(repo, "commit", "-q", "-m", "begin");
}
export async function withLab(run: (l: Lab) => Promise<void>): Promise<void> {
  const root = realpathSync(mkdtempSync(join(tmpdir(), "k35-"))), repo = join(root, "shop"), home = join(root, "home"), clock = { at: new Date(2026, 11, 24, 9).getTime() };
  makeRepo(repo);
  const store = new BenchStore(home, { now: () => clock.at });
  try {
    await run({ root, home, repo, store, clock, git: runGit, begin: async (o = {}) => {
      const { base, baseName } = await beginAt(repo);
      const s = store.spikes.add({ factoryId: "alpha", repo, question: "Can it be faster?", judgedBy: "under a second", minutes: 90, candidate: null, base, baseName, branch: (id) => `spike/${id}`, folder: (id) => join(store.dir, "spikes", id), ...o });
      await addWorktree(repo, s.folder!, s.branch, base);
      return s as Spike & { folder: string };
    } });
  } finally { store.close(); rmSync(root, { recursive: true, force: true, maxRetries: 3 }); }
}
