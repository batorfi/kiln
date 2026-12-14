// The shared ordering function (data-model.md §6, DIR-6): a pure re-sort over the assembled list — NEVER a
// filter (FR-022 equivalent: ordering never hides an item). `teammates-first` is still an accepted value
// that produces the SAME order as `oldest-first` — no notion of "teammate" exists yet (spec Assumptions);
// the mechanism still accepts it, inert but present. `by-factory` (r25, HOST-1/DIR-6's cross-factory half)
// is now real: items group by `factoryId` (absent = its own single group, sorted first), each group
// internally ordered the SAME way `"default"` already orders everything.
import type { NeedsOrder, NeedsYouItem } from "../types.ts";

function byDefault(a: NeedsYouItem, b: NeedsYouItem): number {
  return b.stakes - a.stakes || Number(b.blockingOthers) - Number(a.blockingOthers) || a.waitingSince - b.waitingSince;
}

export function orderNeeds(items: readonly NeedsYouItem[], order: NeedsOrder = "default"): NeedsYouItem[] {
  const sorted = [...items];
  if (order === "default") {
    sorted.sort(byDefault);
  } else if (order === "by-factory") {
    sorted.sort((a, b) => (a.factoryId ?? "").localeCompare(b.factoryId ?? "") || byDefault(a, b));
  } else {
    sorted.sort((a, b) => a.waitingSince - b.waitingSince);
  }
  return sorted;
}
