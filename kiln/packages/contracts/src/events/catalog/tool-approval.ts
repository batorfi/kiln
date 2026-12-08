// Tool approval events (r21, HITL-2, data-model.md §4, contracts/risky-action-approval.md): a risky tool call
// paused for a person's decision. Never a gate move, never able to settle a gate (FR-017) — its own, distinct
// record entry, exactly as constitution VII requires for a mechanism that is not a move but is still a decision.
import { entry, int, nonEmpty, obj, oneOfStr, type CatalogEntry } from "./builder.ts";

export const toolApprovalEntries: CatalogEntry[] = [
  entry("tool-approval.requested", obj({ unit: int, tool: nonEmpty, callId: nonEmpty })),
  entry("tool-approval.decided", obj({ unit: int, tool: nonEmpty, callId: nonEmpty, decision: oneOfStr("allow", "refuse"), decidedBy: nonEmpty })),
];
