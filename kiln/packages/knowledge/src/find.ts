// r56 (FR-001, FR-002, FR-015, FR-016, research R6): the pages of several knowledge bases, listed and searched. Read from the files each time: there is no index that could say something else than they do. No model.
import { lstat, readdir, readFile, realpath } from "node:fs/promises";
import { join, relative, sep } from "node:path";
import { isConceptPath } from "#record/config/concept-paths.ts";

export type Scope = "factory" | "workshop" | "team";
export interface Base { scope: Scope; path: string }
export const KINDS = ["concept", "research", "feature", "codebase", "reference", "answer", "learning", "other"] as const;
export type Kind = (typeof KINDS)[number];
/** `name`: the path below `pages/`, without its ending. It is looked up in this list and never opened as a path. */
export interface Entry { scope: Scope; name: string; path: string; title: string; kind: Kind; text: string }
export interface Around { text: string; from: number; to: number }
export interface Hit { entry: Entry; around: Around[] }
export const MOST_HITS = 50;
const KEPT = /^(?:index|log|agents)\.md$/i;
const FRONT = /^\uFEFF?---[ \t]*\r?\n[\s\S]*?\r?\n---[ \t]*(?:\r?\n|$)/;

/** Where the pages of a base are. The team's folder holds pages at any place; its signed concepts belong to the Concepts screen. */
const inside = (scope: Scope, p: string): boolean => !p.split("/").some((x) => x.startsWith(".")) && /\.md$/i.test(p) && (scope === "team" ? !/^(?:raw|concepts?)\//i.test(p) && !KEPT.test(p) : p.startsWith("pages/"));
/** What a link to the page says: links leave the folders out. */
export const lastName = (name: string): string => name.split("/").at(-1)!;
export const nameIn = (path: string): string => path.replace(/^pages\//, "").replace(/\.md$/i, "");
function kindOf(name: string, path: string, text: string): Kind {
  const front = FRONT.exec(text)?.[0] ?? "";
  if (isConceptPath(path)) return "concept";
  if (name.startsWith("research/") && /^research(?:-for)?:/m.test(front)) return "research";
  if (name.startsWith("codebase/")) return "codebase";
  if (name.startsWith("answers/") || /^filed-by:/m.test(front)) return "answer";
  if (/^learning-/.test(name)) return "learning";
  if (/-reference$/.test(name)) return "reference";
  if (/-(?:explainer-[^/]+|howto)$|^decision-/.test(name)) return "feature";
  return "other";
}
const titleOf = (text: string, name: string): string => {
  const front = FRONT.exec(text)?.[0] ?? "";
  return (/^#[ \t]+(.+?)[ \t]*#*[ \t]*$/m.exec(text.slice(front.length))?.[1] ?? /^title:[ \t]*["']?(.+?)["']?[ \t]*$/m.exec(front)?.[1] ?? name.split("/").at(-1)!).trim();
};

/** r68 (FR-018): for a command that Claude Code runs: which pages of a base are not listed. Null: all are. It is set once for the whole process, before the command. */
let hidden: ((b: Base) => Promise<(e: Entry) => boolean>) | null = null;
export const hidePages = (h: typeof hidden): void => { hidden = h; };
/** Every page, by base and name. A link is not followed, whether it is a page or a folder on the way (FR-042). */
export async function listPages(bases: readonly Base[]): Promise<Entry[]> {
  const out: Entry[] = [];
  for (const b of bases) {
    const closed = await hidden?.(b), first = out.length;
    const root = await realpath(b.path).catch(() => null);
    if (root === null) continue;
    const top = b.scope === "team" ? root : join(root, "pages");
    if (!(await lstat(top).catch(() => null))?.isDirectory()) continue;
    const paths = (await readdir(top, { recursive: true, withFileTypes: true })).filter((e) => e.isFile()).map((e) => relative(root, join(e.parentPath, e.name)).split(sep).join("/")).filter((p) => inside(b.scope, p)).sort();
    for (let i = 0; i < paths.length; i += 64) {
      const texts = await Promise.all(paths.slice(i, i + 64).map((p) => readFile(join(root, p), "utf8").catch(() => null)));
      texts.forEach((text, k) => { if (text === null) return; const path = paths[i + k], name = nameIn(path); out.push({ scope: b.scope, name, path, title: titleOf(text, name), kind: kindOf(name, path, text), text }); });
    }
    if (closed) out.splice(first, out.length, ...out.slice(first).filter((e) => !closed(e)));
  }
  return out;
}
export const pageNamed = (all: readonly Entry[], scope: string, name: string): Entry | undefined => all.find((e) => e.scope === scope && e.name === name);

/** Case and accents do not matter. One sign may become several, or none. */
const foldAll = (s: string): string => s.normalize("NFD").replace(/\p{M}+/gu, "").toLowerCase();
/** The same, and for each sign of the result where it began in `s`. */
function folded(s: string): { text: string; at: number[] } {
  let text = ""; const at: number[] = [];
  for (let i = 0; i < s.length; ) { const c = String.fromCodePoint(s.codePointAt(i)!), f = foldAll(c); for (let k = 0; k < f.length; k++) at.push(i); text += f; i += c.length; }
  at.push(s.length);
  return { text, at };
}
export const wordsOf = (q: string): string[] => [...new Set(foldAll(q).split(/\s+/).filter((w) => w !== ""))];
const SIDE = 60;
/** At most two places, each with some words on both sides, on one line. */
function places(body: string, words: string[]): Around[] {
  const out: Around[] = [];
  for (const line of body.split(/\r?\n/)) {
    if (line.trim() === "") continue;
    const f = folded(line), found = words.map((w) => [f.text.indexOf(w), w.length] as const).filter(([i]) => i >= 0).sort((a, b) => a[0] - b[0])[0];
    if (!found) continue;
    const from = f.at[found[0]], to = f.at[found[0] + found[1]];
    let a = Math.max(0, from - SIDE), b = Math.min(line.length, to + SIDE);
    while (a > 0 && a < from && /\S/.test(line[a - 1])) a++;
    while (b < line.length && b > to && /\S/.test(line[b])) b--;
    const lead = `${a > 0 ? "…" : ""}`, shown = line.slice(a, b), cut = shown.length - shown.trimStart().length;
    out.push({ text: `${lead}${shown.trim()}${b < line.length ? "…" : ""}`, from: from - a - cut + lead.length, to: to - a - cut + lead.length });
    if (out.length === 2) break;
  }
  return out;
}
/** All words must occur in the title or the text. First by words in the title, then in a heading, then by how often, then by name. */
export function searchIn(all: readonly Entry[], question: string, most = MOST_HITS): { hits: Hit[]; total: number } {
  const words = wordsOf(question), found: { e: Entry; body: string; score: [number, number, number] }[] = [];
  if (words.length === 0) return { hits: [], total: 0 };
  for (const e of all) {
    const body = e.text.replace(FRONT, ""), title = foldAll(e.title), text = foldAll(body);
    if (!words.every((w) => title.includes(w) || text.includes(w))) continue;
    const heads = text.match(/^#{1,6}[ \t].*$/gm)?.join("\n") ?? "", n = (hay: string): number => words.filter((w) => hay.includes(w)).length;
    found.push({ e, body, score: [n(title), n(heads), words.reduce((s, w) => s + text.split(w).length - 1, 0)] });
  }
  found.sort((a, b) => b.score[0] - a.score[0] || b.score[1] - a.score[1] || b.score[2] - a.score[2] || (a.e.name < b.e.name ? -1 : a.e.name > b.e.name ? 1 : 0) || (a.e.scope < b.e.scope ? -1 : 1));
  return { total: found.length, hits: found.slice(0, most).map(({ e, body }) => { const lines = places(body.replace(/^#[ \t].*$/m, ""), words); return { entry: e, around: lines }; }) };
}

/** Words that every question has. Others are weighed by how few pages have them. */
const COMMON = new Set("a an and are as at be been but by can could did do does for from had has have how i if in into is it its me my not of on one or our should so than that the their them then there these they this to was we were what when where which who why will with would you your".split(" "));
/** The words of a question that say what it is about. A word also finds the ones that begin with it, and a plural its singular. */
const about = (question: string): RegExp[] => [...new Set(telling(question))].map((w) => new RegExp(`(?<![\\p{L}\\p{N}])${w}`, "gu"));
/** How rare a word is that stands in `n` of `all` texts, and what one text gets for having it `count` times. The usual measure (BM25). */
export const rarity = (all: number, n: number): number => Math.log(1 + (all - n + 0.5) / (n + 0.5));
export const worth = (rare: number, count: number, length: number, mean: number): number => (rare * count * 2.2) / (count + 1.2 * (0.25 + (0.75 * length) / mean));
/** The words of a text that say something, as often as they stand there; a plural as its singular. */
export const telling = (text: string): string[] => foldAll(text).split(/[^\p{L}\p{N}]+/u).filter((w) => w.length > 1 && !COMMON.has(w)).map(stem);
const stem = (w: string): string => (w.length > 4 ? w.replace(/(?:ies|es|s|y)$/, "") : w.length === 4 ? w.replace(/(?<!s)s$/, "") : w);
/** How well each text answers to the words, by the usual measure (BM25): a rare word weighs more, the tenth time a word stands there adds little, and a long text gets nothing for being long. */
function weigh(words: readonly RegExp[], texts: readonly string[]): number[] {
  const lengths = texts.map((t) => t.length), mean = lengths.reduce((a, b) => a + b, 0) / Math.max(1, texts.length) || 1, counts = words.map((w) => texts.map((t) => t.match(w)?.length ?? 0));
  const rare = counts.map((c) => { const n = c.filter((x) => x > 0).length; return rarity(texts.length, n); });
  return texts.map((_, i) => counts.reduce((sum, c, w) => sum + worth(rare[w], c[i], lengths[i], mean), 0));
}
/** The pages a question in ordinary words is most likely about, the best first: any of its words will do. A word in the name counts as much again as one in the text. */
export function likelyIn(all: readonly Entry[], question: string): Entry[] {
  const words = about(question);
  if (words.length === 0) return [];
  const body = weigh(words, all.map((e) => foldAll(e.text.replace(FRONT, "")))), name = weigh(words, all.map((e) => `${foldAll(e.title)} ${e.name.toLowerCase()}`));
  return all.map((e, i) => ({ e, score: body[i] + name[i] })).filter((x) => x.score > 0).sort((a, b) => b.score - a.score || (a.e.name < b.e.name ? -1 : 1)).map((x) => x.e);
}
/** Which part of a long page a question is most likely about, counted from 0. The first, when none is better. */
export function likelyPart(parts: readonly string[], question: string): number {
  const w = weigh(about(question), parts.map(foldAll));
  return Math.max(0, w.indexOf(Math.max(...w)));
}
