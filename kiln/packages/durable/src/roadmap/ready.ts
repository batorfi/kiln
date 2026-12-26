// r63 T009 (FR-001): which row of the roadmap can begin now. The order is that of the version that a person reads at the gate.
import type { Services } from "../services.ts";
import type { RoadmapRowDocData } from "../types.ts";
import type { WalkDoc } from "../walk/doc.ts";
import { FEATURE_PATTERN } from "../walk/input.ts";
import { latestPassingRoadmapVersion } from "./read.ts";

export interface RowState { id: string; row: RoadmapRowDocData; /** Rows that have to be merged first. */ waitsFor: string[]; /** It has begun already, or cannot be the name of a feature. */ out?: "begun" | "name" }
export async function rowStates(s: Pick<Services, "store">): Promise<RowState[]> {
  const version = await latestPassingRoadmapVersion(s as Services); if (!version) return [];
  const rows = new Map((await s.store.docs<RoadmapRowDocData>("kiln.roadmap-row")).map((d) => [d.value.id ?? "", d.value])), walks = new Map((await s.store.docs<WalkDoc>("kiln.walk")).map((d) => [d.value.feature ?? "", d.value]));
  const ids = version.ordering?.length ? version.ordering : version.rowIds ?? [], known = new Set(version.rowIds ?? ids);
  return ids.filter((id) => rows.has(id)).map((id) => {
    const row = rows.get(id)!, begun = walks.get(id)?.status !== undefined;
    return { id, row, waitsFor: (row.deps ?? []).filter((d) => known.has(d) && walks.get(d)?.status !== "done"), ...(begun ? { out: "begun" as const } : FEATURE_PATTERN.test(id) ? {} : { out: "name" as const }) };
  });
}
export const isReady = (r: RowState): boolean => r.out === undefined && r.waitsFor.length === 0;
/** Why this row cannot begin, in words. Null: it can. */
export function whyNotReady(all: readonly RowState[], id: string): string | null {
  const r = all.find((x) => x.id === id);
  if (!r) return "this feature is not on the roadmap that was checked last";
  if (r.out === "begun") return "this feature has begun already";
  if (r.out === "name") return "the short name of this feature has letters that KILN cannot use for a branch";
  return r.waitsFor.length > 0 ? `this feature needs ${r.waitsFor.join(", ")} first` : null;
}
