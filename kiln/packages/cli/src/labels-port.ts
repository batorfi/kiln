// r34 T049 (FR-063, SC-009): the real `LabelsApi` — what each knowledge page a brief names says of itself, read from the factory vault's last commit on every call.
import type { LabelsApi, WikiFindingDocData } from "#durable/types.ts";
import { flagsIn, sayFlag, type FlagSources, type Judges } from "#knowledge/flags.ts";
import { committedLabels } from "#knowledge/labels.ts";
import { committedVaultFile } from "#knowledge/vault.ts";
import { isConceptPath } from "#record/config/concept-paths.ts";
import { parsePage } from "#knowledge/concepts/page.ts";
import { sayStanding, standingOf } from "#scan/claims-changed.ts";
import { checkPageDrift } from "#scan/pages.ts";
import { describePageLabels } from "#record/config/page-labels.ts";

/** r56 (R5): what `scan` can tell of a page, for the one judge in `#knowledge/flags.ts`. */
export const judgesFor = (vaultPath: string, code: string): Judges => ({
  scanned: (page, head) => checkPageDrift(vaultPath, page, head, code),
  standing: async (text) => { const p = parsePage(text); return p ? standingOf(p, code) : { changed: [], cannotTell: [] }; },
});
export interface LabelSources { findings?: () => Promise<WikiFindingDocData[]>; reviewAfterDays?: () => FlagSources["reviewAfterDays"] }
/** r56 (FR-013): of each page, its flags in words. What a concept says of its code is in `standingAt` already. */
export async function flagWords(vaultPath: string, pages: readonly string[], repoPath?: string, src: LabelSources = {}): Promise<Record<string, string[]>> {
  const { of } = flagsIn(vaultPath, { code: repoPath ?? null, ...(src.findings ? { findings: await src.findings().then((all) => all.filter((f) => f.scope !== "workshop"), () => null) } : {}), reviewAfterDays: src.reviewAfterDays?.(), ...(repoPath ? { judges: judgesFor(vaultPath, repoPath) } : {}) });
  return Object.fromEntries(await Promise.all(pages.map(async (p) => [p, (await of(p)).filter((f) => !(isConceptPath(p) && f.flag === "drifted")).map(sayFlag)] as const)));
}
export const makeRealLabelsPort = (vaultPath: string, repoPath?: string, src: LabelSources = {}): LabelsApi => ({
  describe: async (pages) => { const flags = await flagWords(vaultPath, pages, repoPath, src); return Object.fromEntries(await Promise.all(pages.map(async (p) => [p, [describePageLabels(await committedLabels(vaultPath, p)), await standingAt(vaultPath, p, repoPath), ...flags[p]].filter(Boolean).join(" · ")] as const))); },
});
/** r60 (FR-024, FR-025): of a concept's page, whether it says how the product is or should be, and whether its code has gone on since. Empty for any other page. */
export const standingAt = async (vaultPath: string, page: string, repoPath?: string): Promise<string> => { const text = isConceptPath(page) ? await committedVaultFile(vaultPath, page) : null; return text === null ? "" : sayStanding(text, repoPath ?? ""); };
