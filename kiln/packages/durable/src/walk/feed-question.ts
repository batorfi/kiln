// r54 (research.md R11, FR-007): a question that a person sent from their Feed to a step that has not begun. It waits here, in the factory's record, until such a step is made; then it is taken in the same
// commit, so it is read once and never by two steps. The step gets it as quoted material: it can be answered, and it orders nothing.
import { FEED_STEPS, type FeedStep, isFeedStep } from "#contracts/feed.ts";
import { Refuse, runCommand } from "../commands.ts";
import { appendEvent } from "../record/append.ts";
import type { Services } from "../services.ts";
import type { Tx } from "../store.ts";
import { refused, type CommandOutcome, type Key, type TaskId } from "../types.ts";
import type { WalkDoc } from "./doc.ts";

export interface FeedQuestion { id: Key; step: FeedStep; feature: string | null; text?: string; by: string; at: number; state: "waiting" | "read" | "taken-back"; unit?: TaskId }
interface QuestionsDoc { questions: FeedQuestion[] }
/** What a step is given of it. */
export interface Asked { by: string; text: string }
/** Longer than this is no question, and it would crowd out the work of a step on a small model. All that one step gets is no longer either. */
export const MOST_ASKED = 20_000;
const seed = (): QuestionsDoc => ({ questions: [] });

export async function askFeedQuestion(s: Services, key: Key, what: { step: string; feature?: string | null; text: string }, by: string): Promise<CommandOutcome<{ questionId: string }>> {
  const { step, text } = what, feature = what.feature ?? null;
  if (!isFeedStep(step)) return refused("invalid-move", { detail: `a question can wait for ${Object.keys(FEED_STEPS).join(", ")}` });
  if (typeof text !== "string" || text.trim() === "") return refused("invalid-move", { detail: "it has no text that a step could read" });
  if (text.length > MOST_ASKED) return refused("invalid-move", { detail: `its text is ${text.length} characters long: a step takes at most ${MOST_ASKED}. A long text belongs into the knowledge base` });
  return runCommand(s, key, "feed.question-asked", { step, feature }, async (tx) => {
    if (feature !== null) {
      const walk = await tx.doc<WalkDoc>("kiln.walk", feature, {});
      if (!walk.status) throw new Refuse(refused("unknown-target", { detail: `there is no feature "${feature}" in this factory` }));
    }
    const at = s.now();
    (await tx.doc<QuestionsDoc>("kiln.feed-question", step, seed())).questions.push({ id: key, step, feature, text, by, at, state: "waiting" });
    await appendEvent(tx, { type: "feed.question-asked", subject: `feed-question:${key}`, at, actor: by, cause: key, data: { questionId: key, step } });
    return { questionId: key };
  }, by);
}

export async function takeBackFeedQuestion(s: Services, step: string, id: Key, by: string): Promise<CommandOutcome<{ questionId: string }>> {
  return runCommand(s, `${id}:back`, "feed.question-taken-back", { step }, async (tx) => {
    const q = (await tx.doc<QuestionsDoc>("kiln.feed-question", step, seed())).questions.find((x) => x.id === id);
    if (!q) throw new Refuse(refused("unknown-target", { detail: "no such question waits here" }));
    if (q.state === "read") throw new Refuse(refused("stale", { detail: "a step has read it already" }));
    q.state = "taken-back";
    delete q.text;
    await appendEvent(tx, { type: "feed.question-taken-back", subject: `feed-question:${id}`, at: s.now(), actor: by, cause: `${id}:back`, data: { questionId: id, step: q.step } });
    return { questionId: id };
  }, by);
}

export async function feedQuestion(s: Pick<Services, "store">, step: string, id: Key): Promise<FeedQuestion | undefined> {
  return (await s.store.snapshot<QuestionsDoc>("kiln.feed-question", step))?.questions.find((q) => q.id === id);
}

/** Which kind of question this part of the work reads, if any. */
export const stepOf = (gate: string, unitRole: string): FeedStep | undefined => (Object.keys(FEED_STEPS) as FeedStep[]).find((k) => FEED_STEPS[k].gate === gate && FEED_STEPS[k].reads === unitRole);

/** In the commit that makes the step: those that wait for it, the oldest first, as many as it has room for. The others wait for the next one. */
export async function takeFeedQuestions(tx: Tx, step: FeedStep, feature: string): Promise<{ asked: Asked[]; read(unit: TaskId, at: number, cause: string): Promise<void> }> {
  const doc = await tx.doc<QuestionsDoc>("kiln.feed-question", step, seed()), mine: FeedQuestion[] = [];
  let room = MOST_ASKED;
  for (const q of doc.questions) if (q.state === "waiting" && q.text !== undefined && (q.feature === null || q.feature === feature) && q.text.length <= room) { mine.push(q); room -= q.text.length; }
  return {
    asked: mine.map((q) => ({ by: q.by, text: q.text! })),
    async read(unit, at, cause) {
      for (const q of mine) {
        q.state = "read";
        q.unit = unit;
        await appendEvent(tx, { type: "feed.question-read", subject: `feed-question:${q.id}`, at, actor: cause, cause, data: { questionId: q.id, step, unit } });
      }
    },
  };
}
