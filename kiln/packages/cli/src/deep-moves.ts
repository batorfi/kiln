// r67 T017 (R2, FR-013): the running factory's side of deep research: which step is next, told to the record, and tried again when a model did not answer.
import { drive } from "#bench/deep/driver.ts";
import type { DeepDeps } from "#bench/deep/session.ts";
import { STEPS } from "#bench/deep/steps/index.ts";
import * as review from "#bench/deep/review.ts";
import type { Deep } from "#bench/deep/records.ts";
import type { Desk } from "#bench/desk.ts";
import { researchEvent } from "#bench/events.ts";

export const DEEP_STEPS = STEPS;
/** A model that does not answer is asked again by itself: this often, and with this much time between. */
const TRIES = 12, BETWEEN = 5 * 60_000;
export const SILENT = ["the model does not answer", "the model took too long to answer"];
interface Tried { n: number; at: number }
/** Whether KILN goes on by itself. */
export const triesAgain = (d: Desk, r: Deep): boolean => r.state === "stopped" && r.why === "model" && SILENT.includes(r.says ?? "") && (d.store.deep.note<Tried>(r.id, "told", "tried")?.n ?? 0) < TRIES;
/** Each stop is told once. One that a person asked for is told by whoever took their word. */
export function tellStops(d: Desk, factoryId: string): void {
  const { deep } = d.store;
  for (const r of deep.all(factoryId)) {
    const told = deep.note(r.id, "told", "stopped") !== undefined;
    if (r.state !== "stopped") { if (told) deep.forgetNote(r.id, "told", "stopped"); continue; }
    if (told) continue;
    if (r.why !== "person") researchEvent(d.workshopLog, r, "system", { type: "research.stopped", data: { why: r.why ?? "internal" } });
    deep.put(r.id, "told", "stopped", true);
  }
}
export async function moveResearches(d: DeepDeps, desk: Desk, factoryId: string, start: Parameters<typeof drive>[2], tryAgain: boolean): Promise<{ step?: string }> {
  const { deep } = desk.store;
  tellStops(desk, factoryId);
  if (tryAgain) for (const r of deep.all(factoryId)) {
    if (!triesAgain(desk, r)) continue;
    const before = deep.note<Tried>(r.id, "told", "tried");
    if (before && d.now() - before.at < BETWEEN) continue;
    deep.together(() => { deep.put(r.id, "told", "tried", { n: (before?.n ?? 0) + 1, at: d.now() }); review.goOn(deep, r.id); });
  }
  const at = await drive(d, factoryId, start);
  tellStops(desk, factoryId);
  return at ? { step: at.step } : {};
}
