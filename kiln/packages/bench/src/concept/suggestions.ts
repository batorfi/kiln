// r59 T017, T019 (FR-012, FR-019, FR-021, FR-024): the only way anything but a person's own typing gets into a draft — their accept. What is accepted is marked as suggested, unless KILN itself finds that the person had said it.
import { addBlock, changeBlock, composeBlocks, IN_ONE_SENTENCE, OPEN_QUESTIONS, sameWords, setOneSentence, type NewBlock } from "#knowledge/concepts/blocks.ts";
import type { Part } from "#durable/concept/documents.ts";
import { sectionsOf } from "#knowledge/concepts/outline.ts";
import { MAKER, originText, type Citation, type IdeaOrigin } from "#knowledge/concepts/page.ts";
import type { ConceptSuggestion } from "../store.ts";
import { change, DraftError, readDraft, stillFits, type Author, type OpenDraft } from "./draft.ts";
import { fromCode, reworded, type Idea } from "./ideas.ts";

const once = <T>(xs: T[], key: (x: T) => string): T[] => [...new Map(xs.map((x) => [key(x), x])).values()];
const same = (a: string, b: string): boolean => a.toLowerCase() === b.toLowerCase();
export const isItem = (text: string): boolean => /^[-*]\s/.test(text);
const plain = (text: string): string => text.replace(/^[-*]\s+/, "");

/** One suggestion applied to a text. Pure. */
export function applySuggestion(at: { text: string; ideas: Idea[]; lastIdea: number }, s: ConceptSuggestion, part: Part, by: string, wordedBy = MAKER, also: Part[] = []): { text: string; ideas: Idea[]; lastIdea: number } {
  const order = sectionsOf([part, ...also]).map((x) => x.name);
  let { lastIdea } = at;
  const ideas = new Map(at.ideas.map((i) => [i.id, i]));
  const suggested: IdeaOrigin = { kind: s.citations.length > 0 ? "research" : s.yours ? "you" : "suggested", by };
  const wording = { by: wordedBy, acceptedBy: by };
  const section = s.section ?? "";
  let { text } = at;
  if (s.op === "add") {
    if (same(section, IN_ONE_SENTENCE)) text = setOneSentence(text, s.text);
    else if (same(section, OPEN_QUESTIONS)) text = addBlock(text, OPEN_QUESTIONS, plain(s.text), "item", null, order);
    else {
      const id = `i${++lastIdea}`;
      const kind = isItem(s.text) || (part === "prd" && same(section, "Requirements")) ? "item" : "paragraph"; // a requirement is a list item
      text = addBlock(text, section, plain(s.text), kind, id, order);
      ideas.set(id, { id, text: plain(s.text), section, origins: [suggested], assumption: s.assumption, wording, citations: s.citations, ...(s.code ? fromCode(s.code, by) : {}), removed: false });
    }
  } else if (s.op === "compose") {
    const blocks: NewBlock[] = [];
    for (const p of s.paragraphs) {
      const from = p.ideas.flatMap((id) => ideas.get(id) ?? []); // also one that another accepted section has replaced: whose it was is still known
      const id = `i${++lastIdea}`;
      const origins = from.length > 0 ? once(reworded(from.flatMap((i) => i.origins), by), originText) : [suggested];
      blocks.push({ id, text: plain(p.text), kind: isItem(p.text) ? "item" : "paragraph" });
      ideas.set(id, { id, text: plain(p.text), section, origins, assumption: from.some((i) => i.assumption), wording: { ...wording, writtenUp: true }, citations: once(from.flatMap((i) => i.citations), (c: Citation) => JSON.stringify(c)), removed: false });
    }
    const replaced = Object.keys(s.basis);
    text = composeBlocks(text, section, replaced, blocks, order);
    for (const id of replaced) ideas.set(id, { ...ideas.get(id)!, removed: true });
  } else {
    const idea = ideas.get(s.ideaId!)!;
    text = changeBlock(text, idea.id, s.op === "remove" ? null : plain(s.text));
    ideas.set(idea.id, s.op === "remove" ? { ...idea, removed: true } : s.code ? { ...idea, text: plain(s.text), ...fromCode(s.code, by), assumption: false, citations: s.citations } : { ...idea, text: plain(s.text), origins: once([...reworded(idea.origins, by), suggested], originText), assumption: idea.assumption || s.assumption, wording, citations: once([...idea.citations, ...s.citations], (c) => JSON.stringify(c)) });
  }
  return { text, ideas: [...ideas.values()], lastIdea };
}

