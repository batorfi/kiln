// r59 T007 (research.md R3, R19, FR-020–FR-024): whose idea each block of a draft is. KILN works it out from what it did itself — a person's typing, an accept, a finding taken in — and never from
// what a model says. After a person edits the file, blocks are matched by their id and then by their words.
import { parseBlocks, sameWords, writeIds, type Block } from "#knowledge/concepts/blocks.ts";
import { KILN, MAKER, type Citation, type CodeLabel, type IdeaOrigin, type IdeaRow } from "#knowledge/concepts/page.ts";

export interface Idea extends IdeaRow { text: string; section: string; /** Not in the text any more; its id is not used again. */ removed: boolean }

const words = (s: string): string[] => sameWords(s).split(" ").filter(Boolean);
/** How much of the longer text's words both have, 0 to 1. */
export function alike(a: string, b: string): number {
  const [x, y] = [words(a), words(b)];
  const left = new Map<string, number>();
  for (const w of x) left.set(w, (left.get(w) ?? 0) + 1);
  let both = 0;
  for (const w of y) { const n = left.get(w) ?? 0; if (n > 0) { both++; left.set(w, n - 1); } }
  return Math.max(x.length, y.length) === 0 ? 1 : both / Math.max(x.length, y.length);
}
/** Below this, a rewritten block is a new idea of whoever rewrote it. */
export const STILL_THE_SAME = 0.5;

const mine = (id: string, b: Block, by: string): Idea => ({ id, text: b.text, section: b.section, origins: [{ kind: "you", by }], assumption: false, wording: { by }, citations: [], removed: false });

/** Something a model wrote and the person was shown. Found in their file, it is still the model's: a person may copy it, and a kill may come between two writes. */
export interface Shown { text: string; citations: Citation[]; assumption: boolean; yours?: boolean; code?: CodeLabel }
/** Of a sentence that was read from the code: whose it is, and who worded it. */
export const fromCode = (label: CodeLabel, by: string): Pick<IdeaRow, "origins" | "wording"> => ({ origins: [{ kind: "code", by: label === "measured" ? "" : by, label }], wording: label === "measured" ? { by: KILN } : { by: MAKER, acceptedBy: by } });
/** r60 (FR-021): in a model's words, a measured sentence is measured no more. */
export const reworded = (origins: IdeaOrigin[], by: string): IdeaOrigin[] => origins.map((o) => (o.kind === "code" ? { kind: "code", by, label: "inferred" } : o));
/** r60 (R9): the sentence of the code that this one stands in for, through any number of corrections. */
const standsFor = (i: Idea): string | undefined => (i.origins.some((o) => o.kind === "code") ? i.text : i.origins.find((o) => o.replaces !== undefined)?.replaces);
export interface Reconciled { markdown: string; ideas: Idea[]; lastIdea: number }
/** Brings the record of ideas in line with a draft a person may have edited. Doing it twice changes nothing more. */
export function reconcile(markdown: string, before: Idea[], lastIdea: number, by: string, shown: Shown[] = []): Reconciled {
  const blocks = parseBlocks(markdown).blocks;
  const live = new Map(before.filter((i) => !i.removed).map((i) => [i.id, i]));
  const given = new Map<Block, string | null>();
  const ideas = new Map<string, Idea>();
  let last = Math.max(lastIdea, ...before.map((i) => Number(i.id.slice(1))));
  const said = new Map(shown.map((s) => [sameWords(s.text), s]));
  const keep = (b: Block, old: Idea): void => {
    given.set(b, old.id);
    const read = said.get(sameWords(b.text)), code = standsFor(old);
    if (code !== undefined && sameWords(old.text) !== sameWords(b.text) && !read) { // r60 (FR-023): a person's words about the code are theirs, and win; no place in the code speaks for them
      ideas.set(old.id, { ...mine(old.id, b, by), origins: [{ kind: "you", by, ...(sameWords(code) === sameWords(b.text) ? {} : { replaces: code }) }] });
      live.delete(old.id);
      return;
    }
    if (read?.code && sameWords(old.text) !== sameWords(b.text)) { ideas.set(old.id, { ...mine(old.id, b, by), ...fromCode(read.code, by), citations: read.citations }); live.delete(old.id); return; }
    if (sameWords(old.text) === sameWords(b.text)) ideas.set(old.id, { ...old, text: b.text, section: b.section });
    else if (alike(old.text, b.text) >= STILL_THE_SAME) ideas.set(old.id, { ...old, text: b.text, section: b.section, wording: old.wording.by === by ? old.wording : { ...old.wording, changedBy: by } }); // reworded: the idea is still whose it was, and what stays of the wording too
    else ideas.set(old.id, said.has(sameWords(b.text)) ? { ...mine(old.id, b, by), origins: [{ kind: said.get(sameWords(b.text))!.yours ? "you" : "suggested", by }], wording: { by: MAKER, acceptedBy: by } } : mine(old.id, b, by));
    live.delete(old.id);
  };
  const gone = new Map(before.filter((i) => i.removed).map((i) => [sameWords(i.text), i])); // taken back: the idea it was
  const wanted = blocks.filter((b) => b.idea);
  for (const b of blocks) if (!b.idea && b.id) given.set(b, null);
  // where an id stands twice, the block that still has its words is the original
  const claims = Map.groupBy(wanted.filter((b) => b.id && live.has(b.id)), (b) => b.id!);
  for (const [id, bs] of claims) keep([...bs].sort((x, y) => alike(live.get(id)!.text, y.text) - alike(live.get(id)!.text, x.text))[0], live.get(id)!);
  for (const b of wanted) {
    if (given.has(b)) continue;
    const old = [...live.values()].find((i) => sameWords(i.text) === sameWords(b.text) && sameWords(b.text) !== "");
    if (old) { keep(b, old); continue; }
    const back = gone.get(sameWords(b.text));
    if (back && !ideas.has(back.id)) { given.set(b, back.id); ideas.set(back.id, { ...back, text: b.text, section: b.section, removed: false }); continue; }
    const id = `i${++last}`;
    given.set(b, id);
    const s = said.get(sameWords(b.text));
    ideas.set(id, s?.code ? { ...mine(id, b, by), ...fromCode(s.code, by), citations: s.citations } : s ? { ...mine(id, b, by), origins: [{ kind: s.citations.length > 0 ? "research" : s.yours ? "you" : "suggested", by }], wording: { by: MAKER, acceptedBy: by }, assumption: s.assumption, citations: s.citations } : mine(id, b, by));
  }
  for (const i of before) if (!ideas.has(i.id)) ideas.set(i.id, { ...i, removed: true });
  return { markdown: writeIds(markdown, given), ideas: [...ideas.values()].sort((a, b) => Number(a.id.slice(1)) - Number(b.id.slice(1))), lastIdea: last };
}
