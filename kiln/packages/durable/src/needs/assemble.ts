// Needs you (DIR-6, data-model.md §6): the three sections assembled fresh on every call, never stored. The
// WHOLE list is sorted once (`orderNeeds`) and callers filter by `.section` on the result — a filter on an
// already-sorted array preserves each section's own relative order, so there is only ever one ordering rule,
// never a per-section one that could drift from it.
import type { Services } from "../services.ts";
import type { NeedsOrder, NeedsYouItem } from "../types.ts";
import { orderNeeds } from "./order.ts";
import { waitingOnYou } from "./waiting.ts";

export async function assembleNeeds(s: Services, order: NeedsOrder = "default"): Promise<NeedsYouItem[]> {
  const waiting = await waitingOnYou(s);
  // "suggestions" (data-model.md §6): always present as a section; empty in this row (spec Clarifications) —
  // never a fabricated item.
  const suggestions: NeedsYouItem[] = [];
  const worthKnowing = s.needs ? await s.needs.worthKnowing() : [];
  return orderNeeds([...waiting, ...suggestions, ...worthKnowing], order);
}