export interface Accepted { accepted: number[]; outdated: number[]; draft: OpenDraft }
/** Applies the ones that still fit, one after another. One made for words that have changed is not applied. */
export function accept(a: Author, id: string, wanted: number[], wordedBy?: string): Accepted {
  const open = readDraft(a, id);
  const all = new Map(a.store.conceptSuggestions(id).map((s) => [s.n, s]));
  let at = { text: open.text, ideas: open.ideas, lastIdea: open.draft.lastIdea };
  const [accepted, outdated]: [number[], number[]] = [[], []];
  for (const n of new Set(wanted)) {
    const s = all.get(n);
    if (!s) throw new DraftError(`there is no suggestion ${n}`);
    if (s.state === "accepted" || s.state === "dropped") throw new DraftError(`suggestion ${n} was ${s.state} before`);
    if (s.state === "outdated" || !stillFits(s, at.ideas)) { outdated.push(n); continue; }
    at = applySuggestion(at, s, open.draft.part, a.owner, wordedBy, open.draft.also);
    accepted.push(n);
  }
  change(a, open.draft, open.text, at.text, at.ideas, at.lastIdea, [...accepted.map((n) => ({ n, state: "accepted" as const })), ...outdated.map((n) => ({ n, state: "outdated" as const }))]);
  return { accepted, outdated, draft: readDraft(a, id) };
}
export function drop(a: Author, id: string, wanted: number[]): number[] {
  const open = new Set(a.store.conceptSuggestions(id).filter((s) => s.state === "open" || s.state === "outdated").map((s) => s.n));
  for (const n of wanted) if (!open.has(n)) throw new DraftError(`there is no open suggestion ${n}`);
  a.store.setConceptSuggestions(id, wanted, "dropped");
  return wanted;
}

const quoted = (i: Idea): string => `  | ${i.id} (${i.origins.map(originText).join("; ")}): ${i.text.replace(/\s+/g, " ")}`;
/** A suggestion as its reader decides on it: what it would put there, beside what it would replace, and what it leaves out or adds. */
export function describeSuggestion(s: ConceptSuggestion, ideas: Idea[]): string {
  const of = (id: string): Idea | undefined => ideas.find((i) => i.id === id);
  const where = s.section ? `under "${s.section}"` : "at the beginning";
  const why = s.reason ? `\n  why: ${s.reason}` : "";
  const own = s.yours ? "\n  you said this yourself: it will be marked as from you" : "";
  const read = s.code ? `\n  read from the code, ${s.code}: ${s.citations.map((c) => c.ref).join(", ")}` : "";
  const guess = s.assumption ? "\n  this is an assumption: it has no source" : "";
  if (s.op === "add") return `${s.n}. add ${where}:\n  + ${s.text}${own}${read}${guess}${why}`;
  if (s.op === "remove") return `${s.n}. take out ${s.ideaId}:\n  - ${of(s.ideaId!)?.text ?? ""}${why}`;
  if (s.op === "change") return `${s.n}. change ${s.ideaId}:\n  - ${of(s.ideaId!)?.text ?? ""}\n  + ${s.text}${own}${read}${guess}${why}`;
  const used = new Set(s.paragraphs.flatMap((p) => p.ideas));
  const replaced = Object.keys(s.basis);
  const beside = ideas.filter((i) => !i.removed && same(i.section, s.section ?? "") && !used.has(i.id));
  return [
    `${s.n}. write up ${s.section ? `"${s.section}"` : "the opening"}:`, ...s.paragraphs.map((p) => `  + ${p.text}\n    ${p.ideas.length > 0 ? `carries ${p.ideas.join(", ")}` : "carries none of your ideas: this is new"}`),
    ...(replaced.length > 0 ? ["  in place of:", ...replaced.flatMap((id) => { const i = of(id); return i ? [quoted(i)] : []; })] : []),
    ...(beside.length > 0 ? ["  not used, and left as it is:", ...beside.map(quoted)] : []),
  ].join("\n") + why;
}
/** Two texts for the same words are the same suggestion. */
export const sameSuggestion = (a: Pick<ConceptSuggestion, "op" | "ideaId" | "text" | "paragraphs">, b: Pick<ConceptSuggestion, "op" | "ideaId" | "text" | "paragraphs">): boolean =>
  a.op === b.op && a.ideaId === b.ideaId && sameWords(a.text) === sameWords(b.text) && sameWords(a.paragraphs.map((p) => p.text).join(" ")) === sameWords(b.paragraphs.map((p) => p.text).join(" "));
