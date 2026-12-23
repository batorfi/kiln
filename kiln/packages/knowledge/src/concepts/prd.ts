// r59 T033 (FR-040–FR-043, research.md R10): requirements in a PRD page. One list item each: `- **PAY-3** (Must) What the product does. → [[offline-capture]] ^i12`. A person or a model names only the area
// (`**PAY**`); KILN gives the number. An id is never given twice, also after its requirement is gone. Pure.
import type { Part, PrdDocData } from "#durable/concept/documents.ts";
import { parseBlocks, sameWords, type Block } from "./blocks.ts";
import type { Finding } from "./checks.ts";
import { readLinks, type SetPage } from "./links.ts";

export const PRIORITIES = ["Must", "Should", "Could", "Won't"] as const;
export interface Requirement { id: string; area: string; n: number; priority: string; text: string; /** The concept it comes from, by its link. */ link: string | null }
export type Given = Required<PrdDocData>;

const FORM = /^\*\*([A-Z][A-Z0-9]{1,9})(?:-(\d+|\?))?\*\*\s*(?:\(([^)]*)\))?\s*([\s\S]*)$/;
const HINT = 'write it as "- **AREA** (Must) what the product does → [[the-concept]]"; KILN gives the number';
const priorityOf = (s: string | undefined): string | undefined => PRIORITIES.find((p) => p.toLowerCase() === (s ?? "").trim().toLowerCase().replaceAll("’", "'"));

/** The list items below a level-two heading, down to the next one: areas may have headings of their own. */
function itemsUnder(markdown: string, name: string): Block[] {
  const lines = markdown.replace(/\r\n/g, "\n").split("\n");
  const from = lines.findIndex((l) => new RegExp(`^##\\s+${name}\\s*#*\\s*$`, "i").test(l));
  if (from === -1) return [];
  const next = lines.findIndex((l, i) => i > from && /^##\s/.test(l));
  return parseBlocks(markdown).blocks.filter((b) => b.from > from && (next === -1 || b.from < next));
}
export const requirementBlocks = (markdown: string): Block[] => itemsUnder(markdown, "Requirements").filter((b) => b.kind === "item");

export function readRequirements(markdown: string): Requirement[] {
  return requirementBlocks(markdown).flatMap((b) => {
    const m = FORM.exec(b.text);
    if (!m || !m[2] || m[2] === "?") return [];
    return [{ id: `${m[1]}-${m[2]}`, area: m[1], n: Number(m[2]), priority: priorityOf(m[3]) ?? "", text: m[4].replace(/\s*(?:→|->)?\s*(?:\[\[[^\]]*\]\][\s,]*)+$/, "").replace(/\s+/g, " ").trim(), link: readLinks(m[4])[0]?.name ?? null }];
  });
}

/** Gives every requirement that names only its area the next number of that area: after all that were ever given out, and all that stand in this text. */
export function numberRequirements(markdown: string, given: Given): string {
  const highest = new Map(Object.entries(given.highest));
  for (const r of readRequirements(markdown)) highest.set(r.area, Math.max(highest.get(r.area) ?? 0, r.n));
  const lines = markdown.replace(/\r\n/g, "\n").split("\n");
  for (const b of requirementBlocks(markdown)) {
    const m = FORM.exec(b.text);
    if (!m || (m[2] && m[2] !== "?")) continue;
    const n = (highest.get(m[1]) ?? 0) + 1;
    highest.set(m[1], n);
    lines[b.from] = lines[b.from].replace(/\*\*[^*]+\*\*/, `**${m[1]}-${n}**`);
  }
  return lines.join("\n");
}

export interface RequirementChange { added: string[]; changed: string[]; retired: string[] }
/** What a new version changes, against the one in force. */
export function compareRequirements(before: Requirement[], after: Requirement[]): RequirementChange {
  const old = new Map(before.map((r) => [r.id, r]));
  const now = new Set(after.map((r) => r.id));
  const same = (a: Requirement, b: Requirement): boolean => sameWords(a.text) === sameWords(b.text) && a.priority === b.priority && a.link === b.link;
  return { added: after.filter((r) => !old.has(r.id)).map((r) => r.id), changed: after.filter((r) => old.has(r.id) && !same(r, old.get(r.id)!)).map((r) => r.id), retired: before.filter((r) => !now.has(r.id)).map((r) => r.id) };
}

const short = (s: string): string => { const t = s.replace(/\s+/g, " "); return t.length > 60 ? `${t.slice(0, 60).trimEnd()}…` : t; };
/** What the check says of a PRD beyond what it says of every page. */
export function checkPrd(markdown: string, given: Given, others: Pick<SetPage, "path" | "part">[]): Finding[] {
  const out: Finding[] = [];
  const stop = (code: string, text: string): void => { out.push({ code, stops: true, text }); };
  const blocks = requirementBlocks(markdown);
  if (blocks.length === 0) stop("no-requirements", `it has no requirement yet: ${HINT}`);
  for (const b of blocks) {
    const m = FORM.exec(b.text);
    if (!m) stop("requirement-form", `not a requirement KILN can read: "${short(b.text)}". ${HINT[0].toUpperCase()}${HINT.slice(1)}`);
    else if (/\*\*[A-Z][A-Z0-9]{1,9}(?:-[\d?]+)?\*\*\s*\(/.test(m[4])) stop("requirement-form", `more than one requirement in one item: "${short(b.text)}". Give each a line of its own`);
    else if (!priorityOf(m[3])) stop("requirement-priority", `${m[1]}${m[2] ? `-${m[2]}` : ""} has no priority: one of ${PRIORITIES.join(", ")}`);
  }
  const found = readRequirements(markdown);
  const [seen, gone] = [new Set<string>(), new Set(given.retired.map((id) => id.replace(/-0+(?=\d)/, "-")))]; // FR-001 and FR-1 are one id
  const concepts = new Set(others.filter((o) => !["prd", "vision", "brief", "vocabulary"].includes(o.part)).map((o) => o.path.split("/").at(-1)!.replace(/\.md$/, "").replace(/-draft$/, "")));
  for (const r of found) {
    const key = `${r.area}-${r.n}`;
    if (seen.has(key)) stop("requirement-twice", `${r.id} stands here twice: take the number off one of them, and it gets its own`);
    seen.add(key);
    if (gone.has(key)) stop("requirement-retired", `${r.id} was the number of a requirement that is gone, and is not used again: write **${r.area}** without a number`);
    if (r.text === "") stop("requirement-form", `${r.id} says nothing`);
    if (r.link === null || !concepts.has(r.link)) out.push({ code: "requirement-concept", stops: false, text: `${r.id} is linked to no concept` });
  }
  for (const name of ["Goals", "Success measures"]) for (const b of itemsUnder(markdown, name)) {
    if (!readLinks(b.text).some((l) => l.name === "vision" || l.name === "product-brief")) stop("goal-link", `"${short(b.text)}" (${name}) does not say what it rests on: link [[vision]] or [[product-brief]]`);
  }
  return out;
}
