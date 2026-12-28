// r59 T007 (research.md R3): a concept's text as blocks — paragraphs, list items, requirements — each with a permanent id at its end (`^i7`), which a link can point at. Pure: text in, text out.
// Headings, tables, code, the scope line, open questions and the page's last sentence are not key ideas and carry no id.
import { sayPicture } from "./picture/scene.ts";
import { FENCES, readPicture, type Fence } from "./picture/source.ts";
import { isRelatedLine } from "../related/section.ts";

export interface Block {
  id: string | null;
  text: string;
  kind: "paragraph" | "item";
  /** r60 (R18): a source and its sentence are one idea. `text` holds both, as they stand in the page. */
  picture?: PictureBlock;
  /** The heading it stands under; "" before the first. */
  section: string;
  idea: boolean;
  /** First and last line, from 0. */
  from: number;
  to: number;
}
/** `line`: where the source begins in the page, from 0. */
export interface PictureBlock { fence: Fence; source: string; sentence: string; line: number; /** A mock-up that does not say in the page that it is only an illustration. */ unmarked?: true }
export interface Parsed { title: string; blocks: Block[]; sections: { name: string; line: number }[]; oneSentence: string }

export const MAP_LINE = "*Part of the [[concept-map]].*";
export const OPEN_QUESTIONS = "Open questions";
export const SOURCES = "Sources and origins";
const ID = /[ \t]+\^(i\d+)[ \t]*$/;
const ITEM = /^\s*(?:[-*+]|\d+[.)])\s+/;
const ONE = /^\*\*In one sentence:?\*\*:?\s*/i;
const PICTURE = /^\*\*Picture(?: \(illustrative mock-up\))?:\*\*\s*/i;
const isPicture = (info: string): info is Fence => (FENCES as readonly string[]).includes(info);
/** A picture as it stands in a page. A mock-up says that it is only an illustration, in every editor (FR-043). */
export const pictureText = (fence: Fence, source: string, sentence: string): string => `\`\`\`${fence}\n${source.replace(/\s+$/, "")}\n\`\`\`\n**Picture${fence === "kiln-mockup" ? " (illustrative mock-up)" : ""}:** ${sentence.replace(/\s+/g, " ").trim()}`;
const PICTURE_TEXT = new RegExp(`^\\s*\`\`\`(?:${FENCES.join("|")})\\s`);
/** r67 (R9): a line that KILN wrote under "Related" leads to another page, and is no idea of the concept. One that has a number is a person's own, from before. */
const leads = (section: string, line: string, id: string | null): boolean => id === null && section.toLowerCase() === "related" && isRelatedLine(line);
const NOT_IDEAS = new Set([OPEN_QUESTIONS, SOURCES].map((s) => s.toLowerCase()));
const FRONT = /^---\n[\s\S]*?\n---(?:\n|$)/;

