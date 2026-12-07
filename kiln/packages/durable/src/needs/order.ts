// The shared ordering function (data-model.md §6, DIR-6): a pure re-sort over the assembled list — NEVER a
// filter (FR-022 equivalent: ordering never hides an item). `teammates-first`/`by-factory` are accepted
// values that currently produce the SAME order as `oldest-first` — single-person, single-factory is all
// that exists today (spec Assumptions); the mechanism itself still accepts them, inert but present.
import type { NeedsOrder, NeedsYouItem } from "../types.ts";

export function orderNeeds(items: readonly NeedsYouItem[], order: NeedsOrder = "default"): NeedsYouItem[] {
  const sorted = [...items];
  if (order === "default") {
    sorted.sort((a, b) => b.stakes - a.stakes || Number(b.blockingOthers) - Number(a.blockingOthers) || a.waitingSince - b.waitingSince);
  } else {
    sorted.sort((a, b) => a.waitingSince - b.waitingSince);
  }
  return sorted;
}
