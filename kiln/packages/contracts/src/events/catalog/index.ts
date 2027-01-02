// The catalog (research R4, R5): every event type the factory may commit, with its versioned schema. Pure data.
import type { CatalogEntry } from "./builder.ts";
import { benchEntries } from "./bench.ts";
import { clientEntries } from "./client.ts";
import { kilnEntries } from "./kiln.ts";
import { conceptEntries } from "./concept.ts";
import { codebaseEntries } from "./codebase.ts";
import { commandEntries } from "./command.ts";
import { configEntries } from "./config.ts";
import { delegationEntries } from "./delegation.ts";
import { directorEntries } from "./director.ts";
import { experienceEntries } from "./experience.ts";
import { feedEntries } from "./feed.ts";
import { exploreEntries } from "./explore.ts";
import { featureEntries } from "./feature.ts";
import { gateEntries } from "./gate.ts";
import { greenfieldEntries } from "./greenfield.ts";
import { healthEntries } from "./health.ts";
import { hostEntries } from "./host.ts";
import { knowledgeEntries } from "./knowledge.ts";
import { laneEntries } from "./lane.ts";
import { processFitEntries } from "./process-fit.ts";
import { recordEntries } from "./record.ts";
import { roadmapEntries } from "./roadmap.ts";
import { rosterEntries } from "./roster.ts";
import { setupEntries } from "./setup.ts";
import { systemEntries } from "./system.ts";
import { teamEntries } from "./team.ts";
import { toolApprovalEntries } from "./tool-approval.ts";
import { unitEntries } from "./unit.ts";
import { walkEntries } from "./walk.ts";
import { workshopEntries } from "./workshop.ts";

export type { CatalogEntry, JsonSchema } from "./builder.ts";

const all: CatalogEntry[] = [...benchEntries, ...clientEntries, ...conceptEntries, ...roadmapEntries, ...gateEntries, ...walkEntries, ...unitEntries, ...laneEntries, ...delegationEntries, ...toolApprovalEntries, ...commandEntries, ...featureEntries, ...experienceEntries, ...systemEntries, ...recordEntries, ...configEntries, ...directorEntries, ...knowledgeEntries, ...workshopEntries, ...hostEntries, ...healthEntries, ...feedEntries, ...teamEntries, ...setupEntries, ...codebaseEntries, ...processFitEntries, ...exploreEntries, ...greenfieldEntries, ...rosterEntries, ...kilnEntries];

export const catalog: ReadonlyMap<string, CatalogEntry> = new Map(all.map((e) => [e.type, e]));
export const catalogEntry = (type: string): CatalogEntry | undefined => catalog.get(type);
export { schemaFiles, canonicalPretty } from "./files.ts";
