// `cli/src/wiki-port.ts` (r23): the REAL `WikiApi` (`durable/src/factory.ts`'s own port type), built from
// `packages/knowledge`'s functions — `cli` is allowed to import both `durable` and `knowledge`
// (checks/boundaries.json T002), unlike `durable` itself, which cannot reach `knowledge` directly. Injected
// into `openFactory({ wiki: realWikiPort })` wherever `kiln owner` actually starts, exactly like
// `roadmap-port.ts`'s own `realRoadmapPort`.
import { dirname } from "node:path";
import type { WikiApi } from "#durable/factory.ts";
import { flagWords, standingAt } from "./labels-port.ts";
import { readConfig } from "#record/config/read.ts";
import { researchPolicy } from "#record/config/research-policy.ts";
import { routeLabels } from "#knowledge/labels.ts";
import { listFindings, proposeLearning, resolveFinding, runIngest, runLint, runQuery, runRevert, setMaturity } from "#knowledge/operations.ts";
import { actorFor } from "#contracts/events/grammar.ts";
import { ORIGINS, type Origin } from "#record/config/page-labels.ts";
import { notePromoted } from "#bench/events.ts";
import { commitWorkshopUpdated } from "#knowledge/store.ts";

/** r34 (FR-064): how soon a page is due a fresh look, as the workshop's policy has it now. A configuration that cannot be read is another check's finding: the defaults apply. */
export function reviewAges(configDir: string): { exploratory: number; validated: number } | undefined {
  try {
    return researchPolicy(readConfig(configDir)).reviewAfterDays;
  } catch {
    return undefined;
  }
}

/** `repoPath`: the product's code. Left out: the repository that the settings are in. `storeDir`: where open findings are; without it no page is called contradicted. */
export const makeWikiPort = (repoPath?: string, storeDir?: string): WikiApi => ({
  ingest: async (f, vaultPath, storeDir, model, sourceSlug, sourceContent, focus, by, vault, promotion) => {
    // r34 (research.md R10): material a person confirmed at their bench — labelled with where it came from, and always at least one page.
    if (promotion && !(/^p-[0-9a-f]{10}$/.test(promotion.id) && sourceSlug === `bench/${promotion.id}` && promotion.origins.length > 0 && promotion.origins.every((o) => (ORIGINS as readonly string[]).includes(o)))) return { refused: "invalid-move", detail: "this promotion is not well formed" };
    const stamp = promotion && {
      labels: { origins: promotion.origins as Origin[], maturity: "exploratory" as const, promotedFrom: promotion.promotedFrom }, restricted: promotion.restricted, fallbackPage: `pages/takeaways-${promotion.id}.md`,
    };
    const result = await runIngest(f, vaultPath, storeDir, model, sourceSlug, sourceContent, focus, promotion ? actorFor(by) : by, stamp ?? { labels: routeLabels("ingest") }); // the role was checked by name; the record needs an actor
    if (promotion && !("refused" in result)) await notePromoted(f.commands, promotion, vault, result.pagesWritten, by);
    // r24 (data-model.md §7): a workshop-vault ingest ALSO commits `wiki.workshop-updated` — the SAME single
    // event every workshop-vault op reports itself by, never a second, parallel "ingest completed" shape.
    if (vault === "workshop" && !("refused" in result)) await commitWorkshopUpdated(f.commands, result.unit, result.pagesWritten, result.commit, promotion ? actorFor(by) : by);
    return result as unknown as Promise<import("#durable/types.ts").JSON>;
  },
  query: async (f, vaultPath, model, question, featureId, fileAs, by) => {
    const r = await runQuery(f, vaultPath, model, question, featureId, fileAs, by);
    // r60 (FR-024, FR-025): an answer that rests on a concept says which kind of page it is
    const code = repoPath ?? dirname(f.configDir), flags = "citedPages" in r && Array.isArray(r.citedPages) ? await flagWords(vaultPath, r.citedPages, code, { ...(storeDir ? { findings: () => listFindings(storeDir) } : {}), reviewAfterDays: () => reviewAges(f.configDir) }) : {}; // r56: the same words as in a gate brief
    const cited = "citedPages" in r && Array.isArray(r.citedPages) ? await Promise.all(r.citedPages.map(async (p) => [p, [await standingAt(vaultPath, p, code), ...flags[p]].filter(Boolean).join("; ")] as const)) : [], standing = cited.filter(([, s]) => s !== "");
    return { ...r, ...(standing.length > 0 ? { standing: Object.fromEntries(standing) } : {}) } as unknown as import("#durable/types.ts").JSON;
  },
  lint: (f, vaultPath, model, by) => runLint(f, vaultPath, model, by, reviewAges(f.configDir), repoPath) as unknown as Promise<import("#durable/types.ts").JSON>,
  findings: (storeDir) => listFindings(storeDir) as unknown as Promise<import("#durable/types.ts").JSON>,
  resolveFinding: (f, findingId, resolvedBy) => resolveFinding(f, findingId, resolvedBy) as unknown as Promise<import("#durable/types.ts").JSON>,
  revert: async (f, vaultPath, ingestUnit, by, vault) => {
    const result = await runRevert(f, vaultPath, ingestUnit, by);
    if (vault === "workshop" && !("refused" in result)) await commitWorkshopUpdated(f.commands, ingestUnit, [], result.commit, by);
    return result as unknown as Promise<import("#durable/types.ts").JSON>;
  },
  maturity: async (f, vaultPath, page, to, checkedAgainst, by, vault) => {
    const result = await setMaturity(f, vaultPath, page, to, checkedAgainst, by);
    if (vault === "workshop" && !("refused" in result)) await commitWorkshopUpdated(f.commands, `maturity-${result.commit.slice(0, 12)}`, [result.page], result.commit, actorFor(by));
    return result as unknown as import("#durable/types.ts").JSON;
  },
  proposeLearning: (f, factoryVaultPath, workshopVaultPath, storeDir, model, learningId, by) =>
    proposeLearning(f, factoryVaultPath, workshopVaultPath, storeDir, model, learningId, by) as unknown as Promise<import("#durable/types.ts").JSON>,
});
export const realWikiPort: WikiApi = makeWikiPort();
