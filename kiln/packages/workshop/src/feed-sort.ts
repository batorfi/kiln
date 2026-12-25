// r54 (research.md R1, contracts/feed.md): the rules for a sorter's draft. Pure: the private session that asks the model is `bench/src/feed-session.ts`, and what it may name is given to it.
// What the model says decides nothing. A draft with one place that is not there is dropped whole (FR-012 of r53); a candidate without its name or its sentence is kept, and the person writes them.
import { FEED_PLACES, isFeedStep, type SortFailure } from "#contracts/feed.ts";
import type { FeedDestination, FeedProposalDestination } from "./store.ts";

export interface Draft { gist: string; findings: string[]; destinations: FeedProposalDestination[] }
/** `gates`: the short code that the model was given, and the gate it stands for. */
export interface Places { gates: ReadonlyMap<string, string> }
const MOST = { gist: 300, finding: 200, wording: 400, name: 120, sentence: 400 };
const HIDDEN = /[\p{Cc}\p{Cf}\u2028\u2029]/u; // nothing that a terminal obeys or a reader cannot see

const words = (v: unknown): string | null => (typeof v === "string" ? v.replace(/\s+/g, " ").trim() : null);
/** `text`: the item as the model had it. */
export function checkDraft(answer: string, text: string, places: Places): Draft | { why: SortFailure } {
  let o: Record<string, unknown>;
  try { o = JSON.parse(answer.slice(answer.indexOf("{"), answer.lastIndexOf("}") + 1)) as Record<string, unknown>; } catch { return { why: "unreadable-answer" }; }
  const gist = words(o?.gist);
  if (!gist || HIDDEN.test(gist) || !Array.isArray(o.destinations)) return { why: "unreadable-answer" };
  if (gist.length > MOST.gist) return { why: "too-long" };
  // a finding is only shown when it really stands in the item, so an invented one is left out and spoils nothing
  const findings = (Array.isArray(o.findings) ? o.findings : []).map((f) => (typeof f === "string" ? f.trim() : "")).filter((f) => f !== "" && f.length <= MOST.finding && !HIDDEN.test(f) && text.includes(f)).slice(0, 3);
  const destinations: FeedProposalDestination[] = [];
  for (const d of o.destinations as (Record<string, unknown> | null)[]) {
    const destination = d?.destination as FeedDestination, wording = words(d?.wording) ?? "";
    if (!(FEED_PLACES as readonly unknown[]).includes(destination)) return { why: "place-not-on-list" };
    if (destinations.some((x) => x.destination === destination)) return { why: "place-twice" };
    if (HIDDEN.test(wording)) return { why: "unreadable-answer" };
    if (wording.length > MOST.wording) return { why: "too-long" };
    let target: string | null = null;
    if (destination === "gate-evidence") { target = places.gates.get(String(d?.target)) ?? null; if (!target) return { why: "no-such-gate" }; }
    if (destination === "step-question") { if (!isFeedStep(d?.target)) return { why: "no-such-step" }; target = d.target; }
    const own = (v: unknown, most: number): string | null => { const t = words(v); return t && t.length <= most && !HIDDEN.test(t) ? t : null; };
    destinations.push({ destination, target, wording, ...(destination === "candidate" ? { name: own(d?.name, MOST.name), sentence: own(d?.sentence, MOST.sentence) } : {}) });
  }
  return destinations.length === 0 ? { why: "no-place" } : { gist, findings, destinations };
}
