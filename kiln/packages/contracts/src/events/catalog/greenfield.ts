// New-codebase events (r29, contracts/framing-decisions-skeleton.md, research.md R10): `brief.approved`,
// `decision.recorded`, `decision.superseded` and `skeleton.verified-from-clean-clone` had no catalog entry
// before this row. A constitution/charter/design-system amendment reuses the EXISTING `constitution.approved`/
// `charter.approved`/`design-system.approved` events at an incremented `version`, so no `constitution.amended`
// type exists here. Every entry starts `false` (not emitted) and is flipped by the task that adds its own commit
// site — `kiln check record`'s dead-type scanner refuses `emitted: true` with no commit site.
import { bool, entry, nonEmpty, obj, oneOfStr, type CatalogEntry } from "./builder.ts";

export const greenfieldEntries: CatalogEntry[] = [
  // US1 (FR-002/FR-030): a person approves the product brief. Commit site: `cli/src/brief-commands.ts`.
  entry("brief.approved", obj({ by: nonEmpty, origin: oneOfStr("written", "drafted"), digest: nonEmpty, hasInterface: bool })),
  // US2 (FR-011/FR-030): a technology decision is recorded. Commit site: `cli/src/decision-commands.ts`.
  entry("decision.recorded", obj({ decisionId: nonEmpty, choiceId: nonEmpty, by: nonEmpty, bindsConstitution: bool })),
  // US2 (FR-013/FR-030): a later decision displaces an earlier one on the same choice, same transaction.
  entry("decision.superseded", obj({ decisionId: nonEmpty, supersededBy: nonEmpty })),
  // US3 (FR-025/FR-030): a clean-clone run, pass or fail. Commit site: `durable/src/tasks/clean-clone-task.ts`.
  entry("skeleton.verified-from-clean-clone", obj({ feature: nonEmpty, commit: nonEmpty, result: oneOfStr("pass", "fail") })),
];
