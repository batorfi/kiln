// r69 (specs/054-a-live-view-into-each-step, research R2, R3, R5): the course of each step in a file of its own beside the store, and the one function that everybody reads it with.
// It is no record. It may be lost, it ages out, and no gate, decision or measure reads it. So nothing that goes wrong here may stop a step.
import { appendFileSync, closeSync, existsSync, fstatSync, mkdirSync, openSync, readdirSync, readSync, rmSync, rmdirSync, statSync } from "node:fs";
import { join } from "node:path";
import type { CourseLine, Kept } from "#contracts/course.ts";
import { sha256Hex } from "#durable/canonical.ts";
import type { CourseApi } from "#durable/types.ts";
import { courseDays } from "./course-settings.ts";

const DAY = 86_400_000, HOUR = 3_600_000;
export const MOST_COURSE = 8 * 1024 * 1024, MOST_ANSWER = 1024 * 1024;
/** The name itself where it is a plain one. Otherwise, and where a disk could take two names for one, a number of it. */
const plain = (name: string): string => (/^[a-z0-9][a-z0-9_-]{0,79}(\.[a-z0-9_-]{1,20})*$/.test(name) ? name : `x-${sha256Hex(name).slice(0, 24)}`);
export const coursesDir = (hostDir: string, factory: string): string => join(hostDir, "courses", plain(factory.replaceAll(".", "_") === factory ? factory : `${factory}/`));
export const coursePath = (hostDir: string, factory: string, feature: string, unit: number): string => join(coursesDir(hostDir, factory), plain(feature), `${unit}.jsonl`);

/** Without its words, once there are too many of them. Null: there is nothing left of it. */
function short(l: CourseLine): CourseLine | null {
  switch (l.k) { case "think": case "text": case "file": case "said": case "sign": return null; case "reply": return { ...l, think: "", text: "" }; case "change": return { ...l, lines: [] }; case "ran": return { ...l, output: "" }; default: return l; }
}
/** Writes the lines. `now` and `most` are for tests. It never throws. */
export function makeCourses(hostDir: string, o: { now?: () => number; most?: number } = {}): CourseApi {
  const now = o.now ?? Date.now, most = o.most ?? MOST_COURSE, sizes = new Map<string, number>(), gaps = new Map<string, number>(); let aged = 0;
  return { note(step, line) {
    if (step.feature.startsWith("look:")) return; // a look through a knowledge base (r64) is no feature, and has a page of its own
    const file = coursePath(hostDir, step.factory, step.feature, step.unit), at = now();
    try {
      if (at - aged > HOUR) { aged = at; ageOutCourses(hostDir, step.factory, at); }
      let lead = "", size = sizes.get(file);
      if (size === undefined) { size = 0; try { const fd = openSync(file, "r"); try { size = fstatSync(fd).size; const last = Buffer.alloc(1); if (size > 0 && readSync(fd, last, 0, 1, size - 1) === 1 && last[0] !== 10) lead = "\n"; } finally { closeSync(fd); } } catch { /* it is new */ } } // KILN was ended in the middle of a line: that line is lost, and not the next one too
      let kept: CourseLine | null = line; const write = (x: CourseLine): string => `${JSON.stringify({ at, ...x })}\n`;
      if (size >= most) kept = short(line); if (!kept) return;
      const gap = gaps.get(file); let text = `${lead}${gap === undefined ? "" : write({ k: "gap", from: gap, why: "disk" })}${write(kept)}`; if (size < most && size + Buffer.byteLength(text) >= most) text += write({ k: "gap", from: at, why: "long" });
      try { appendFileSync(file, text, { mode: 0o600 }); } catch { mkdirSync(join(file, ".."), { recursive: true, mode: 0o700 }); appendFileSync(file, text, { mode: 0o600 }); }
      gaps.delete(file); sizes.set(file, size + Buffer.byteLength(text));
      if ((line.k === "end" || line.k === "ran") && courseDays(hostDir, step.factory) === 0) { rmSync(file, { force: true }); sizes.delete(file); }
    } catch { if (!gaps.has(file)) gaps.set(file, at); sizes.delete(file); }
  } };
}

