// r54 T031, T032 (FR-050 to FR-054, research.md R9): one folder of a person that feeds. KILN only reads there. It lists the folder and opens plain files directly in it, never through a link. A file is fed when two looks, some seconds apart,
// find it the same: then nobody is writing it any more. What was there when the folder was turned on, and what was dealt with, is known by its number, size and time, or by its name, size and time.
import { closeSync, constants, existsSync, fstatSync, lstatSync, openSync, readdirSync, readFileSync, realpathSync } from "node:fs";
import { basename, dirname, join, resolve, sep } from "node:path";
import type { FeedItem, WorkshopStore } from "./store.ts";

export type LeftOut = "link" | "folder" | "too-large" | "empty" | "unreadable" | "no-file";
export type FolderFileState = "there" | "seen" | "reading" | "fed" | "left";
export interface FolderFile { seq: number; name: string; number: string; size: number; changed: string; state: FolderFileState; why: LeftOut | null; itemId: string | null }
/** Somewhere KILN keeps its own things, or works. `what` it is goes on after "It is …" and "It holds …". */
export interface OwnPlace { path: string; what: string }
/** More than this is no folder for feeding, and looking at it every few seconds would be work. */
export const MOST_FILES = 5_000;
/** One owner looks, and says so with each look. */
export const WATCH_LEASE_MS = 30_000;

/** Not shown and not told: what programs keep beside a file while they write it. */
const PASSING = /^\.|^~\$|^#.*#$|~$|\.(?:crdownload|download|part|partial|tmp|temp|sw[a-z])$|^(?:Thumbs\.db|desktop\.ini|Icon\r)$/i;
export const isPassing = (name: string): boolean => PASSING.test(name);
const listed = (dir: string): string[] => readdirSync(dir).filter((n) => !isPassing(n)).sort();
/** Where a path leads, with what is not there yet taken as it is written. */
export function realOf(path: string): string { const abs = resolve(path); try { return realpathSync.native(abs); } catch { const up = dirname(abs); return up === abs ? abs : join(realOf(up), basename(abs)); } }
const within = (path: string, dir: string): boolean => path === dir || path.startsWith(dir.endsWith(sep) ? dir : dir + sep);

/** FR-054: why KILN does not watch this folder, or null. `dir` is where it leads; checked at every look. */
export function whyNotWatched(dir: string, places: readonly OwnPlace[], home: string): string | null {
  const own = realOf(home);
  if (dir === own) return "It is your whole home folder.";
  if (within(own, dir)) return "It holds your whole home folder.";
  const all = places.map((p) => ({ at: realOf(p.path), what: p.what })), same = all.find((p) => p.at === dir), above = all.filter((p) => within(dir, p.at)).sort((a, b) => b.at.length - a.at.length)[0], inside = all.find((p) => within(p.at, dir));
  if (same) return `It is ${same.what}.`;
  if (above) return `It is in ${above.what}.`; // the nearest
  if (inside) return `It holds ${inside.what}.`;
  const below = within(dir, own) ? dir.slice(own.length + 1).split(sep) : [basename(dir)];
  if (below.some((n) => n.startsWith("."))) return "It is hidden, and programs keep their settings and keys in such folders.";
  if (below[0] === "Library" && within(dir, own) && !["Mobile Documents", "CloudStorage"].includes(below[1] ?? "")) return "It is in Library, where programs keep their settings and keys."; // a synchronised folder lies there too
  for (let at = dir; at !== own && dirname(at) !== at; at = dirname(at)) if (existsSync(join(at, ".git"))) return "It is in a repository.";
  return null;
}
interface Found { name: string; number: string; size: number; changed: string; is: "file" | "link" | "folder" | "no-file" }
function lookAt(dir: string, name: string): Found | null {
  try {
    const s = lstatSync(join(dir, name), { bigint: true }), is = s.isSymbolicLink() ? "link" : s.isDirectory() ? "folder" : s.isFile() ? "file" : "no-file";
    return { name, number: String(s.ino), size: is === "file" ? Number(s.size) : 0, changed: is === "file" ? String(s.mtimeNs) : is, is }; // what is in a folder changes, and it stays the same folder
  } catch { return null; }
}
export type FolderCheck = { path: string; files: number } | { why: string; gone?: true };
/** A folder as it is now: how many files are in it, or why it is not watched. */
export function checkFolder(given: string, places: readonly OwnPlace[], home: string): FolderCheck {
  let path: string;
  try { path = realpathSync.native(resolve(given)); if (!lstatSync(path).isDirectory()) return { why: "It is no folder." }; } catch { return { why: "It is not there.", gone: true }; }
  const why = whyNotWatched(path, places, home);
  if (why) return { why };
  try {
    const all = listed(path);
    return all.length > MOST_FILES ? { why: `It holds more than ${MOST_FILES} files.` } : { path, files: all.filter((n) => lookAt(path, n)?.is === "file").length };
  } catch { return { why: "KILN may not read it." }; }
}

