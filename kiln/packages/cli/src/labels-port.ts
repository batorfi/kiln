// r34 T049 (FR-063, SC-009): the real `LabelsApi` — what each knowledge page a brief names says of itself, read from the factory vault's last commit on every call.
import type { LabelsApi } from "#durable/types.ts";
import { committedLabels } from "#knowledge/labels.ts";
import { committedVaultFile } from "#knowledge/vault.ts";
import { isConceptPath } from "#record/config/concept-paths.ts";
import { sayStanding } from "#scan/claims-changed.ts";
import { describePageLabels } from "#record/config/page-labels.ts";

export const makeRealLabelsPort = (vaultPath: string, repoPath?: string): LabelsApi => ({
  describe: async (pages) => Object.fromEntries(await Promise.all(pages.map(async (p) => [p, [describePageLabels(await committedLabels(vaultPath, p)), await standingAt(vaultPath, p, repoPath)].filter(Boolean).join(" · ")] as const))),
});
/** r60 (FR-024, FR-025): of a concept's page, whether it says how the product is or should be, and whether its code has gone on since. Empty for any other page. */
export const standingAt = async (vaultPath: string, page: string, repoPath?: string): Promise<string> => { const text = isConceptPath(page) ? await committedVaultFile(vaultPath, page) : null; return text === null ? "" : sayStanding(text, repoPath ?? ""); };
