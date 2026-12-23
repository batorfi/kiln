// r34 T034 (FR-041): the workshop's daily caps for one person's bench. None applies until one is set. Checked before each request to a model: a reply in progress is never cut short.
import type { ResearchPolicy } from "#record/config/research-policy.ts";
import type { BenchStore } from "./store.ts";

export function capReached(store: BenchStore, caps: ResearchPolicy["caps"]): "cap-time" | "cap-spend" | null {
  const { ms, usd } = store.spentToday();
  if (caps.minutesPerPersonPerDay !== undefined && ms >= caps.minutesPerPersonPerDay * 60_000) return "cap-time";
  return caps.usdPerPersonPerDay !== undefined && usd >= caps.usdPerPersonPerDay ? "cap-spend" : null;
}
