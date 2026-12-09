// `durable/src/roadmap/read.ts` (r22 US5, contracts/gate0-binding.md, research.md R2): a READ-ONLY view of
// `kiln.roadmap-version`, for `walk/full-brief.ts`'s own gate0 branch — which cannot import `director`
// (boundaries.json; `checkDraft` is what WRITING a version needs, not reading one already committed). This
// deliberately duplicates `director/src/roadmap/versions.ts`'s own `latestPassingVersion` (same small logic,
// a different read path: `s.store.docs(...)` directly, since a hot-path brief read already holds a live
// `Services` connection — never a second, offline `openReader` for the SAME store a caller already has open).
import type { Services } from "../services.ts";
import type { RoadmapVersionDocData } from "../types.ts";

/** FR-044: the latest version whose own `checked.result === "pass"` — a failed version is kept and
 * addressable but never the one a gate0 brief names as current. `null` when none exists or none has ever
 * passed (honest "not yet available", never fabricated). */
export async function latestPassingRoadmapVersion(s: Services): Promise<RoadmapVersionDocData | null> {
  const docs = await s.store.docs<RoadmapVersionDocData>("kiln.roadmap-version");
  const passing = docs.map((d) => d.value).filter((v) => v.checked?.result === "pass").sort((a, b) => (b.at ?? 0) - (a.at ?? 0));
  return passing[0] ?? null;
}
