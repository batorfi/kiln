// r59 T018 (contracts/concept.md, FR-012, FR-013, FR-021, FR-022, research.md R2): the concept-maker's reply, read by KILN. Whatever it holds, all that can come of it is something to read and open
// suggestions. It cannot say whose an idea is: a claimed origin, author or source is not even looked at.
import { parseBlocks, pictureText, sameWords, type PictureBlock } from "#knowledge/concepts/blocks.ts";
import { readPicture, type Fence } from "#knowledge/concepts/picture/source.ts";
import { inert } from "../citations.ts";
import type { ConceptMessage, ConceptSuggestion } from "../store.ts";
import { basisOf } from "./draft.ts";
import type { Idea } from "./ideas.ts";
import { sameSuggestion } from "./suggestions.ts";

export type NewSuggestion = Omit<ConceptSuggestion, "n" | "draftId" | "state" | "sessionId">;
export interface Reply { say: string; detail: ConceptMessage["detail"]; suggestions: NewSuggestion[] }
export interface ReplyContext {
  text: string;
  ideas: Idea[];
  /** Not suggested a second time while they wait for an answer. */
  open: ConceptSuggestion[];
  /** Names a link may use. */
  names: string[];
  /** The section being written up: only its ideas are replaced. */
  writing?: string;
}
const MANY = 20;

