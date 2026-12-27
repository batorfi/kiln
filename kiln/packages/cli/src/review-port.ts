// What a judge may read, and is told to read (r45 FR-010, repaired 2026-12-24): the specification and design of the feature, the files it changed, the files that use those, the files that those use themselves (a person's decision of 2026-12-27), and the rules of the project (a person's decision of 2026-12-24). Until then nobody worked this
// out: a judge on a model elsewhere was refused every file, and no judge was told what there is. Worked out once, when the step is made, and never widened while it runs.
import { lstat } from "node:fs/promises";
import { isAbsolute, join, relative, resolve } from "node:path";
import { readFile, realpath, stat } from "node:fs/promises";
import type { FindingPlace, JudgeFinding, ReviewApi, ReviewMaterial } from "#durable/types.ts";
import { ownNames } from "#explore/built.ts";
import { restrictedIn, vaultOf, type Restricted } from "#record/config/restricted.ts";
import { currentCommit, git } from "#scan/git.ts";
import { excludes, parseIgnoreFile } from "#scan/kilnignore.ts";
import { readerFor } from "#scan/lang/index.ts";
import { onDisk } from "#scan/source.ts";
import { readStructure } from "#scan/structure.ts";
import { withholdSecrets } from "#scan/secrets.ts";
import { inside, linesOf, markOf, MOST_BYTES } from "./place-service.ts";

/** Of each part of the list. What is over is counted and said. */
export const MOST_FILES = 300;
/** What the critics judge by: the constitution, the experience charter and the design system, as text. Pictures are not on the list. */
const RULES = /^\.specify\/memory\/(constitution\.md|experience-charter\.md|design-system\/.+\.(md|json))$/;
/** Whether the project keeps this file from KILN, by its `.kilnignore`. */
export const leftOutIn = (place: string) => async (path: string): Promise<boolean> => excludes(path, parseIgnoreFile((await onDisk(place).text(".kilnignore")) ?? "")) !== null;
/** Where whoever designs finds the same rules. A folder is named once, and what `.kilnignore` names is left out. */
export async function rulesIn(place: string): Promise<string[]> {
  const ignored = parseIgnoreFile((await onDisk(place).text(".kilnignore")) ?? ""), out = new Set<string>();
  for (const f of names(await git(place, ["ls-files", "-z", "--cached", "--others", "--exclude-standard", "--", ".specify/memory"]))) { const m = /^\.specify\/memory\/(?:(constitution\.md|experience-charter\.md)$|(design-system|experience-charter)\/.)/.exec(f); if (m && !ODD.test(f) && excludes(f, ignored) === null && (await lstat(join(place, f)).catch(() => null))?.isFile()) out.add(m[1] ? f : `.specify/memory/${m[2]}/`); }
  return [...out].sort();
}
const names = (out: string): string[] => out.split("\0").filter((n) => n !== "");
/** A name that could be read as another line of the list. */
const ODD = /[\u0000-\u001f\u007f\u0085\u2028\u2029]/;

async function baseOf(repo: string): Promise<string | null> {
  for (const ref of ["refs/remotes/origin/HEAD", "main", "master"]) { const c = await git(repo, ["rev-parse", "--verify", `${ref}^{commit}`]).then((x) => x.trim(), () => null); if (c) return c; }
  return null;
}

/** The files of a feature: from its own commits, not from those that a rebase brought in, and what is not committed yet. */
async function changedBy(repo: string, from: string | null): Promise<{ changed: string[]; unknown?: string }> {
  const waiting = names(await git(repo, ["status", "--porcelain", "-z", "--no-renames", "--untracked-files=all", "--", "."])).map((r) => r.slice(3));
  const head = await currentCommit(repo).catch(() => null), base = await baseOf(repo);
  const begins = from ?? (head && base ? await git(repo, ["merge-base", head, base]).then((x) => x.trim(), () => null) : null);
  // git names files from the top of the repository, and the workspace can be a folder in it
  const top = (await git(repo, ["rev-parse", "--show-prefix"])).trim(), here = (all: string[]): string[] => all.filter((n) => n.startsWith(top)).map((n) => n.slice(top.length));
  const own = head === null ? { unknown: "nothing is committed yet" } : from === null && begins === head ? { unknown: "it was not recorded where the feature began" } : await ownNames(repo, { head, admitted: begins, base });
  return "unknown" in own ? { changed: here(waiting), unknown: own.unknown } : { changed: here([...new Set([...own.names, ...waiting])]) };
}

