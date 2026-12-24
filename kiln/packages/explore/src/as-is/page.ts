// r60 T031–T033: the statements as a page, in the order an engineer reads them. Pure.
import { fromCode } from "#bench/concept/ideas.ts";
import type { ConceptPage, IdeaRow } from "#knowledge/concepts/page.ts";
import { moduleId, type ModuleStructure } from "#scan/structure.ts";
import type { FoundArea, FoundTerm } from "./inferred.ts";
import { areaName, AREAS, MAP, ORDER, VOCABULARY, type AsIsPage, type Statement } from "./measured.ts";

const SCOPE = "it says how the code is, and not how it should be";
const place = (section: string): number => (section === "" ? -1 : ORDER.indexOf(section) === -1 ? ORDER.length : ORDER.indexOf(section));
const ended = (s: string): string => s.trim().replace(/([^.!?])$/, "$1.");
/** An area on the map, with its modules in the text: whoever has the page can go on from it. */
export const areaStatement = (a: FoundArea): Statement => ({ section: AREAS, item: true, label: "inferred", text: `**${a.title}**: ${a.says.map((s, i) => `${a.modules.length > 1 ? `\`${a.modules[i]}\`: ` : ""}${ended(s.text)}`).join(" ")} Its modules: ${a.modules.map((x) => `\`${x}\``).join(", ")}.`, citations: a.says.flatMap((s) => s.citations) });

export const mapPage = (product: string, measured: Statement[], areas: FoundArea[], dropped: number): AsIsPage => ({
  name: MAP, title: `System map of ${product}, as it is`, statements: [...areas.map(areaStatement), ...measured], dropped, oneSentence: `The parts of ${product} and how they relate, read from its code.`,
  scope: `*Scope: ${SCOPE}.${areas.length === 0 ? " No model was asked, so it does not say what the parts are for." : ""}*`,
});
export const vocabularyPage = (product: string, terms: FoundTerm[], dropped: number): AsIsPage => ({ name: VOCABULARY, title: `Vocabulary of ${product}, as it is`, statements: terms.map((t) => t.statement), dropped, oneSentence: `The words that the code of ${product} uses in a meaning of its own.`, scope: `*Scope: ${SCOPE}.*` });
export const areaPage = (title: string, statements: Statement[], dropped: number, asked: boolean): AsIsPage => ({ name: areaName(title), title: `${title}, as it is`, statements, dropped, oneSentence: `What ${title} is made of and does, read from its code.`, scope: `*Scope: ${SCOPE}.${asked ? "" : " No model was asked, so it does not say what this area is for."}*` });

const sorted = (all: Statement[]): Statement[] => all.map((s, i) => ({ s, i })).sort((a, b) => place(a.s.section) - place(b.s.section) || a.i - b.i).map((x) => x.s);
/** A first draft: every statement with its number, its origin and its place. */
export function firstDraft(p: AsIsPage, commit: string, by: string): ConceptPage {
  const ideas: IdeaRow[] = [], out: string[] = p.scope ? [p.scope] : [];
  let section = "", item = false;
  for (const s of sorted(p.statements)) {
    const id = `i${ideas.length + 1}`;
    if (s.section !== section) { out.push("", `## ${s.section}`); section = s.section; item = false; }
    out.push(...(item && s.item ? [] : [""]), `${s.item ? "- " : ""}${s.text} ^${id}`);
    item = s.item;
    ideas.push({ id, ...fromCode(s.label, by), assumption: false, citations: s.citations });
  }
  return { concept: p.name, status: "draft", owner: by, version: 0, lastIdea: ideas.length, view: "as-is", commit: commit.slice(0, 12), title: p.title, body: out.join("\n").trim(), ideas, oneSentence: p.oneSentence };
}

/** The modules of an area that a map names: `**Payments**: …`. */
export function areaOnMap(map: string, name: string, all: ModuleStructure[]): { title: string; modules: Set<string> } | undefined {
  const ids = new Set(all.map(moduleId)), wanted = name.trim().toLowerCase();
  for (const m of map.matchAll(/^\s*[-*]\s+\*\*(.+?)\*\*:?(.*)$/gm)) {
    if (m[1].toLowerCase() !== wanted && areaName(m[1]) !== areaName(name)) continue;
    const modules = new Set([...m[2].slice(m[2].lastIndexOf("Its modules:")).matchAll(/`([^`]+)`/g)].map((x) => x[1]).filter((x) => ids.has(x)));
    if (modules.size > 0) return { title: m[1], modules };
  }
  return undefined;
}
