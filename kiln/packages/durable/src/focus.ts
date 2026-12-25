// r35 T045 (FR-066, research.md R13): while a person works, only what is judged and waiting, and what a rule has stopped, reaches them. Focus holds back notices and never the list: Needs you shows everything, and every gate keeps
// waiting. Whether somebody has it on is their own affair: it is a setting of their private store, and nothing here or in a factory's record says so. Pure.
import type { NeedsYouItem } from "./types.ts";

export interface Window { since: number; /** None: it is still on. */ until?: number }
export const comesThrough = (i: Pick<NeedsYouItem, "through">): boolean => i.through !== undefined;
/** What came while focus was on and did not come through, the oldest first. What was there before had reached the person already. */
export const heldBack = <T extends Pick<NeedsYouItem, "through" | "waitingSince">>(items: readonly T[], w: Window): T[] =>
  items.filter((i) => !comesThrough(i) && i.waitingSince >= w.since && (w.until === undefined || i.waitingSince < w.until)).sort((a, b) => a.waitingSince - b.waitingSince);
/** The live mark on a gate that has just opened: of the kinds a person chose, and during focus only where a judge has looked. */
export const rings = (gate: { key: string; judged: boolean }, chosen: ReadonlySet<string>, focus: boolean): boolean => chosen.has(gate.key) && (gate.judged || !focus);
