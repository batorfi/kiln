// `cli/src/team-port.ts` (r38, data-model.md §9, research.md R5): the REAL `TeamApi` (`durable/src/types.ts`'s
// own port), built from `packages/team/src/repository.ts` — `cli` is allowed to import both `durable` and
// `team` (checks/boundaries.json), unlike `durable` itself. Unlike `roadmap-port.ts`'s `realRoadmapPort`
// (a fixed singleton, every method taking `storeDir` itself), this port's own `repoPath` is workshop-wide,
// not per-factory, so it is baked in once at construction — mirroring `feed-port.ts`'s own `makeRealFeedPort
// (hostDir)` shape, not `roadmap-port.ts`'s.
import { existsSync } from "node:fs";
import type { TeamApi } from "#durable/types.ts";
import { readRoadmapHead } from "#team/repository.ts";

export function makeRealTeamPort(repoPath: string): TeamApi {
  return {
    async roadmapItems() {
      if (!existsSync(repoPath)) return null;
      return readRoadmapHead(repoPath).items;
    },
  };
}
