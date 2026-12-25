// r54 (data-model.md): the words that the Feed, the factory and the terminal share. Names only, and no text of an item.
/** Which step a question can wait for, the gate whose work that is, and who reads it there. */
export const FEED_STEPS = {
  specify: { gate: "3-spec", name: "specification", reads: "author" },
  plan: { gate: "4-plan", name: "plan", reads: "author" },
  verify: { gate: "7-verification", name: "test run", reads: "judge" }, // the code is there already: the step has no author of its own
} as const;
export type FeedStep = keyof typeof FEED_STEPS;
export const isFeedStep = (v: unknown): v is FeedStep => typeof v === "string" && Object.hasOwn(FEED_STEPS, v);
/** What goes into a factory's record is at most this long, in characters. */
export const MOST_FED = 100_000;
/** Where a person can send an item. `not-now` is an answer and not a place: it creates nothing. */
export const FEED_PLACES = ["candidate", "roadmap-input", "note", "gate-evidence", "step-question", "knowledge-page", "suggestion", "not-now"] as const;
/** Why an item has no draft: what the event carries, so never a word of the item or of the answer. */
export const SORT_FAILURES = [
  "no-text", "unreadable-answer", "place-not-on-list", "place-twice", "no-place", "no-such-gate", "no-such-step", "too-long",
  "timeout", "model-unavailable", "egress-blocked", "stopped", "internal",
] as const;
export type SortFailure = (typeof SORT_FAILURES)[number];
