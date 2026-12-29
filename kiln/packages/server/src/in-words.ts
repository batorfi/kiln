// r61 T018 (FR-022): KILN's own names for gates, moves, steps and people, as a person reads them. Pages show these, and never a key or an actor id.
import { CURRENT_FLOW, flowOf } from "#contracts/flow/index.ts";
import type { FlowDefinition } from "#contracts/flow/types.ts";

export const gateName = (key: string, flow?: FlowDefinition): string => key === "@build" ? "Building the code" : key === "roadmap" ? "The roadmap" : (flow ?? flowOf(CURRENT_FLOW)).gates.find((g) => g.key === key)?.name ?? flowOf(CURRENT_FLOW).gates.find((g) => g.key === key)?.name ?? key;
const DOES: Record<string, string> = { author: "writes", judge: "judges", check: "checks", review: "reviews", mitigate: "repairs", workers: "repairs", verify: "verifies", build: "builds", clarify: "looks for what is unclear", again: "judges again", answer: "answers the judge" };
/** What kind of step it is, in one word: "writes", "judges". */
export const kindOf = (label: string): string => DOES[/^([a-z]+)\b/.exec(label)?.[1] ?? ""] ?? "works";
/** `author:3-spec:1` is KILN's own name for a step. */
export function inWords(label: string, flow?: FlowDefinition): string {
  const m = /^(author|judge|check|review|mitigate|workers|verify|clarify|again|answer):([^:]+)/.exec(label);
  if (/^workers:[^:]+:T\d+$/.test(label)) return "builds a task of the plan"; // r63
  return m ? `${DOES[m[1]!]}: ${gateName(m[2]!, flow)}` : /^build\b/.test(label) ? "builds the code" : `works on: ${label}`;
}
/** Who it was. `me`: the actor that reads this. */
export function whoIs(actor: string, me?: string): string {
  if (actor === me) return "you";
  if (actor.startsWith("delegation:")) return "your delegation"; // a workshop has one person who arms it
  if (actor === "human@web") return "somebody in the browser (an older KILN did not know the name)";
  if (actor.startsWith("script:")) return `a script (${actor.slice(7)})`;
  if (actor === "factory" || actor === "system" || /^(task|evt|unit):/.test(actor)) return "KILN";
  return actor.replace(/^human@/, "");
}
export const MOVED: Record<string, string> = { approve: "approved", revise: "asked for a revision", reject: "rejected", restart: "restarted", "split+revise": "split the work", mitigate: "repaired by itself", "edit-rows": "edited rows", "add-row": "added a row", "drop-row": "dropped a row" };
/** A duration, fine enough for numbers that stand below each other. The page has the same in `screen-kit.js`. */
export const lasting = (ms: number): string => { const m = Math.round(ms / 60_000); return ms <= 0 ? "–" : m < 1 ? "under 1 min" : m < 60 ? `${m} min` : m < 1440 ? `${Math.floor(m / 60)} h ${String(m % 60).padStart(2, "0")}` : `${Math.floor(m / 1440)} d ${Math.floor((m % 1440) / 60)} h`; };
export const placeWord = (locality: unknown): string => locality === "local" ? "on this machine" : locality === "private" ? "on your own network" : locality === "remote" ? "elsewhere" : "place not known";
