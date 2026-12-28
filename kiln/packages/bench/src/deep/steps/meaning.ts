// r67 (R7, FR-016c, FR-016d): what the research means for one factory. Only this step sees chapters and the factory's pages together, and what it says stays with the factory.
import { pagesRead } from "../brief.ts";
import { chaptersNow, type Mark } from "../page.ts";
import { factFaults, locate, oneForm, plain, refsOf } from "../prose.ts";
import type { Part } from "../records.ts";
import { material, pagesText, rows, str, type DeepStep } from "../session.ts";
import { chapterText, groundsOf, isProse, partOf } from "./write.ts";

const MOST_POINTS = 6;
export const meaning: DeepStep = {
  async stage(c) {
    if (c.records.note(c.id, c.step, "parts")) return null;
    const ids = pagesRead(c.brief).map((p) => p.id), pages = (await c.d.pages(ids)).filter((p) => !p.restricted || !c.elsewhere), chapters = chaptersNow(c.records, c.id), prose = chapters.filter(isProse);
    const save = (parts: Part[], marks: Mark[]): void => { c.records.keep(c.id, c.step, "marks", marks); c.records.keep(c.id, c.step, "read", pages.map((p) => ({ id: p.id, title: p.title, version: p.version }))); c.records.keep(c.id, c.step, "parts", parts); };
    if (pages.length === 0 || prose.length === 0) { save([], []); return null; }
    const grounds = groundsOf(c), text = await pagesText(c, ids, { most: 40_000 });
    return {
      name: "meaning", longest: 8_000,
      brief: `${material("the chapters of the research", chapterText(chapters))}\n\n${text}\n\nSay what the research means for ${c.brief.factory}: at most ${MOST_POINTS} points, the most important first. A point joins one passage of the research with one place of a page above. First name what speaks against something that is decided there. Do not repeat the research, and do not name a point that would be true for every product. If nothing bears on it, the list is empty.\nPages: ${pages.map((p) => `"${p.id}" is ${p.title}`).join("; ")}.\nAnswer: {"points": [{"title": "at most ten words", "text": "what follows, in two or three sentences, with the findings as [F4]", "part": "chapter-2/1", "passage": "words of that paragraph, copied exactly", "page": "${pages[0]!.id}", "words": "words of that page, copied exactly", "against": false}]}`,
      take(a, last) {
        if (!Array.isArray(a.points) && !last) return 'there is no list "points"';
        const wrong: string[] = [], parts: Part[] = [], marks: Mark[] = [];
        for (const [i, x] of rows(a.points).entries()) {
          const words = str(x.passage, 400), said = str(x.words, 300), page = pages.find((p) => p.id === str(x.page, 100) || p.title === str(x.page, 100)), at = prose.find((p) => p.id === str(x.part, 40) && locate(p.text, words)) ?? prose.find((p) => locate(p.text, words)), own = oneForm(str(x.text, 1_200));
          const full = refsOf(own).length > 0 || !at ? own : `${own} ${refsOf(at.text).slice(0, 3).map((n) => `[F${n}]`).join("")}`;
          const known = page ? [{ text: "", quote: "", source: page.text }] : [], figures = new Map(grounds); known.forEach((g) => { for (const n of refsOf(full)) { const f = figures.get(n); if (f) figures.set(n, { ...f, source: `${f.source}\n${g.source}` }); } }); // a number may also be the factory's own
          const faults = [...(!at || plain(words).length < 10 ? ["its passage does not stand in a paragraph"] : []), ...(!page ? ["there is no such page"] : plain(said).split(" ").length < 3 || !plain(page.text).includes(plain(said)) ? ["its words do not stand in the page"] : []), ...(own === "" ? ["it says nothing"] : factFaults(full, figures))];
          if (faults.length > 0) { wrong.push(`point ${i + 1}: ${faults.join(", ")}`); continue; }
          if (parts.length === MOST_POINTS) break;
          const id = `meaning/${parts.length + 1}`;
          parts.push(partOf(id, full, { title: str(x.title, 120) || "A point", conclusion: true, rests: { part: at!.id, page: page!.id, title: page!.title, version: page!.version, words: said, against: x.against === true } })); marks.push({ part: at!.id, words, for: id });
        }
        if (wrong.length > 0 && !last) return wrong.slice(0, 8).join("; ");
        save(parts, marks);
      },
      giveUp() { save([], []); c.records.keep(c.id, c.step, "failed", true); },
    };
  },
};
