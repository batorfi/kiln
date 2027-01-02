// r32 T013 (FR-021, FR-025, research R6): the form of a person's folder. A newer KILN changes it step by step and keeps a copy first. An older one says that it does not know it. Going back puts the copy in place and the newer things aside: nothing is deleted.
// Everything is written so that it can be broken off: a small file says what is under way, and the next start finishes it.
import { randomBytes } from "node:crypto";
import { constants, cpSync, existsSync, lstatSync, mkdirSync, readdirSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join, relative } from "node:path";
import { VERSION } from "#record/release.ts";

export class NotThisForm extends Error { override name = "NotThisForm"; }
export type Look = "never" | "weekly";
export interface HomeFile { form: number; wroteLast: string; look: Look; lookedAt: number | null; newest: string | null; /** The copy that was made before the last change of form, and from which form and version. */ kept?: { at: string; folder: string; form: number; version: string } }
const NAME = "kiln.json", UNDER_WAY = ".under-way.json";
/** Whole or not at all, also when two do it at once. */
const save = (path: string, x: unknown): void => { const at = `${path}.new-${process.pid}-${randomBytes(3).toString("hex")}`; try { writeFileSync(at, `${JSON.stringify(x, null, 2)}\n`, { mode: 0o600 }); renameSync(at, path); } finally { rmSync(at, { force: true }); } };
const load = <T>(path: string): T | null => { try { return JSON.parse(readFileSync(path, "utf8")) as T; } catch (e) { if ((e as NodeJS.ErrnoException).code === "ENOENT") return null; throw e; } };
/** Null: there is no workshop yet. A folder without the file has the first form. */
export function readHome(home: string): HomeFile | null {
  if (!existsSync(home)) return null; let x: Partial<HomeFile> | null; try { x = load<Partial<HomeFile>>(join(home, NAME)); } catch { throw new NotThisForm(`${join(home, NAME)} cannot be read. It says in which form this workshop is written, so KILN does not touch the workshop without it`); }
  if (x === null) return { form: 1, wroteLast: "", look: "never", lookedAt: null, newest: null }; if (!Number.isInteger(x.form) || x.form! < 1) throw new NotThisForm(`${join(home, NAME)} says no form of a workshop, so KILN does not touch the workshop`);
  const v = (s: unknown): string | null => (typeof s === "string" && VERSION.test(s) ? s : null);
  return { form: x.form!, wroteLast: v(x.wroteLast) ?? "", look: x.look === "weekly" ? "weekly" : "never", lookedAt: typeof x.lookedAt === "number" ? x.lookedAt : null, newest: v(x.newest), ...(x.kept ? { kept: x.kept } : {}) };
}
/** Only by whoever holds the lock: the form stands in this file too, and an older number must never come back over a newer one. */
function writeHome(home: string, change: Partial<HomeFile>): HomeFile { const x = { ...readHome(home)!, ...change }; save(join(home, NAME), x); return x; }

/** What a copy holds: databases, settings and the log. What git keeps, the person's notes and the texts of steps stay where they are. */
function units(home: string): string[] {
  const out: string[] = [], go = (dir: string, deep: number): void => { for (const e of readdirSync(dir, { withFileTypes: true })) {
    const at = join(dir, e.name), rel = relative(home, at); if (deep === 0 && (["before", "aside", "notebook", "archive", NAME, UNDER_WAY, LOCK].includes(e.name) || e.name.includes(".json.new-"))) continue; if (rel === join("host", "courses")) continue;
    if (e.isDirectory()) { if (existsSync(join(at, ".git")) || e.name === "features") continue; if (deep < 2 && ["factories", "host", "workshop"].includes(rel.split("/")[0]!)) { go(at, deep + 1); continue; } } else if (!e.isFile()) continue; // sockets
    out.push(rel);
  } }; go(home, 0); return out.sort();
}
const FILES_ONLY = (from: string): boolean => { const s = lstatSync(from); return s.isFile() || s.isDirectory(); };
const copy = (from: string, to: string): void => { mkdirSync(dirname(to), { recursive: true }); cpSync(from, to, { recursive: true, preserveTimestamps: true, mode: constants.COPYFILE_FICLONE, filter: FILES_ONLY }); };
export const bytesIn = (path: string): number => { const s = lstatSync(path); return s.isDirectory() ? readdirSync(path).reduce((n, f) => n + bytesIn(join(path, f)), 0) : s.isFile() ? s.size : 0; };
/** How large the copy would be. */
export const copyBytes = (home: string): number => units(home).reduce((n, u) => n + bytesIn(join(home, u)), 0);
const stamp = (now: number): string => new Date(now).toISOString().replace(/\.\d+Z$/, "").replaceAll(":", ""), free = (path: string): string => { let p = path; for (let n = 2; existsSync(p); n++) p = `${path}-${n}`; return p; };

