// r35 T045 (FR-066, research.md R13): a person's focus. It is kept in their private store and holds back notices, never the list. What was held back is not saved: it is read again from where it stands, so what is settled by then is not news any more.
import { heldBack, type Window } from "#durable/focus.ts";
import type { NeedsYouItem } from "#durable/types.ts";
import type { Desk } from "#bench/desk.ts";
import { WEB_OPERATOR } from "./web-operator.ts";

interface Kept extends Window { /** The suggestions that were there before: a suggestion has no time of its own. */ had: string[]; /** Those that came meanwhile, once it has ended. */ came?: string[] }
export interface Held { text: string; at: number; /** Where it is, on the Bench screen or in Needs you. */ where: { kind: "research" | "spike" | "suggestions" | "needs"; id?: string } }
export interface FocusView { on: boolean; since?: number; until?: number; held: Held[] }

const read = (desk: Desk, key: "focus" | "focusEnded"): Kept | null => { const v = desk.store.setting(key); return v ? (JSON.parse(v) as Kept) : null; };
export const focusOn = (desk: Desk): Window | null => read(desk, "focus");
const openIds = (desk: Desk): string[] => (desk.store.setting("suggestions") === "off" ? [] : desk.store.suggestions("open").map((s) => s.id));

/** Turned on twice, it began the first time. */
export function setFocus(desk: Desk, on: boolean, now = Date.now()): void {
  const was = read(desk, "focus");
  if (on && !was) { desk.store.setSetting("focus", JSON.stringify({ since: now, had: openIds(desk) })); desk.store.setSetting("focusEnded", ""); }
  if (!on && was) { desk.store.setSetting("focusEnded", JSON.stringify({ ...was, until: now, came: openIds(desk).filter((id) => !was.had.includes(id)) })); desk.store.setSetting("focus", ""); }
}
export const focusSeen = (desk: Desk): void => desk.store.setSetting("focusEnded", "");

/** What a person decided is no news to them, whether at the terminal or on the first page. */
const ownDoing = (i: NeedsYouItem, desk: Desk): boolean => i.decidedBy !== undefined && [WEB_OPERATOR, desk.owner, `human@${desk.owner.replace(/^human@/, "")}`].includes(i.decidedBy);
/** Marks what came since: a number beside a menu leaves it out, the list does not. */
export function markHeld(items: readonly NeedsYouItem[], desk: Desk): NeedsYouItem[] {
  const w = focusOn(desk); if (!w) return [...items];
  const held = new Set(heldBack(items, w).filter((i) => !ownDoing(i, desk)));
  return items.map((i) => (held.has(i) ? { ...i, held: true as const } : i));
}

const short = (t: string | null): string => { const s = (t ?? "").replace(/\s+/g, " ").trim(); return s.length > 90 ? `${s.slice(0, 89)}…` : s; };
/** `items`: Needs you, with what waits at this bench. */
export function focusView(desk: Desk, items: readonly NeedsYouItem[]): FocusView {
  const on = read(desk, "focus"), w = on ?? read(desk, "focusEnded"); if (!w) return { on: false, held: [] };
  const within = (at: number | null): at is number => at !== null && at >= w.since && (w.until === undefined || at < w.until);
  const held: Held[] = heldBack(items, w).filter((i) => !ownDoing(i, desk)).map((i): Held => ({ text: i.bench ? `${i.headline}: ${short(i.bench.about)}` : i.headline, at: i.waitingSince, where: i.bench ? { kind: "spike", id: i.bench.spike } : { kind: "needs" } }));
  for (const s of desk.store.sessions({ kind: "research" })) if (["complete", "stopped"].includes(s.state) && within(s.endedAt)) held.push({ text: `${s.state === "complete" ? "Research is done" : "Research has stopped"}: ${short(s.question)}`, at: s.endedAt, where: { kind: "research", id: s.id } });
  const all = desk.store.suggestions("open"), mine = openIds(desk).filter((id) => (w.came ? w.came.includes(id) : !w.had.includes(id)));
  for (const s of all) if (mine.includes(s.id)) held.push({ text: `KILN suggests: ${short(s.text)}`, at: w.until ?? Date.now(), where: { kind: "suggestions" } });
  return { on: on !== null, since: w.since, ...(w.until !== undefined ? { until: w.until } : {}), held: held.sort((a, b) => a.at - b.at) };
}