const said = (v: unknown, max = 4000): string => (typeof v === "string" ? inert(v).trim().slice(0, max) : "");
export const line = (v: unknown, max = 500): string => said(v, max).replace(/\s+/g, " ");
/** One paragraph or one list item, whatever it was sent as: it cannot bring a heading, a table, an id or a second block with it. */
export function asBlock(v: unknown, names: Set<string>): string {
  const text = line(v, 3000).replace(/(?:\s*\^i\d+)+(?=\s|$)/g, "").replace(/^(?:#{1,6}|\||>|```|~~~)\s*/, "").replace(/^\d+[.)]\s+/, "").trim();
  return text.replace(/\[\[([^\]|#]+)((?:#[^\]|]*)?)((?:\|[^\]]*)?)\]\]/g, (all, name: string, _at, shown: string) => (names.has(name.trim()) ? all : (shown.slice(1) || name).trim()));
}
const object = (v: unknown): Record<string, unknown> | null => (typeof v === "object" && v !== null && !Array.isArray(v) ? (v as Record<string, unknown>) : null);
/** r59 T061: a small model puts a whole list into one "add". Each item is a suggestion of its own, to be taken or left by itself. Null: it is no list. */
function itemsOf(v: unknown): string[] | null {
  if (typeof v !== "string") return null;
  const items: string[] = [];
  for (const l of v.split(/\r?\n|(?<=[^\s*+-])(?<!\d[.)])\s+(?=\*\*[A-Z][A-Z0-9]{1,9}(?:-[\d?]+)?\*\*\s*\()/)) {
    if (l.trim() === "") continue;
    if (/^(?:[-*+]\s|\d+[.)]\s|\*\*[A-Z][A-Z0-9]{1,9}(?:-[\d?]+)?\*\*\s*\()/.test(l.trim())) items.push(l.trim());
    else if (items.length > 0 && /^\s/.test(l)) items[items.length - 1] += ` ${l.trim()}`; // the item goes on
    else return null;
  }
  return items.length > 1 ? items : null;
}
const ids = (v: unknown): string[] => (Array.isArray(v) ? v : [v]).flatMap((x) => (typeof x === "string" ? (/i\d+/.exec(x)?.[0] ?? []) : []));

/** Without the indentation that all its lines share: a small model puts an outline one step inwards, below a line that names its kind. */
const outdent = (text: string): string => { const lines = text.split("\n"), least = Math.min(...lines.filter((l) => l.trim() !== "").map((l) => /^ */.exec(l)![0].length)); return Number.isFinite(least) ? lines.map((l) => l.slice(least)).join("\n") : text; };

const KINDS: Record<string, Fence> = { system: "mermaid", flow: "mermaid", mockup: "kiln-mockup", "mock-up": "kiln-mockup", infographic: "kiln-infographic" };
/** r60 (FR-040): the picture a proposal holds: in the form that was asked for, or, as small models write it, a fence in the text. Null: it holds none. */
function pictureIn(p: Record<string, unknown>, names: Set<string>, old?: PictureBlock): string | null {
  const inText = typeof p.text === "string" && p.text.includes("```") ? parseBlocks(p.text).blocks.find((b) => b.picture)?.picture : undefined;
  const kind = typeof p.kind === "string" ? KINDS[p.kind.toLowerCase()] : undefined;
  if (p.op !== "picture" && !inText && !(old && (p.op === "change"))) return null;
  // a fence around the source, or in it, would end the picture early
  const source = typeof p.source === "string" ? outdent(p.source.replace(/\r\n/g, "\n").split("\n").filter((l) => !/^\s*(?:```|~~~)/.test(l)).join("\n").replace(/^\n+|\s+$/g, "").replace(/^(?:mock-?up|infographic|mermaid):?[ \t]*\n+(?=\s*(?:screen|title|flowchart|graph|sequenceDiagram)\b)/i, "")).slice(0, 8000) : (inText?.source ?? old?.source ?? "");
  const sentence = asBlock(p.sentence ?? inText?.sentence ?? (inText ? "" : p.text), names).replace(/^\*\*Picture[^*]*\*\*\s*/i, "") || (old?.sentence ?? "");
  const fence = inText?.fence ?? (/^\s*(?:flowchart|graph|sequenceDiagram)\b/.test(source) ? "mermaid" : /^\s*screen:/.test(source) ? "kiln-mockup" : /^\s*title:/.test(source) ? "kiln-infographic" : (old?.fence ?? kind));
  return source === "" || !fence ? "" : pictureText(fence, source, sentence);
}
/** Null: it was not in the agreed form. */
export function parseReply(answer: string, c: ReplyContext): Reply | null {
  let r: Record<string, unknown> | null;
  try { r = object(JSON.parse(answer.slice(answer.indexOf("{"), answer.lastIndexOf("}") + 1))); } catch { return null; }
  if (!r) return null;
  const proposals = (Array.isArray(r.proposals) ? r.proposals : []).flatMap((x: unknown) => { const p = object(x); const items = p?.op === "add" ? itemsOf(p.text) : null; return items ? items.map((text) => ({ ...p, text })) : [x]; });
  const say = said(r.say);
  if (say === "" && proposals.length === 0) return null;
  const names = new Set(c.names);
  const live = c.ideas.filter((i) => !i.removed);
  const pictures = new Map(parseBlocks(c.text).blocks.flatMap((b) => (b.picture && b.id ? [[b.id, b.picture] as const] : [])));
  const notes: string[] = [];
  const suggestions: NewSuggestion[] = [];
  const claimed = new Set<string>();
  for (const raw of proposals.slice(0, MANY)) {
    const p = object(raw);
    if (!p) continue;
    const changed = p.op === "change" || p.op === "picture" ? pictures.get(ids(p.idea)[0]) : undefined;
    const picture = pictureIn(p, names, changed);
    if (picture === "") { notes.push("a picture without a source was left out"); continue; }
    if (picture !== null) {
      const x = parseBlocks(picture).blocks[0].picture!, read = readPicture(x.fence, x.source);
      if ("fault" in read) notes.push(`its picture cannot be drawn yet. Line ${read.fault.line} of the source: ${read.fault.text}`);
      if (!x.sentence) notes.push("its picture has no sentence that says the same: a page with it cannot be approved");
    }
    const op = p.op === "picture" ? (changed ? "change" : "add") : p.op;
    const section = line(c.writing && op === "compose" ? c.writing : p.section, 80).replace(/^#+\s*/, "");
    const base = { section: /^(the )?(opening|beginning|introduction)$/i.test(section) ? "" : section, ideaId: null, text: "", paragraphs: [], reason: line(p.reason), assumption: p.assumption === true, basis: {}, citations: [] };
    let s: NewSuggestion | undefined;
    if (op === "add") {
      const text = picture ?? asBlock(p.text, names);
      if (text === "") continue;
      if (live.some((i) => sameWords(i.text) === sameWords(text))) continue; // the draft says so already
      s = { ...base, op, text };
    } else if (op === "change" || op === "remove") {
      const id = ids(p.idea)[0];
      const idea = live.find((i) => i.id === id);
      if (!idea) { notes.push(`a suggestion about ${id ?? "an idea it did not name"} was left out: there is no such idea in the draft`); continue; }
      const text = op === "change" ? (picture ?? asBlock(p.text, names)) : "";
      if (op === "change" && (text === "" || text === idea.text)) continue;
      s = { ...base, op, section: null, ideaId: idea.id, text, basis: basisOf(live, [idea.id]) };
    } else if (op === "compose") {
      // while the opening is written, a section that has its text is not written a second time
      if (c.writing === "" && base.section !== "" && live.some((i) => i.section !== "" && i.section.toLowerCase() === base.section.toLowerCase())) continue;
      const unknown: string[] = [];
      const paragraphs = (Array.isArray(p.paragraphs) ? p.paragraphs : []).flatMap((x) => {
        const o = object(x);
        const text = asBlock(o?.text, names);
        if (text === "") return [];
        const named = [...new Set(ids(o!.ideas))];
        unknown.push(...named.filter((id) => !live.some((i) => i.id === id)));
        return [{ text, ideas: named.filter((id) => live.some((i) => i.id === id)) }];
      });
      if (paragraphs.length === 0) continue;
      if (unknown.length > 0) notes.push(`it named ideas that are not in the draft: ${[...new Set(unknown)].join(", ")}`);
      // it takes the place of the ideas it carries that stand in the section it writes; one is replaced once
      const from = (c.writing ?? base.section).toLowerCase();
      const replaces = [...new Set(paragraphs.flatMap((x) => x.ideas))].filter((id) => !claimed.has(id) && !pictures.has(id) && live.find((i) => i.id === id)!.section.toLowerCase() === from);
      for (const id of replaces) claimed.add(id);
      s = { ...base, op, paragraphs, basis: basisOf(live, replaces) };
    }
    if (s && ![...c.open, ...suggestions].some((x) => sameSuggestion(x, s!))) suggestions.push(s);
  }
  if (proposals.length > MANY) notes.push(`only the first ${MANY} of its ${proposals.length} suggestions were kept`);
  const q = object(Array.isArray(r.question) ? r.question[0] : r.question);
  const question = q && line(q.text) ? { text: line(q.text), why: line(q.why) } : typeof r.question === "string" && line(r.question) ? { text: line(r.question), why: "" } : undefined;
  const open = (Array.isArray(r.open) ? r.open : []).map((x) => line(x, 300)).filter(Boolean).slice(0, 10);
  const tooDeep = line(r.tooDeep);
  return { say, detail: { ...(question ? { question } : {}), ...(open.length > 0 ? { open } : {}), ...(tooDeep ? { tooDeep } : {}), ...(notes.length > 0 ? { notes } : {}) }, suggestions };
}
/** A second reply in the wrong form is shown as what it is: something the concept-maker said. */
export const asTalk = (answer: string): Reply => ({ say: said(answer.replace(/^```\w*\n?|\n?```$/g, "")) || "(it gave no answer)", detail: { notes: ["this answer was not in the agreed form, so it suggests nothing"] }, suggestions: [] });
