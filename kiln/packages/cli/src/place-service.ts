// r44 T004 to T008 (FR-001 to FR-005, FR-007, research R1 to R4): a place in the code, as every page shows it, and how it opens in Zed. The server gives each place a sealed text; a page sends that text back and nothing else, so it can open only what KILN cited.
// Opening changes nothing: not the record, not the repository, no gate.
import { createCipheriv, createDecipheriv, createHash, createHmac, randomBytes } from "node:crypto";
import { existsSync, realpathSync, statSync } from "node:fs";
import { readFile } from "node:fs/promises";
import { homedir } from "node:os";
import { basename, dirname, isAbsolute, join, relative, resolve, sep } from "node:path";
import { git } from "#scan/git.ts";
import { placeOf, type CodePlaceRef } from "#scan/claims-changed.ts";
import { printable, withholdSecrets } from "#scan/secrets.ts";
import { WorkshopStore } from "#server/factory-registry.ts";
import type { Route } from "#server/http.ts";
import { Fault } from "./confirm.ts";
import { findZed, startZed } from "./editor.ts";
import { act, look, only, query, text, type Fields } from "./web-acts.ts";

/** `work`: the factory's copy, where its features are built. `own`: the person's. */
export type Copy = "work" | "own";
/** `from` 0 is the whole file. Without `commit` and `mark` nothing was cited but the file. */
export interface Cite { file: string; from: number; to: number; commit?: string; /** Of lines that no commit holds: how they read, as a digest. */ mark?: string }
export interface Origin { /** Whose copy a person can name: `factory:<id>` or `space:<id>`. */ about: string; /** The repository that KILN read. */ repo: string; /** The person's copy, as far as KILN knows it. */ own: string | null; copy: Copy }
export interface Shown { file: string; from: number; to: number; copy: Copy; seal: string }
type Sealed = Cite & Origin;
export type Standing = { state: "same" } | { state: "moved"; line: number } | { state: "changed"; then: string[]; now: string[] } | { state: "gone" | "cannot compare" | "no copy" | "outside" };
export type Opened = { state: "opened"; line: number; copy: Copy } | Exclude<Standing, { state: "same" }> | { state: "no editor" } | { state: "failed"; why: string };

export const MOST_BYTES = 4 * 1024 * 1024; // of a file that KILN compares
const MOST_LINES = 120, FEW = 5;
export const linesOf = (t: string): string[] => t.replace(/\r\n?/g, "\n").split("\n");
/** How lines read, without what they say. */
export const markOf = (lines: readonly string[]): string => createHash("sha256").update(lines.join("\n")).digest("hex").slice(0, 32);

/** A file inside a folder, with every link followed. `outside`: it leads out, or into git's own folder. */
export function inside(folder: string, file: string): { path: string } | "gone" | "outside" {
  let root: string; try { root = realpathSync(folder); } catch { return "gone"; }
  const path = resolve(root, file), under = (p: string): boolean => { const r = relative(root, p); return r !== "" && r !== ".." && !r.startsWith(`..${sep}`) && !isAbsolute(r) && !r.split(sep).some((x) => x.toLowerCase() === ".git"); };
  if (file === "" || isAbsolute(file) || /[\x00-\x1f\x7f]/.test(file) || !under(path)) return "outside";
  try { const real = realpathSync(path); return !under(real) ? "outside" : statSync(real).isFile() ? { path } : "gone"; } catch { return "gone"; }
}
const read = async (path: string): Promise<string | null> => (statSync(path).size > MOST_BYTES ? null : readFile(path, "utf8").catch(() => null));

/** Whether a commit has a file. A repository can be a folder in a larger one: its own name for the file comes first. */
const holds = async (repo: string, commit: string, file: string): Promise<boolean> => { const has = (name: string): Promise<boolean> => git(repo, ["cat-file", "-e", `${commit}:${name}`], { plain: true }).then(() => true, () => false); return (await has(`./${file}`)) || has(file); };
/** The repository that a factory's copy was made from. Null: KILN made that one too (`<id>-origin`), or it cannot be told. */
export async function ownCopyOf(repo: string): Promise<string | null> {
  const [common = "", prefix = ""] = await git(repo, ["rev-parse", "--path-format=absolute", "--git-common-dir", "--show-prefix"]).then((t) => t.split("\n"), () => []); if (basename(common) !== ".git") return null;
  const top = dirname(common), made = basename(dirname(top)) === "factories" && top.endsWith("-origin"); const own = join(top, prefix); return made || !existsSync(own) ? null : own;
}

