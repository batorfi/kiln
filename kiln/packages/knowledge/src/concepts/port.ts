// r60 T006 (research.md R2; data-model.md §4): turns approved versions into words — for a step of a feature, cut to the room it has, and for a brief. Every version is read from its own commit and compared
// with the digest its approval recorded: a text nobody approved is never handed on. It never throws; what cannot be read is named.
import type { ConceptsApi, ConceptText, PinnedPage } from "#durable/types.ts";
import { pageOfConcept } from "#record/config/concept-paths.ts";
import { describePageLabels, readPageLabels } from "#record/config/page-labels.ts";
import { isMarkedRestricted, restrictedIn } from "#record/config/restricted.ts";
import { parseBlocks, picturesInWords, sameWords, withoutIds } from "./blocks.ts";
import { sentenceOf, VIEW_WORDS } from "./links.ts";
import { contentDigest, parsePage, type ConceptPage } from "./page.ts";
import { requirementBlocks, readRequirements } from "./prd.ts";
import { versionText } from "./set.ts";

interface Read { page: ConceptPage; text: string }

async function readVersion(vault: string, p: PinnedPage): Promise<Read | string> {
  const text = await versionText(vault, pageOfConcept(p), p.commit).catch(() => null);
  const page = text === null ? null : parsePage(text);
  if (text === null || !page) return "its approved text could not be read";
  return contentDigest(page) === p.digest ? { page, text } : "its text is not the one that was approved";
}
const headOf = (p: PinnedPage): string => `## ${p.id}, version ${p.version} (${VIEW_WORDS[p.view ?? "to-be"]})`;
const oneLine = (r: Read): string => sentenceOf(r.page);
/** The served requirements of a PRD, word for word. */
function requirementsOf(r: Read, ids: string[]): string {
  const wanted = new Set(readRequirements(r.page.body).filter((x) => ids.includes(x.id)).map((x) => x.id));
  const found = requirementBlocks(r.page.body).filter((b) => [...wanted].some((id) => b.text.startsWith(`**${id}**`)));
  return found.map((b) => `- ${b.text.replace(/\s+/g, " ")}`).join("\n");
}

/** `changed`: what is to be said of an as-is page whose code has gone on (r60, FR-025). Only a caller that has the code can say it. */
export const makeConceptsPort = (vault: string, changed?: (page: ConceptPage) => Promise<string>): ConceptsApi => ({
  async background(want, maxChars, elsewhere) {
    const leftOut: string[] = [];
    const parts: string[] = [];
    let room = maxChars;
    const closed = elsewhere ? (await restrictedIn(vault)).paths : undefined; // r56 (R1)
    const take = (text: string): boolean => { if (text.length + 2 > room) return false; parts.push(text); room -= text.length + 2; return true; };
    for (const p of want.pages) {
      const r = await readVersion(vault, p);
      if (typeof r === "string") { leftOut.push(`${p.id} (${r})`); continue; }
      if (closed && (closed.has(pageOfConcept(p)) || isMarkedRestricted(r.text))) { leftOut.push(`${p.id} (restricted: it stays on this machine)`); continue; }
      const body = p.part === "prd" ? requirementsOf(r, want.requirements) : withoutIds(picturesInWords(r.page.body));
      if (body === "") continue; // a PRD in which this feature serves nothing
      if (take(`${headOf(p)}\n\n${body}`)) continue;
      // in short: the page's own sentence; a PRD has no shorter form that would be true
      leftOut.push(p.part !== "prd" && take(`${headOf(p)}, in short\n\n${oneLine(r)}`) ? `${p.id} (shortened)` : p.id);
    }
    return { text: parts.join("\n\n"), leftOut };
  },
  async describe(pages) {
    return Promise.all(pages.map(async (p): Promise<ConceptText> => {
      const base = { id: p.id, version: p.version, view: p.view ?? "to-be" } as const;
      const r = await readVersion(vault, p);
      if (typeof r === "string") return { ...base, title: p.id, sentence: "", labels: "labels not available", problem: r };
      const since = r.page.view ? await changed?.(r.page).catch(() => "") : undefined;
      return { ...base, title: r.page.title, sentence: oneLine(r), labels: describePageLabels(readPageLabels(r.text)), ...(since ? { changed: since } : {}) };
    }));
  },
  async requirements(prd, ids) {
    const r = await readVersion(vault, prd);
    return typeof r === "string" ? [] : readRequirements(r.page.body).filter((x) => ids.includes(x.id)).map((x) => ({ id: x.id, priority: x.priority, text: x.text }));
  },
  async compare(from, to) {
    const [a, b] = await Promise.all([readVersion(vault, from), readVersion(vault, to)]);
    if (typeof a === "string" || typeof b === "string") return "what changed could not be read";
    const ideas = (r: Read): Map<string, string> => new Map(parseBlocks(r.text).blocks.flatMap((x) => (x.idea && x.id ? [[x.id, sameWords(x.text)] as const] : [])));
    const [was, is] = [ideas(a), ideas(b)];
    const count = (n: number, word: string): string[] => (n > 0 ? [`${n} ${n === 1 ? "idea" : "ideas"} ${word}`] : []);
    const said = [
      ...count([...is].filter(([id, t]) => was.has(id) && was.get(id) !== t).length, "changed"), ...count([...is.keys()].filter((id) => !was.has(id)).length, "added"), ...count([...was.keys()].filter((id) => !is.has(id)).length, "removed"),
    ];
    return said.length > 0 ? said.join(", ") : "no idea changed, only its wording or its sources";
  },
});
