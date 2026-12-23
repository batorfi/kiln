// r34 T049 (FR-063, SC-009): the real `LabelsApi` — what each knowledge page a brief names says of itself, read from the factory vault's last commit on every call.
import type { LabelsApi } from "#durable/types.ts";
import { committedLabels } from "#knowledge/labels.ts";
import { describePageLabels } from "#record/config/page-labels.ts";

export const makeRealLabelsPort = (vaultPath: string): LabelsApi => ({
  describe: async (pages) => Object.fromEntries(await Promise.all(pages.map(async (p) => [p, describePageLabels(await committedLabels(vaultPath, p))] as const))),
});
