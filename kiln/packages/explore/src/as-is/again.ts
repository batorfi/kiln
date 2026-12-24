// r60 T033 (FR-023, SC-004, research.md R9): the code was read again. The page is a person's by now, so nothing in it is changed: what is new, different or gone becomes a suggestion, and theirs to take or leave.
import { alike, type Idea } from "#bench/concept/ideas.ts";
import type { ConceptSuggestion } from "#bench/store.ts";
import { basisOf } from "#bench/concept/draft.ts";
import { sameWords } from "#knowledge/concepts/blocks.ts";
import type { Citation } from "#knowledge/concepts/page.ts";
import { placeOf, type ClaimState } from "#scan/claims-changed.ts";
import type { Statement } from "./measured.ts";

export type Suggested = Omit<ConceptSuggestion, "n" | "draftId" | "state">;
export interface Again {
  suggestions: Suggested[];
  /** Ideas whose cited commit is not in the repository any more. */
  cannotTell: string[];
  /** Inferred ideas whose code has changed, and about which the model said nothing this time. */
  lookAt: string[];
}
/** What a measured sentence is about: everything up to the first name in it and the word after that. */
const about = (s: { section: string; text: string }): string => `${s.section.toLowerCase()} ${/^[^`]*`[^`]+`\s*[^\s`,]*/.exec(s.text)?.[0] ?? s.text}`;
const near = (a: Citation[], b: Citation[]): boolean => a.some((x) => b.some((y) => { const [p, q] = [placeOf(x.ref), placeOf(y.ref)]; return p !== null && q !== null && p.file === q.file && p.from <= q.to && q.from <= p.to; }));
const LIKE = 0.6;

export async function readAgain(o: {
  ideas: Idea[];
  found: Statement[];
  /** Sentences the person took out or would not take, as far as this machine knows. */
  refused: string[];
  stateOf(citations: Citation[]): Promise<ClaimState>;
  /** Whether a model was asked: without one, nothing is known of what it had said. */
  asked: boolean;
}): Promise<Again> {
  const live = o.ideas.filter((i) => !i.removed), out: Again = { suggestions: [], cannotTell: [], lookAt: [] };
  const not = [...o.refused, ...live.flatMap((i) => i.origins.flatMap((x) => (x.replaces === undefined ? [] : [x.replaces])))], never = new Set(not.map(sameWords));
  // a refused sentence is still what the code says: it is matched like any other, so that nothing looks gone, and only then not offered
  const unwanted = (s: Statement): boolean => never.has(sameWords(s.text)) || (s.label === "inferred" && not.some((t) => alike(t, s.text) >= LIKE));
  const left = new Set(o.found);
  const take = (fits: (s: Statement) => boolean): Statement | undefined => { const s = [...left].find(fits); if (s) left.delete(s); return s; };
  const make = (op: "add" | "change" | "remove", idea: Idea | null, s: Statement | null, reason: string): void => {
    out.suggestions.push({ op, ideaId: idea?.id ?? null, section: idea?.section ?? s?.section ?? "", text: s === null ? "" : op === "add" && s.item ? `- ${s.text}` : s.text, paragraphs: [], reason, assumption: false, basis: idea ? basisOf(o.ideas, [idea.id]) : {}, citations: s?.citations ?? [], ...(s ? { code: s.label } : {}), sessionId: null });
  };
  const codeOf = (i: Idea): "measured" | "inferred" | undefined => i.origins.find((x) => x.kind === "code")?.label;
  // the same words first, so that no other statement takes their place
  const same = new Map(live.flatMap((i): [Idea, Statement][] => { const s = take((x) => sameWords(x.text) === sameWords(i.text)); return s ? [[i, s]] : []; }));
  for (const i of live) {
    const label = codeOf(i), again = same.get(i);
    if (label === undefined) {
      if (again) continue;
      const stood = i.origins.find((x) => x.replaces !== undefined)?.replaces; // the code says something else than what this person had put right
      const now = stood === undefined ? undefined : take((s) => sameWords(s.text) === sameWords(stood)) ?? take((s) => s.label === "measured" && about(s) === about({ section: i.section, text: stood }));
      if (now && !unwanted(now)) make("change", i, now, "You had corrected this. The code has changed since: this is what it shows now. Your words stay unless you take it.");
      continue;
    }
    const state = await o.stateOf(i.citations);
    if (state === "cannot tell") out.cannotTell.push(i.id);
    if (again) { if (state === "changed") make("change", i, again, "Still so. The lines it rested on have changed, and this names the new ones."); continue; }
    if (label === "measured") {
      const now = take((s) => s.label === "measured" && about(s) === about(i)) ?? take((s) => s.label === "measured" && s.section === i.section && alike(s.text, i.text) >= 0.75);
      if (now) { if (!unwanted(now)) make("change", i, now, "The code shows this now."); } else make("remove", i, null, "The code does not show this any more.");
      continue;
    }
    if (!o.asked) { if (state === "changed") out.lookAt.push(i.id); continue; }
    // a model says the same thing in other words each time: that is no news
    const now = take((s) => s.label === "inferred" && s.section === i.section && (near(s.citations, i.citations) || alike(s.text, i.text) >= LIKE));
    if (state !== "changed") continue;
    if (now && !unwanted(now)) make("change", i, now, "The code it rested on has changed. This was read from it now."); else out.lookAt.push(i.id);
  }
  for (const s of left) {
    if (unwanted(s)) continue;
    if (s.label === "inferred" && live.some((i) => alike(i.text, s.text) >= LIKE || near(i.citations, s.citations))) continue;
    make("add", null, s, "New since the page was written.");
  }
  return out;
}
