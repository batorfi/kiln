// r59 T020 (data-model.md §6, FR-027, FR-031, FR-032): what KILN can say about a draft before a person approves it. No model, the same every time. It finds what is missing or broken, and signs of poor
// writing; whether the writing is good, or a relation is described rightly, is for the person.
import type { Part } from "#durable/concept/documents.ts";
import { linkName } from "#record/config/concept-paths.ts";
import { inWords, openQuestions, parseBlocks, sameWords, type Block, type Parsed } from "./blocks.ts";
import { findMentions, readLinks, type SetPage } from "./links.ts";
import { OUTLINE, sectionsOf } from "./outline.ts";
import type { IdeaRow } from "./page.ts";
import { namesIn, readPicture } from "./picture/source.ts";

export interface Finding { code: string; stops: boolean; text: string }
export interface CheckInput {
  conceptId: string;
  part: Part;
  /** Parts that share this page. */
  also?: Part[];
  /** The draft, with its ids. */
  markdown: string;
  ideas: (IdeaRow & { removed?: boolean })[];
  /** Numbers of suggestions nobody has answered. */
  suggestions: number[];
  /** The rest of the set: pages in force and shared drafts. */
  others: SetPage[];
  /** Every other page of the vault by name, with nothing known of its ideas. */
  otherPages: string[];
  /** r60: how the code is, and not how it should be. */
  view?: "as-is";
  departsFrom?: string;
  /** The path of another page that already has this name. */
  nameTaken?: string;
}

