// r54 T009 (research.md R1, R3): one fed item is sorted: one reply, no tools, as a private session. What the item says, and what the model says about it, stays in the private store and the workshop's own.
// The factory sees a session's number. The bench cannot reach the Feed itself, so whoever composes it hands in the item, the rules for a draft, and what becomes of it.
import type { SessionHandler } from "./session-task.ts";
import type { BenchStore, Session, StopCode } from "./store.ts";
import type { ModelChoice } from "./promote.ts";

export const SORTER = "feed-sorter";
/** What the session is about. Short codes for the gates: a model copies "g1" without a mistake, and an identifier not always. Fixed when it begins, so a code never means another gate later. */
export interface SortTask { item: string; claim: string; gates: { code: string; id: string; title: string }[] }
export interface FeedSortDeps {
  store: BenchStore;
  model(): ModelChoice;
  /** The model's context, in tokens. */
  contextOf(model: string): number;
  steps: readonly string[];
  /** The item as text, or null: it is gone, it is another's turn, or it may not be given to a model that runs there. */
  item(t: SortTask, locality: string): { kind: string; text: string } | null;
  /** The rules for a draft (`workshop/src/feed-sort.ts`): why it is not taken, or null after it was saved. */
  sorted(t: SortTask, answer: string, given: string, by: ModelChoice): string | null;
  /** The draft can be used, and a candidate in it has no name or no sentence: worth one more reply. */
  half?(t: SortTask, answer: string, given: string): boolean;
  failed(t: SortTask, why: string): void;
}
/** As much of an item as was tried with the local model: its beginning says what it is. */
const MOST_READ = 12_000;
const CHARS_PER_TOKEN = 3, SHARE = 0.5;

export const beginSorting = (store: BenchStore, factoryId: string, t: SortTask): Session => store.createSession({ kind: "feed", factoryId, question: JSON.stringify(t) });
export const sortTaskOf = (s: Session): SortTask => JSON.parse(s.question ?? "{}") as SortTask;
const CODE: Record<StopCode | "cancelled", string> = { "cap-time": "stopped", "cap-spend": "stopped", cancelled: "stopped", "model-unavailable": "model-unavailable", "egress-blocked": "egress-blocked", "round-limit": "unreadable-answer", timeout: "timeout", internal: "internal" };

export function feedSortHandler(d: FeedSortDeps): SessionHandler {
  const given = (t: SortTask, by: ModelChoice): { kind: string; text: string } => {
    const it = d.item(t, by.locality);
    if (!it) throw new Error("it is not to be sorted now"); // `stopped` sees the same, and calls it no fault of the item
    return { kind: it.kind, text: it.text.slice(0, Math.min(MOST_READ, Math.floor(d.contextOf(by.model) * CHARS_PER_TOKEN * SHARE))) };
  };
  /** The configuration may have changed since the reply. Then where that model ran is not known, which counts as elsewhere. */
  const whoAnswered = (s: Session): ModelChoice => { const now = d.model(); return !s.model || s.model === now.model ? now : { model: s.model, locality: "remote" }; };
  return {
    prepare(session, progress) {
      const t = sortTaskOf(session), by = d.model(), it = given(t, by);
      return {
        role: SORTER, model: by.model, unthinking: true,
        brief: [
          `Open gates:\n${t.gates.map((g) => `${g.code}: ${g.title}`).join("\n") || "none"}`, `Steps that a question can wait for: ${d.steps.join(", ")}`, `Kind: ${it.kind}`,
          `<item>\n${it.text.replace(/<(?=\s*\/?\s*item\b)/gi, "<\\")}\n</item>`, "Answer with the JSON object only.",
          ...(progress.answers > 0 ? ["Your last answer could not be used. Answer again: only the JSON object, with places and targets from the lists above, each place once. A candidate has both a name and a sentence."] : []),
        ].join("\n\n"),
      };
    },
    finish(session, answer, progress) {
      const t = sortTaskOf(session), by = whoAnswered(session), it = d.item(t, by.locality);
      if (!it) return d.failed(t, "stopped"); // dealt with, or turned off, while the model wrote: nobody needs the draft
      const { text } = given(t, by);
      if (progress.answers === 0 && d.half?.(t, answer, text)) return "again";
      const why = d.sorted(t, answer, text, by);
      if (why === null) return;
      if (progress.answers === 0) return "again";
      // the first reply may only have lacked a word, and is better than none
      const first = d.store.round(session.id, 0)?.turn;
      if (first?.kind === "done" && d.sorted(t, first.result.results.at(-1) ?? "", text, by) === null) return;
      d.failed(t, why);
    },
    stopped(session, code) {
      const t = sortTaskOf(session);
      let turn = true;
      try { turn = d.item(t, d.model().locality) !== null; } catch { /* no model is set up: that is the reason */ }
      d.failed(t, turn ? CODE[code] : "stopped");
    },
  };
}
