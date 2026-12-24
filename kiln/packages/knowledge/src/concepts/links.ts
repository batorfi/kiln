// r59 T064 (FR-025–FR-028, research.md R21): the concept space. Links are ordinary `[[name]]` links a person wrote or accepted; the map — every page, what it links to and what links to it — is
// written by KILN from them. Pure, and without a model: the same set always gives the same map.
import type { Part } from "#durable/concept/documents.ts";
import { linkName } from "#record/config/concept-paths.ts";
import { labelled } from "../labels.ts";
import { inWords, parseBlocks, sameWords } from "./blocks.ts";

export interface Link { name: string; /** The one idea it points at. */ idea: string | null }
export const MAP_NAME = "concept-map";
const LINK = /\[\[([^\]|#\n]+)(?:#([^\]|\n]+))?(?:\\?\|[^\]\n]*)?\]\]/g;
const withoutCode = (text: string): string => text.replace(/^\s*(```|~~~)[\s\S]*?^\s*\1.*$/gm, "").replace(/`[^`\n]*`/g, "");
/** Every link of a text, once each, in the order they stand there. The one to the map is not a relation. */
export function readLinks(text: string): Link[] {
  const seen = new Map<string, Link>();
  for (const m of withoutCode(text).matchAll(LINK)) {
    const name = m[1].trim().split("/").at(-1)!.replace(/\.md$/, "");
    const idea = /^\^(i\d+)$/.exec(m[2]?.trim() ?? "")?.[1] ?? null;
    if (name !== MAP_NAME) seen.set(`${name}#${idea ?? ""}`, { name, idea });
  }
  return [...seen.values()];
}

/** One page of the set as others see it: the version in force, or a draft its author shared. */
export interface SetPage {
  conceptId: string; part: Part; path: string; status: "approved" | "draft"; version: number; owner: string; title: string;
  /** The person's text: no front matter, no table of origins. */
  body: string; oneSentence: string;
  /** r60. Absent: as it should be. */
  view?: "as-is";
  /** The as-is page it means to change. */
  departsFrom?: string;
}
export const VIEW_WORDS = { "to-be": "as it should be", "as-is": "as it is" } as const;
/** The last part of a page's path is the name others link to. */
export const nameOf = (p: Pick<SetPage, "path">): string => p.path.split("/").at(-1)!.replace(/\.md$/, "");
/** The page's own sentence, or the first of its text. */
export function sentenceOf(p: Pick<SetPage, "body" | "oneSentence">): string {
  if (p.oneSentence) return p.oneSentence;
  const [b] = parseBlocks(p.body).blocks, first = (b ? inWords(b) : "").replace(/\s+/g, " ");
  return /^.*?[.!?](?=\s|$)/.exec(first)?.[0] ?? first;
}
const targets = (p: SetPage): string[] => [...new Set(readLinks(p.body).map((l) => l.name))].filter((n) => n !== nameOf(p)).sort();
export interface Neighbours { page: SetPage; to: string[]; from: string[] }
/** Each page with its links in both directions: vision, brief and PRD first, then the docs by name. */
export function neighbours(set: SetPage[]): Neighbours[] {
  const order: Part[] = ["vision", "brief", "prd", "map", "vocabulary", "decisions", "doc"];
  const pages = [...set].sort((a, b) => order.indexOf(a.part) - order.indexOf(b.part) || Number(a.view === "as-is") - Number(b.view === "as-is") || (nameOf(a) < nameOf(b) ? -1 : 1));
  return pages.map((page) => ({ page, to: targets(page), from: pages.filter((p) => targets(p).includes(nameOf(page))).map(nameOf).sort() }));
}
export const linkedFrom = (set: SetPage[], conceptId: string): string[] => set.filter((p) => p.conceptId !== conceptId && targets(p).includes(linkName(conceptId))).map(nameOf).sort();

const list = (names: string[]): string => (names.length > 0 ? names.map((n) => `[[${n}]]`).join(", ") : "nothing yet");
const about = (p: SetPage): string => (p.status === "draft" ? "Draft, not approved." : `Approved, version ${p.version}.`);
/** Said of every page once a set has both kinds. A set that is all as it should be reads as it did before there were two. */
const saying = (set: SetPage[]) => (p: SetPage): string => (set.some((x) => x.view) ? ` *${VIEW_WORDS[p.view ?? "to-be"]}*${p.departsFrom ? `, and departs from [[${p.departsFrom}]]` : ""}.` : "");
export function renderMap(set: SetPage[]): string {
  const view = saying(set);
  const parts = neighbours(set).map(({ page, to, from }) => `## ${page.title}\n\n[[${nameOf(page)}]] ·${view(page)} ${about(page)} ${sentenceOf(page)}\n\n- Links to: ${list(to)}\n- Linked from: ${list(from)}\n`);
  return labelled(`---\ntype: concept-map\n---\n# Concept map\n\n*Every page of the concept set, and how they are linked. KILN writes this page again after each approval: a change made here is lost.*\n\n${parts.join("\n") || "There is no concept yet.\n"}`, "approved");
}

const HEADING = "## Concepts";
const mapLine = `- [[${MAP_NAME}]] — every concept and how they are linked (pages/concept/concept-map.md)`;
export const indexLines = (set: SetPage[]): string[] => (set.length === 0 ? [] : [mapLine, ...neighbours(set).map(({ page }) => `- [[${nameOf(page)}]] — ${page.title}${page.view ? ` (${VIEW_WORDS[page.view]})` : ""}${page.status === "draft" ? " (draft)" : ""}: ${sentenceOf(page)} (${page.path})`)]);
/** `index.md` with exactly these lines for the concept set, and every other line as it was. */
export function withIndexLines(index: string, lines: string[]): string {
  const ours = /^\s*[-*]\s+\[\[[^\]]+\]\].*\(pages\/(?:concept\/[^)]*|product-brief\.md)\)\s*$/;
  const names = new Set(lines.map((l) => /\[\[([^\]]+)\]\]/.exec(l)![1]));
  const isOurs = (l: string): boolean => ours.test(l) || names.has(/^\s*[-*]\s+\[\[(?:[^\]|#]*\/)?([^\]|#/]+?)(?:\.md)?(?:[|#][^\]]*)?\]\]/.exec(l)?.[1] ?? "");
  const kept = index.replace(/\r\n/g, "\n").split("\n").filter((l) => !isOurs(l));
  const at = kept.findIndex((l) => l.trim() === HEADING);
  if (lines.length === 0) return kept.join("\n");
  if (at === -1) return `${kept.join("\n").trimEnd()}\n\n${HEADING}\n\n${lines.join("\n")}\n`;
  const rest = kept.slice(at + 1).join("\n").replace(/^\n+/, "");
  const next = rest === "" ? "" : /^\s*[-*]\s/.test(rest) ? rest : `\n${rest}`;
  return `${kept.slice(0, at + 1).join("\n")}\n\n${lines.join("\n")}\n${next}`;
}

/** Concepts the text names without a link. The parts everyone has ("vision", "map") are ordinary words and are not looked for. */
export function findMentions(text: string, others: Pick<SetPage, "conceptId" | "part" | "title">[]): string[] {
  const linked = new Set(readLinks(text).map((l) => l.name));
  const words = ` ${sameWords(withoutCode(text).replace(LINK, " "))} `;
  return others.filter((o) => o.part === "doc" && !o.conceptId.startsWith("as-is-") && !linked.has(o.conceptId) && [o.conceptId, o.title].some((n) => sameWords(n).length > 3 && words.includes(` ${sameWords(n)} `))).map((o) => o.conceptId).sort();
}
