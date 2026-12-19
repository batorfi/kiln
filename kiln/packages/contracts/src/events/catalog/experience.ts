// The experience events the row names (FR-011): the charter and the design system, approved and amended.
// r28 (First run) wires these for real at setup (FR-080/081, research.md R6) — `server/setup/artifacts.ts`
// will be their first real commit site. Still `emitted: false` here: `kiln check record`'s own
// catalog-dead-type scanner refuses an `emitted: true` type with no commit site in the tree, so each flips to
// `true` only in the same commit that adds its real call (never ahead of it).
import { entry, hexDigest, nonEmpty, obj, type CatalogEntry } from "./builder.ts";

const artifact = obj({ version: nonEmpty, digest: hexDigest, by: nonEmpty });
export const experienceEntries: CatalogEntry[] = ["charter.approved", "charter.amended", "design-system.approved", "design-system.amended"].map((t) => entry(t, artifact, false));
