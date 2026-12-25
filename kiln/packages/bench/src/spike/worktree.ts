// r35 T013 (FR-002, FR-023, research.md R5): a spike's own folder and branch. The person's clone keeps its files, its branch and its uncommitted changes. KILN commits what is in the folder before
// each run, without the repository's hooks, and marks each commit: that mark is how the guard knows the code later.
import { execFile } from "node:child_process";
import { existsSync, lstatSync, readdirSync, statSync } from "node:fs";
import { chmod, mkdir } from "node:fs/promises";
import { dirname, join } from "node:path";
import { SpikeError } from "./records.ts";

/** The same word as in `workshop/src/spike-guard.ts`; a test holds them together. */
export const MARK = "KILN-Spike";
const QUIET = ["-c", "core.hooksPath=/dev/null", "-c", "core.quotePath=false", "-c", "core.fsmonitor=false", "-c", "commit.gpgsign=false", "-c", "color.ui=false", "-c", "advice.detachedHead=false", "-c", "submodule.recurse=false"];
export function git(cwd: string, ...args: string[]): Promise<string> {
  const env = { ...Object.fromEntries(Object.entries(process.env).filter(([k]) => !/^GIT_/.test(k))), GIT_TERMINAL_PROMPT: "0", GIT_NO_REPLACE_OBJECTS: "1", GIT_GRAFT_FILE: "/dev/null", LC_ALL: "C" }; // a command can tell git to show another object in the place of one: what is looked at is what is there
  return new Promise((resolve, reject) => { execFile("git", [...QUIET, ...args], { cwd, env, maxBuffer: 256 * 1024 * 1024, encoding: "utf8" }, (e, out, err) => (e ? reject(new SpikeError(`git ${args[0]} failed: ${(err || e.message).trim().slice(0, 500)}`)) : resolve(out))); });
}
const orNull = (p: Promise<string>): Promise<string | null> => p.then((x) => x.trim(), () => null);