/** Control characters, marks of no width, changes of direction, and tags that only a machine reads. Joiners stay: some scripts and emoji need them. */
export const UNSEEN = /[\u0000-\u0008\u000b-\u001f\u007f-\u009f\u200b\u200e\u200f\u2028-\u202e\u2060-\u2069\ufeff\u{e0000}-\u{e007f}]/u;
const around = (line: string): string => { const at = line.search(UNSEEN); return line.slice(Math.max(0, at - 25), at + 25).replace(new RegExp(UNSEEN, "gu"), "·").trim(); };
const PLACEHOLDER = /\b(?:TODO|TBD|FIXME|XXX)\b|\blorem ipsum\b|\[(?:insert|your|add|describe|fill)[^\]]*\](?!\()|<(?:insert|your|add|describe|fill)[^>]*>|\?\?\?/i;
const LONG = 45; // words in one sentence
const KNOWN = new Set(["OK", "ID", "PDF", "URL", "USA", "EU", "UK", "UN", "TV", "PC", "AM", "PM", "MUST", "NOT", "PRD"]);
const shorten = (s: string, n = 60): string => { const t = s.replace(/\s+/g, " "); return t.length > n ? `${t.slice(0, n).trimEnd()}…` : t; };
const wordsIn = (s: string): number => s.split(/\s+/).filter(Boolean).length;

/** Headings with nothing below them, down to the next heading of the same or a higher level. */
function emptySections(markdown: string): string[] {
  const lines = markdown.split("\n");
  const heads = lines.flatMap((l, i) => { const m = /^(#{2,6})\s+(.*?)\s*#*\s*$/.exec(l); return m ? [{ level: m[1].length, name: m[2], i }] : []; });
  return heads.filter((h, n) => {
    const next = heads.slice(n + 1).find((x) => x.level <= h.level)?.i ?? lines.length;
    return !lines.slice(h.i + 1, next).some((l) => l.trim() !== "" && !/^#{2,6}\s/.test(l) && !/^\*\*In one sentence/i.test(l) && !/^\s*<!--.*-->\s*$/.test(l));
  }).map((h) => h.name);
}

const FEW = new Set("a an the and or but of to in on at by for from with as is are was were be been it its this that these those which who they their them he she his her has have had do does will would can could so not".split(" "));
/** Sentences of different sections that say the same in nearly the same words. The opening sums the page up, so it may. */
function repeated(p: Parsed): string[] {
  const all = p.blocks.filter((b) => b.idea && b.section !== "").flatMap((b) => inWords(b).replace(/\s+/g, " ").split(/(?<=[.!?])\s+/).map((s) => ({ s, section: b.section, words: new Set((s.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? []).filter((w) => !FEW.has(w))) })).filter((x) => x.words.size >= 4));
  return all.flatMap((a, i) => {
    const twin = all.slice(0, i).find((b) => b.section !== a.section && [...a.words].filter((w) => b.words.has(w)).length / Math.max(a.words.size, b.words.size) >= 0.7);
    return twin ? [`"${a.section}" repeats what "${twin.section}" says: "${shorten(a.s)}"`] : [];
  });
}

function writing(p: Parsed, part: Part): string[] {
  const out: string[] = [];
  const ideas = p.blocks.filter((b) => b.idea);
  if (!["prd", "vocabulary", "decisions"].includes(part)) {
    if (part === "doc" && !(ideas[0]?.section === "" && ideas[0].kind === "paragraph" && !ideas[0].picture)) out.push("it does not open with the whole idea in one paragraph, before the first heading");
    for (const [name, blocks] of Map.groupBy(ideas, (b: Block) => b.section)) {
      if (blocks.length >= 3 && blocks.every((b) => b.kind === "item")) out.push(`"${name}" is only a list: could it be connected paragraphs?`);
      else if (blocks.length >= 3 && blocks.every((b) => wordsIn(inWords(b)) < 12)) out.push(`"${name || "the opening"}" is only short, separate statements`);
      const loose = blocks.some((b) => b.kind === "paragraph" && wordsIn(inWords(b)) > 25) ? blocks.filter((b) => b.kind === "item" && b.id) : [];
      if (loose.length === 1) out.push(`${loose[0].id} ("${shorten(loose[0].text)}") stands alone beside written-out text`);
    }
  }
  if (part !== "prd") out.push(...repeated(p));
  for (const b of ideas) for (const s of inWords(b).replace(/\s+/g, " ").split(/(?<=[.!?])\s+/)) if (wordsIn(s) > LONG) out.push(`a sentence of ${wordsIn(s)} words: "${shorten(s)}"`);
  const all = p.blocks.map(inWords).join("\n");
  for (const m of new Set(all.match(/\b[A-Z]{2,6}s?\b(?!-\d)/g) ?? [])) {
    const a = m.replace(/s$/, "");
    if (!KNOWN.has(a) && !new RegExp(`\\(${a}s?\\)|\\b${a}s?\\s*\\(`).test(all)) out.push(`"${a}" is not explained where it first appears`);
  }
  if (!p.oneSentence) out.push("there is no last line that says it in one sentence (**In one sentence:** …)");
  return out;
}

export interface Term { term: string; avoid: string[] }
/** A vocabulary page's terms: "**Lease**: what it means. Avoid: lock, hold." */
export const readTerms = (vocabulary: string): Term[] => parseBlocks(vocabulary).blocks.flatMap((b) => {
  const term = /^\*\*(.+?):?\*\*/.exec(b.text)?.[1];
  return term ? [{ term, avoid: (/\bavoid:\s*\**\s*([^.\n]+)/i.exec(b.text)?.[1] ?? "").split(",").map((s) => s.replace(/[*_"]/g, "").trim()).filter(Boolean) }] : [];
});
const escaped = (s: string): string => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const uses = (text: string, word: string): boolean => new RegExp(`(?<![\\p{L}\\p{N}])${escaped(word)}(?![\\p{L}\\p{N}])`, "iu").test(text);

export function checkConcept(c: CheckInput): Finding[] {
  const out: Finding[] = [];
  const stop = (code: string, text: string): void => { out.push({ code, stops: true, text }); };
  const show = (code: string, text: string): void => { out.push({ code, stops: false, text }); };
  const p = parseBlocks(c.markdown);
  const live = p.blocks.filter((b) => b.idea);
  const has = (name: string): boolean => p.sections.some((s) => s.name.toLowerCase() === name.toLowerCase());
  if (!p.title) stop("no-title", "it has no title: begin with a line like \"# Title\"");
  if (live.length === 0) stop("empty", "there is nothing in it yet");
  for (const { part, name, alias } of sectionsOf([c.part, ...(c.also ?? [])], "required")) if (!has(name)) stop("missing-part", `the ${OUTLINE[part].title.toLowerCase()} needs a section "${name}"${alias && has(alias) ? `: rename "${alias}", which says the same` : ""}`);
  for (const name of emptySections(c.markdown)) stop("empty-section", `the section "${name}" is empty: write it, or take the heading away`);
  for (const b of p.blocks) if (PLACEHOLDER.test(b.text)) stop("placeholder", `text that was to be filled in: "${shorten(b.text)}"`);
  if (PLACEHOLDER.test(p.title)) stop("placeholder", `the title is not filled in: "${shorten(p.title)}"`);
  const unseen = c.markdown.split("\n").flatMap((l, i) => (UNSEEN.test(l) ? [i + 1] : []));
  if (unseen.length > 0) stop("unseen", `there are characters that nobody can see, or that turn the direction of the text, in line ${unseen.slice(0, 5).join(", ")}${unseen.length > 5 ? " and more" : ""}: "${around(c.markdown.split("\n")[unseen[0] - 1])}". Write it again without them`); // r60 (T077): a person approves what they read
  if (c.nameTaken) stop("name-taken", `the name "${linkName(c.conceptId)}" is already used by ${c.nameTaken}: a link could mean either`);

  // links
  const own = linkName(c.conceptId);
  const set = new Map(c.others.map((o) => [o.path.split("/").at(-1)!.replace(/\.md$/, ""), o]));
  const links = readLinks(c.markdown);
  for (const l of links) {
    const target = l.name === own ? c.markdown : set.get(l.name)?.body;
    if (target === undefined && !c.otherPages.includes(l.name)) stop("broken-link", `[[${l.name}]] leads nowhere: there is no such page yet. Name it without a link until there is`);
    else if (l.idea && target !== undefined && !parseBlocks(target).blocks.some((b) => b.id === l.idea)) stop("broken-link", `[[${l.name}#^${l.idea}]] leads to an idea that is not on that page`);
  }
  if (c.others.length > 0 && !links.some((l) => l.name !== own)) show("no-links", "it links to no other page of the set: what does it depend on, or affect?");
  for (const name of findMentions(c.markdown, c.others.filter((o) => o.conceptId !== c.conceptId))) show("mention", `it mentions ${name} without a link: [[${name}]]`);

  // pictures (r60, FR-042, FR-043)
  const known = new Set([p.title, own, ...c.others.flatMap((o) => [o.title, o.conceptId, ...(o.part === "vocabulary" ? readTerms(o.body).map((t) => t.term) : [])])].map(sameWords)), unknown = new Set<string>(), named: string[] = [];
  for (const { picture: x, section, id } of p.blocks) {
    if (!x) continue;
    const which = `the picture ${id ?? (x.sentence ? `"${shorten(x.sentence, 40)}"` : section ? `under "${section}"` : "at the beginning")}`, read = readPicture(x.fence, x.source);
    if ("fault" in read) stop("picture", `${which} cannot be drawn. Line ${read.fault.line} of its source: ${read.fault.text}`);
    else for (const n of namesIn(read.picture)) { named.push(n); if (!known.has(sameWords(n))) unknown.add(n); }
    if (!x.sentence) stop("picture-sentence", `${which} has no sentence that says the same. Write it below the source: **Picture:** …`);
    if (x.unmarked) stop("picture-mark", `${which} is a mock-up and does not say so. Its sentence begins with **Picture (illustrative mock-up):**`);
  }
  if (unknown.size > 0) show("picture-name", `named in a picture, and neither a page nor a term of the set: ${[...unknown].map((n) => `"${n}"`).join(", ")}`);

  // origins
  const rows = new Map(c.ideas.filter((i) => !i.removed).map((i) => [i.id, i]));
  for (const b of live) {
    if (b.picture && !b.picture.sentence) continue; // it has nowhere to carry its number: said above
    const row = b.id ? rows.get(b.id) : undefined;
    if (!row || row.origins.length === 0) { stop("no-origin", `it is not known where this came from: "${shorten(inWords(b))}"`); continue; }
    if (row.origins.some((o) => o.kind === "code") && row.citations.length === 0) stop("no-citation", `${row.id} is said to be read from the code, but no place is named`);
    if (row.origins.some((o) => o.kind === "research") && row.citations.length === 0) stop("no-citation", `${row.id} is from research, but its source is not named`);
    if (row.assumption && row.citations.length === 0) show("assumption", `${row.id} is an assumption without a source: "${shorten(inWords(b))}"`);
  }
  if (c.suggestions.length > 0) show("suggestions", `${c.suggestions.length} suggestion${c.suggestions.length === 1 ? " is" : "s are"} not answered and stay${c.suggestions.length === 1 ? "s" : ""} out of the page: ${c.suggestions.join(", ")}`);
  const open = openQuestions(p);
  if (open.length > 0) show("open-questions", `${open.length} open question${open.length === 1 ? "" : "s"}: ${open.map((q) => `"${shorten(q)}"`).join(", ")}`);

  const vocabulary = c.others.find((o) => o.part === "vocabulary" && !o.view); // the words the product should use, not the ones the code happens to
  const text = [...p.blocks.map(inWords), ...named].join("\n");
  for (const t of vocabulary && c.part !== "vocabulary" ? readTerms(vocabulary.body) : []) {
    for (const a of t.avoid) if (uses(text, a)) show("vocabulary", `it says "${a}"; the vocabulary's word is "${t.term}"`);
    // only a term with capitals of its own ("GitHub"), not one that merely begins a line
    if (/\p{Lu}/u.test(t.term.slice(1)) && uses(text, t.term) && !text.includes(t.term)) show("vocabulary", `"${t.term}" is written differently here`);
  }
  if (c.departsFrom && !c.others.some((o) => o.conceptId === c.departsFrom && o.view === "as-is")) stop("departs-from", `it departs from "${c.departsFrom}", and there is no such page of how the product is`);
  if (c.view !== "as-is") for (const w of writing(p, c.part)) show("writing", w); // what KILN reads from code is a list of facts, and is not judged as prose
  return out;
}
export const stopping = (findings: Finding[]): Finding[] => findings.filter((f) => f.stops);
