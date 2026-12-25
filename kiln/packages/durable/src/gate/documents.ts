// The gate's documents (data-model §2): `kiln.gate` and `kiln.brief` are written once in the opening commit and never changed; `kiln.move` is written once in the move commit.
// Reads outside a commit go through `store.snapshot`, which never creates a document.
import type { GateDocument, MoveRecord, TaskId, UnitResult } from "../types.ts";

/** What `kiln.gate` holds: a GateDocument plus the move vocabulary AS OF OPENING and the gate task's id. `{}` is the seed of a gate that does not exist. */
export type GateDocData = Partial<GateDocument> & { vocabulary?: string[]; gateTask?: TaskId };
export interface BriefDocData {
  briefRef?: string;
  content?: unknown;
}
export interface MoveDocData {
  record: MoveRecord | null;
  /** r35 (research.md R11), at a Roadmap gate: the evidence and the readiness of the features as they were when a person decided. */
  known?: JSON;
  /** r14: the gate ENDED WITHOUT being settled — a feature-level move withdrew it. At most one of `record` and `withdrawn` is ever set. */
  withdrawn?: { key: string; by: string; at: number; target: string; note: string };
}
export const gateExists = (g: GateDocData | undefined): g is GateDocData & Required<Pick<GateDocData, "gateId" | "briefRef" | "vocabulary">> => !!g && g.gateId !== undefined && g.briefRef !== undefined && Array.isArray(g.vocabulary);

// ── evidence grants (r20 US6, data-model.md §4, `kiln.evidence`, one per gate, written once per grant — never changed or removed, FR-017) ──
export interface EvidenceGrant {
  requestId: string;
  requestedBy: string;
  requestedAt: number;
  cost: { model: string; estimatedUnits: number };
  /** Present once the unit reaches ANY terminal state — completed, failed or aborted (code review finding: a
   * failed/aborted unit used to leave this absent forever, indistinguishable from "still running"). Absent is
   * honest — "still running," never treated as a missing grant. `outcome` is the unit's own result, present
   * only when `status` is "completed" (a failed/aborted unit has none to show). */
  result?: { unit: TaskId; status: "completed" | "aborted" | "failed"; outcome?: UnitResult };
}
export interface EvidenceDocData {
  grants: EvidenceGrant[];
}