/** On, for this folder. What is in it now is noted and never fed as it is. Already on for the same one: nothing changes. */
export function beginFolder(store: WorkshopStore, path: string, by: string, now: number): boolean {
  return store.alone(() => {
    if (store.feedSetting("folder")?.value === path) return false;
    store.clearFolder();
    for (const n of listed(path)) { const f = lookAt(path, n); if (f) store.addFolderFile({ ...f, state: "there" }); }
    store.setFeedSetting("folder", path, by, now);
    return true;
  });
}
export function endFolder(store: WorkshopStore, by: string, now: number): boolean {
  return store.alone(() => { if (watchedFolder(store) === null) return false; store.clearFolder(); store.setFeedSetting("folder", "off", by, now); return true; });
}
export const watchedFolder = (store: WorkshopStore): string | null => { const v = store.feedSetting("folder")?.value; return v === undefined || v === "off" ? null : v; };
/** What stands there now and was not fed. */
export const leftOutNow = (store: WorkshopStore, dir: string): { name: string; why: LeftOut; size: number }[] => store.folderFiles().filter((f) => f.state === "left" && lookAt(dir, f.name)?.number === f.number).map((f) => ({ name: f.name, why: f.why!, size: f.size }));

export interface FolderWatch {
  store: WorkshopStore; /** Who looks: another owner leaves it alone meanwhile. */ claim: string; now(): number; places(): readonly OwnPlace[]; home: string; most: number; stopped(): boolean;
  /** Keeps it. `again`: KILN ended while it did this before, so it may be there. */
  feed(bytes: Buffer, name: string, again: boolean): FeedItem;
}
const breath = (): Promise<void> => new Promise((r) => setImmediate(r));
/** One look. Says how many were fed. Nothing happens when it is off, gone, refused, or looked after by another owner. */
export async function lookInFolder(w: FolderWatch): Promise<number> {
  const { store } = w, set = store.feedSetting("folder"), dir = watchedFolder(store);
  if (!set || dir === null) return 0;
  /** Still on, for the same folder, since the same moment. */
  const still = (): boolean => { const s = store.feedSetting("folder"); return !w.stopped() && s?.value === dir && s.at === set.at; };
  if (!store.claimWatch(w.claim, w.now(), WATCH_LEASE_MS)) return 0;
  const check = checkFolder(dir, w.places(), w.home);
  if ("why" in check || check.path !== dir) return 0; // the page says why; what is known stays, for when it is back
  let names: string[];
  try { names = listed(dir); } catch { return 0; }
  if (names.length > MOST_FILES) return 0;
  const found: Found[] = [];
  for (const [i, n] of names.entries()) { const f = lookAt(dir, n); if (f) found.push(f); if (i % 500 === 499) await breath(); }
  const ready = store.alone((): [FolderFile, Found][] => {
    if (!still()) return [];
    const rows = store.folderFiles(), byNumber = new Map(rows.map((r) => [r.number, r])), byName = new Map(rows.map((r) => [r.name, r])), here = new Set(names), out: [FolderFile, Found][] = [];
    for (const f of found) {
      const a = byNumber.get(f.number), b = byName.get(f.name), same = (r?: FolderFile): boolean => r !== undefined && r.size === f.size && r.changed === f.changed, row = same(a) ? a! : same(b) ? b! : null;
      if (!row) {
        const was = b ?? (a && !here.has(a.name) ? a : undefined); // the same file, written again
        if (was) store.setFolderFile(was.seq, { ...f, state: "seen", why: null, itemId: null }); else store.addFolderFile({ ...f, state: "seen" });
        continue;
      }
      if ((row.name !== f.name || row.number !== f.number) && !(row.name !== f.name && here.has(row.name))) store.setFolderFile(row.seq, { name: f.name, number: f.number }); // renamed, or its number is another one after the disk was away
      if (row.state !== "seen" && row.state !== "reading") continue;
      const why: LeftOut | null = f.is !== "file" ? f.is : f.size === 0 ? "empty" : f.size > w.most ? "too-large" : null;
      if (why) store.setFolderFile(row.seq, { state: "left", why }); else out.push([row, f]);
    }
    return out;
  });
  let fed = 0;
  for (const [row, f] of ready) {
    await breath();
    if (!still() || !store.claimWatch(w.claim, w.now(), WATCH_LEASE_MS)) break;
    const bytes = readWhole(join(dir, f.name), f);
    if (bytes === null) continue; // it changed just now: the next look sees it anew
    if (bytes === "unreadable") { store.setFolderFile(row.seq, { state: "left", why: "unreadable" }); continue; }
    store.setFolderFile(row.seq, { state: "reading" });
    const item = w.feed(bytes, f.name, row.state === "reading");
    store.setFolderFile(row.seq, { state: "fed", itemId: item.id });
    fed++;
  }
  return fed;
}
/** The file that was looked at, whole and unchanged from beginning to end. A link in its place is not followed, and a pipe is not waited for. */
function readWhole(path: string, f: Found): Buffer | "unreadable" | null {
  let fd: number | undefined;
  try {
    fd = openSync(path, constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK);
    const is = (): boolean => { const s = fstatSync(fd!, { bigint: true }); return s.isFile() && String(s.ino) === f.number && Number(s.size) === f.size && String(s.mtimeNs) === f.changed; };
    if (!is()) return null;
    const bytes = readFileSync(fd);
    return is() && bytes.length === f.size ? bytes : null;
  } catch (e) { return ["EACCES", "EPERM", "EIO"].includes((e as NodeJS.ErrnoException).code ?? "") ? "unreadable" : null; } finally { if (fd !== undefined) closeSync(fd); }
}
