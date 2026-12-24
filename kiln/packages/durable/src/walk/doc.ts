// The `kiln.walk/<feature>` document (data-model §3.3): the cross-task facts that the opening commit and a completer's command must READ — which gate is open, which feature moves exist, whether one is pending.
// Everything else about a walk is in the row's checkpoint. The helpers work inside a transaction; the seed is the document of a walk that has not started.
import type { Tx } from "../store.ts";
import type { FlowDefinition } from "#contracts/flow/types.ts";
import type { FeatureMoveRecord, GateId, JudgeFinding, Key } from "../types.ts";

export type WalkStatus = "admitting" | "active" | "left-lane" | "not-admitted" | "done" | /** a step failed: the walk is over and no gate opens */ "failed";
export interface WalkDoc {
  feature?: string;
  status?: WalkStatus;
  /** The command key that admitted the feature (set in the commit that creates its row): a second admission under another key is refused. */
  admittedBy?: Key;
  /** Set in the SAME commit that opens a walk gate; cleared when the gate ends. */
  openGateId?: GateId | null;
  /** Every feature-level move ever made, by key: exactly once. */
  moves?: Record<Key, FeatureMoveRecord>;
  /** Recorded, not yet consumed by the row. */
  pending?: FeatureMoveRecord | null;
  /** r21 (GATE-4, data-model.md's own `evidence.verdicts` note): the SAME `WalkState.lastVerdict`
   * (walk/state.ts), durably mirrored here the moment a judged gate opens — the only way a stateless brief
   * read (full-brief.ts, which never sees a task's own checkpoint) can show it. Carries the SAME documented
   * staleness limit as the field it mirrors: correct for the MVP path (a judged gate's own judge always runs
   * immediately before its own open()), and only ever written when the gate about to open is itself judged
   * — never for a gate with no judge at all, so a stale value can never leak onto an unrelated brief. */
  lastVerdict?: { verdict: "approve" | "objection"; note?: string; /** r60 */ findings?: JudgeFinding[] | null } | null;
  /** r26 (FLOW-6): the SAME `WalkState.pinned.flow` (walk/state.ts), mirrored here the moment `pin()` sets
   * it — the only way a reader OUTSIDE the row task (a brief, a judge lookup, a "waiting on you" item,
   * `gate/flow.ts`'s `pinnedFlowOfGate`) sees the feature's own frozen flow, immune to a later edit of the
   * underlying file, instead of re-resolving the live tree by name. Absent before admission pins it (gate0
   * itself has nothing pinned yet) or for a feature admitted before this field existed. */
  pinnedFlow?: FlowDefinition;
  /** r45 (FR-010): the commit in the workspace where the feature began, so that a judge is given what this feature changed. */
  beganAt?: string;
}
export const WALK_SEED = (feature: string): WalkDoc => ({ feature, status: "admitting", openGateId: null, moves: {}, pending: null });
export const ENDED: readonly WalkStatus[] = ["left-lane", "not-admitted", "done"];
/** Nothing more comes from this walk. A failed one is not in `ENDED`, so it is never archived by itself: a person still has to look at it. */
export const OVER: readonly WalkStatus[] = [...ENDED, "failed"];

/** The walk document inside a commit, created from its seed if the feature has none. */
export const walkDoc = (tx: Tx, feature: string): Promise<WalkDoc> => tx.doc<WalkDoc>("kiln.walk", feature, WALK_SEED(feature));
export const walkExists = (d: WalkDoc | undefined): d is WalkDoc & { feature: string; status: WalkStatus } => !!d && d.feature !== undefined && d.status !== undefined;
