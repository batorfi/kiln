// `durable/src/roadmap/brief.ts` (r22 US1, FR-001-004, contracts/roadmap-brief-and-rows.md): a thin read-only
// wrapper over `record/src/config/roadmap-brief.ts` — `durable` CAN import `record` directly (boundaries.json),
// so this is NOT a port like `PolicyApi`; it just resolves `s.configDir`. Writing happens in `cli` directly
// (the CLI validates and writes the file itself — no owner/channel round trip needed, same as any other
// `kiln.config/` edit).
import { readRoadmapBrief, type RoadmapBrief } from "#record/config/roadmap-brief.ts";
import type { Services } from "../services.ts";

/** Read fresh, every call — no process-lifetime cache (same discipline `PolicyApi`'s own header documents). */
export function currentRoadmapBrief(s: Services): RoadmapBrief {
  return readRoadmapBrief(s.configDir);
}
