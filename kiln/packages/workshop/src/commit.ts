// r63 T019 (FR-017, research R10): a commit that KILN makes on a feature's branch. Each step has one at most: its name stands in the last lines, so after a crash the commit is found and not made again.
// Git's hooks are not run: they can lie in the project, where a worker may just have changed them, and they would run without containment. The person's name and signature are as Git is set up.
import { lstat, readdir } from "node:fs/promises";
import { join } from "node:path";
import { CopyError, gitIn, type Copy } from "./copies.ts";
import { mainIn, openConflicts, stillMarked, together } from "./publish.ts";

export interface ToCommit {
  /** Files and folders, from the top of the project. Nothing else goes into the commit. */
  paths: string[];
  /** Of these files and folders, what stays out of it. */
  without?: string[];
  subject: string; body?: string;
  feature: string;
  /** Once on a branch: the gate and its round, or the task. */
  step: string;
  /** Steps whose work goes in with this one. */
  also?: string[];
  /** In place of the last commit, with its parents. */
  amend?: true;
}
export interface Committed { commit: string; /** False: it was there already, or nothing had changed. */ made: boolean; files: string[] }
const clean = (s: string): string => s.replace(/[\x00-\x1f\x7f]+/g, " ").trim();
/** The commit of this step, if the branch has it. */
export async function commitOf(copy: Pick<Copy, "place" | "base">, step: string): Promise<string | null> {
  const all = await gitIn(copy.place, ["log", "--format=%H%x00%(trailers:key=KILN-Step,valueonly,separator=%x2C)", `${copy.base}..HEAD`]);
  for (const l of all.split("\n")) { const [commit, steps] = l.split("\0"); if (steps?.split(",").some((x) => x.trim() === clean(step))) return commit!; }
  return null;
}
/** The commits of these steps, by step. */
export async function commitsOf(copy: Pick<Copy, "place" | "base">, steps: readonly string[]): Promise<Record<string, string>> {
  const out: Record<string, string> = {}, want = new Set(steps.map(clean)); if (want.size === 0) return out;
  for (const l of (await gitIn(copy.place, ["log", "--format=%H%x00%(trailers:key=KILN-Step,valueonly,separator=%x2C)", `${copy.base}..HEAD`])).split("\n")) { const [commit, all] = l.split("\0"); for (const x of (all ?? "").split(",").map((y) => y.trim())) if (want.has(x)) out[x] ??= commit!; } return out;
}
/** What is changed in the copy and not committed, ignored files left out. */
export async function changedIn(place: string): Promise<{ path: string; isNew: boolean }[]> {
  const all = (await gitIn(place, ["status", "--porcelain", "-z", "--no-renames", "--untracked-files=all", "--ignore-submodules=all"])).split("\0").filter(Boolean); return all.map((l) => ({ path: l.slice(3), isNew: l.startsWith("??") }));
}
const MOST_FILES = 2000;
/** Takes these changes back. A folder with Git data of its own ends in "/": Git does not take it away, and neither does KILN. */
async function asCommitted(place: string, some: readonly { path: string; isNew: boolean }[]): Promise<void> {
  const old = some.filter((x) => !x.isNew).map((x) => `:(literal)${x.path}`), fresh = some.filter((x) => x.isNew && !x.path.endsWith("/")).map((x) => `:(literal)${x.path}`);
  for (let i = 0; i < old.length; i += 500) await gitIn(place, ["checkout", "--quiet", "HEAD", "--", ...old.slice(i, i + 500)]);
  for (let i = 0; i < fresh.length; i += 500) await gitIn(place, ["clean", "-fdq", "--", ...fresh.slice(i, i + 500)]);
}
/** The same for files by name: only what is changed now, and nothing else in the copy. */
export async function putBack(place: string, paths: readonly string[]): Promise<void> { const want = new Set(paths); await gitIn(place, ["reset", "--quiet"]); await asCommitted(place, (await changedIn(place)).filter((x) => want.has(x.path))); }
/** r63 T032 (R10): the commit of a task. Of what is changed only what `mine` says goes in; the rest is put back, whoever made it, and named. */
export async function commitTask(copy: Pick<Copy, "place" | "base" | "branch">, c: Omit<ToCommit, "paths">, mine: (path: string) => boolean, /** Writes what KILN itself adds to this commit, and names it. */ besides?: () => Promise<string[]>): Promise<Committed & { putBack: string[] }> {
  const there = await commitOf(copy, c.step); if (there) return { ...(await commitStep(copy, { ...c, paths: ["."] })), putBack: [] };
  await gitIn(copy.place, ["reset", "--quiet"]);
  const all = await changedIn(copy.place), own = all.filter((x) => mine(x.path)), other = all.filter((x) => !mine(x.path)); if (own.length > MOST_FILES) throw new CopyError(`this step changed ${own.length} files; more than ${MOST_FILES} are no single step`);
  await asCommitted(copy.place, other);
  // r63 T040: the commit before holds both sides of a conflict. This one takes its place, so that no commit of the branch has the marks
  const open = await openConflicts(copy.place); if (open.length > 0) {
    const left = await stillMarked(copy.place, open); if (left.length > 0) throw new CopyError(`both sides still stand in ${left.join(", ")}: the conflict with main is not settled`);
    const main = await mainIn(copy); return { ...(await commitStep(copy, { ...c, paths: own.length > 0 ? own.map((x) => x.path) : open, also: [...(c.also ?? []), ...(main ? [`main:${main}`] : [])], amend: true })), putBack: other.map((x) => x.path) };
  }
  if (own.length === 0) return { commit: (await gitIn(copy.place, ["rev-parse", "HEAD"])).trim(), made: false, files: [], putBack: other.map((x) => x.path) };
  return { ...(await commitStep(copy, { ...c, paths: [...own.map((x) => x.path), ...((await besides?.()) ?? [])] })), putBack: other.map((x) => x.path) };
}
/** The branch goes back to a commit. What was there stays under `refs/kiln/<name>`, with what was not committed as a last commit of its own. Done again after a crash it changes nothing.
 * `published`: the commits are on the code host already, and nothing is pushed there by force. Then a new commit takes the work back instead, and what main brought stays. */
