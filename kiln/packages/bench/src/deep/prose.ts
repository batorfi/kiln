// r67 (R4, FR-011, FR-016a, FR-019): checks of what was written, without a model: that findings are named and exist, that numbers and quotations stand in them, and signs of poor prose.
import { visible } from "../web.ts";
import { figures } from "./sources.ts";

/** A finding, with the text of the source it was read in. */
export interface Ground { text: string; quote: string; source: string }
export interface Paragraph { text: string; kind: "prose" | "list" | "table" | "code" }
const REF = /\[\s*F\d+(?:\s*[,;]\s*F?\d+)*\s*\]/g;
export const refsOf = (text: string): number[] => [...new Set((text.match(REF) ?? []).flatMap((m) => (m.match(/\d+/g) ?? []).map(Number)))];
export const withoutRefs = (text: string): string => text.replace(new RegExp(`\\s*${REF.source}`, "g"), "");
/** KILN's own name of a paragraph, `[chapter-2/1]`: a request shows it, and a reader has no use for it. */
const PART = /\s*\[\s*chapter-\d+\/\d+(?:\s*[,;]\s*chapter-\d+\/\d+)*\s*\]/g;
/** One form for a reference: `[F4][F9]`. */
export const oneForm = (text: string): string => text.replace(PART, "").replace(REF, (m) => (m.match(/\d+/g) ?? []).map((n) => `[F${Number(n)}]`).join(""));
export const plain = (s: string): string => s.replace(/[“”]/g, '"').replace(/[‘’]/g, "'").replace(/\s+/g, " ").trim().toLowerCase();
export const isConclusion = (text: string): boolean => /^(?:this suggests|this means|it follows|taken together|we conclude|the likely)/i.test(text.trim());
export const sentences = (text: string): string[] => text.split(/(?<=[.!?](?:["”)]|\[F\d+\])*)\s+(?=[\p{Lu}"“\[])/u).map((s) => s.trim()).filter(Boolean);
/** The paragraphs of an answer, as text only. */
export function paragraphsOf(v: unknown): Paragraph[] {
  return (Array.isArray(v) ? v : []).flatMap((p): Paragraph[] => {
    const o = (typeof p === "string" ? { text: p } : p ?? {}) as Record<string, unknown>, kind = o.kind === "list" || o.kind === "table" || o.kind === "code" ? o.kind : "prose";
    const raw = typeof o.text === "string" ? visible(o.text).trim().slice(0, 6_000) : "", text = oneForm(kind === "prose" ? raw.replace(/\s+/g, " ") : raw);
    return text === "" ? [] : [{ text, kind }];
  });
}
const COUNTS = "zero one two three four five six seven eight nine ten eleven twelve".split(" ");
/** The small numbers that a text writes as words: "seven days" carries a 7. */
const counted = (s: string): string[] => (s.toLowerCase().match(/\b[a-z]+\b/g) ?? []).map((w) => COUNTS.indexOf(w)).filter((n) => n >= 0).map(String);
/** A finding that a text names without its brackets, "F5 states", gets them, so that a reader sees the number of the source. */
export const bracketed = (text: string, known: ReadonlySet<number>): string => oneForm(text.replace(/\(?(?<![\w[])F(\d+)\b(?!\s*\])\)?/g, (m, n: string) => (known.has(Number(n)) ? `${m.startsWith("(") && !m.endsWith(")") ? "(" : ""}[F${n}]${m.endsWith(")") && !m.startsWith("(") ? ")" : ""}` : m)));
/** What no source carries. An empty list: nothing was found wrong. */
export function factFaults(text: string, grounds: ReadonlyMap<number, Ground>, o: { needsRef?: boolean } = {}): string[] {
  const refs = refsOf(text), missing = refs.filter((n) => !grounds.has(n)), out: string[] = [], own = refs.flatMap((n) => grounds.get(n) ?? []);
  if (missing.length > 0) out.push(`there is no finding F${missing.join(", F")}`);
  if (o.needsRef !== false && refs.length === 0 && !isConclusion(text)) out.push("it names no finding");
  const from = own.length > 0 ? own : [...grounds.values()], known = new Set(from.flatMap((g) => { const t = `${g.text} ${g.quote} ${g.source}`; return [...figures(t), ...counted(t)]; })), bareText = withoutRefs(text);
  const odd = figures(bareText).filter((n) => !known.has(n));
  if (odd.length > 0) out.push(`the number ${odd.join(", ")} stands in none of the findings it names`);
  for (const [, q] of bareText.matchAll(/["“]([^"”]{12,})["”]/g)) if (!from.some((g) => plain(g.source).includes(plain(q!)))) out.push(`"${q!.slice(0, 60)}" is not in a source`);
  return out;
}
/** Known to every engineer. */
const COMMON = new Set("API APIS HTTP HTTPS URL URLS HTML CSS JSON XML SQL ID IDS CPU RAM GPU UI UX OS PC PDF USB IP TCP DNS EU US UK OK IO AI MB GB KB TB AND OR NOT GET PUT POST PATCH DELETE HEAD".split(" "));
/** Signs of poor prose in one chapter. `explained`: terms that earlier chapters explained. */
export function styleFaults(all: readonly Paragraph[], explained: readonly string[] = []): string[] {
  const prose = all.filter((p) => p.kind === "prose"), out: string[] = [], lines = (k: Paragraph["kind"]): number => all.filter((p) => p.kind === k).reduce((n, p) => n + p.text.split("\n").length, 0);
  if (prose.length === 0) return ["it has no paragraph"];
  if (lines("list") > prose.reduce((n, p) => n + sentences(p.text).length, 0)) out.push("it has more lines in lists than sentences in paragraphs: explain in connected paragraphs");
  if (prose.length > 1 && prose.filter((p) => sentences(p.text).length === 1).length * 2 > prose.length) out.push("most paragraphs have only one sentence: connect them");
  const starts = prose.flatMap((p) => sentences(withoutRefs(p.text)).map((s) => s.split(/\s+/).slice(0, 2).join(" ").toLowerCase()));
  const same = starts.find((s, i) => i > 1 && s === starts[i - 1] && s === starts[i - 2]);
  if (same) out.push(`three sentences in a row begin with "${same}"`);
  const text = prose.map((p) => withoutRefs(p.text)).join(" "), known = new Set(explained.map((t) => t.toUpperCase()));
  const short = [...new Set(text.match(/\b[A-Z]{2,6}\b/g) ?? [])].filter((a) => !COMMON.has(a) && !known.has(a) && !new RegExp(`\\(${a}s?\\)|\\b${a}s?\\s*\\(`).test(text));
  if (short.length > 0) out.push(`${short.join(", ")} ${short.length === 1 ? "is" : "are"} used without the words behind ${short.length === 1 ? "it" : "them"}`);
  return out;
}
/** Where `words` stand in `text`, whose references are not part of the words. */
export function locate(text: string, words: string): { from: number; to: number } | null {
  const at: number[] = []; let flat = "";
  const add = (c: string, i: number): void => { const d = /\s/.test(c) ? " " : c === "“" || c === "”" ? '"' : c === "‘" || c === "’" ? "'" : c.toLowerCase(); if (d.length !== 1 || (d === " " && (flat === "" || flat.endsWith(" ")))) return; flat += d; at.push(i); };
  const skips = [...text.matchAll(new RegExp(`\\s*${REF.source}`, "g"))].map((m) => [m.index, m.index + m[0].length] as const);
  for (let i = 0; i < text.length; i++) { const skip = skips.find(([a]) => a === i); if (skip) { i = skip[1] - 1; continue; } add(text[i]!, i); }
  const want = plain(withoutRefs(words)).replace(/[.;,]$/, ""), start = want === "" ? -1 : flat.indexOf(want);
  return start < 0 ? null : { from: at[start]!, to: at[start + want.length - 1]! + 1 };
}
