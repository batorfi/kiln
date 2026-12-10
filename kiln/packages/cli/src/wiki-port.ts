// `cli/src/wiki-port.ts` (r23): the REAL `WikiApi` (`durable/src/factory.ts`'s own port type), built from
// `packages/knowledge`'s functions — `cli` is allowed to import both `durable` and `knowledge`
// (checks/boundaries.json T002), unlike `durable` itself, which cannot reach `knowledge` directly. Injected
// into `openFactory({ wiki: realWikiPort })` wherever `kiln owner` actually starts, exactly like
// `roadmap-port.ts`'s own `realRoadmapPort`.
import type { WikiApi } from "#durable/factory.ts";
import { listFindings, resolveFinding, runIngest, runLint, runQuery, runRevert } from "#knowledge/operations.ts";

export const realWikiPort: WikiApi = {
  ingest: (f, vaultPath, storeDir, model, sourceSlug, sourceContent, focus, by) => runIngest(f, vaultPath, storeDir, model, sourceSlug, sourceContent, focus, by) as unknown as Promise<import("#durable/types.ts").JSON>,
  query: (f, vaultPath, model, question, featureId, fileAs, by) => runQuery(f, vaultPath, model, question, featureId, fileAs, by) as unknown as Promise<import("#durable/types.ts").JSON>,
  lint: (f, vaultPath, model, by) => runLint(f, vaultPath, model, by) as unknown as Promise<import("#durable/types.ts").JSON>,
  findings: (storeDir) => listFindings(storeDir) as unknown as Promise<import("#durable/types.ts").JSON>,
  resolveFinding: (f, findingId, resolvedBy) => resolveFinding(f, findingId, resolvedBy) as unknown as Promise<import("#durable/types.ts").JSON>,
  revert: (f, vaultPath, ingestUnit, by) => runRevert(f, vaultPath, ingestUnit, by) as unknown as Promise<import("#durable/types.ts").JSON>,
};
