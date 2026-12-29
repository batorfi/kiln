// r69 (specs/054-a-live-view-into-each-step, data-model.md): the course of a step, a line for each thing that it did. It is no record: nothing depends on it, it may be lost, and it ages out.
// What must not be seen is taken out before a line is made (`workers/src/listening.ts`), and a judge's words are given to nobody before it has decided (`server/src/insight/course.ts`).

/** `gone`: it was there. `new`: it came. Null: it stands around them. */
export interface ChangedLine { is: "gone" | "new" | null; text: string }
export type CourseLine =
  | { k: "begin"; label: string; /** "kiln": KILN itself runs something, and no model. */ role: string; model: string | null; judge: boolean }
  /** What it waits for before it goes on. */
  | { k: "wait"; for: "model" | "person" | "money" | "host"; ms?: number }
  /** Reply `n` is asked for, of at most `most`. The same number again: the one before was broken off, and its pieces count no more. `ms`: how long it may take. `tokens`: how long it may be, or null. */
  | { k: "ask"; n: number; most: number; ms: number; tokens: number | null; model: string }
  | { k: "think" | "text"; n: number; add: string }
  | { k: "file"; n: number; path: string; add: string }
  /** It is alive, and there is nothing to show of it: the words are held back, or the model gives none. */
  | { k: "sign"; n: number; does: "thinks" | "writes"; path?: string; words?: number }
  /** The whole reply: the pieces before it count no more. `quiet`: its words are not shown, because the step has read something restricted. `failed`: it was not finished. */
  | { k: "reply"; n: number; ms: number; /** How long it thought before its first word. */ thought?: number; think: string; text: string; tokens: number; usd: number; quiet?: true; failed?: true }
  | { k: "read"; path?: string; lines?: number; restricted?: true; failed?: true }
  | { k: "search"; words?: string; in?: string; found: number; /** The files that it named, at most 30. */ files?: string[]; restricted?: true }
  | { k: "change"; path?: string; lines: ChangedLine[]; more: number; less: number; cut?: true; restricted?: true }
  | { k: "tool"; name: string; failed: boolean }
  | { k: "run"; text: string } | { k: "said"; add: string }
  | { k: "ran"; text: string; exit: number | null; ms: number; output: string; ended?: string }
  | { k: "word"; entry: number; n: number }
  | { k: "decided"; verdict: string | null }
  | { k: "end"; how: "done" | "failed" | "stopped"; why?: string; by?: string }
  | { k: "gap"; from: number; /** "long": from here on only names, times and numbers. */ why: "disk" | "long" };
/** As it is kept. `held`: words of a judge. `left`: something in it was taken out. */
export type Kept<T extends CourseLine = CourseLine> = T & { at: number; held?: true; left?: true };
export type NoteCourse = (line: CourseLine & { left?: true }) => void;

const AROUND = 3, MOST_COMPARED = 4_000_000;
export const MOST_CHANGED = 400;
const split = (t: string): string[] => { const l = t.replace(/\r\n?/g, "\n").split("\n"); if (l.at(-1) === "") l.pop(); return l; };
/** What went and what came between two texts, with three lines around. Where they are too long to be compared, everything between the first and the last difference counts as changed. */
export function changedBetween(was: string, now: string, most = MOST_CHANGED): { lines: ChangedLine[]; more: number; less: number; cut: boolean } {
  const a = split(was), b = split(now); let from = 0, end = 0;
  while (from < a.length && from < b.length && a[from] === b[from]) from++;
  while (end < a.length - from && end < b.length - from && a[a.length - 1 - end] === b[b.length - 1 - end]) end++;
  const x = a.slice(from, a.length - end), y = b.slice(from, b.length - end), all: ChangedLine[] = a.slice(Math.max(0, from - AROUND), from).map((text) => ({ is: null, text }));
  if (x.length * y.length > MOST_COMPARED) all.push(...x.map((text): ChangedLine => ({ is: "gone", text })), ...y.map((text): ChangedLine => ({ is: "new", text })));
  else {
    // the longest row of lines that both have, from the end
    const w = y.length + 1, t = new Uint16Array((x.length + 1) * w); for (let i = x.length - 1; i >= 0; i--) for (let j = y.length - 1; j >= 0; j--) t[i * w + j] = x[i] === y[j] ? t[(i + 1) * w + j + 1]! + 1 : Math.max(t[(i + 1) * w + j]!, t[i * w + j + 1]!);
    for (let i = 0, j = 0; i < x.length || j < y.length; ) { if (i < x.length && j < y.length && x[i] === y[j]) { all.push({ is: null, text: x[i]! }); i++; j++; } else if (i < x.length && (j === y.length || t[(i + 1) * w + j]! >= t[i * w + j + 1]!)) all.push({ is: "gone", text: x[i++]! }); else all.push({ is: "new", text: y[j++]! }); }
  }
  all.push(...a.slice(a.length - end, a.length - end + AROUND).map((text): ChangedLine => ({ is: null, text })));
  // of what stayed the same only what stands beside a change
  const near = all.map((l, i) => l.is !== null || all.slice(Math.max(0, i - AROUND), i + AROUND + 1).some((o) => o.is !== null)), lines = all.filter((_, i) => near[i]);
  return { lines: lines.slice(0, most), more: all.filter((l) => l.is === "new").length, less: all.filter((l) => l.is === "gone").length, cut: lines.length > most };
}
