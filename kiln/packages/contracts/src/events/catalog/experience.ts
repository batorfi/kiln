// The experience events the row names (FR-011): the charter and the design system, approved and amended.
// r28 (First run, US5, FR-080/081, research.md R6) wires `charter.approved`/`design-system.approved` for
// real — `server/setup/registry.ts`'s `commitCharterApproved`/`commitDesignSystemApproved` are their first
// real commit sites. The `.amended` pair stays `emitted: false`: nothing in this row ever amends an already-
// approved artifact (that is a later-feature concern, per first-run.md §12's own "later changes go through a
// feature"), so flipping it now would fail `kiln check record`'s own catalog-dead-type scan immediately.
import { entry, hexDigest, nonEmpty, obj, type CatalogEntry } from "./builder.ts";

const artifact = obj({ version: nonEmpty, digest: hexDigest, by: nonEmpty });
export const experienceEntries: CatalogEntry[] = [entry("charter.approved", artifact), entry("charter.amended", artifact, false), entry("design-system.approved", artifact), entry("design-system.amended", artifact, false)];
