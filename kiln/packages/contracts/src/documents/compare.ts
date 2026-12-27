// r63 T014 (FR-014, FR-015, research R5): two rounds of a document next to each other. A part is found again by its number or its heading, else by its words. Pure.
import type { Part } from "./parts.ts";

export type Change = "same" | "changed" | "added" | "gone";
export interface Pair { change: Change; before: Part | null; now: Part | null }
export interface Piece { kind: "same" | "gone" | "added"; text: string }

const wordsOf = (s: string): string[] => s.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? [];
const evenly = (s: string): string => s.replace(/\s+/g, " ").trim();
/** Of 1: how many of the words are the same, of the longer text. The order does not count. */
export const alike = (a: string, b: string): number => alikeWords(wordsOf(a), wordsOf(b));
function alikeWords(x: readonly string[], y: readonly string[]): number {
  if (x.length === 0 || y.length === 0) return x.length === y.length ? 1 : 0;
  const left = new Map<string, number>(); for (const w of x) left.set(w, (left.get(w) ?? 0) + 1);
  let n = 0; for (const w of y) { const k = left.get(w) ?? 0; if (k > 0) { n++; left.set(w, k - 1); } }
  return n / Math.max(x.length, y.length);
}
const FOUND = 0.8, SAME_NUMBER = 0.4;
/** Words that are looked at to find a part again by its words. A document in which everything is new would keep KILN busy for half a minute; past this it is found by number and heading alone. */
const MOST_LOOKED = 4_000_000;
/** In the order of the new version; what is gone stands where it stood. */
export function compare(before: readonly Part[], now: readonly Part[]): Pair[] {
  const of = new Map<Part, Part>(), left = new Set(before), byKey = new Map(before.map((p) => [p.key, p]));
  const take = (n: Part, b: Part): void => { of.set(n, b); left.delete(b); };
  // a writer who puts a point in the middle may number the rest anew: a number counts at once only when the words are not all others
  for (const n of now) { const b = byKey.get(n.key); if (b && b.kind === n.kind && (n.id === null || alike(b.text, n.text) >= SAME_NUMBER)) take(n, b); }
  const words = new Map<Part, string[]>(), of_ = (p: Part): string[] => { let w = words.get(p); if (!w) words.set(p, (w = wordsOf(p.text))); return w; }; let looked = 0;
  for (const n of now) if (!of.has(n) && of_(n).length >= 3 && looked < MOST_LOOKED) { let best: Part | null = null, most = FOUND; for (const b of left) if (b.kind === n.kind) { const x = of_(b), y = of_(n); if (++looked > MOST_LOOKED) break; if (Math.min(x.length, y.length) < FOUND * Math.max(x.length, y.length)) continue; looked += x.length + y.length; const a = alikeWords(x, y); if (a >= most && (best === null || a > most)) { best = b; most = a; } } if (best) take(n, best); }
  for (const n of now) if (!of.has(n)) { const b = byKey.get(n.key); if (b && left.has(b) && b.kind === n.kind) take(n, b); }
  const out: Pair[] = now.map((n) => { const b = of.get(n) ?? null; return { change: b === null ? "added" : evenly(b.text) === evenly(n.text) && b.id === n.id && b.title === n.title ? "same" : "changed", before: b, now: n }; });
  for (const b of before) if (left.has(b)) { const prior = before.slice(0, b.n - 1).reverse().find((x) => !left.has(x)), at = prior ? out.findIndex((p) => p.before === prior) + 1 : 0; let to = at; while (out[to]?.change === "gone") to++; out.splice(to, 0, { change: "gone", before: b, now: null }); }
  return out;
}

const MOST = 1500;
/** What was taken out and what was put in, by word. A long text is shown whole, before and after. */
export function pieces(before: string, now: string): Piece[] {
  const a = before.match(/\s+|\S+/g) ?? [], b = now.match(/\s+|\S+/g) ?? [], out: Piece[] = [];
  const put = (kind: Piece["kind"], text: string): void => { if (text === "") return; const last = out.at(-1); if (last?.kind === kind) last.text += text; else out.push({ kind, text }); };
  if (a.length > MOST || b.length > MOST) { if (before === now) put("same", now); else { put("gone", before); put("added", now); } return out; }
  const w = b.length + 1, t = new Uint16Array((a.length + 1) * w);
  for (let i = a.length - 1; i >= 0; i--) for (let j = b.length - 1; j >= 0; j--) t[i * w + j] = a[i] === b[j] ? t[(i + 1) * w + j + 1]! + 1 : Math.max(t[(i + 1) * w + j]!, t[i * w + j + 1]!);
  let i = 0, j = 0, gone = "", added = ""; const flush = (): void => { put("gone", gone); put("added", added); gone = added = ""; };
  while (i < a.length || j < b.length) {
    if (i < a.length && j < b.length && a[i] === b[j]) { if (/^\s+$/.test(a[i]!) && (gone || added) && a[i + 1] !== b[j + 1]) { gone += a[i]; added += a[i]; } else { flush(); put("same", a[i]!); } i++; j++; }
    else if (j >= b.length || (i < a.length && t[(i + 1) * w + j]! >= t[i * w + j + 1]!)) gone += a[i++]; else added += b[j++];
  }
  flush(); return out;
}

export interface OwnWords { key: string; text: string }
/** Words of a person that a later round changed or left out. Letter by letter, but for the ends of lines. */
export function changedWords(own: readonly OwnWords[], now: readonly Part[]): { key: string; was: string; now: string | null }[] {
  return own.flatMap((o) => { if (now.some((x) => x.text === o.text)) return []; const p = now.find((x) => x.key === o.key); return [{ key: o.key, was: o.text, now: p?.text ?? null }]; });
}
