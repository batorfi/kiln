// r56 (FR-004, FR-040, research R7): an ordinary page as parts that a screen can build: headings, paragraphs, lists, tables, code, quotations and pictures. Every text stays as it stands in the file; the screen sets it as text. A part
// that is not known becomes a paragraph, so nothing of a page is lost. Concepts are read by `concepts/blocks.ts`, where a paragraph is an idea with an id of its own: this file does not touch that.
import { FENCES, type Fence } from "./concepts/picture/source.ts";

export type PagePart =
  | { kind: "heading"; level: number; text: string }
  | { kind: "paragraph" | "quote"; text: string }
  | { kind: "item"; depth: number; ordered: boolean; mark: string; text: string }
  | { kind: "table"; rows: string[][] }
  | { kind: "code"; language: string; text: string }
  | { kind: "picture"; fence: Fence; source: string }
  | { kind: "rule" };
const FRONT = /^\uFEFF?---[ \t]*\n[\s\S]*?\n---[ \t]*(?:\n|$)/;
const ITEM = /^([ \t]*)([-*+]|\d{1,9}[.)])[ \t]+(.*)$/, FENCE = /^([ \t]*)(`{3,}|~{3,})[ \t]*([^`]*)$/, HEAD = /^(#{1,6})[ \t]+(.*?)[ \t]*#*[ \t]*$/, ROW = /^[ \t]*\|/, RULE = /^[ \t]*([-*_])(?:[ \t]*\1){2,}[ \t]*$/, QUOTE = /^[ \t]*>[ \t]?/;
const wide = (s: string): number => [...s].reduce((n, c) => n + (c === "\t" ? 4 : 1), 0);
const starts = (l: string): boolean => l.trim() === "" || ITEM.test(l) || FENCE.test(l) || HEAD.test(l) || ROW.test(l) || RULE.test(l) || QUOTE.test(l);
export const cellsOf = (l: string): string[] => l.trim().replace(/^\|/, "").replace(/(?<!\\)\|$/, "").split(/(?<!\\)\|/).map((x) => x.trim().replaceAll("\\|", "|"));

export function pageParts(markdown: string): PagePart[] {
  const lines = markdown.replace(/\r\n?/g, "\n").replace(FRONT, "").split("\n"), out: PagePart[] = [];
  let indents: number[] = []; // of the list that is open
  for (let i = 0; i < lines.length; ) {
    const l = lines[i], fence = FENCE.exec(l), head = HEAD.exec(l), item = RULE.test(l) ? null : ITEM.exec(l);
    if (l.trim() === "") { i++; continue; }
    if (fence) {
      const from = ++i; while (i < lines.length && !(lines[i].trim().startsWith(fence[2]) && lines[i].trim().replaceAll(fence[2][0], "") === "")) i++;
      const text = lines.slice(from, i++).map((x) => (fence[1] && x.startsWith(fence[1]) ? x.slice(fence[1].length) : x)).join("\n"), info = fence[3].trim();
      out.push((FENCES as readonly string[]).includes(info) ? { kind: "picture", fence: info as Fence, source: text } : { kind: "code", language: info.split(/\s/)[0], text });
      continue;
    }
    if (!item && !/^[ \t]/.test(l)) indents = [];
    if (head) { out.push({ kind: "heading", level: head[1].length, text: head[2] }); i++; continue; }
    if (RULE.test(l)) { out.push({ kind: "rule" }); i++; continue; }
    if (ROW.test(l)) { const rows: string[][] = []; for (; i < lines.length && ROW.test(lines[i]); i++) if (!/^[ \t]*\|[ \t:|-]*-[ \t:|-]*$/.test(lines[i])) rows.push(cellsOf(lines[i])); out.push({ kind: "table", rows }); continue; }
    if (QUOTE.test(l)) { const said: string[] = []; for (; i < lines.length && QUOTE.test(lines[i]); i++) said.push(lines[i].replace(QUOTE, "")); out.push({ kind: "quote", text: said.join("\n") }); continue; }
    const from = i++;
    while (i < lines.length && !starts(lines[i])) i++;
    const rest = lines.slice(from + 1, i).map((x) => x.trim());
    if (item) {
      const at = wide(item[1]);
      while (indents.length > 0 && indents.at(-1)! >= at) indents.pop();
      out.push({ kind: "item", depth: indents.length, ordered: /\d/.test(item[2]), mark: item[2], text: [item[3], ...rest].join("\n").trim() });
      indents.push(at);
    } else out.push({ kind: "paragraph", text: [l.trim(), ...rest].join("\n") });
  }
  return out;
}
/** The same length and lines, with nothing in it. */
export const blank = (s: string): string => s.replace(/[^\n]/g, "\0");
/** The text with its front matter and its blocks of code blanked. A block that nobody closed goes to the end, as every reader takes it. */
export const withoutBlocks = (text: string): string => text.replace(/^\uFEFF?---[ \t]*\r?\n[\s\S]*?\r?\n---[ \t]*(?:\r?\n|$)/, blank).replace(/^[ \t]*(`{3,}|~{3,})(?:[\s\S]*?^[ \t]*\1[^\n]*$|[\s\S]*)/gm, blank);
/** What a page links to: `[[name|words]]`, outside code. */
export const linksIn = (parts: readonly PagePart[]): string[] => [...new Set(parts.flatMap((p) => ("text" in p && p.kind !== "code" ? [p.text] : p.kind === "table" ? p.rows.flat() : [])).flatMap((t) => [...t.replace(/`[^`\n]*`/g, "").matchAll(/\[\[([^\]\n]+)\]\]/g)].map((m) => m[1].split(/[|#]/)[0].trim())).filter(Boolean))];