type UnderWay = { does: "change"; folder: string; from: number; version: string; at: string } | { does: "back"; folder: string; aside: string; units: string[]; form: number; version: string };
const LOCK = ".changing";
async function alone<T>(home: string, waitMs: number, run: () => Promise<T>): Promise<T> {
  const at = join(home, LOCK); for (const end = Date.now() + waitMs; ; await new Promise((y) => setTimeout(y, 100))) {
    try { writeFileSync(at, String(process.pid), { flag: "wx" }); break; } catch (e) { if ((e as NodeJS.ErrnoException).code !== "EEXIST") throw e; }
    let pid = 0; try { pid = Number(readFileSync(at, "utf8")); } catch { continue; } let lives = pid === 0; try { if (pid > 0) { process.kill(pid, 0); lives = true; } } catch (e) { lives = (e as NodeJS.ErrnoException).code === "EPERM"; } if (!lives) { rmSync(at, { force: true }); continue; }
    if (Date.now() > end) throw new NotThisForm("another KILN changes the form of this workshop just now. Try again in a moment");
  }
  try { return await run(); } finally { rmSync(at, { force: true }); }
}
/** What the person chose, or what the last look brought. */
export const keepInHome = (home: string, change: Partial<Pick<HomeFile, "look" | "lookedAt" | "newest">>): Promise<HomeFile> => alone(home, 60_000, async () => writeHome(home, change));
/** Everything of the copy takes its place again; what stood there goes aside. Can be begun again at any point. */
function putBack(home: string, w: Extract<UnderWay, { does: "back" }>): void {
  const done = join(w.aside, ".gone.json"); mkdirSync(w.aside, { recursive: true }); // first everything of now goes aside, then the copy comes: the list says that the first half is over
  if (!existsSync(done)) { for (const u of w.units) if (existsSync(join(home, u))) { mkdirSync(dirname(join(w.aside, u)), { recursive: true }); renameSync(join(home, u), join(w.aside, u)); } save(done, w.units); }
  for (const u of units(w.folder)) { const to = join(home, u); if (existsSync(to)) continue; const half = `${to}.half`; rmSync(half, { recursive: true, force: true }); copy(join(w.folder, u), half); renameSync(half, to); }
  writeHome(home, { form: w.form, wroteLast: w.version }); const { kept: _, ...rest } = readHome(home)!; save(join(home, NAME), rest); rmSync(done, { force: true });
}
export interface Opened { /** What was done to the folder, if anything was. */ did: "nothing" | "changed"; from?: number; copy?: string; bytes?: number }
/** Before KILN does anything with the folder. `others`: programs of other versions that still use it; the form is never changed below them. */
export async function openHome(o: { home: string; version: string; form: number; steps: Readonly<Record<number, (home: string) => void | Promise<void>>>; others: () => string[]; now?: () => number; waitMs?: number }): Promise<Opened> {
  const { home } = o, now = o.now ?? Date.now, seen = readHome(home); if (seen === null) return { did: "nothing" };
  const under = (): UnderWay | null => load<UnderWay>(join(home, UNDER_WAY));
  if (under()?.does !== "back") refuseNewer(seen, o.version, o.form); // a way back that was broken off is finished also by the older one
  if (seen.form === o.form && seen.wroteLast === o.version && under() === null) return { did: "nothing" };
  return alone(home, o.waitMs ?? 60_000, async () => {
    const w = under(); if (w !== null) await quiet(o); if (w?.does === "back") { putBack(home, w); rmSync(join(home, UNDER_WAY), { force: true }); }
    if (w?.does === "change") { putBack(home, { does: "back", folder: w.folder, aside: free(join(home, "aside", `half-${stamp(now())}`)), units: units(home), form: w.from, version: w.version }); rmSync(join(home, UNDER_WAY), { force: true }); }
    const h = readHome(home)!; refuseNewer(h, o.version, o.form); if (h.form === o.form) { writeHome(home, { wroteLast: o.version }); return { did: "nothing" }; }
    for (let f = h.form; f < o.form; f++) if (o.steps[f] === undefined) throw new NotThisForm(`KILN ${o.version} does not know how to make form ${f + 1} of a workshop out of form ${f}`);
    await quiet(o);
    const at = now(), version = h.wroteLast || "0.1.1", folder = free(join(home, "before", `${version}-${stamp(at)}`)), half = `${folder}.half`; for (const u of units(home)) copy(join(home, u), join(half, u)); mkdirSync(half, { recursive: true }); renameSync(half, folder);
    save(join(home, UNDER_WAY), { does: "change", folder, from: h.form, version, at: new Date(at).toISOString() } satisfies UnderWay);
    for (let f = h.form; f < o.form; f++) await o.steps[f]!(home);
    writeHome(home, { form: o.form, wroteLast: o.version, kept: { at: new Date(at).toISOString(), folder, form: h.form, version } }); rmSync(join(home, UNDER_WAY), { force: true }); return { did: "changed", from: h.form, copy: folder, bytes: bytesIn(folder) };
  });
}
/** Waits until no program of another version uses the folder any more. */
async function quiet(o: { others: () => string[]; waitMs?: number }): Promise<void> { for (const end = Date.now() + (o.waitMs ?? 60_000); ; await new Promise((y) => setTimeout(y, 200))) { const x = o.others(); if (x.length === 0) return; if (Date.now() > end) throw new NotThisForm(`KILN ${x.join(" and ")} still runs with this workshop. End it first, and nothing is changed until then`); } }
function refuseNewer(h: HomeFile, version: string, form: number): void { if (h.form > form) throw new NotThisForm(`KILN ${h.wroteLast} wrote this workshop, in a form that ${version} does not know. Nothing was touched. Take the newer one: kiln update`); }
/** The copy of before the last change is to take its place again. Only written down here: the next KILN that opens the folder does it, when no other one uses it. */
export async function planBack(home: string, o: { now?: () => number; waitMs?: number } = {}): Promise<{ aside: string }> {
  const now = o.now ?? Date.now; return alone(home, o.waitMs ?? 60_000, async () => {
    const h = readHome(home)!; if (!h.kept || !existsSync(h.kept.folder)) throw new NotThisForm("there is no copy of this workshop from before"); const aside = free(join(home, "aside", `${h.wroteLast}-${stamp(now())}`));
    save(join(home, UNDER_WAY), { does: "back", folder: h.kept.folder, aside, units: units(home), form: h.kept.form, version: h.kept.version } satisfies UnderWay); return { aside };
  });
}
