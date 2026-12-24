// r59 T008 (data-model.md §3): a concept page — the text a person approved, with who stands behind it before and where every key idea came from after it. Pure. KILN writes the front matter, the
// line to the map and the table of origins; the text between them is the person's, letter for letter.
import { writePageLabels, readPageLabels, ORIGINS, type Maturity, type Origin as Label } from "#record/config/page-labels.ts";
import { frontmatterField } from "#record/config/frontmatter.ts";
import { digestOf } from "#record/config/blob.ts";
import { MAP_LINE, parseBlocks, SOURCES } from "./blocks.ts";

export type OriginKind = "you" | "research" | "suggested" | "imported" | "code";
/** r60: whether KILN looked it up in the code, or a model concluded it from a place that KILN found. */
export type CodeLabel = "measured" | "inferred";
export interface IdeaOrigin {
  kind: OriginKind;
  /** Whose idea it was; for the other kinds, who took it in, accepted it or reviewed it. */
  by: string;
  /** Imported: the file. */
  file?: string;
  /** Read from the code: how it is known. */
  label?: CodeLabel;
  /** From a person: the sentence from the code that theirs stands in for. It stays here, so that the same one is not offered again, on any machine. */
  replaces?: string;
}
export interface Citation { ref: string; /** The day a page was read, or a commit. */ at: string; quote?: string }
export interface Wording { by: string; /** A person's accept of words that are not theirs. */ acceptedBy?: string; /** Written from several ideas. */ writtenUp?: boolean; /** Who changed some of the words since. */ changedBy?: string }
export interface IdeaRow { id: string; origins: IdeaOrigin[]; assumption: boolean; wording: Wording; citations: Citation[] }
export type ConceptStatus = "draft" | "approved" | "superseded";
export interface ConceptPage {
  concept: string;
  status: ConceptStatus;
  owner: string;
  version: number;
  approvedBy?: string;
  approvedAt?: string;
  /** The highest idea number ever used here: a link to a removed idea never comes to mean another. */
  lastIdea: number;
  /** A brief: whether the product has an interface. */
  interface?: boolean;
  title: string;
  /** r60. Absent: as it should be. */
  view?: "as-is";
  /** Of an as-is page: the commit that was read. */
  commit?: string;
  /** Of a to-be page: the as-is page it means to change. */
  departsFrom?: string;
  /** About how the product feels to use. */
  experience?: true;
  /** Everything between the line to the map and the table of origins. */
  body: string;
  ideas: IdeaRow[];
  oneSentence: string;
}
export const MAKER = "concept-maker";
/** The wording of a sentence that no model wrote. */
export const KILN = "KILN";
export const bare = (actor: string): string => actor.replace(/^human@/, "");

const LABEL: Record<OriginKind, Label> = { you: "human research", research: "external", imported: "external", suggested: "factory-produced", code: "factory-produced" };
export const labelsOf = (ideas: IdeaRow[]): Label[] => { const has = new Set(ideas.flatMap((i) => i.origins.map((o) => LABEL[o.kind]))); return ORIGINS.filter((o) => has.has(o)); };

