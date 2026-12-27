// `cli/src/roadmap-port.ts` (r22 US2-US6): the REAL `RoadmapApi` (`durable/src/factory.ts`'s own port type),
// built from `director`'s roadmap functions — `cli` is allowed to import both `durable` and `director`
// (checks/boundaries.json), unlike `durable` itself, which cannot reach `director` directly (needs
// `checkDraft`). Injected into `openFactory({ roadmap: makeRealRoadmapPort(repoPath) })` wherever `kiln owner`
// actually starts, exactly like `real-workers.ts`'s own `PolicyApi`/`WorkersApi` are injected.
//
// r29 (research.md R4): the port is now built PER REPOSITORY. Journey coverage reads the charter of the
// factory this port serves (`<repoPath>/.specify/memory/experience-charter.md`), never KILN's own — the file
// the old port read was this meta-repository's, for every factory KILN ever ran. `repoPath` absent means no
// charter at all (no journeys to cover), the honest default.
import type { RoadmapApi } from "#durable/factory.ts";
import type { ApprovedSet } from "#director/roadmap/first-draft.ts";
import { runCandidateCommand } from "#director/roadmap/candidates.ts";
import { decideRowProposal, featuresNow } from "#director/roadmap/reshape.ts";
import { setForRoadmap } from "./framing-common.ts";
import type { KnowledgeCtx } from "./knowledge-service.ts";
import { candidatesForPlanner } from "./roadmap-evidence.ts";
import { editRoadmapRow, rowAct } from "#director/roadmap/rows.ts";
import { allRoadmapRows, allRoadmapVersions, charterTextAt, diffVersions, produceVersion } from "#director/roadmap/versions.ts";
import { ask, requestAlternative, runRoadmapShapeUnit } from "#director/roadmap/session.ts";

export function makeRealRoadmapPort(repoPath?: string, concepts?: { vault: string; configDir: string }, knowledge?: (storeDir: string) => KnowledgeCtx): RoadmapApi {
  // r59 T054 (FR-070): the approved concept set, for the planner to read
  const approved = async (storeDir: string, model: string): Promise<ApprovedSet | undefined> => (concepts ? setForRoadmap(storeDir, concepts.vault, model, concepts.configDir) : undefined);
  // r35 (FR-052): the open candidates. What cannot be read is not guessed: the planner is then told of none, and can name none
  const candidates = async (storeDir: string, model: string) => (knowledge ? candidatesForPlanner(knowledge(storeDir), storeDir, model).catch(() => undefined) : undefined);
  const charterText = () => charterTextAt(repoPath);
  return {
    editRow: (commands, storeDir, rowId, patch, by) => editRoadmapRow(commands, storeDir, rowId, patch, by, charterText()),
    rowAct: async (commands, storeDir, command, by) => rowAct(commands, storeDir, command, await featuresNow(storeDir), by, charterText()),
    decideRowProposal: (commands, storeDir, id, decision, by) => decideRowProposal(commands, storeDir, id, decision, by, charterText()),
    candidate: (commands, _storeDir, configDir, command, by) => runCandidateCommand(commands, configDir, command, by),
    rows: (storeDir) => allRoadmapRows(storeDir),
    versions: (storeDir) => allRoadmapVersions(storeDir),
    diff: (a, b) => diffVersions(a, b) as unknown as import("#durable/types.ts").JSON,
    produceVersionAfterProposal: (commands, storeDir, proposalId) => produceVersion(commands, storeDir, { kind: "proposal-decision", proposalId }, "director", charterText()),
    shape: async (f, storeDir, configDir, key, model, workspace, tier, sessionId) => runRoadmapShapeUnit(f, storeDir, configDir, key, model, workspace, tier, sessionId, await approved(storeDir, model), await candidates(storeDir, model)) as unknown as Promise<import("#durable/types.ts").JSON>,
    ask: (f, storeDir, sessionId, question, args, askedBy, model, workspace, configDir) => ask(f, storeDir, sessionId, question, args, askedBy, model, workspace, configDir) as unknown as Promise<import("#durable/types.ts").JSON>,
    alternative: async (f, storeDir, sessionId, request, requestedBy, model, workspace, tier, configDir) => requestAlternative(f, storeDir, sessionId, request, requestedBy, model, workspace, tier, charterText(), await approved(storeDir, model), await candidates(storeDir, model), configDir) as unknown as Promise<import("#durable/types.ts").JSON>,
  };
}

/** The port with no repository behind it — journey coverage finds no charter. Kept for callers (and tests) with no repository of their own. */
export const realRoadmapPort: RoadmapApi = makeRealRoadmapPort();