export const parseBlocks = (markdown: string): Parsed => {
  const text = markdown.replace(/\r\n/g, "\n");
  const lines = text.split("\n");
  const out: Parsed = { title: "", blocks: [], sections: [], oneSentence: "" };
  let section = "";
  let i = FRONT.test(text) ? FRONT.exec(text)![0].split("\n").length - 1 : 0;
  while (i < lines.length) {
    const line = lines[i];
    const fence = /^\s*(```|~~~)/.exec(line);
    if (fence) {
      const from = i, info = line.trim().slice(3).trim();
      i++; while (i < lines.length && !lines[i].trim().startsWith(fence[1])) i++;
      const closes = i, end = Math.min(i, lines.length - 1); i++; // `closes`: the closing line, or past the page when it was never closed
      if (!isPicture(info)) continue; // any other code is no idea of its own
      let at = i; while (at < lines.length && lines[at].trim() === "") at++; // an editor may put an empty line between them
      const said = at < lines.length && PICTURE.test(lines[at]);
      let to = end;
      if (said) { for (i = at + 1; i < lines.length && lines[i].trim() !== "" && !/^(#{1,6}\s|\s*\||\s*(```|~~~))/.test(lines[i]) && !ID.test(lines[i - 1]); i++); to = i - 1; }
      const id = said ? (ID.exec(lines[to])?.[1] ?? null) : null, sentence = said ? lines.slice(at, to + 1).join(" ").replace(ID, "").replace(PICTURE, "").trim() : "";
      const source = lines.slice(from + 1, closes).join("\n");
      out.blocks.push({ id, text: pictureText(info, source, sentence), kind: "paragraph", section, idea: !NOT_IDEAS.has(section.toLowerCase()), picture: { fence: info, source, sentence, line: from + 1, ...(said && info === "kiln-mockup" && !/^\*\*Picture \(illustrative/i.test(lines[at]) ? { unmarked: true as const } : {}) }, from, to });
      continue;
    }
    const heading = /^(#{1,6})\s+(.*?)\s*#*\s*$/.exec(line);
    if (heading) {
      if (heading[1] === "#" && out.title === "") out.title = heading[2];
      else { section = heading[2]; out.sections.push({ name: section, line: i }); }
      i++; continue;
    }
    if (line.trim() === "" || /^\s*\|/.test(line) || line.trim() === MAP_LINE || /^\s*<!--.*-->\s*$/.test(line) || /^\s*([-*_])(?:\s*\1){2,}\s*$/.test(line)) { i++; continue; }
    const from = i;
    const item = ITEM.test(line);
    for (i++; i < lines.length && lines[i].trim() !== "" && !ITEM.test(lines[i]) && !/^(#{1,6}\s|\s*\||\s*(```|~~~))/.test(lines[i]) && !ONE.test(lines[i]) && !ID.test(lines[i - 1]); i++);
    const to = i - 1;
    const id = ID.exec(lines[to])?.[1] ?? null;
    const body = lines.slice(from, i).join("\n").replace(ID, "").replace(item ? ITEM : /^\s+/, "").trim();
    if (ONE.test(body)) { out.oneSentence = body.replace(ONE, "").replace(/\s+/g, " "); continue; }
    if (body === "") continue;
    out.blocks.push({ id, text: body, kind: item ? "item" : "paragraph", section, idea: !NOT_IDEAS.has(section.toLowerCase()) && !/^\*Scope:[\s\S]*\*$/.test(body) && !leads(section, line, id), from, to });
  }
  return out;
};

/** `markdown` with each given block's id written, replaced or (null) taken away. */
export function writeIds(markdown: string, ids: Map<Block, string | null>): string {
  const lines = markdown.replace(/\r\n/g, "\n").split("\n");
  for (const [b, id] of ids) if (!b.picture || b.picture.sentence) lines[b.to] = lines[b.to].replace(ID, "").replace(/[ \t]+$/, "") + (id ? ` ^${id}` : ""); // without a sentence there is no line that could carry an id
  return lines.join("\n");
}
/** For a model and a brief: each picture as its sentence and what it shows, with the mark of a mock-up first, so that no cut can lose it (FR-043). */
export function picturesInWords(markdown: string): string {
  const lines = markdown.replace(/\r\n/g, "\n").split("\n");
  for (const b of parseBlocks(markdown).blocks.toReversed()) {
    if (!b.picture) continue;
    const { fence, source, sentence } = b.picture, read = readPicture(fence, source);
    lines.splice(b.from, b.to - b.from + 1, `(${fence === "kiln-mockup" ? "Illustrative mock-up, not an approved design" : "Picture"}: ${sentence}${"picture" in read ? ` It shows: ${sayPicture(read.picture).map((l) => l.trim()).join("; ")}` : ""})`);
  }
  return lines.join("\n");
}
/** What a person reads: no ids. */
export const withoutIds = (markdown: string): string => markdown.split("\n").map((l) => l.replace(ID, "")).join("\n");
/** What an idea says in words: of a picture, its sentence. */
export const inWords = (b: Pick<Block, "text" | "picture">): string => b.picture?.sentence ?? b.text;
/** Only spacing, punctuation and emphasis differ: the same words. In a picture's source every sign counts: an arrow is one. */
export const sameWords = (text: string): string => PICTURE_TEXT.test(text) ? text.normalize("NFC").replace(/\s+/g, " ").trim() : text.normalize("NFC").toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();

const section = (p: Parsed, name: string): { name: string; line: number } | undefined => p.sections.find((s) => s.name.toLowerCase() === name.toLowerCase());
export const openQuestions = (p: Parsed): string[] => p.blocks.filter((b) => b.section.toLowerCase() === OPEN_QUESTIONS.toLowerCase()).map((b) => b.text);

const asBlock = (text: string, kind: Block["kind"], id: string | null): string => `${kind === "item" ? "- " : ""}${text.trim()}${id ? ` ^${id}` : ""}`;
/** Adds a block at the end of a section. A new section goes where `order` — the outline of this kind of page — puts it, and in any case before the closing parts. */
export function addBlock(markdown: string, where: string, text: string, kind: Block["kind"], id: string | null, order: string[] = []): string {
  const p = parseBlocks(markdown);
  const lines = markdown.replace(/\r\n/g, "\n").replace(/\s+$/, "").split("\n");
  const at = where === "" ? -1 : p.sections.findIndex((s) => s.name.toLowerCase() === where.toLowerCase());
  if (where !== "" && at === -1) {
    const place = order.findIndex((o) => o.toLowerCase() === where.toLowerCase());
    const after = place === -1 ? undefined : order.slice(place + 1).map((o) => section(p, o)).find((s) => s !== undefined);
    const last = where.toLowerCase() === OPEN_QUESTIONS.toLowerCase() ? undefined : (after ?? section(p, OPEN_QUESTIONS));
    const one = lines.findIndex((l) => ONE.test(l));
    const before = last?.line ?? (one === -1 ? lines.length : one);
    return `${[...lines.slice(0, before), ...(before === lines.length ? [""] : []), `## ${where}`, "", asBlock(text, kind, id), "", ...lines.slice(before)].join("\n").replace(/\s+$/, "")}\n`;
  }
  const next = p.sections[at + 1]?.line ?? lines.findIndex((l) => ONE.test(l));
  let end = next === -1 || next === undefined ? lines.length : next;
  while (end > 0 && lines[end - 1].trim() === "") end--;
  const previous = lines[end - 1] ?? "";
  const gap = kind === "item" && p.blocks.some((b) => b.kind === "item" && b.to === end - 1) ? [] : previous === "" ? [] : [""];
  return `${[...lines.slice(0, end), ...gap, asBlock(text, kind, id), ...(end < lines.length ? [""] : []), ...lines.slice(end).join("\n").replace(/^\n+/, "").split("\n")].join("\n").replace(/\s+$/, "")}\n`;
}
/** Replaces one block's text (null: takes the block away), keeping its place and id. */
export function changeBlock(markdown: string, id: string, text: string | null): string {
  const b = parseBlocks(markdown).blocks.find((x) => x.id === id);
  if (!b) throw new Error(`there is no idea ${id}`);
  const lines = markdown.replace(/\r\n/g, "\n").split("\n");
  if (text === null) { lines.splice(b.from, b.to - b.from + 1); return lines.join("\n").replace(/\n{3,}/g, "\n\n"); }
  const lead = b.kind === "item" ? ITEM.exec(lines[b.from])![0] : "";
  lines.splice(b.from, b.to - b.from + 1, `${lead}${text.trim()} ^${id}`);
  return lines.join("\n");
}
export interface NewBlock { text: string; kind: Block["kind"]; id: string }
/** Puts written-up text where the ideas it replaces stood: at the first of them in this section, else at the section's beginning. Every other block stays. */
export function composeBlocks(markdown: string, where: string, replaced: string[], blocks: NewBlock[], order: string[] = []): string {
  const p = parseBlocks(markdown);
  const lines = markdown.replace(/\r\n/g, "\n").split("\n");
  const gone = p.blocks.filter((b) => b.id && replaced.includes(b.id));
  const text = blocks.map((b, i) => `${i > 0 && !(b.kind === "item" && blocks[i - 1].kind === "item") ? "\n" : ""}${asBlock(b.text, b.kind, b.id)}`).join("\n");
  const first = gone.find((b) => b.section.toLowerCase() === where.toLowerCase());
  const heading = where === "" ? lines.findIndex((l) => /^#\s/.test(l)) : section(p, where)?.line;
  const at = first?.from ?? (heading === undefined ? undefined : heading + 1);
  const out = lines.flatMap((l, i) => [...(i === at ? ["", text, ""] : []), ...(gone.some((b) => i >= b.from && i <= b.to) ? [] : [l])]);
  if (at !== undefined && at >= lines.length) out.push("", text);
  let result = `${out.join("\n").replace(/\n{3,}/g, "\n\n").trim()}\n`;
  if (at === undefined) for (const b of blocks) result = addBlock(result, where, b.text, b.kind, b.id, order);
  return result;
}
export const IN_ONE_SENTENCE = "In one sentence";
/** The last line of the page. */
export function setOneSentence(markdown: string, text: string): string {
  const lines = markdown.replace(/\r\n/g, "\n").split("\n");
  const at = lines.findIndex((l) => ONE.test(l));
  if (at !== -1) { let end = at; while (end < lines.length && lines[end].trim() !== "") end++; lines.splice(at, end - at); }
  return `${lines.join("\n").trim()}\n\n**In one sentence:** ${text.replace(/\s+/g, " ").trim()}\n`;
}
