// `cli/src/wiki-port.ts` (r23): the REAL `WikiApi` (`durable/src/factory.ts`'s own port type), built from
// `packages/knowledge`'s functions — `cli` is allowed to import both `durable` and `knowledge`
// (checks/boundaries.json T002), unlike `durable` itself, which cannot reach `knowledge` directly. Injected
// into `openFactory({ wiki: realWikiPort })` wherever `kiln owner` actually starts, exactly like
// `roadmap-port.ts`'s own `realRoadmapPort`.
import type { WikiApi } from "#durable/factory.ts";
import { readConfig } from "#record/config/read.ts";
import { researchPolicy } from "#record/config/research-policy.ts";
import { routeLabels } from "#knowledge/labels.ts";
import { setLink, takeLinkBack } from "#knowledge/link-fix.ts";
import { listFindings, proposeLearning, resolveFinding, runIngest, runLint, runRevert, setMaturity } from "#knowledge/operations.ts";
import { lookAgain } from "#knowledge/related/after-adding.ts";
import { decideLook } from "#knowledge/related/look.ts";
import { decideRelated } from "#knowledge/related/decide.ts";
import { looksNow, requestsIn } from "./related-service.ts";
import { fileAnswer } from "#knowledge/file-answer.ts";
import { actorFor } from "#contracts/events/grammar.ts";
import { isMarkedRestricted } from "#record/config/restricted.ts";
import { documentFault } from "#knowledge/document.ts";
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

/** `repoPath`: the product's code. Left out: the repository that the settings are in. `hostDir`: where the workshop notes what models were asked, and what that cost. */
export const makeWikiPort = (repoPath?: string, hostDir?: string): WikiApi => ({
  ingest: async (f, vaultPath, storeDir, model, sourceSlug, sourceContent, focus, by, vault, promotion) => {
    // r34 (research.md R10): material a person confirmed at their bench — labelled with where it came from, and always at least one page.
    if (promotion && !(/^p-[0-9a-f]{10}$/.test(promotion.id) && sourceSlug === `bench/${promotion.id}` && promotion.origins.length > 0 && promotion.origins.every((o) => (ORIGINS as readonly string[]).includes(o)))) return { refused: "invalid-move", detail: "this promotion is not well formed" };
    if (promotion?.code && !(Array.isArray(promotion.code) && promotion.code.length <= 20 && promotion.code.every((c) => typeof c === "string" && /^[^"',[\]\p{C}]+@[0-9a-f]{40,64}$/u.test(c)))) return { refused: "invalid-move", detail: "the code that this promotion cites is not well formed" };
    if (promotion?.page !== undefined && !(promotion.asWritten === true && /^pages\/research\/[a-z0-9][a-z0-9-]{0,99}\.md$/.test(promotion.page))) return { refused: "invalid-move", detail: "the page of this promotion is not well formed" }; // r67
    const stamp = promotion && {
      labels: { origins: promotion.origins as Origin[], ...(promotion.page ? { maturity: "validated" as const, checkedAgainst: "its sources, each of which KILN read for it" } : { maturity: "exploratory" as const }), promotedFrom: promotion.promotedFrom }, restricted: promotion.restricted, fallbackPage: promotion.page ?? `pages/${promotion.asWritten ? "spike-report" : "takeaways"}-${promotion.id}.md`, ...(promotion.asWritten === true ? { asWritten: true, ...(promotion.code ? { code: promotion.code } : {}) } : {}),
    };
    // r56 (FR-063): what a person gives by name, from whichever surface. A promotion was looked at when it was confirmed
    const fault = promotion ? null : documentFault(sourceSlug, sourceContent);
    if (fault) return { refused: "invalid-move", detail: fault.detail };
    const result = await runIngest(f, vaultPath, storeDir, model, sourceSlug, sourceContent, focus, promotion ? actorFor(by) : by, stamp ?? { labels: routeLabels("ingest"), document: true, ...(isMarkedRestricted(sourceContent) ? { restricted: true } : {}) }, vault); // the role was checked by name; the record needs an actor
    if (promotion && !("refused" in result)) await notePromoted(f.commands, promotion, vault, result.pagesWritten, by);
    // r24 (data-model.md §7): a workshop-vault ingest ALSO commits `wiki.workshop-updated` — the SAME single
    // event every workshop-vault op reports itself by, never a second, parallel "ingest completed" shape.
    if (vault === "workshop" && !("refused" in result)) await commitWorkshopUpdated(f.commands, result.unit, result.pagesWritten, result.commit, promotion ? actorFor(by) : by);
    return result as unknown as Promise<import("#durable/types.ts").JSON>;
  },
  file: async (f, vaultPath, answer, by, vault) => (await fileAnswer(f, vaultPath, vault, answer, by)) as unknown as import("#durable/types.ts").JSON,
  lint: (f, vaultPath, model, by, vault, storeDir) => runLint(f, vaultPath, model, by, reviewAges(f.configDir), repoPath, vault, storeDir) as unknown as Promise<import("#durable/types.ts").JSON>,
  findings: (storeDir) => listFindings(storeDir) as unknown as Promise<import("#durable/types.ts").JSON>,
  resolveFinding: (f, findingId, resolvedBy) => resolveFinding(f, findingId, resolvedBy) as unknown as Promise<import("#durable/types.ts").JSON>,
  link: async (f, vaultPath, storeDir, findingId, how, by, vault) => {
    const { undo, ...o } = how, r = undo ? await takeLinkBack(f, vaultPath, vault, storeDir, findingId, by) : await setLink(f, vaultPath, vault, storeDir, findingId, o, by);
    if (vault === "workshop" && !("refused" in r) && r.commit) await commitWorkshopUpdated(f.commands, `link-${r.commit.slice(0, 12)}`, [r.page], r.commit, actorFor(by));
    return r as unknown as import("#durable/types.ts").JSON;
  },
  related: async (f, vaults, storeDir, resolve, key, command, by, vault) => {
    const actor = actorFor(by), place = { f, vaults, scope: vault, storeDir }, linking = { f, vaults, storeDir, model: resolve, ...(hostDir ? { requests: requestsIn(hostDir, f.factoryId) } : {}) };
    if (command.do === "offer") return (await looksNow(linking, vault)) as unknown as import("#durable/types.ts").JSON;
    if (command.do === "again") return (await lookAgain(linking, vault, command.unit)) as unknown as import("#durable/types.ts").JSON;
    if (command.do === "look" || command.do === "stop" || command.do === "go-on" || command.do === "leave") return (await decideLook(linking, vault, key, actor, command)) as unknown as import("#durable/types.ts").JSON;
    const r = await decideRelated(place, key, actor, command);
    if (vault === "workshop" && !("refused" in r) && r.commit) await commitWorkshopUpdated(f.commands, `related-${r.decision}`, [], r.commit, actor);
    return r as unknown as import("#durable/types.ts").JSON;
  },
  revert: async (f, vaultPath, ingestUnit, by, vault, digest, links) => {
    const result = await runRevert(f, vaultPath, ingestUnit, by, digest, links && { f, scope: vault, ...links });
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
