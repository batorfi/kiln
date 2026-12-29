// From the rehearsal of 2026-12-29 (design g01f): what setup made on the factory's own branch is brought onto the main branch, as one commit, because every feature begins from main. Nothing is sent anywhere.
// Git's plumbing makes the commit beside the person's folder, so their files and what they have staged are not touched. Main moves only if it still stands where the person saw it.
import { mkdtemp, rm } from "node:fs/promises";
import { createHash } from "node:crypto";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { CopyError, gitIn, mainOf } from "./copies.ts";

export interface ToMain {
  /** The main branch, and the commit it would grow from. */
  name: string; from: string; /** The branch on which the files are now. */ branch: string | null;
  /** Those that main does not have, and the approved documents that are another text there. */
  files: { path: string; isNew: boolean }[];
  /** Files that main has with another text. They stay as they are there. */
  kept: string[];
  /** Of exactly this. Who says yes says it to this. */
  seen: string;
}
interface Found extends ToMain { entries: { path: string; mode: string; blob: string }[] }
/** Spec Kit's own places. Of `.claude/skills` only what is Spec Kit's. */
const PLACES = [".specify", ".pi", ".claude/skills"], isKit = (p: string): boolean => !p.startsWith(".claude/") || /^\.claude\/skills\/speckit[-.]/.test(p), NOTE = ".specify/feature.json", MEMORY = ".specify/memory/";
const lit = (paths: readonly string[]): string[] => paths.map((p) => `:(literal)${p}`), listed = (out: string): string[] => out.split("\0").filter(Boolean);
async function treeOf(at: string, commit: string): Promise<Map<string, { mode: string; blob: string }>> {
  return new Map(listed(await gitIn(at, ["ls-tree", "-r", "-z", commit, "--", ...PLACES])).map((l) => { const [head, path] = [l.slice(0, l.indexOf("\t")), l.slice(l.indexOf("\t") + 1)], [mode, , blob] = head.split(" "); return [path, { mode: mode!, blob: blob! }]; }));
}
/** `approved`: documents that a person has approved, by path. Only of these the text of the folder counts: a draft that lies there beside them is nobody's word yet. */
async function find(at: string, approved: readonly string[], write: boolean): Promise<Found> {
  const main = await mainOf(at, { ask: false }), branch = (await gitIn(at, ["symbolic-ref", "--quiet", "--short", "HEAD"]).catch(() => "")).trim() || null;
  const [there, head, inFolder] = await Promise.all([treeOf(at, main.commit), treeOf(at, "HEAD"), gitIn(at, ["ls-files", "--cached", "--others", "--exclude-standard", "-z", "--", ...PLACES]).then(listed)]);
  const mine = new Map([...head].filter(([p]) => isKit(p) && p !== NOTE)), fresh = [...new Set(inFolder)].filter((p) => isKit(p) && p !== NOTE && (approved.includes(p) || (!head.has(p) && !p.startsWith(MEMORY))));
  for (const p of fresh) { // a file that is gone, or a link: whatever Git would not take as a plain file is left out
    const blob = (await gitIn(at, ["hash-object", ...(write ? ["-w"] : []), "--", p]).catch(() => "")).trim(), stage = (await gitIn(at, ["ls-files", "--stage", "-z", "--", ...lit([p])])).slice(0, 6);
    if (blob) mine.set(p, { mode: stage === "100755" || /\.sh$/.test(p) ? "100755" : "100644", blob }); else mine.delete(p);
  }
  const entries: Found["entries"] = [], files: ToMain["files"] = [], kept: string[] = [];
  for (const [path, e] of [...mine].sort(([a], [b]) => (a < b ? -1 : 1))) { const old = there.get(path); if (e.mode === "120000" || e.mode === "160000" || old?.blob === e.blob) continue; if (old && !approved.includes(path)) { kept.push(path); continue; } entries.push({ path, ...e }); files.push({ path, isNew: !old }); }
  const seen = createHash("sha256").update(JSON.stringify([main.name, main.commit, entries])).digest("hex").slice(0, 16);
  return { name: main.name, from: main.commit, branch, files, kept, seen, entries };
}
export async function lookToMain(at: string, approved: readonly string[]): Promise<ToMain> { const { entries: _, ...x } = await find(at, approved, false); return x; }

/** One commit on main with these files. It throws in words, and then nothing has changed. */
export async function bringToMain(at: string, approved: readonly string[], o: { seen: string; subject: string; body?: string }): Promise<{ commit: string; name: string; files: number }> {
  const f = await find(at, approved, true); if (f.seen !== o.seen) throw new CopyError("the files or the main branch have changed since you looked. Look again"); if (f.entries.length === 0) throw new CopyError(`${f.name} has all of it already`);
  const ref = `refs/heads/${f.name}`, was = (await gitIn(at, ["rev-parse", "--verify", "--quiet", `${ref}^{commit}`]).catch(() => "")).trim();
  if (was && was !== f.from) await gitIn(at, ["merge-base", "--is-ancestor", was, f.from]).catch(() => { throw new CopyError(`your ${f.name} and the one of the code host have gone different ways. Bring them together first`); });
  const own = await mkdtemp(join(tmpdir(), "kiln-main-")), index = join(own, "index"); let made: string;
  try {
    await gitIn(at, ["read-tree", `--index-output=${index}`, f.from], 120_000, { GIT_INDEX_FILE: index });
    for (const e of f.entries) await gitIn(at, ["update-index", "--add", "--cacheinfo", `${e.mode},${e.blob},${e.path}`], 120_000, { GIT_INDEX_FILE: index });
    const tree = (await gitIn(at, ["write-tree"], 120_000, { GIT_INDEX_FILE: index })).trim(); made = (await gitIn(at, ["commit-tree", tree, "-p", f.from, "-m", o.subject, ...(o.body ? ["-m", o.body] : [])])).trim();
  } finally { await rm(own, { recursive: true, force: true }); }
  // where main is open in a folder, its files have to come along. Git refuses that by itself when something of the person's would be lost
  const open = (await gitIn(at, ["worktree", "list", "--porcelain", "-z"])).split("\0\0").find((w) => w.split("\0").includes(`branch ${ref}`))?.split("\0").find((l) => l.startsWith("worktree "))?.slice(9);
  if (open !== undefined) {
    const now = (await gitIn(open, ["rev-parse", "HEAD"])).trim(); if (now !== was) throw new CopyError(`${f.name} has moved on since you looked. Look again`);
    await gitIn(open, ["merge", "--quiet", "--ff-only", "--no-autostash", made]).catch((e: Error) => { throw new CopyError(/would be overwritten/.test(e.message) ? `the folder in which ${f.name} is open has files of the same name that are in no commit. Commit them or move them away first: ${[...e.message.matchAll(/^\t(.+)$/gm)].map((m) => m[1]).slice(0, 5).join(", ")}` : `${f.name} could not take it in: ${e.message.slice(0, 200)}`); });
  } else await gitIn(at, ["update-ref", "-m", "kiln: what setup made", ref, made, was || "0".repeat(made.length)]).catch(() => { throw new CopyError(`${f.name} has moved on since you looked. Look again`); });
  return { commit: made, name: f.name, files: f.entries.length };
}
