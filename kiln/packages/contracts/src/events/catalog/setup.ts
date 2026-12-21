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
import { contentPair, entry, nonEmpty, obj, oneOfStr, strOrNull, type CatalogEntry } from "./builder.ts";

const SETUP_STEP_NAMES = ["machine", "models", "workshop_storage", "first_factory", "knowledge", "first_roadmap", "team"];

// Each is `emitted: false` until its own real commit site lands later in this row's own implementation —
// `kiln check record`'s own catalog-dead-type scanner refuses an `emitted: true` type with no commit site in
// the tree, so flipping ahead of the implementation would fail that check, not pass it early.
export const setupEntries: CatalogEntry[] = [
  // US2, `server/setup/registry.ts`'s `createKilnHome`/`createFirstFactory`: real commit site landed.
  entry("setup.step-completed", obj({ step: oneOfStr(...SETUP_STEP_NAMES), ...contentPair("choices") })),
  // US2, `server/setup/registry.ts`'s `createFirstFactory`: not named in first-run.md §13's own verbatim
  // list alongside `setup.step_completed`/`model.checked`/etc, but spec.md's own data-model.md §5 and FR-048
  // both require the factory's own existence, profile, and (when remote-capable) provider to be a real,
  // committed fact — `factory.created` is the obvious, minimal name, following the same `obj`/`entry`
  // convention as every other type in this file.
  entry("factory.created", obj({ factoryId: nonEmpty, name: nonEmpty, profile: oneOfStr("local-only", "remote-capable"), providerRef: strOrNull }, ["factoryId", "name", "profile", "providerRef"])),
  // US2, `server/setup/registry.ts`'s `commitSpecKitOutcome`/`commitConstitutionApproved`: real commit sites landed.
  entry("speckit.adopted", obj({ specifyVersion: nonEmpty, integration: nonEmpty })),
  entry("speckit.initialized", obj({ specifyVersion: nonEmpty, integration: nonEmpty })),
  entry("constitution.approved", obj({ by: nonEmpty, origin: oneOfStr("adopted", "drafted"), version: nonEmpty })),
];
