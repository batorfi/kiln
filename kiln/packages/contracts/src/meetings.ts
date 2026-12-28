// r66 (research.md R3, FR-001, FR-002): which features meet, from what stands on the board. Pure, so that a page, a gate and the terminal say the same, and nothing asks Git when a page is read.
import { matches, parsePattern } from "./glob.ts";

export type BoardState = "working" | "waits" | "stands-still" | "merged" | "dropped" | "failed";
/** A file or a pattern (`src/pay/**`) that a design or a work plan names. `task`: null when the design names it. `built`: when, or null. */
export interface PlannedFile { path: string; task: { n: number; title: string | null; built: number | null } | null }
export interface FeatureRef { store: string; feature: string }
export interface OnBoard extends FeatureRef {
  factory: string; project: string; projectName: string;
  /** Null: a document of it is restricted, and nobody else reads what it is about. */ title: string | null;
  repo: string; branch: string; head: string | null; base: string; baseName: string; documents: string;
  gate: string; gateName: string; /** Which gate of how many, from 1. */ place: number; places: number; round: number; state: BoardState; /** Of Implementation: which task, of how many. */ task: number | null; of: number | null;
  /** Its code is written: it is past Implementation. */ built: boolean;
  planned: PlannedFile[]; changed: string[];
  waitsFor: (FeatureRef & { title: string | null; factory: string }) | null;
  /** When it began, when its state became what it is, and when this was written. */ began: number; since: number; at: number;
}
/** One file on one side. `known`: from where. */
export interface Side { path: string; known: "design" | "plan" | "branch"; task: { n: number; title: string | null; built: number | null } | null }
export interface MeetingFile { path: string; here: Side; there: Side }
export interface Meeting { files: MeetingFile[]; /** Folders in which both change files, but no common one. Only a remark. */ folders: string[] }

export const under = (path: string, folder: string): boolean => path === folder || path.startsWith(`${folder.replace(/\/+$/, "")}/`);
const isPattern = (p: string): boolean => /[*?]/.test(p), stem = (p: string): string => p.slice(0, p.search(/[*?]/) === -1 ? p.length : p.search(/[*?]/)).replace(/[^/]*$/, "").replace(/\/$/, "");
/** Do these two name a file in common? */
export function samePlace(a: string, b: string): boolean {
  if (a === b) return true;
  const pa = isPattern(a), pb = isPattern(b);
  if (!pa && !pb) return false;
  if (pa !== pb) return pa ? matches(parsePattern(a), b) : matches(parsePattern(b), a);
  const sa = stem(a), sb = stem(b); // `src/pay/**` holds `src/pay/api/*.ts`; two that only end alike are told apart by their folders
  return (a.endsWith("**") && (sa === "" || sb === sa || under(sb, sa))) || (b.endsWith("**") && (sb === "" || sa === sb || under(sa, sb)));
}
/** A folder of its own that KILN or Spec Kit writes for each feature. */
const OF_EACH = /^(?:\.specify|\.git)(?:\/|$)|^specs\/\d{3,}-[^/]+(?:\/|$)/;
/** What a feature changes: before its code is written what it plans and what its branch has, afterwards what its branch has. */
export function sidesOf(f: OnBoard, leftOut: (path: string) => boolean = () => false): Side[] {
  const planned = f.planned.filter((p) => !leftOut(p.path)), changed = f.changed.filter((p) => !leftOut(p)), out: Side[] = [];
  for (const path of changed) { const p = planned.find((x) => samePlace(x.path, path)); out.push({ path, known: "branch", task: p?.task ?? null }); }
  if (!f.built) for (const p of planned) if (!changed.includes(p.path)) out.push({ path: p.path, known: p.task ? "plan" : "design", task: p.task });
  return out;
}
/** `quiet`: files and folders of this project that need no warning. */
export function meet(here: OnBoard, there: OnBoard, quiet: readonly string[] = []): Meeting {
  const out = (path: string): boolean => OF_EACH.test(path) || [here.documents, there.documents].some((d) => d !== "" && under(path, d)) || quiet.some((q) => under(path, q) || (isPattern(q) && samePlace(q, path)));
  const mine = sidesOf(here, out), theirs = sidesOf(there, out), files = new Map<string, MeetingFile>();
  for (const a of mine) for (const b of theirs) if (samePlace(a.path, b.path)) {
    const path = !isPattern(a.path) ? a.path : !isPattern(b.path) || stem(b.path).length > stem(a.path).length ? b.path : a.path, // the narrower one says more
      was = files.get(path);
    if (!was || (was.here.task === null && a.task) || (was.there.task === null && b.task)) files.set(path, { path, here: a, there: b });
  }
  const folder = (p: string): string => (isPattern(p) ? stem(p) : p.includes("/") ? p.slice(0, p.lastIndexOf("/")) : ""), met = new Set([...files.values()].flatMap((f) => [f.here.path, f.there.path]));
  const theirFolders = new Set(theirs.filter((s) => !met.has(s.path)).map((s) => folder(s.path)));
  const folders = new Set(mine.filter((s) => !met.has(s.path)).map((s) => folder(s.path)).filter((d) => d !== "" && theirFolders.has(d)));
  return { files: [...files.values()].sort((a, b) => (a.path < b.path ? -1 : 1)), folders: [...folders].sort() };
}
export const over = (s: BoardState): boolean => s === "merged" || s === "dropped" || s === "failed";
export const sameFeature = (a: FeatureRef, b: FeatureRef): boolean => a.store === b.store && a.feature === b.feature;
export interface MeetsWith { other: OnBoard; meeting: Meeting }
/** The others of this project that are under way, and what each has in common with this one. */
export const meetings = (here: OnBoard, all: readonly OnBoard[], quiet: readonly string[] = []): MeetsWith[] => all.filter((o) => o.project === here.project && !over(o.state) && !sameFeature(o, here)).map((other) => ({ other, meeting: meet(here, other, quiet) }));
/** Each meeting of this machine once, the latest first. */
export function meetingsOnce(all: readonly OnBoard[], quietOf: (project: string) => readonly string[] = () => []): { a: OnBoard; b: OnBoard; meeting: Meeting }[] {
  const going = all.filter((f) => !over(f.state)), out: { a: OnBoard; b: OnBoard; meeting: Meeting }[] = [];
  going.forEach((a, i) => { for (const b of going.slice(i + 1)) if (b.project === a.project) { const meeting = meet(a, b, quietOf(a.project)); if (meeting.files.length > 0) out.push({ a, b, meeting }); } });
  return out;
}
/** The folders that a feature changes, the ones with most files first, for the Roadmap gate. */
export function foldersOf(f: OnBoard, most = 4): string[] {
  const n = new Map<string, number>();
  for (const s of sidesOf(f, (p) => OF_EACH.test(p) || (f.documents !== "" && under(p, f.documents)))) { const d = isPattern(s.path) ? stem(s.path) : s.path.includes("/") ? s.path.slice(0, s.path.lastIndexOf("/")) : s.path; if (d !== "") n.set(d, (n.get(d) ?? 0) + 1); }
  return [...n].sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1)).slice(0, most).map(([d]) => d);
}
/** Would this wait close a circle? Then the chain, from the one that is waited for back to the one that would wait. */
export function circle(me: FeatureRef, other: FeatureRef, waitsFor: (f: FeatureRef) => FeatureRef | null): FeatureRef[] | null {
  const chain: FeatureRef[] = [];
  for (let at: FeatureRef | null = other; at && chain.length < 100; at = waitsFor(at)) { chain.push(at); if (sameFeature(at, me)) return chain; }
  return null;
}