const cell = (s: string): string => s.replace(/\s+/g, " ").replace(/\\/g, "\\\\").replace(/\|/g, "\\|").replace(/;/g, "&#59;").trim();
const uncell = (s: string): string => s.replace(/&#59;/g, ";").replace(/\\(.)/g, "$1").trim();
const BETWEEN = /(?<!&#59); /; // an escaped semicolon ends in one
const ORIGIN_TEXT: Record<OriginKind, (o: IdeaOrigin) => string> = {
  you: (o) => `from you (${bare(o.by)})${o.replaces === undefined ? "" : `, in place of "${o.replaces.replace(/\s+/g, " ").trim()}"`}`, research: (o) => `from research, taken in by ${bare(o.by)}`, suggested: (o) => `suggested, accepted by ${bare(o.by)}`,
  code: (o) => `read from the code, ${o.label ?? "inferred"}${o.label === "measured" || o.by === "" ? "" : `, accepted by ${bare(o.by)}`}`,
  imported: (o) => `imported from ${o.file ?? "a file"}, reviewed by ${bare(o.by)}`,
};
export const originText = (o: IdeaOrigin): string => ORIGIN_TEXT[o.kind](o);
export const wordingText = (w: Wording): string => `${w.writtenUp ? "written up by " : ""}${bare(w.by)}${w.acceptedBy ? `, accepted by ${bare(w.acceptedBy)}` : ""}${w.changedBy ? `, changed by ${bare(w.changedBy)}` : ""}`;
export const citationText = (c: Citation): string => `${c.ref}, ${/^\d{4}-\d\d-\d\d$/.test(c.at) ? "read" : "at"} ${c.at}${c.quote ? `: "${c.quote}"` : ""}`;

function readOrigin(s: string): IdeaOrigin | null {
  let m = /^from you \((.+?)\)(?:, in place of "([\s\S]*)")?$/.exec(s);
  if (m) return { kind: "you", by: m[1], ...(m[2] !== undefined ? { replaces: m[2] } : {}) };
  if ((m = /^read from the code, (measured|inferred)(?:, accepted by (.+))?$/.exec(s))) return { kind: "code", by: m[2] ?? "", label: m[1] as CodeLabel };
  if ((m = /^from research, taken in by (.+)$/.exec(s))) return { kind: "research", by: m[1] };
  if ((m = /^suggested, accepted by (.+)$/.exec(s))) return { kind: "suggested", by: m[1] };
  if ((m = /^imported from (.+), reviewed by (.+)$/.exec(s))) return { kind: "imported", file: m[1], by: m[2] };
  return null;
}
function readWording(s: string): Wording {
  const m = /^(written up by )?(.+?)(?:, accepted by (.+?))?(?:, changed by (.+))?$/.exec(s);
  return m ? { by: m[2], ...(m[3] ? { acceptedBy: m[3] } : {}), ...(m[1] ? { writtenUp: true } : {}), ...(m[4] ? { changedBy: m[4] } : {}) } : { by: "" };
}
function readCitation(s: string): Citation | null {
  const m = /^(.+?), (?:read|at) (\S+?)(?:: "([\s\S]*)")?$/.exec(s);
  return m && { ref: m[1], at: m[2], ...(m[3] !== undefined ? { quote: m[3] } : {}) };
}
const row = (i: IdeaRow): string => `| ${i.id} | ${[...i.origins.map((o) => cell(originText(o))), ...(i.assumption ? ["assumption"] : [])].join("; ")} | ${cell(wordingText(i.wording))} | ${i.citations.map((c) => cell(citationText(c))).join("; ") || (i.assumption ? "none yet" : "")} |`.replace(/\|  \|$/, "| |");
const HEAD = ["| Idea | Origin | Wording | Source |", "|---|---|---|---|"];

export const byNumber = (a: { id: string }, b: { id: string }): number => Number(a.id.slice(1)) - Number(b.id.slice(1));

export function renderPage(p: ConceptPage): string {
  const front = [
    "type: concept", `concept: ${p.concept}`, `status: ${p.status}`, `owner: ${p.owner}`, `version: ${p.version}`, ...(p.approvedBy ? [`approved-by: ${p.approvedBy}`, `approved-at: ${p.approvedAt}`] : []),
    `last-idea: ${p.lastIdea}`, ...(p.view ? [`view: ${p.view}`] : []), ...(p.commit ? [`commit: ${p.commit}`] : []), ...(p.departsFrom ? [`departs-from: ${p.departsFrom}`] : []), ...(p.experience ? ["experience: true"] : []), ...(p.interface === undefined ? [] : [`interface: ${p.interface}`]),
  ];
  const text = [
    `---\n${front.join("\n")}\n---`, `# ${p.title}`, "", MAP_LINE, "", p.body.trim(), "", `## ${SOURCES}`, "", ...(p.ideas.length > 0 ? [...HEAD, ...[...p.ideas].sort(byNumber).map(row)] : ["Nothing here has a source yet."]),
    ...(p.oneSentence ? ["", `**In one sentence:** ${p.oneSentence}`] : []), "",
  ].join("\n");
  const maturity: Maturity = p.status === "draft" ? "exploratory" : "decided";
  const origins = labelsOf(p.ideas);
  return writePageLabels(text, { origins: origins.length > 0 ? origins : ["human research"], maturity });
}

const isStatus = (s: string | undefined): s is ConceptStatus => s === "draft" || s === "approved" || s === "superseded";
/** Null when the text is not a concept page KILN wrote. */
export function parsePage(text: string): ConceptPage | null {
  const field = (k: string): string | undefined => frontmatterField(text, k);
  const status = field("status");
  if (field("type") !== "concept" || !isStatus(status) || !field("concept") || !readPageLabels(text)) return null;
  const lines = text.split("\n");
  const start = lines.indexOf(MAP_LINE);
  const end = lines.lastIndexOf(`## ${SOURCES}`);
  if (start === -1 || end < start) return null;
  const p = parseBlocks(text);
  const ideas = lines.slice(end).flatMap((l): IdeaRow[] => {
    const m = /^\| (i\d+) \| (.*) \|$/.exec(l);
    if (!m) return [];
    const cells = m[2].split(/(?<!\\)\|/).map((c) => c.trim());
    const parts = cells[0].split(BETWEEN);
    return [{
      id: m[1], origins: parts.map(uncell).map(readOrigin).filter((o): o is IdeaOrigin => o !== null), assumption: parts.includes("assumption"), wording: readWording(uncell(cells[1] ?? "")),
      citations: (cells[2] ?? "").split(BETWEEN).map(uncell).filter((c) => c !== "" && c !== "none yet").map(readCitation).filter((c): c is Citation => c !== null),
    }];
  });
  return {
    concept: field("concept")!, status, owner: field("owner") ?? "", version: Number(field("version") ?? 0), ...(field("approved-by") ? { approvedBy: field("approved-by"), approvedAt: field("approved-at") } : {}),
    lastIdea: Number(field("last-idea") ?? 0), ...(field("view") === "as-is" ? { view: "as-is" as const } : {}), ...(field("commit") ? { commit: field("commit") } : {}), ...(field("departs-from") ? { departsFrom: field("departs-from") } : {}), ...(field("experience") === "true" ? { experience: true as const } : {}), ...(field("interface") ? { interface: field("interface") === "true" } : {}), title: p.title, body: lines.slice(start + 1, end).join("\n").trim(), ideas, oneSentence: p.oneSentence,
  };
}

/** What a person approves: the words, whose each idea is, and nothing that changes by itself (dates, versions). */
export const contentDigest = (p: Pick<ConceptPage, "concept" | "title" | "body" | "ideas" | "oneSentence" | "interface" | "view" | "departsFrom" | "experience">): string =>
  digestOf(JSON.stringify([p.concept, p.title, p.body, [...p.ideas].sort(byNumber).map(({ id, origins, assumption, wording, citations }) => ({ id, origins: origins.map((o) => originText(o)), assumption, wording: wordingText(wording), citations: citations.map(citationText) })), p.oneSentence, p.interface ?? null, ...(p.view || p.departsFrom || p.experience ? [{ view: p.view ?? null, departsFrom: p.departsFrom ?? null, experience: p.experience ?? false }] : [])])); // only when there is one: older versions keep their digests

/** A private draft is only the person's text: a title, the body, and the sentence at its end. */
export function splitDraft(markdown: string): { title: string; body: string; oneSentence: string } {
  const p = parseBlocks(markdown);
  const lines = markdown.replace(/\r\n/g, "\n").replace(/^---\n[\s\S]*?\n---(?:\n|$)/, "").split("\n");
  const one = lines.findIndex((l) => /^\*\*In one sentence:?\*\*:?/i.test(l));
  if (one !== -1) { let end = one; while (end < lines.length && lines[end].trim() !== "") end++; lines.splice(one, end - one); }
  const title = lines.findIndex((l) => /^#\s/.test(l));
  if (title !== -1) lines.splice(title, 1);
  return { title: p.title, body: lines.filter((l) => l.trim() !== MAP_LINE).join("\n").replace(/\n{3,}/g, "\n\n").trim(), oneSentence: p.oneSentence };
}
export const joinDraft = (p: { title: string; body: string; oneSentence: string }): string => `# ${p.title}\n${p.body ? `\n${p.body.trim()}\n` : ""}${p.oneSentence ? `\n**In one sentence:** ${p.oneSentence}\n` : ""}`;