export async function setAside(copy: Pick<Copy, "place" | "base" | "branch">, o: { to: string; name: string; feature?: string; published?: boolean }): Promise<void> {
  const ref = `refs/kiln/${o.name.replace(/[^A-Za-z0-9_-]+/g, "-")}`, on = (await gitIn(copy.place, ["symbolic-ref", "--short", "HEAD"]).catch(() => "")).trim(); if (on !== copy.branch) throw new CopyError(`the copy of this feature is no longer on its branch ${copy.branch}`);
  await gitIn(copy.place, ["merge-base", "--is-ancestor", o.to, "HEAD"]).catch(() => { throw new CopyError("the safe point is not on the branch of this feature"); });
  if (!(await gitIn(copy.place, ["rev-parse", "--verify", "--quiet", ref]).catch(() => "")).trim()) {
    await gitIn(copy.place, ["reset", "--quiet"]); const left = (await changedIn(copy.place)).filter((x) => !x.path.endsWith("/")).map((x) => `:(literal)${x.path}`); let last = "HEAD";
    if (left.length > 0) { for (let i = 0; i < left.length; i += 500) await gitIn(copy.place, ["add", "--all", "--", ...left.slice(i, i + 500)]); const tree = (await gitIn(copy.place, ["write-tree"])).trim(); last = (await gitIn(copy.place, ["commit-tree", tree, "-p", "HEAD", "-m", "Not finished when this attempt was set aside"])).trim(); }
    await gitIn(copy.place, ["update-ref", ref, last]);
  }
  if (o.published) {
    const step = `aside:${o.name}`; if ((await commitOf(copy, step)) === null) {
      const main = await mainIn(copy), had = main !== null && (await gitIn(copy.place, ["merge-base", "--is-ancestor", main, o.to]).then(() => true, () => false)), t = main === null || had ? { tree: `${o.to}^{tree}`, conflicts: [] } : await together(copy.place, o.to, main); if (t.conflicts.length > 0) throw new CopyError(`the safe point and the newest main conflict in ${t.conflicts.join(", ")}`);
      const back = (await gitIn(copy.place, ["commit-tree", t.tree, "-p", "HEAD", "-m", "Take back what was built, to build it again", "-m", `${o.feature ? `KILN-Feature: ${clean(o.feature)}\n` : ""}KILN-Step: ${step}`])).trim(); await gitIn(copy.place, ["reset", "--quiet", "--hard", back]);
    } else await gitIn(copy.place, ["reset", "--quiet", "--hard", "HEAD"]);
  } else await gitIn(copy.place, ["reset", "--quiet", "--hard", o.to]);
  const fresh = (await changedIn(copy.place)).filter((x) => x.isNew && !x.path.endsWith("/")).map((x) => `:(literal)${x.path}`);
  for (let i = 0; i < fresh.length; i += 500) await gitIn(copy.place, ["clean", "-fdq", "--", ...fresh.slice(i, i + 500)]);
}
/** A folder with Git data of its own inside the copy: Git would keep it as a project of its own, and look into it with the settings that lie there. */
async function foreignGit(at: string, deep = 0): Promise<string | null> {
  const s = await lstat(at).catch(() => null); if (!s?.isDirectory() || deep > 40) return null;
  for (const e of await readdir(at, { withFileTypes: true })) { if (e.name.toLowerCase() === ".git") return at; if (e.isDirectory()) { const f = await foreignGit(join(at, e.name), deep + 1); if (f) return f; } } return null;
}
export async function commitStep(copy: Pick<Copy, "place" | "base" | "branch">, c: ToCommit): Promise<Committed> {
  const on = (await gitIn(copy.place, ["symbolic-ref", "--short", "HEAD"]).catch(() => "")).trim(); if (on !== copy.branch) throw new CopyError(`the copy of this feature is no longer on its branch ${copy.branch}`);
  const filesOf = async (commit: string): Promise<string[]> => (await gitIn(copy.place, ["show", "--format=", "--name-only", "--no-renames", "-z", commit])).split("\0").filter(Boolean);
  const there = await commitOf(copy, c.step); if (there) return { commit: there, made: false, files: await filesOf(there) };
  if (c.paths.length === 0 || c.paths.some((p) => p === "" || p.startsWith("/") || p.split("/").includes(".."))) throw new CopyError("a commit names the files that belong to it");
  for (const p of c.paths) { const f = await foreignGit(join(copy.place, p)); if (f) throw new CopyError("a folder of this step has Git data of its own, so KILN does not commit it"); }
  await gitIn(copy.place, ["reset", "--quiet"]); // what an attempt before a crash had put on the list. The files stay as they are
  const spec = [...c.paths.map((p) => `:(literal)${p}`), ...(c.without ?? []).map((p) => `:(exclude,literal)${p}`)], changed = (await gitIn(copy.place, ["status", "--porcelain", "-z", "--no-renames", "--untracked-files=all", "--ignore-submodules=all", "--", ...spec])).split("\0").filter(Boolean);
  const head = async (): Promise<string> => (await gitIn(copy.place, ["rev-parse", "HEAD"])).trim(); if (changed.length === 0 && !c.amend) return { commit: await head(), made: false, files: [] };
  await gitIn(copy.place, ["add", "--all", "--", ...spec]);
  const tail = [`KILN-Feature: ${clean(c.feature)}`, ...[c.step, ...(c.also ?? [])].map((x) => `KILN-Step: ${clean(x)}`)].join("\n");
  await gitIn(copy.place, ["commit", "--quiet", "--no-verify", "--cleanup=whitespace", ...(c.amend ? ["--amend", "--allow-empty"] : []), "-m", clean(c.subject).slice(0, 200) || "A step of KILN", ...(c.body?.trim() ? ["-m", c.body.trim()] : []), "-m", tail]);
  const commit = await head(); return { commit, made: true, files: await filesOf(commit) };
}
