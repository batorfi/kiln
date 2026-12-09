// `cli/src/roadmap-port.ts` (r22 US2-US6): the REAL `RoadmapApi` (`durable/src/factory.ts`'s own port type),
// built from `director`'s roadmap functions — `cli` is allowed to import both `durable` and `director`
// (checks/boundaries.json), unlike `durable` itself, which cannot reach `director` directly (needs
// `checkDraft`). Injected into `openFactory({ roadmap: realRoadmapPort })` wherever `kiln owner` actually
// starts, exactly like `real-workers.ts`'s own `PolicyApi`/`WorkersApi` are injected.
import type { RoadmapApi } from "#durable/factory.ts";
import { editRoadmapRow } from "#director/roadmap/rows.ts";
import { allRoadmapRows, allRoadmapVersions, diffVersions, produceVersion } from "#director/roadmap/versions.ts";
import { ask, requestAlternative, runRoadmapShapeUnit } from "#director/roadmap/session.ts";

export const realRoadmapPort: RoadmapApi = {
  editRow: (commands, storeDir, rowId, patch, by) => editRoadmapRow(commands, storeDir, rowId, patch, by),
  rows: (storeDir) => allRoadmapRows(storeDir),
  versions: (storeDir) => allRoadmapVersions(storeDir),
  diff: (a, b) => diffVersions(a, b) as unknown as import("#durable/types.ts").JSON,
  produceVersionAfterProposal: (commands, storeDir, proposalId) => produceVersion(commands, storeDir, { kind: "proposal-decision", proposalId }),
  shape: (f, storeDir, configDir, key, model, workspace, tier, sessionId) => runRoadmapShapeUnit(f, storeDir, configDir, key, model, workspace, tier, sessionId) as unknown as Promise<import("#durable/types.ts").JSON>,
  ask: (f, storeDir, sessionId, question, args, askedBy, model, workspace) => ask(f, storeDir, sessionId, question, args, askedBy, model, workspace) as unknown as Promise<import("#durable/types.ts").JSON>,
  alternative: (f, storeDir, sessionId, request, requestedBy, model, workspace, tier) => requestAlternative(f, storeDir, sessionId, request, requestedBy, model, workspace, tier) as unknown as Promise<import("#durable/types.ts").JSON>,
};
