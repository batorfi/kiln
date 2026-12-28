// r64 (research R1): which pages a page most likely belongs with, so that a model is asked about a few and not about all. By their words, on this machine, without a model and without an index on disk.
import { rarity, telling, worth, type Entry } from "../find.ts";
import { withoutRelated } from "./section.ts";

export const MOST_LIKELY = 8, TELLING = 40;
interface Read { entry: Entry; counts: Map<string, number>; length: number }
/** `of`: for each word, the pages that have it. */
export interface Words { pages: Read[]; at: Map<Entry, number>; of: Map<string, number[]>; mean: number }
const FRONT = /^\uFEFF?---[ \t]*\r?\n[\s\S]*?\r?\n---[ \t]*(?:\r?\n|$)/;
/** A word of the title stands for more than one in the text. */
const TITLE = 3;

/** Every page read once. The section "Related" is left out: what is linked already would make itself likely. */
export function wordsIn(all: readonly Entry[]): Words {
  const of = new Map<string, number[]>(), at = new Map<Entry, number>();
  const pages = all.map((entry, i) => {
    const counts = new Map<string, number>(), body = telling(withoutRelated(entry.text).replace(FRONT, "")), title = telling(entry.title);
    for (const w of body) counts.set(w, (counts.get(w) ?? 0) + 1);
    for (const w of title) counts.set(w, (counts.get(w) ?? 0) + TITLE);
    for (const w of counts.keys()) { const list = of.get(w); if (list) list.push(i); else of.set(w, [i]); }
    at.set(entry, i);
    return { entry, counts, length: body.length + title.length };
  });
  return { pages, at, of, mean: pages.reduce((n, p) => n + p.length, 0) / Math.max(1, pages.length) || 1 };
}
/** All other pages, the likeliest for this one first, without those that `not` names. The end of it shares no telling word with the page. */
export function byLikeness(words: Words, page: Entry, not: (other: Entry) => boolean = () => false): { entry: Entry; score: number }[] {
  const me = words.at.get(page), all = words.pages.length;
  if (me === undefined) return [];
  const mine = [...words.pages[me].counts].filter(([w]) => words.of.get(w)!.length > 1).map(([w, n]) => { const rare = rarity(all, words.of.get(w)!.length); return { w, rare, tells: worth(rare, n, words.pages[me].length, words.mean) }; }).sort((x, y) => y.tells - x.tells || (x.w < y.w ? -1 : 1)).slice(0, TELLING);
  const score = new Map<number, number>();
  for (const { w, rare } of mine) for (const i of words.of.get(w)!) if (i !== me) score.set(i, (score.get(i) ?? 0) + worth(rare, words.pages[i].counts.get(w)!, words.pages[i].length, words.mean));
  return words.pages.map((p, i) => ({ entry: p.entry, score: score.get(i) ?? 0 })).filter((x) => x.entry !== page && !not(x.entry)).sort((x, y) => y.score - x.score || (x.entry.name < y.entry.name ? -1 : 1));
}
/** The likeliest pages by their words. */
export const likelyFor = (words: Words, page: Entry, not?: (other: Entry) => boolean, most = MOST_LIKELY): Entry[] => byLikeness(words, page, not).filter((x) => x.score > 0).slice(0, most).map((x) => x.entry);
