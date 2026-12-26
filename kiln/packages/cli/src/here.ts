// r44 T028 (FR-012, research R10): which factory or explore space a folder belongs to. Folders are compared by the one that git itself uses, so a second working copy of the same repository is recognised. Between several KILN does not guess: the person names one.
import { existsSync, realpathSync, statSync } from "node:fs";
import { basename, dirname, isAbsolute, join, relative, resolve, sep } from "node:path";
import { git } from "#scan/git.ts";
import { WorkshopStore } from "#server/factory-registry.ts";
import { named, thingsOf, whereIs, type Thing, type Where } from "./agent-things.ts";

export interface Repository { /** The folder that git itself uses. */ common: string; top: string; /** The folder inside the repository, "" or with a slash at its end. */ prefix: string }
const real = (p: string): string => { try { return realpathSync(p); } catch { return resolve(p); } };
export async function repositoryAt(folder: string): Promise<Repository | null> {
  const [common, top, prefix = ""] = await git(folder, ["rev-parse", "--path-format=absolute", "--git-common-dir", "--show-toplevel", "--show-prefix"]).then((t) => t.split("\n"), () => []);
  return common && top ? { common: real(common), top: real(top), prefix } : null;
}
export interface Found { t: Thing; at: Where; /** Where in the repository its own part begins. */ prefix: string }
export interface Here { repository: Repository | null; found: Found[]; all: Thing[]; /** Factories that do not run and that `kiln init` did not make: KILN cannot tell whether they are of this repository. */ unsure: string[] }

export async function thingsHere(folder: string, hostDir: string, configDir: string): Promise<Here> {
  const [repository, all] = await Promise.all([repositoryAt(folder), thingsOf(hostDir, configDir)]), unsure: string[] = []; if (!repository) return { repository, found: [], all, unsure };
  const copies = new Map<string, string>(); if (existsSync(join(hostDir, "workshop.sqlite"))) { const s = new WorkshopStore(hostDir); try { for (const t of all) { const c = s.ownCopy(t.key); if (c) copies.set(t.key, c.folder); } } finally { s.close(); } }
  const seen = await Promise.all(all.map(async (t): Promise<Found | null> => {
    let at: Where; try { at = await whereIs(t, hostDir, configDir); } catch { return null; } // its folder is gone
    const works = t.space ? t.space.repository : at.repo; if (works === null) { unsure.push(t.name); return null; }
    for (const f of [works, copies.get(t.key)]) { const r = f === undefined || !existsSync(f) ? null : await repositoryAt(f); if (r && r.common === repository.common) return { t, at, prefix: r.prefix }; }
    return null;
  }));
  const found = seen.filter((f) => f !== null), within = found.filter((f) => repository.prefix.startsWith(f.prefix)); return { repository, found: within.length > 0 ? within : found, all, unsure: unsure.sort() };
}

export type Which = { one: Found; /** Explore spaces of the same repository. */ also: string[] } | { several: string[]; kind: "factory" | "space" } | { none: "no repository" | "not known" } | { wrong: string };
/** A factory comes before an explore space of the same repository, because work goes on there. That is a rule and no guess: between two factories, or two spaces, the person says which. */
export function whichOf(h: Here, name?: string): Which {
  if (name !== undefined) {
    const t = named(h.found.map((f) => f.t), name); if (t) return { one: h.found.find((f) => f.t === t)!, also: [] };
    return { wrong: named(h.all, name) || h.all.some((x) => x.name.toLowerCase() === name.toLowerCase()) ? "elsewhere" : "unknown" };
  }
  if (!h.repository) return { none: "no repository" };
  const factories = h.found.filter((f) => f.t.kind === "factory"), spaces = h.found.filter((f) => f.t.kind === "space"), some = factories.length > 0 ? factories : spaces; if (some.length === 0) return { none: "not known" };
  if (some.length > 1) return { several: some.map((f) => (some.filter((g) => g.t.name.toLowerCase() === f.t.name.toLowerCase()).length > 1 ? f.t.key : f.t.name)), kind: some[0]!.t.kind };
  return { one: some[0]!, also: factories.length > 0 ? spaces.map((s) => s.t.name) : [] };
}

/** A file as KILN names it: from where the factory's own part of the repository begins. Null: it is outside of that. It can be a file that is not saved yet. */
export function fileIn(r: Repository, f: Pick<Found, "prefix">, path: string): string | null {
  let head = dirname(path), tail = [basename(path)]; while (!existsSync(head) && dirname(head) !== head) { tail.unshift(basename(head)); head = dirname(head); }
  const rel = relative(join(r.top, f.prefix), join(real(head), ...tail)); return rel === "" || rel === ".." || rel.startsWith(`..${sep}`) || isAbsolute(rel) ? null : rel.split(sep).join("/");
}
/** The folder that a file is in, or the nearest one that is there. */
export function folderOf(path: string): string { let at = path; while (!existsSync(at) || !statSync(at).isDirectory()) { const up = dirname(at); if (up === at) break; at = up; } return at; }