export interface Begin { base: string; baseName: string; /** Changes in the person's clone that the spike does not have. */ uncommitted: number }
/** Where a spike begins: the main branch as this clone has it. */
export async function beginAt(repo: string): Promise<Begin> {
  if ((await orNull(git(repo, "rev-parse", "--git-dir"))) === null) throw new SpikeError(`${repo} is not a git repository`);
  const named = (await orNull(git(repo, "symbolic-ref", "--short", "refs/remotes/origin/HEAD")))?.replace(/^origin\//, "");
  for (const name of [...new Set([named, "main", "master"])]) {
    const base = name ? await orNull(git(repo, "rev-parse", "--verify", "--quiet", `refs/heads/${name}^{commit}`)) : null;
    if (base) return { base, baseName: name!, uncommitted: (await git(repo, "status", "--porcelain", "-z")).split("\0").filter((l) => /^.. ./.test(l)).length };
  }
  throw new SpikeError((await orNull(git(repo, "rev-parse", "--verify", "--quiet", "HEAD"))) ? "this repository has neither a main nor a master branch to begin from" : "this repository has no commits yet, so there is nothing to begin from");
}
/** `spike/<name>`, always: the guard goes by it. */
export async function branchName(repo: string, name: string): Promise<string> {
  const branch = `spike/${name.replace(/^spike\//, "")}`;
  if ((await orNull(git(repo, "check-ref-format", "--branch", branch))) === null) throw new SpikeError(`"${name}" cannot be a branch's name`);
  if (await orNull(git(repo, "rev-parse", "--verify", "--quiet", `refs/heads/${branch}`))) throw new SpikeError(`there is a branch ${branch} already`);
  return branch;
}
export async function addWorktree(repo: string, folder: string, branch: string, base: string): Promise<void> {
  if (existsSync(folder)) throw new SpikeError(`${folder} exists already`);
  await mkdir(dirname(folder), { recursive: true, mode: 0o700 });
  await git(repo, "worktree", "add", "--quiet", "-b", branch, folder, base);
  await chmod(folder, 0o700);
}

/** Larger than this, a file is left out of KILN's commits: they stay in the person's repository. */
const LARGEST = 20 * 1024 * 1024;
export interface Saved { commit: string; files: number; /** Too large to commit. */ leftOut: string[] }
async function mustBeHere(folder: string, branch: string): Promise<void> {
  if (!existsSync(join(folder, ".git"))) throw new SpikeError(`the spike's folder is gone: ${folder}. What was committed is on the branch ${branch}`);
  const on = await orNull(git(folder, "symbolic-ref", "HEAD"));
  if (on !== `refs/heads/${branch}`) throw new SpikeError(`the spike's folder is no longer on its branch ${branch}, but on ${on?.replace("refs/heads/", "") ?? "a single commit"}. Go back to it first: git switch ${branch}`);
}
/** Everything in the folder that git does not ignore, as one marked commit. Nothing changed: the commit that is there. */
export async function save(folder: string, branch: string, id: string, what: string): Promise<Saved> {
  await mustBeHere(folder, branch);
  const large = (await git(folder, "ls-files", "-z", "--others", "--modified", "--exclude-standard")).split("\0").filter((f) => { if (f === "") return false; try { const s = lstatSync(join(folder, f)); return s.isFile() && s.size > LARGEST; } catch { return false; } });
  await git(folder, "add", "-A", "--", ".", ...large.map((f) => `:(exclude,top,literal)${f}`));
  const files = (await git(folder, "diff", "--cached", "--name-only", "-z")).split("\0").filter(Boolean).length;
  if (files > 0) {
    const who = (await orNull(git(folder, "var", "GIT_AUTHOR_IDENT"))) === null ? ["-c", "user.name=KILN", "-c", "user.email=spike@kiln.invalid"] : [];
    await git(folder, ...who, "commit", "--quiet", "--no-verify", "-m", what, "-m", `${MARK}: ${id}`);
  }
  return { commit: (await git(folder, "rev-parse", "HEAD")).trim(), files, leftOut: large };
}
/** Files that differ from a commit: committed since, or not yet. */
export async function changedSince(folder: string, commit: string): Promise<string[]> {
  const [tracked, fresh] = await Promise.all([git(folder, "diff", "--name-only", "-z", "--no-ext-diff", commit), git(folder, "ls-files", "-z", "--others", "--exclude-standard")]);
  return [...new Set([...tracked.split("\0"), ...fresh.split("\0")])].filter(Boolean).sort();
}
/** The files that were there when a spike began and that it changed: what its result rests on. A page's list of code has no room for a name with these marks in it. */
export async function restsOn(repo: string, base: string, branch: string, most = 20): Promise<string[]> {
  return (await git(repo, "diff", "--name-only", "-z", "--no-renames", "--no-ext-diff", "--diff-filter=MDT", `${base}..refs/heads/${branch}`)).split("\0").filter((f) => f !== "" && !/["',[\]\p{C}]/u.test(f)).slice(0, most);
}
/** The branch stays. What git ignored in the folder goes. */
export async function removeWorktree(repo: string, folder: string): Promise<void> {
  if ((await git(repo, "worktree", "list", "--porcelain", "-z")).split("\0").some((l) => l.startsWith("worktree ") && same(l.slice(9), folder))) await git(repo, "worktree", "remove", "--force", folder);
}
const same = (a: string, b: string): boolean => { if (a === b) return true; try { const [x, y] = [statSync(a), statSync(b)]; return x.ino === y.ino && x.dev === y.dev; } catch { return a.endsWith(b) || b.endsWith(a); } };

export interface Branch { branch: string; commit: string; at: number; commits: number; /** Of what only this branch holds. */ bytes: number }
export async function spikeBranches(repo: string): Promise<Branch[]> {
  const rows = (await git(repo, "for-each-ref", "--sort=committerdate", "--format=%(objectname) %(committerdate:unix) %(refname:short)", "refs/heads/spike/")).split("\n").filter(Boolean), out: Branch[] = [];
  const { base } = await beginAt(repo);
  for (const l of rows) {
    const [commit, at, ...name] = l.split(" ");
    out.push({ branch: name.join(" "), commit: commit!, at: Number(at) * 1000, commits: Number(await git(repo, "rev-list", "--count", commit!, `^${base}`)), bytes: Number(await git(repo, "rev-list", "--objects", "--disk-usage", commit!, `^${base}`)) });
  }
  return out;
}
export async function deleteBranch(repo: string, branch: string): Promise<void> {
  if (!branch.startsWith("spike/")) throw new SpikeError(`${branch} is not a spike's branch`);
  await git(repo, "branch", "--quiet", "-D", "--", branch);
}
/** How large a named file or folder of the spike is. */
export function sizeOf(path: string): number {
  const s = lstatSync(path);
  return s.isDirectory() ? readdirSync(path).reduce((n, f) => n + sizeOf(join(path, f)), 0) : s.size;
}
