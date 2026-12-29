// r63 T005 (FR-001, research R2): a feature's own copy of the project, on a branch of its own. The person's folder keeps its files, its branch and its changes.
// What is to be made is written down first and made afterwards, so that a kill in between neither makes a second one nor takes a branch that is somebody else's.
import { execFile } from "node:child_process";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { chmod, mkdir, rename, rm, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";

export class CopyError extends Error { override name = "CopyError"; }
// no hooks: they may lie in the project, and a step may just have changed them
const QUIET = ["-c", "core.hooksPath=/dev/null", "-c", "core.quotePath=false", "-c", "core.fsmonitor=false", "-c", "color.ui=false", "-c", "submodule.recurse=false"];
export function gitIn(cwd: string, args: string[], ms = 120_000, /** Only for an index beside the project. */ besides: { GIT_INDEX_FILE?: string } = {}): Promise<string> {
  const env = { ...Object.fromEntries(Object.entries(process.env).filter(([k]) => !/^GIT_/.test(k))), GIT_TERMINAL_PROMPT: "0", GIT_NO_REPLACE_OBJECTS: "1", GIT_GRAFT_FILE: "/dev/null", LC_ALL: "C", ...besides };
  return new Promise((yes, no) => { execFile("git", [...QUIET, ...args], { cwd, env, maxBuffer: 256 * 1024 * 1024, encoding: "utf8", timeout: ms }, (e, out, err) => (e ? no(new CopyError(`git ${args[0]} failed: ${(err || e.message).trim().slice(0, 500)}`)) : yes(out))); });
}
const orNull = (p: Promise<string>): Promise<string | null> => p.then((x) => x.trim() || null, () => null);
const has = (repo: string, ref: string): Promise<string | null> => orNull(gitIn(repo, ["rev-parse", "--verify", "--quiet", `${ref}^{commit}`]));

/** A name for a branch and a folder, from what people call the feature. */
export function shortName(title: string, otherwise: string): string {
  const words = (t: string): string => t.normalize("NFKD").replace(/\p{M}/gu, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
  const all = words(title) || words(otherwise) || "feature";
  return all.length <= 48 ? all : all.slice(0, 49).replace(/-[^-]*$/, "").slice(0, 48);
}

export interface Main { name: string; commit: string; /** The code host could be asked. Null: there is none. */ asked: boolean | null }
/** The main branch as it is now: what the code host has, or the person's own when that is further. */
export async function mainOf(repo: string, o: { ask?: boolean } = {}): Promise<Main> {
  if ((await orNull(gitIn(repo, ["rev-parse", "--git-dir"]))) === null) throw new CopyError("this project is not kept in Git, so a feature cannot get a copy of its own");
  const host = await orNull(gitIn(repo, ["remote", "get-url", "origin"])), named = (await orNull(gitIn(repo, ["symbolic-ref", "--short", "refs/remotes/origin/HEAD"])))?.replace(/^origin\//, "");
  for (const name of new Set([named, "main", "master"])) {
    if (!name) continue;
    const asked = host === null ? null : o.ask === false ? false : await gitIn(repo, ["fetch", "--quiet", "--no-tags", "origin", `+refs/heads/${name}:refs/remotes/origin/${name}`], 30_000).then(() => true, () => false);
    const mine = await has(repo, `refs/heads/${name}`), theirs = await has(repo, `refs/remotes/origin/${name}`);
    if (!mine && !theirs) continue;
    if (!mine || !theirs) return { name, commit: (mine ?? theirs)!, asked };
    const ahead = await gitIn(repo, ["merge-base", "--is-ancestor", theirs, mine]).then(() => true, () => false);
    return { name, commit: ahead ? mine : theirs, asked };
  }
  throw new CopyError((await has(repo, "HEAD")) ? "this project has neither a main nor a master branch to begin from" : "this project has no commit yet, so there is nothing to begin from");
}

export interface Copy { /** Where it is. */ place: string; branch: string; /** The commit it began at, and the branch that was of. */ base: string; baseName: string; /** The folder for the feature's documents, from the top of the project. */ documents: string }
const planOf = (place: string): string => `${place}.json`;
export const ownFolderOf = (place: string): string => `${place}.run`;
export function copyAt(place: string): Copy | null {
  try { const c = JSON.parse(readFileSync(planOf(place), "utf8")) as Copy; return typeof c.branch === "string" && typeof c.base === "string" && typeof c.documents === "string" ? { ...c, place } : null; } catch { return null; }
}
/** `specs/<number>-<name>`, numbered as Spec Kit was set up to do it. */
async function documentsFolder(repo: string, commit: string, name: string, now: Date): Promise<string> {
  const json = await orNull(gitIn(repo, ["show", `${commit}:.specify/init-options.json`]));
  let by: unknown; try { const o = JSON.parse(json ?? "{}") as Record<string, unknown>; by = o.feature_numbering ?? o.branch_numbering; } catch { /* as if it said nothing */ }
  if (by === "timestamp") return `specs/${now.toISOString().replace(/[-:]/g, "").replace("T", "-").slice(0, 15)}-${name}`;
  // also numbers of folders that the person has not committed: two features with one number would be confusing for ever
  const there = [...((await orNull(gitIn(repo, ["ls-tree", "-d", "--name-only", "-z", commit, "specs/"]))) ?? "").split("\0").map((p) => p.slice(6)), ...(existsSync(join(repo, "specs")) ? readdirSync(join(repo, "specs")) : [])];
  const last = Math.max(0, ...there.map((n) => Number(/^(\d{3,7})-/.exec(n)?.[1] ?? 0)));
  return `specs/${String(last + 1).padStart(3, "0")}-${name}`;
}
/** Makes the copy, or finds the one that an earlier attempt made. */
export async function makeCopy(repo: string, place: string, o: { feature: string; title: string; now?: Date; ask?: boolean }): Promise<Copy> {
  let c = copyAt(place);
  if (!c) {
    if (existsSync(place)) throw new CopyError("there is already a folder where the copy of this feature belongs, and KILN did not make it");
    const main = await mainOf(repo, o), name = shortName(o.title, o.feature);
    let branch = name;
    for (let n = 2; (await has(repo, `refs/heads/${branch}`)) ?? (await has(repo, `refs/remotes/origin/${branch}`)); n++) branch = `${name}-${n}`;
    c = { place, branch, base: main.commit, baseName: main.name, documents: await documentsFolder(repo, main.commit, name, o.now ?? new Date()) };
    await mkdir(dirname(place), { recursive: true, mode: 0o700 });
    await writeFile(`${planOf(place)}.new`, `${JSON.stringify(c)}\n`, { mode: 0o600 }); await rename(`${planOf(place)}.new`, planOf(place));
  }
  if (existsSync(join(place, ".git"))) {
    const on = await orNull(gitIn(place, ["symbolic-ref", "--short", "HEAD"]));
    if (on !== c.branch) throw new CopyError(`the copy of this feature is no longer on its branch ${c.branch}`);
  } else {
    const head = await has(repo, `refs/heads/${c.branch}`);
    if (head !== null && head !== c.base) throw new CopyError(`the branch ${c.branch} has other work on it, and the copy that belongs to it is gone`);
    await gitIn(repo, ["worktree", "prune"]); // an attempt that was cut off may have left its name behind
    await rm(place, { recursive: true, force: true }); // and a part of its files: only KILN's, because the plan above names this folder
    await gitIn(repo, ["worktree", "add", "--quiet", ...(head === null ? ["-b", c.branch, place, c.base] : [place, c.branch])]);
  }
  await chmod(place, 0o700);
  return c;
}
/** Files of the copy that no commit holds yet. What Git ignores does not count. */
export async function unsaved(place: string): Promise<string[]> { return (await gitIn(place, ["status", "--porcelain", "-z", "--no-renames", "--untracked-files=all"])).split("\0").filter(Boolean).map((l) => l.slice(3)); }
/** Takes the copy away, never the branch. With unsaved work it stays, and the names of the files come back. */
export async function removeCopy(repo: string, place: string): Promise<{ removed: boolean; unsaved: string[] }> {
  if (existsSync(join(place, ".git"))) {
    const open = await unsaved(place);
    if (open.length > 0) return { removed: false, unsaved: open };
    await gitIn(repo, ["worktree", "remove", place]);
  }
  await rm(ownFolderOf(place), { recursive: true, force: true }); await rm(planOf(place), { force: true });
  return { removed: true, unsaved: [] };
}
