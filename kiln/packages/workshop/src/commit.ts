// r63 T019 (FR-017, research R10): a commit that KILN makes on a feature's branch. Each step has one at most: its name stands in the last lines, so after a crash the commit is found and not made again.
// Git's hooks are not run: they can lie in the project, where a worker may just have changed them, and they would run without containment. The person's name and signature are as Git is set up.
import { lstat, readdir } from "node:fs/promises";
import { join } from "node:path";
import { CopyError, gitIn, type Copy } from "./copies.ts";

export interface ToCommit {
  /** Files and folders, from the top of the project. Nothing else goes into the commit. */
  paths: string[];
  subject: string; body?: string;
  feature: string;
  /** Once on a branch: the gate and its round, or the task. */
  step: string;
}
export interface Committed { commit: string; /** False: it was there already, or nothing had changed. */ made: boolean; files: string[] }
const clean = (s: string): string => s.replace(/[\x00-\x1f\x7f]+/g, " ").trim();
/** The commit of this step, if the branch has it. */
export async function commitOf(copy: Pick<Copy, "place" | "base">, step: string): Promise<string | null> {
  const all = await gitIn(copy.place, ["log", "--format=%H%x00%(trailers:key=KILN-Step,valueonly,separator=%x2C)", `${copy.base}..HEAD`]);
  for (const l of all.split("\n")) { const [commit, steps] = l.split("\0"); if (steps?.split(",").some((x) => x.trim() === clean(step))) return commit!; }
  return null;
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
  const spec = c.paths.map((p) => `:(literal)${p}`), changed = (await gitIn(copy.place, ["status", "--porcelain", "-z", "--no-renames", "--untracked-files=all", "--", ...spec])).split("\0").filter(Boolean);
  const head = async (): Promise<string> => (await gitIn(copy.place, ["rev-parse", "HEAD"])).trim(); if (changed.length === 0) return { commit: await head(), made: false, files: [] };
  await gitIn(copy.place, ["add", "--all", "--", ...spec]);
  const tail = [`KILN-Feature: ${clean(c.feature)}`, `KILN-Step: ${clean(c.step)}`].join("\n");
  await gitIn(copy.place, ["commit", "--quiet", "--no-verify", "--cleanup=whitespace", "-m", clean(c.subject).slice(0, 200) || "A step of KILN", ...(c.body?.trim() ? ["-m", c.body.trim()] : []), "-m", tail]);
  const commit = await head(); return { commit, made: true, files: await filesOf(commit) };
}