/** `specs/042-billing/` for the feature `billing` or `042-billing`; otherwise the folder that Spec Kit names as the current one. */
async function specFolders(repo: string, feature: string, files: readonly string[], changed: readonly string[]): Promise<string[]> {
  const folders = [...new Set(files.map((f) => /^specs\/([^/]+)\//.exec(f)?.[1]).filter((x) => x !== undefined))];
  const named = folders.filter((d) => d === feature || d.replace(/^(\d{3,}|\d{8}-\d{6})-/, "") === feature);
  if (named.length > 0) return named.map((d) => `specs/${d}/`);
  const touched = folders.filter((d) => changed.some((f) => f.startsWith(`specs/${d}/`)));
  if (touched.length > 0) return touched.map((d) => `specs/${d}/`);
  try {
    const at = (JSON.parse((await onDisk(repo).text(".specify/feature.json")) ?? "{}") as { feature_directory?: unknown }).feature_directory;
    return typeof at === "string" && folders.includes(at.replace(/^specs\/|\/+$/g, "")) ? [`${at.replace(/\/+$/, "")}/`] : [];
  } catch { return []; }
}

async function materialOf(feature: string, workspace: string, from: string | null): Promise<ReviewMaterial> {
  const repo = resolve(workspace), disk = onDisk(repo);
  const rules = parseIgnoreFile((await disk.text(".kilnignore")) ?? "");
  const files = names(await git(repo, ["ls-files", "-z", "--cached", "--others", "--exclude-standard", "--", "."])), { changed: all, unknown } = await changedBy(repo, from);
  // A restricted page is not named either: its name can say what it holds (r56).
  const closed = new Map<string, Promise<Restricted>>(); let hidden = 0;
  const mayName = async (f: string): Promise<boolean> => {
    if (ODD.test(f) || excludes(f, rules) !== null) { hidden++; return false; }
    const v = vaultOf(join(repo, f));
    if (!v) return true;
    if (!closed.has(v.vault)) closed.set(v.vault, restrictedIn(v.vault));
    const yes = !(await closed.get(v.vault)!).paths.has(v.path);
    if (!yes) hidden++;
    return yes;
  };
  const changed: string[] = [], deleted: string[] = [];
  for (const f of all.sort()) {
    if (!(await mayName(f))) continue;
    const s = await lstat(join(repo, f)).catch(() => null); // a link is not followed: it can lead out of the repository
    if (s === null) deleted.push(f); else if (s.isFile()) changed.push(f);
  }
  const folders = await specFolders(repo, feature, files, changed), spec: string[] = [];
  for (const f of files) if (folders.some((d) => f.startsWith(d)) && (await mayName(f)) && (await lstat(join(repo, f)).catch(() => null))?.isFile()) spec.push(f);

  const touched = new Set([...changed, ...deleted].filter((f) => readerFor(f) !== undefined)), using: string[] = [], used: string[] = [];
  if (touched.size > 0) {
    // A file that was deleted is still what others import, so it stays in the list of names.
    const known = [...new Set([...files, ...touched])].filter((f) => !ODD.test(f)), regular = new Map<string, boolean>();
    for (const f of known) regular.set(f, touched.has(f) || (await lstat(join(repo, f)).catch(() => null))?.isFile() === true);
    const { imports } = await readStructure(disk, known.filter((f) => regular.get(f)).map((relPath) => ({ relPath, isDir: false })));
    for (const f of new Set(imports.filter((i) => i.files.some((x) => touched.has(x))).map((i) => i.file))) if (!touched.has(f) && !spec.includes(f) && (await mayName(f))) using.push(f);
    // only what a changed file names itself, not what stands behind that: this list is also what a model elsewhere may be given
    for (const f of new Set(imports.filter((i) => touched.has(i.file)).flatMap((i) => i.files))) if (!touched.has(f) && !spec.includes(f) && !using.includes(f) && regular.get(f) && (await mayName(f))) used.push(f);
  }
  const parts: [string, string[]][] = [["Specification and design", spec], ["Changed by this feature", changed.filter((f) => !spec.includes(f))], ["Files that use a changed file", using.sort()], ["Files that a changed file uses", used.sort()]];
  const own = parts.some(([, x]) => x.length > 0); // rules alone are nothing to judge
  const projectRules: string[] = [];
  for (const f of files) if (RULES.test(f) && !changed.includes(f) && (await lstat(join(repo, f)).catch(() => null))?.isFile() && (await mayName(f))) projectRules.push(f);
  parts.push(["The rules of the project, to judge by", projectRules]);
  const allowed = parts.flatMap(([, x]) => x.slice(0, MOST_FILES));
  const text = [
    `You judge the feature "${feature}". These are the files you may read with read-file. Read what your judgement needs; another file may be refused.`,
    ...parts.filter(([, x]) => x.length > 0).map(([title, x]) => `${title}:\n${x.slice(0, MOST_FILES).map((f) => `- ${f}`).join("\n")}${x.length > MOST_FILES ? `\n(${x.length - MOST_FILES} more are not listed: say that you have not seen them)` : ""}`),
    ...(deleted.length > 0 ? [`Deleted by this feature:\n${deleted.slice(0, MOST_FILES).map((f) => `- ${f}`).join("\n")}`] : []),
    ...(unknown ? [`KILN cannot tell which committed files this feature changed: ${unknown}. Say so in your judgement.`] : []),
    ...(hidden > 0 ? [`${hidden} file(s) are kept from you, because they are restricted or left out by a person. Say that you have not seen them.`] : []),
    ...(!own ? ["There is no file of this feature to judge. Say so, and do not approve."] : []),
  ].join("\n\n");
  return { files: allowed, text };
}

/** r44 T012 (FR-006, research R5): a place that a judge named, in the code as it stands when the verdict comes. A commit is named only where it holds the same lines. */
async function lookedUp(repo: string, head: string | null, p: FindingPlace): Promise<FindingPlace> {
  const file = (isAbsolute(p.file) ? relative(repo, p.file) : p.file).replace(/^(?:\.\/)+/, ""), at = inside(repo, file), named = { ...p, file: isAbsolute(p.file) && file.startsWith("..") ? p.file : file };
  if (typeof at !== "object") return { ...named, found: false, why: "no file" };
  if ((await stat(at.path)).size > MOST_BYTES) return named; // not looked up, and the brief says so
  const text = await readFile(at.path, "utf8"), all = linesOf(text), count = all.at(-1) === "" ? all.length - 1 : all.length; if (p.from > count) return { ...named, found: false, why: "no line", lines: count };
  const to = Math.min(p.to, count), mine = p.from === 0 ? all : all.slice(p.from - 1, to), was = head === null ? null : await git(repo, ["cat-file", "blob", `${head}:./${file}`], { plain: true }).then(linesOf, () => null);
  const safe = withholdSecrets(text, file).text === text; // a digest of a line with a password could be guessed
  return { ...named, to, found: true, ...(was && markOf(p.from === 0 ? was : was.slice(p.from - 1, to)) === markOf(mine) ? { commit: head! } : {}), ...(safe ? { mark: markOf(mine) } : {}) };
}
async function placed(workspace: string, findings: JudgeFinding[]): Promise<JudgeFinding[]> {
  const repo = await realpath(workspace).catch(() => resolve(workspace)), head = await currentCommit(repo).catch(() => null);
  return Promise.all(findings.map(async (f) => (f.places ? { ...f, places: await Promise.all(f.places.map((p) => lookedUp(repo, head, p).catch(() => p))) } : f)));
}

export const reviewPort: ReviewApi = {
  placed,
  start: (workspace) => currentCommit(workspace).catch(() => null),
  materialFor: (feature, workspace, from) => materialOf(feature, workspace, from).catch((e: unknown) => ({ files: [], text: `You judge the feature "${feature}". KILN could not work out its files (${e instanceof Error ? e.message.split("\n")[0] : "error"}), so there is nothing you can judge. Say so, and do not approve.` })),
};
