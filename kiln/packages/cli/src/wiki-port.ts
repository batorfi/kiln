// `cli/src/wiki-port.ts` (r23): the REAL `WikiApi` (`durable/src/factory.ts`'s own port type), built from
// `packages/knowledge`'s functions — `cli` is allowed to import both `durable` and `knowledge`
// (checks/boundaries.json T002), unlike `durable` itself, which cannot reach `knowledge` directly. Injected
// into `openFactory({ wiki: realWikiPort })` wherever `kiln owner` actually starts, exactly like
// `roadmap-port.ts`'s own `realRoadmapPort`.
import type { WikiApi } from "#durable/factory.ts";
import { listFindings, proposeLearning, resolveFinding, runIngest, runLint, runQuery, runRevert } from "#knowledge/operations.ts";
import { commitWorkshopUpdated } from "#knowledge/store.ts";

export const realWikiPort: WikiApi = {
  ingest: async (f, vaultPath, storeDir, model, sourceSlug, sourceContent, focus, by, vault) => {
    const result = await runIngest(f, vaultPath, storeDir, model, sourceSlug, sourceContent, focus, by);
    // r24 (data-model.md §7): a workshop-vault ingest ALSO commits `wiki.workshop-updated` — the SAME single
    // event every workshop-vault op reports itself by, never a second, parallel "ingest completed" shape.
    if (vault === "workshop" && !("refused" in result)) await commitWorkshopUpdated(f.commands, result.unit, result.pagesWritten, result.commit, by);
    return result as unknown as Promise<import("#durable/types.ts").JSON>;
  },
  query: (f, vaultPath, model, question, featureId, fileAs, by) => runQuery(f, vaultPath, model, question, featureId, fileAs, by) as unknown as Promise<import("#durable/types.ts").JSON>,
  lint: (f, vaultPath, model, by) => runLint(f, vaultPath, model, by) as unknown as Promise<import("#durable/types.ts").JSON>,
  findings: (storeDir) => listFindings(storeDir) as unknown as Promise<import("#durable/types.ts").JSON>,
  resolveFinding: (f, findingId, resolvedBy) => resolveFinding(f, findingId, resolvedBy) as unknown as Promise<import("#durable/types.ts").JSON>,
  revert: async (f, vaultPath, ingestUnit, by, vault) => {
    const result = await runRevert(f, vaultPath, ingestUnit, by);
    if (vault === "workshop" && !("refused" in result)) await commitWorkshopUpdated(f.commands, ingestUnit, [], result.commit, by);
    return result as unknown as Promise<import("#durable/types.ts").JSON>;
  },
  proposeLearning: (f, factoryVaultPath, workshopVaultPath, storeDir, model, learningId, by) =>
    proposeLearning(f, factoryVaultPath, workshopVaultPath, storeDir, model, learningId, by) as unknown as Promise<import("#durable/types.ts").JSON>,
};
