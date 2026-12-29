// A pre-delegation (constitution VI/VII): its own event, never a person's move. Behaviour belongs to r21; the first program's streams carry it (the constant note of its record is not a field).
import { entry, nonEmpty, obj, oneOfStr, str, type CatalogEntry } from "./builder.ts";

export const delegationEntries: CatalogEntry[] = [
  entry("delegation.armed", obj({ of: nonEmpty, by: nonEmpty, at: nonEmpty, reviewer: str }, ["of", "by", "at"]), false),
  // r21 (GATE-4, data-model.md §1, contracts/delegation.md): the SAME shape whether a judge's objection or a
  // person's own disarm ends it — distinguished only by `reason`, never a second, independently-shaped event.
  entry("delegation.ended", obj({ reason: oneOfStr("objection", "disarmed"), by: nonEmpty })),
  // KILN could not approve a gate under a delegation that still stands: the gate waits for a person
  entry("delegation.held-back", obj({ gate: nonEmpty, why: nonEmpty })),
];
