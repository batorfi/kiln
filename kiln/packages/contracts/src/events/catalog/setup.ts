// Setup events (r28, contracts/first-run.md, research.md R6): no `setup.*`/`speckit.*`/`constitution.*`
// catalog entry existed anywhere before this row.
//
// Found during implementation: first-run.md §13 quotes `setup.step_completed` verbatim with an underscore,
// but `catalog.test.ts`'s own already-enforced naming rule refuses one — the same divergence `team.ts` found
// for `team.roadmap_vote` and friends. The real, committed name below uses a hyphen; first-run.md's own prose
// is the one that is stale here.
//
// `setup.step-completed`'s own choices are never embedded in the permanently-replayed event itself — only a
// digest of what `kiln.config/setup.yaml` already holds for that step (the same `contentPair` discipline
// every other event already uses for text, R5/FR-006) — so a step's own real choices live in exactly one
// place, not two.
import { contentPair, entry, nonEmpty, obj, oneOfStr, type CatalogEntry } from "./builder.ts";

const SETUP_STEP_NAMES = ["machine", "models", "workshop_storage", "first_factory", "knowledge", "first_roadmap", "team"];

// Each is `emitted: false` until its own real commit site lands later in this row's own implementation —
// `kiln check record`'s own catalog-dead-type scanner refuses an `emitted: true` type with no commit site in
// the tree, so flipping ahead of the implementation would fail that check, not pass it early.
export const setupEntries: CatalogEntry[] = [
  entry("setup.step-completed", obj({ step: oneOfStr(...SETUP_STEP_NAMES), ...contentPair("choices") }), false),
  entry("speckit.adopted", obj({ specifyVersion: nonEmpty, integration: nonEmpty }), false),
  entry("speckit.initialized", obj({ specifyVersion: nonEmpty, integration: nonEmpty }), false),
  entry("constitution.approved", obj({ by: nonEmpty, origin: oneOfStr("adopted", "drafted"), version: nonEmpty }), false),
];