export interface PlaceDeps { hostDir: string; me: () => string; /** A test plays them. */ zed?: () => string | null; start?: typeof startZed }
export class PlaceService {
  private readonly d: PlaceDeps; private readonly key = randomBytes(32); // new at each start of KILN: a page from before is read again
  constructor(d: PlaceDeps) { this.d = d; }

  at(o: Origin, c: Cite): Shown {
    const said = JSON.stringify({ about: o.about, repo: o.repo, own: o.own, copy: o.copy, file: c.file, from: c.from, to: c.to, commit: c.commit, mark: c.mark });
    const iv = createHmac("sha256", this.key).update(said).digest().subarray(0, 12), x = createCipheriv("aes-256-gcm", this.key, iv), body = Buffer.concat([x.update(said, "utf8"), x.final()]); // the same place has the same seal, so a page that is read again has not changed
    return { file: printable(c.file), from: c.from, to: c.to, copy: o.copy, seal: Buffer.concat([iv, x.getAuthTag(), body]).toString("base64url") };
  }
  /** The places that a page names between backticks, as KILN writes them: `src/a.ts:12-14`. Only where the page says of which commit, and the commit has the file. By how they are written. */
  async named(o: Origin, page: string, cites: readonly string[]): Promise<Record<string, Shown>> {
    const of = new Map(cites.map((c) => /^(.+)@([0-9a-f]{7,64})$/.exec(c)).filter((m) => m !== null).map((m) => [m[1]!, m[2]!])), whole = /\b(?:Asked about|Followed in) commit ([0-9a-f]{7,64})\b/.exec(page)?.[1], out: Record<string, Shown> = {}, there = new Map<string, Promise<boolean>>();
    const has = (file: string, commit: string): Promise<boolean> => { const k = `${commit}:${file}`; let p = there.get(k); if (!p) there.set(k, p = holds(o.repo, commit, file)); return p; };
    const found = [...new Set([...page.matchAll(/`([^`\n]{1,500}:[1-9]\d{0,6}(?:-[1-9]\d{0,6})?)`/g)].map((m) => m[1]!))].slice(0, 300);
    await Promise.all(found.map(async (w) => { const m = /^(.+):(\d+)(?:-(\d+))?$/.exec(w)!, commit = of.get(m[1]!) ?? whole; if (commit && (await has(m[1]!, commit))) out[w] = this.at(o, { file: m[1]!, from: Number(m[2]), to: Math.max(Number(m[2]), Number(m[3] ?? m[2])), commit }); }));
    await Promise.all(cites.slice(0, 100).map(async (c) => { const m = /^(.+)@([0-9a-f]{7,64})$/.exec(c); if (m && (await has(m[1]!, m[2]!))) out[c] = this.at(o, { file: m[1]!, from: 0, to: 0, commit: m[2]! }); }));
    return out;
  }
  private open_(seal: string): Sealed {
    try { const b = Buffer.from(seal, "base64url"), x = createDecipheriv("aes-256-gcm", this.key, b.subarray(0, 12), { authTagLength: 16 }); x.setAuthTag(b.subarray(12, 28)); return JSON.parse(Buffer.concat([x.update(b.subarray(28)), x.final()]).toString("utf8")) as Sealed; }
    catch { throw new Fault(409, "KILN was started again since this page was read. Read the page again", { stale: true }); }
  }
  private store<T>(use: (s: WorkshopStore) => T): T { const s = new WorkshopStore(this.d.hostDir); try { return use(s); } finally { s.close(); } }
  private folderOf(p: Sealed): string | null {
    if (p.copy === "work" && existsSync(p.repo)) return p.repo; // a factory's copy that is gone: its work is in the person's by then, or nowhere
    const named = this.store((s) => s.ownCopy(p.about))?.folder ?? null; return [named, p.own].find((f): f is string => f !== null && existsSync(f)) ?? null;
  }
  /** The file as it was cited. Null: nobody can tell any more. `./`: a workspace can be a folder in its repository. */
  private async cited(p: Sealed): Promise<string[] | null> {
    if (p.commit !== undefined && /^[0-9a-f]{7,64}$/.test(p.commit)) { const blob = (name: string): Promise<string> => git(p.repo, ["cat-file", "blob", `${p.commit}:${name}`], { plain: true }), t = await blob(`./${p.file}`).catch(() => blob(p.file)).catch(() => null); if (t !== null) return linesOf(t); }
    if (p.mark === undefined) return null;
    const f = inside(p.repo, p.file), t = typeof f === "object" ? await read(f.path) : null, all = t === null ? null : linesOf(t); return all && markOf(all.slice(p.from - 1, p.to)) === p.mark ? all : null;
  }
  private part(p: Sealed, all: string[]): string[] { return p.from === 0 ? all : all.slice(p.from - 1, p.to); }
  private async stands(p: Sealed, folder: string | null): Promise<Standing> {
    if (folder === null) return { state: "no copy" };
    const f = inside(folder, p.file); if (typeof f !== "object") return { state: f };
    if (p.commit === undefined && p.mark === undefined) return { state: "same" };
    const was = await this.cited(p), t = await read(f.path); if (t === null) return { state: "cannot compare" };
    const now = linesOf(t), mark = was ? markOf(this.part(p, was)) : p.mark; if (mark === undefined) return { state: "cannot compare" };
    if (markOf(this.part(p, now)) === mark) return { state: "same" };
    const n = p.to - p.from + 1, found: number[] = []; if (p.from > 0) for (let i = 0; i + n <= now.length && found.length < 2; i++) if ((!was || now[i] === was[p.from - 1]) && markOf(now.slice(i, i + n)) === mark) found.push(i + 1);
    if (found.length === 1) return { state: "moved", line: found[0]! };
    const few = (all: string[]): string[] => { const safe = linesOf(withholdSecrets(all.join("\n"), p.file).text); return p.from === 0 ? [] : this.part(p, safe).slice(0, FEW).map((l) => printable(l).slice(0, 400)); };
    return { state: "changed", then: was ? few(was) : [], now: few(now) };
  }

  /** `anyway`: the person has read what is different. */
  async open(seal: string, anyway = false): Promise<Opened> {
    const p = this.open_(seal), folder = this.folderOf(p), zed = (this.d.zed ?? findZed)(), start = this.d.start ?? startZed; if (zed === null) return { state: "no editor" };
    if (p.file === "") { if (folder === null) return { state: "no copy" }; const why = await start(zed, folder); return why ? { state: "failed", why } : { state: "opened", line: 0, copy: p.copy }; }
    const is = await this.stands(p, folder); if (is.state === "no copy" || is.state === "gone" || is.state === "outside" || (is.state !== "same" && !anyway)) return is;
    const line = is.state === "moved" ? is.line : Math.max(1, p.from), f = inside(folder!, p.file); if (typeof f !== "object") return { state: f };
    const why = await start(zed, realpathSync(folder!), { path: f.path, line }); return why ? { state: "failed", why } : { state: "opened", line, copy: folder === p.repo ? p.copy : "own" };
  }
  /** The cited lines with some around them. Lines in which KILN recognises a secret are taken out, as everywhere. */
  async lines(seal: string): Promise<object> {
    const p = this.open_(seal); let all = await this.cited(p), as = "cited";
    if (!all) { const folder = this.folderOf(p), f = folder === null ? "gone" : inside(folder, p.file), t = typeof f === "object" ? await read(f.path) : null; if (t === null) throw new Fault(404, "the cited lines cannot be read any more"); all = linesOf(t); as = "now"; }
    const a = Math.max(1, p.from), b = p.from === 0 ? Math.min(all.length, MOST_LINES) : p.to; if (a > all.length) throw new Fault(404, "the file has no such line in that commit");
    const first = p.from === 0 ? 1 : Math.max(1, a - 6), last = Math.min(all.length, Math.max(b + 6, a + 6), first + MOST_LINES), safe = linesOf(withholdSecrets(all.join("\n"), p.file).text);
    return { file: printable(p.file), first, from: p.from, to: p.from === 0 ? 0 : Math.min(b, all.length), as, commit: as === "cited" && p.commit ? p.commit.slice(0, 8) : null, lines: safe.slice(first - 1, last).map((l) => printable(l).slice(0, 400)), cut: last < (p.from === 0 ? all.length : b) };
  }
  /** Where a person's copy is, when KILN cannot know it. It has to be a copy of the same repository. */
  async name(seal: string, said: string): Promise<object> {
    const p = this.open_(seal), path = said.startsWith("~/") ? join(homedir(), said.slice(2)) : said, no = (why: string): Fault => new Fault(422, why, { field: "folder" });
    if (!isAbsolute(path)) throw no("write the whole path of the folder, from the start of the disk"); if (!existsSync(path) || !statSync(path).isDirectory()) throw no("there is no such folder");
    const top = await git(path, ["rev-parse", "--show-toplevel"]).then((t) => t.trim(), () => null); if (!top) throw no("this folder is no git repository");
    const firsts = (r: string): Promise<string[]> => git(r, ["rev-list", "--max-parents=0", "HEAD"]).then((t) => t.split("\n").filter(Boolean), () => []), [mine, its] = await Promise.all([firsts(top), firsts(p.repo)]); if (!mine.some((c) => its.includes(c))) throw no("this folder holds another repository");
    const prefix = await git(p.repo, ["rev-parse", "--show-prefix"]).then((t) => t.trim(), () => ""), folder = join(top, prefix); if (!existsSync(folder)) throw no(`there is no folder ${prefix} in it`);
    this.store((s) => s.nameOwnCopy(p.about, folder, this.d.me(), Date.now())); return { done: "copy", folder };
  }
  routes(): Route[] {
    const sealed = (a: Fields): string => text(a, "seal", 8000, true, "KILN could not read this request")!;
    return [look("/place/editor", async () => ({ zed: (this.d.zed ?? findZed)() !== null })), look("/place/lines", (q) => this.lines(query(q, "seal"))),
      act("/place/open", (a) => { only(a, ["seal", "anyway"]); return this.open(sealed(a), a.anyway === true); }), act("/place/copy", (a) => { only(a, ["seal", "folder"]); return this.name(sealed(a), text(a, "folder", 1000, true, "name the folder")!.trim()); })];
  }
}

/** The places of a factory, for what its pages show: work in the factory's copy, and what is known in the person's. */
export class FactoryPlaces {
  private readonly own = new Map<string, Promise<string | null>>();
  readonly service: PlaceService; private readonly about: string; private readonly repo: string;
  constructor(service: PlaceService, factoryId: string, repo: string) { this.service = service; this.about = `factory:${factoryId}`; this.repo = repo; }
  /** Where the settings are in the product's own repository, there is only one copy, and it is the person's. */
  async origin(copy: Copy, repo = this.repo): Promise<Origin> { let p = this.own.get(repo); if (!p) this.own.set(repo, p = ownCopyOf(repo)); const own = await p; return { about: this.about, repo, own, copy: own !== null && real(own) === real(repo) ? "own" : copy }; }
  async at(copy: Copy, c: Cite, repo?: string): Promise<Shown> { return this.service.at(await this.origin(copy, repo), c); }
  /** What the ideas of a concept were read from. A commit that is not here was read in another repository: it stays out. */
  async inParts<T extends object>(found: T): Promise<T> {
    const parts = (found as { parts?: unknown }).parts; if (!Array.isArray(parts) || !parts.some((p) => p?.cites)) return found;
    const all = [...new Set((parts as { cites?: CodePlaceRef[] }[]).flatMap((p) => p.cites ?? []).map((c) => `${placeOf(c.ref)!.file}@${c.at}`))], origin = await this.origin("own"), here = new Set((await Promise.all(all.slice(0, 200).map(async (k) => { const n = k.lastIndexOf("@"); return (await holds(origin.repo, k.slice(n + 1), k.slice(0, n))) ? k : null; }))).filter((k) => k !== null));
    return { ...found, parts: (parts as { cites?: CodePlaceRef[] }[]).map(({ cites, ...p }) => { const places = (cites ?? []).flatMap((c) => { const x = placeOf(c.ref)!; return here.has(`${x.file}@${c.at}`) ? [this.service.at(origin, { ...x, commit: c.at })] : []; }); return places.length > 0 ? { ...p, places } : p; }) };
  }
  async named(page: string, cites: readonly string[]): Promise<Record<string, Shown>> { return this.service.named(await this.origin("own"), page, cites); }
}
const real = (p: string): string => { try { return realpathSync(p); } catch { return resolve(p); } };
