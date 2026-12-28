// Needs you (DIR-6, data-model.md §6): the three sections assembled fresh on every call, never stored. The
// WHOLE list is sorted once (`orderNeeds`) and callers filter by `.section` on the result — a filter on an
// already-sorted array preserves each section's own relative order, so there is only ever one ordering rule,
// never a per-section one that could drift from it.
import type { Services } from "../services.ts";
import type { NeedsOrder, NeedsYouItem } from "../types.ts";
import { openDifferences } from "../concept/differences.ts";
import type { RoadmapRowDocData } from "../types.ts";
import { standing, type Correction } from "../roadmap/corrections.ts";
import { orderNeeds } from "./order.ts";
import { waitingOnYou } from "./waiting.ts";

export async function assembleNeeds(s: Services, order: NeedsOrder = "default"): Promise<NeedsYouItem[]> {
  const waiting = [...(await waitingOnYou(s)), ...((await s.needs?.waitingOnYou?.()) ?? [])];
  // "suggestions" (data-model.md §6): always present as a section; empty in this row (spec Clarifications) —
  // never a fabricated item.
  const suggestions: NeedsYouItem[] = [];
  const worthKnowing = s.needs ? await s.needs.worthKnowing() : [];
  const still = new Set(waiting.flatMap((i) => (i.about?.kind === "halted" ? [i.blocks] : []))); // the step that failed is why it stands still: said once
  return orderNeeds([...waiting, ...suggestions, ...worthKnowing.filter((i) => !(i.about?.kind === "stopped" && still.has(i.blocks))), ...(await conceptDifferences(s)), ...(await corrections(s))], order);
}
/** r60 (FR-034): one line, whatever the number. Nothing waits for it, and it goes only when a person has decided. */
async function conceptDifferences(s: Services): Promise<NeedsYouItem[]> {
  const open = await openDifferences((name, key) => s.store.snapshot(name, key));
  if (open.length === 0) return [];
  return [{ section: "worth-knowing", headline: `${open.length === 1 ? "1 place" : `${open.length} places`} where merged code and the concept differ (inferred): kiln concept differences`, blocks: null, stakes: 1, blockingOthers: false, waitingSince: open[0].at, about: { kind: "differences" } }];
}
/** r35 (FR-054): a finding that somebody marked as speaking against a planned feature. Nothing waits for it. */
async function corrections(s: Services): Promise<NeedsYouItem[]> {
  const all = (await s.store.docs<Correction>("kiln.roadmap-correction")).map((d) => d.value);
  if (all.length === 0) return [];
  const rows = (await s.store.docs<RoadmapRowDocData>("kiln.roadmap-row")).map((d) => d.value).filter((r) => !r.dropped);
  return standing(all, rows).map((c) => ({ section: "worth-knowing", headline: `Speaks against the planned feature "${rows.find((r) => r.id === c.row)!.short}": ${c.why} Marked by ${c.by.replace(/^human@/, "")}. The roadmap has not changed`, blocks: null, stakes: 1, blockingOthers: false, waitingSince: c.at, about: { kind: "correction" } }));
}