/** What stands in the way of reading. `gone`: the time to keep it is over. `none`: nothing was written. */
export interface CoursePart { lines: Kept[]; /** Ask from here on for what comes next. */ next: number; /** There is more already. */ more: boolean; /** A judge has not decided, so its words are left out. Ask again from the beginning once this has changed. */ held: boolean; state: "there" | "gone" | "none"; /** Null: it has not ended. */ until: number | null }
export interface CourseAsked { factory: string; feature: string; unit: number; /** From the record and not from the file. */ judge: boolean; decided: boolean; ended: number | null; after?: number; now?: number }
/** A judge's words, before it has decided: that there are some, and nothing of them. */
function closed(l: Kept): Kept { if (!l.held) return l; const x = { ...l } as Record<string, unknown>; for (const k of ["think", "text", "add", "note", "left"]) if (k in x) x[k] = k === "left" ? undefined : ""; delete x.left; return x as unknown as Kept; }
const known = (x: unknown): x is Kept => typeof x === "object" && x !== null && typeof (x as Kept).k === "string" && Number.isSafeInteger((x as Kept).at);
/** A part of the course, from a place that an earlier answer named. The only way to read one. */
export function courseOf(hostDir: string, q: CourseAsked): CoursePart {
  const held = q.judge && !q.decided, days = courseDays(hostDir, q.factory), until = q.ended === null ? null : q.ended + days * DAY, empty = (state: CoursePart["state"]): CoursePart => ({ lines: [], next: 0, more: false, held, state, until });
  if (until !== null && until <= (q.now ?? Date.now())) return empty("gone");
  let fd: number; try { fd = openSync(coursePath(hostDir, q.factory, q.feature, q.unit), "r"); } catch { return empty("none"); }
  try {
    const size = fstatSync(fd).size; let from = Number.isSafeInteger(q.after) && q.after! > 0 && q.after! <= size ? q.after! : 0; if (from > 0) { const b = Buffer.alloc(1); readSync(fd, b, 0, 1, from - 1); if (b[0] !== 10) from = 0; } // another file than the one that was asked about before
    let want = Math.min(size - from, MOST_ANSWER), buf = Buffer.alloc(want), got = readSync(fd, buf, 0, want, from), end = buf.subarray(0, got).lastIndexOf(10) + 1;
    if (end === 0 && size - from > want) { want = size - from; buf = Buffer.alloc(want); got = readSync(fd, buf, 0, want, from); end = buf.indexOf(10) + 1; } // one line that is longer than an answer
    const all: Kept[] = []; for (const t of buf.subarray(0, end).toString("utf8").split("\n")) { if (t === "") continue; try { const x = JSON.parse(t); if (known(x)) all.push(x); } catch { /* half a line, from a stop in the middle of it */ } }
    // the pieces of a reply that is complete say nothing that it does not say itself
    const lines: Kept[] = []; let whole = -1, over = false; for (const l of all.reverse()) { if (l.k === "ran") over = true; else if (l.k === "run") over = false; else if (l.k === "said" && over) continue; if (l.k === "reply") whole = l.n; else if (l.k === "ask") whole = -1; else if ((l.k === "think" || l.k === "text" || l.k === "file" || l.k === "sign") && l.n === whole) continue; lines.push(held ? closed(l) : l); }
    return { lines: lines.reverse(), next: from + end, more: from + end < size && end > 0 && buf.length < size - from, held, state: "there", until };
  } catch { return empty("none"); } finally { closeSync(fd); }
}

/** Whether its last line says that nothing more comes. A command that KILN runs for a step comes after the end of it. */
function isOver(file: string, size: number): boolean {
  try { const fd = openSync(file, "r"); try { const want = Math.min(size, 256 * 1024), buf = Buffer.alloc(want); readSync(fd, buf, 0, want, size - want); const l = JSON.parse(buf.toString("utf8").trimEnd().split("\n").at(-1)!) as Kept; return l.k === "end" || l.k === "ran"; } finally { closeSync(fd); } } catch { return false; }
}
/** With 0 days a text goes at the end of its step. One that has no end was left by a stop of KILN, and goes after a day. */
const goes = (file: string, st: { mtimeMs: number; size: number }, days: number, now: number): boolean => (days === 0 ? st.mtimeMs + DAY <= now || isOver(file, st.size) : st.mtimeMs + days * DAY <= now);
/** Takes away what is older than it is to be kept. Never throws. */
export function ageOutCourses(hostDir: string, factory: string, now = Date.now(), days = courseDays(hostDir, factory)): number {
  let n = 0; const dir = coursesDir(hostDir, factory); if (!existsSync(dir)) return 0;
  try { for (const f of readdirSync(dir)) try { const at = join(dir, f); for (const name of readdirSync(at)) try { const file = join(at, name); if (name.endsWith(".jsonl") && goes(file, statSync(file), days, now)) { rmSync(file); n++; } } catch { /* the next look finds it again */ } try { rmdirSync(at); } catch { /* it is not empty */ } } catch { /* as above */ } } catch { /* as above */ }
  return n;
}
export interface CoursesKept { steps: number; features: number; bytes: number; /** When the last line of the oldest was written. */ oldest: number | null }
/** What is there now. `days`: only what would go if it were kept so long. */
export function coursesKept(hostDir: string, factory: string, days?: number, now = Date.now()): CoursesKept {
  const dir = coursesDir(hostDir, factory), out: CoursesKept = { steps: 0, features: 0, bytes: 0, oldest: null }; if (!existsSync(dir)) return out;
  try { for (const f of readdirSync(dir)) { let any = false; try { for (const name of readdirSync(join(dir, f))) { if (!name.endsWith(".jsonl")) continue; const at = join(dir, f, name), st = statSync(at); if (days !== undefined && !goes(at, st, days, now)) continue; any = true; out.steps++; out.bytes += st.size; out.oldest = Math.min(out.oldest ?? Infinity, Math.round(st.mtimeMs)); } } catch { /* it went meanwhile */ } if (any) out.features++; } } catch { /* as above */ }
  return out;
}
