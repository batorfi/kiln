// r43 T021 (FR-003, FR-004, research.md R2): the space's own copy of a repository, and the few questions it asks the original. The original is only read: git's optional locks, downloads on demand and prompts are off
// (`#scan/git.ts`), and the settings of the person and the machine are left out, so no hook, filter or template of theirs runs.
import { existsSync, statSync } from "node:fs";
import { mkdir, readdir, rm } from "node:fs/promises";
import { join } from "node:path";
import { currentCommit, git, GitFailure, gitLines, reasonOf } from "#scan/git.ts";
import { uncommittedIn, withSource } from "#scan/source.ts";

export class ExploreError extends Error { override name = "ExploreError"; }

export interface Original {
  /** The top folder, with links resolved. */
  path: string;
  commit: string;
  firstCommit: string;
  uncommitted: { changed: number; untracked: number };
  /** Of its history as git keeps it: about what the copy needs. */
  bytes: number;
}

/** The repository that `path` is in. Throws an `ExploreError` with a sentence for a person. */
export async function lookAt(path: string): Promise<Original> {
  if (!existsSync(path) || !statSync(path).isDirectory()) throw new ExploreError(`there is no folder ${path}`);
  const top = await git(path, ["rev-parse", "--show-toplevel"]).then((t) => t.replace(/\n$/, ""), (e: unknown) => {
    throw new ExploreError(/not a git repository/.test(reasonOf(e)) ? `${path} is not in a git repository. KILN reads commits, so that every finding names the version it was read from` : /must be run in a work tree/.test(reasonOf(e)) ? `${path} is a bare repository. Open a checked-out copy of it` : `${path} could not be read: ${reasonOf(e)}`);
  });
  const commit = await currentCommit(top).catch((e: unknown) => { throw new ExploreError(`${top}: ${reasonOf(e)}`); });
  const [roots, uncommitted, sizes] = await Promise.all([gitLines(top, ["rev-list", "--max-parents=0", commit]), uncommittedIn(top), gitLines(top, ["count-objects", "-v"])]);
  const kib = (name: string): number => Number(sizes.find((l) => l.startsWith(`${name}: `))?.split(" ")[1] ?? 0);
  return { path: top, commit, firstCommit: roots.sort()[0], uncommitted, bytes: (kib("size") + kib("size-pack")) * 1024 };
}
/** Where git keeps the repository's own data. For a linked worktree this is not inside its folder. */
export const gitFolder = async (repository: string): Promise<string> => (await git(repository, ["rev-parse", "--path-format=absolute", "--git-common-dir"])).replace(/\n$/, "");

/** Writes to the copy. Only one KILN process has a space, but a `git` that a killed one had started may hold a lock for a moment longer. One that is still there after three seconds belongs to nobody: git does not remove the lock of a process that was cut off. */
async function write(dir: string, args: string[]): Promise<void> {
  for (let tries = 0; ; tries++) {
    try {
      await git(dir, args, { plain: true });
      return;
    } catch (e) {
      if (tries >= 40 || !/\.lock|cannot lock|could not lock/i.test(reasonOf(e))) throw e;
      if (tries === 30) for (const f of await readdir(dir, { recursive: true })) if (f.endsWith(".lock") && !f.startsWith("objects")) await rm(join(dir, f), { force: true });
      await new Promise((r) => setTimeout(r, 100));
    }
  }
}

/** Brings the copy at `dir` up to the original's current commit, and makes it when there is none. It has the history of all branches and tags, no remote, no hard links, and no folder of files: everything is read from commits.
 * Only what a commit, a branch or a tag leads to comes along: no stash, and nothing that was only staged. */
export async function bringUp(original: string, dir: string): Promise<string> {
  const plain = { plain: true };
  await mkdir(dir, { recursive: true });
  if (!existsSync(`${dir}/HEAD`)) {
    const format = (await git(original, ["rev-parse", "--show-object-format"])).trim();
    await write(dir, ["init", "--quiet", "--bare", "--template=", `--object-format=${format}`]);
  }
  await write(dir, ["config", "gc.auto", "0"]); // a commit that was scanned stays, also when its branch is rewritten
  await write(dir, ["fetch", "--quiet", "--no-write-fetch-head", "--update-shallow", "--prune", "--no-recurse-submodules", original, "+HEAD:refs/explore/head", "+refs/heads/*:refs/heads/*", "+refs/tags/*:refs/tags/*"]);
  const commit = await git(dir, ["rev-parse", "--verify", "refs/explore/head^{commit}"], plain).then((t) => t.trim());
  const branch = await git(original, ["symbolic-ref", "--quiet", "HEAD"]).then((t) => t.trim(), () => null);
  const at = branch === null ? null : await git(dir, ["rev-parse", "--verify", "--quiet", branch], plain).then((t) => t.trim(), () => null);
  if (branch !== null && at === commit) await write(dir, ["symbolic-ref", "HEAD", branch]);
  else await write(dir, ["update-ref", "--no-deref", "HEAD", commit]);
  await write(dir, ["update-ref", `refs/explore/read/${commit}`, commit]);
  return commit;
}

export interface NotCopied { path: string; why: string }
/** Parts of the repository that live elsewhere. They are not fetched, and are listed as not read. */
export async function notCopied(dir: string, commit: string): Promise<NotCopied[]> {
  const elsewhere = await withSource(dir, { commit, uncommitted: { changed: 0, untracked: 0 } }, async (s) => s.skipped.filter((x) => x.reason === "submodule").map((x) => ({ path: x.relPath, why: "a submodule: another repository" })));
  const pointers = await git(dir, ["grep", "-l", "-z", "-e", "^version https://git-lfs\\.github\\.com/spec/", commit]).catch((e: unknown) => { if (e instanceof GitFailure) return ""; throw e; }); // git fails when it finds none
  return [...elsewhere, ...pointers.split("\0").filter((p) => p !== "").map((p) => ({ path: p.slice(commit.length + 1), why: "a large file kept outside git" }))];
}
