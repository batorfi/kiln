// r66 T019 (FR-009, research R5): a place in which features stand together that may come from two clones of a project. It is a repository of its own that reads the objects of the others and writes only its own:
// no branch, no worktree and no object is new in theirs. Its Git data lies beside it, where a command that runs in it does not reach.
import { existsSync } from "node:fs";
import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { CopyError, gitIn, ownFolderOf } from "./copies.ts";
import { together } from "./publish.ts";

export interface Joined { /** Null: lines conflict. */ commit: string | null; conflicts: string[]; /** Which of the commits did not fit to those before it. */ at?: number }
export interface PairPlaceOf {
  at: string;
  /** One after the other onto the first one. */
  join(commits: string[]): Promise<Joined>;
  /** Nothing is left there of what stood there before. */
  stand(commit: string): Promise<void>;
}
const dataOf = (at: string): string => `${at}.git`;
/** `at` is made anew. `from`: folders of the projects, which may be copies. */
export async function placeForPair(at: string, from: string[]): Promise<PairPlaceOf> {
  const lend = new Set<string>(), shallow = new Set<string>(), kinds = new Set<string>();
  for (const f of new Set(from)) try {
    const [objects, cut, kind] = (await gitIn(f, ["rev-parse", "--git-path", "objects", "--git-path", "shallow", "--show-object-format"])).trim().split("\n") as [string, string, string]; lend.add(resolve(f, objects)); kinds.add(kind);
    if (existsSync(resolve(f, cut))) for (const l of (await readFile(resolve(f, cut), "utf8")).split("\n")) if (l) shallow.add(l);
  } catch { throw new CopyError("the project of the other feature cannot be read"); }
  if (kinds.size !== 1) throw new CopyError("the two clones keep their commits in two different ways"); if ([...lend].some((p) => /[\n"]/.test(p))) throw new CopyError("the folder of a project has a name that Git cannot take");
  await endPlace(at); await mkdir(at, { recursive: true, mode: 0o700 }); await gitIn(at, ["init", "-q", "--template=", `--object-format=${[...kinds][0]}`, `--separate-git-dir=${dataOf(at)}`]);
  await mkdir(`${dataOf(at)}/objects/info`, { recursive: true }); await writeFile(`${dataOf(at)}/objects/info/alternates`, [...lend].map((p) => `${p}\n`).join("")); if (shallow.size > 0) await writeFile(`${dataOf(at)}/shallow`, [...shallow].map((l) => `${l}\n`).join(""));
  const git = (...a: string[]): Promise<string> => gitIn(at, ["-c", "user.name=KILN", "-c", "user.email=kiln@localhost", "-c", "commit.gpgsign=false", ...a], 600_000), isIn = (a: string, b: string): Promise<boolean> => git("merge-base", "--is-ancestor", a, b).then(() => true, () => false);
  return {
    at,
    join: async (commits) => {
      let now = commits[0]!; for (const c of commits) await git("cat-file", "-e", `${c}^{commit}`).catch(() => { throw new CopyError(`the commit ${c.slice(0, 12)} is not there any more`); });
      for (const [i, c] of commits.entries()) {
        if (await isIn(c, now)) continue; if (await isIn(now, c)) { now = c; continue; }
        const { tree, conflicts } = await together(at, now, c); if (conflicts.length > 0) return { commit: null, conflicts, at: i };
        now = (await git("-c", "i18n.commitEncoding=utf-8", "commit-tree", tree, "-p", now, "-p", c, "-m", "together")).trim();
      }
      return { commit: now, conflicts: [] };
    },
    stand: async (commit) => { await git("clean", "-ffdxq"); await git("checkout", "-q", "--force", "--detach", commit); await git("clean", "-ffdxq"); },
  };
}
export async function endPlace(at: string): Promise<void> { for (const p of [at, dataOf(at), ownFolderOf(at), `${ownFolderOf(at)}.pid`]) await rm(p, { recursive: true, force: true, maxRetries: 3 }); }
