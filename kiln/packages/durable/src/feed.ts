// r54 (R4): what the Feed asks of a running factory, as one act under one key. Whoever sends it again after a break gets the first answer.
import { FEED_STEPS } from "#contracts/feed.ts";
import { attachFeedEvidence, feedEvidenceOf, takeBackFeedEvidence } from "./gate/feed-evidence.ts";
import type { MoveDocData } from "./gate/documents.ts";
import { waitingOnYou } from "./needs/waiting.ts";
import type { Services } from "./services.ts";
import { refused, type CommandOutcome, type JSON, type Key, type Refusal } from "./types.ts";
import { askFeedQuestion, feedQuestion, takeBackFeedQuestion } from "./walk/feed-question.ts";

export type FeedCommand =
  | { do: "attach"; gateId: string; itemId: string; title: string; text: string }
  | { do: "detach"; gateId: string; itemId: string }
  | { do: "ask"; step: string; feature: string | null; text: string }
  | { do: "unask"; step: string }
  /** What can be chosen here now. It changes nothing. */
  | { do: "places" }
  /** What became of an earlier choice. */
  | { do: "state"; place: "gate-evidence" | "step-question"; target: string };
export type FeedPlaces = { factoryId: string; gates: { id: string; title: string }[]; steps: string[] };
/** `gone`: withdrawn with its gate, or never there. */
export type FeedState = { is: "there" | "used" | "gone" };

export async function openPlaces(s: Services): Promise<FeedPlaces> {
  return { factoryId: s.factoryId, gates: (await waitingOnYou(s)).filter((i) => i.gateId !== undefined).map((i) => ({ id: i.gateId!, title: i.headline })), steps: Object.keys(FEED_STEPS) };
}
export async function feedAct(s: Services, key: Key, c: FeedCommand, by: string): Promise<CommandOutcome<JSON> | Refusal | JSON> {
  switch (c.do) {
    case "attach": return attachFeedEvidence(s, c.gateId, key, c, by);
    case "detach": return takeBackFeedEvidence(s, c.gateId, key, c.itemId, by);
    case "ask": return askFeedQuestion(s, key, c, by);
    case "unask": return takeBackFeedQuestion(s, c.step, key, by);
    case "places": return (await openPlaces(s)) as unknown as JSON;
    case "state": {
      if (c.place === "step-question") {
        const q = await feedQuestion(s, c.target, key);
        return { is: q?.state === "waiting" ? "there" : q?.state === "read" ? "used" : "gone" };
      }
      const m = await s.store.snapshot<MoveDocData>("kiln.move", c.target);
      if (!(await feedEvidenceOf(s, c.target)).some((f) => f.key === key)) return { is: "gone" };
      return { is: m?.record ? "used" : m?.withdrawn ? "gone" : "there" };
    }
    default: return refused("invalid-move", { detail: "the Feed asks nothing like this" });
  }
}
