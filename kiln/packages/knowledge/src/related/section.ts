// r64 (FR-001, FR-002, FR-004, research R4): the section "Related" of a page, as text only. The file says what is related: each line is an ordinary link with its kind and its reason, and a person may write, change or remove one in any
// editor. KILN writes and removes whole lines of its own and changes no other letter, so a page that loses its last line is again what it was before the first.
import type { RelationKind, RelationPhrase } from "#durable/types.ts";
import { withoutBlocks } from "../page-parts.ts";

export type { RelationKind, RelationPhrase };
/** The six kinds in the order in which a page shows them, each with its words for the other direction. */
export const KINDS_OF_RELATION: readonly { kind: RelationKind; back: RelationPhrase }[] = [
  { kind: "contradicts", back: "contradicts" }, { kind: "replaces", back: "is replaced by" }, { kind: "rests on", back: "is the ground for" }, { kind: "part of", back: "has the part" }, { kind: "example of", back: "has the example" }, { kind: "see also", back: "see also" },
];
export const PHRASES: readonly RelationPhrase[] = [...new Set(KINDS_OF_RELATION.flatMap((k) => [k.kind, k.back]))];
export const isPhrase = (s: unknown): s is RelationPhrase => (PHRASES as readonly unknown[]).includes(s);
/** The same relation, read from the other page. */
export const otherWay = (p: RelationPhrase): RelationPhrase => { const k = KINDS_OF_RELATION.find((x) => x.kind === p || x.back === p)!; return k.kind === p ? k.back : k.kind; };
/** Which of the six it is, whichever way it is read. */
export const kindOf = (p: RelationPhrase): RelationKind => KINDS_OF_RELATION.find((x) => x.kind === p || x.back === p)!.kind;

export interface RelatedLine { phrase: RelationPhrase; link: string; reason: string }
/** `lines`: those that say a relation, whoever wrote them. `other`: a person's own words in the section, shown as they stand. */
export interface Related { lines: RelatedLine[]; other: string[] }
const HEADING = "## Related", LINE = /^- (\S[^[\n]*?) \[\[([^\]|#\n]+)(?:[|#][^\]\n]*)?\]\](?:: (.*))?$/;

/** Where the section begins and ends: the last heading "Related" of the second level outside code, up to the next heading of its level or above. */
function placeOf(text: string): { from: number; body: number; to: number } | null {
  const seen = withoutBlocks(text), all = [...seen.matchAll(/^## +Related[ \t]*#*[ \t]*\r?$/gim)].at(-1);
  if (!all) return null;
  const body = all.index + all[0].length, next = /^#{1,2}[ \t]/m.exec(seen.slice(body));
  return { from: all.index, body, to: next ? body + next.index : text.length };
}
function lineOf(raw: string): RelatedLine | null {
  const m = LINE.exec(raw.trimEnd()), phrase = m?.[1].toLowerCase();
  return m && isPhrase(phrase) ? { phrase, link: m[2].trim(), reason: (m[3] ?? "").trim() } : null;
}
export const isRelatedLine = (raw: string): boolean => lineOf(raw) !== null;
export function readRelated(text: string): Related {
  const at = placeOf(text), out: Related = { lines: [], other: [] };
  for (const raw of at ? text.slice(at.body, at.to).split(/\r?\n/) : []) { if (raw.trim() === "") continue; const l = lineOf(raw); if (l) out.lines.push(l); else out.other.push(raw.trimEnd()); }
  return out;
}
/** The page without the section: what a model reads, what a quote must stand in, and what tells whether a page has changed. */
export const withoutRelated = (text: string): string => { const at = placeOf(text); return at ? text.slice(0, at.from) + text.slice(at.to) : text; };
/** The section as it stands, with its heading, or "". */
export const relatedPart = (text: string): string => { const at = placeOf(text); return at ? text.slice(at.from, at.to) : ""; };
export const lineText = (l: RelatedLine): string => `- ${l.phrase[0].toUpperCase()}${l.phrase.slice(1)} [[${l.link}]]: ${l.reason}`;
const eolOf = (text: string): string => (/\r\n/.test(text) ? "\r\n" : "\n");
const ENDS = /(?:\r?\n)*$/;

/** The text with this line at the end of the section. `ended`: how the file ended, when KILN had to write the heading too; it is needed to take it out again. Null: the page ends within code that nobody closed, so no line can stand there. */
export function withLine(text: string, line: RelatedLine): { text: string; ended?: string } | null {
  const eol = eolOf(text), at = placeOf(text), says = lineText(line);
  let out: { text: string; ended?: string };
  if (at) { const end = at.from + text.slice(at.from, at.to).trimEnd().length; out = { text: `${text.slice(0, end)}${eol}${says}${text.slice(end)}` }; }
  else { const ended = ENDS.exec(text)![0], lines = ended.split("\n").length - 1; out = { text: `${text}${text.trim() === "" ? "" : eol.repeat(Math.max(0, 2 - lines))}${HEADING}${eol}${eol}${says}${eol}`, ended }; }
  return readRelated(out.text).lines.some((l) => l.link === line.link && l.phrase === line.phrase) ? out : null;
}
/** The text with the links of these lines leading to the new name: the page they lead to was renamed. */
export function relinked(text: string, from: string, to: string): string {
  const at = placeOf(text);
  if (!at) return text;
  return text.slice(0, at.from) + text.slice(at.from, at.to).split("\n").map((raw) => (lineOf(raw)?.link === from ? raw.replace(/\[\[[^\]|#\n]+/, `[[${to}`) : raw)).join("\n") + text.slice(at.to);
}
/** Another text with this section at its end, in place of its own: for a page that was written anew as a whole. */
export function withRelated(text: string, part: string): string {
  if (part === "") return text;
  const body = withoutRelated(text), eol = eolOf(body), lines = ENDS.exec(body)![0].split("\n").length - 1;
  return `${body}${body.trim() === "" ? "" : eol.repeat(Math.max(0, 2 - lines))}${part}`;
}
/** The text without the lines that `goes` names. With `ended`, the heading goes too once nothing is left under it. */
export function withoutLines(text: string, goes: (l: RelatedLine) => boolean, ended?: string): string {
  const at = placeOf(text);
  if (!at) return text;
  const part = text.slice(at.from, at.to), kept = part.replace(/(\r?\n)([^\r\n]*)/g, (all, _eol, raw: string) => { const l = lineOf(raw); return l && goes(l) ? "" : all; });
  if (kept === part) return text;
  if (ended === undefined || kept.replace(/^[^\n]*/, "").trim() !== "") return text.slice(0, at.from) + kept + text.slice(at.to);
  return `${text.slice(0, at.from).replace(ENDS, "")}${at.to < text.length ? `${eolOf(text).repeat(2)}${text.slice(at.to)}` : ended}`;
}
