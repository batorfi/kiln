// The moves a gate's vocabulary does and does not offer, and why (BRIEF-1's "the moves not available, and why"; spec FR-001, research.md R4). ONE pure function, called by BOTH the ten-part
// brief (walk/full-brief.ts, to display) and move.ts's decide() (to enforce, replacing its own ad hoc vocabulary-only check) — so the brief's "unavailable moves" and a real submission's refusal
// can never drift apart (User Story 1 Acceptance Scenario 3). The "unavailable" reason text is kept byte-identical to move.ts's own existing refusal wording (data-model.md §5).
import { MOVE_KINDS, type MoveKind } from "#contracts/moves.ts";
import type { GateDocData } from "./documents.ts";

export interface MoveOptions {
  available: { kind: MoveKind; note: "optional" | "required" }[];
  unavailable: { kind: MoveKind; reason: string }[];
}

export function moveOptions(g: GateDocData): MoveOptions {
  const vocabulary = (g.vocabulary ?? []) as MoveKind[];
  // code review finding: this used to derive "note required" from the flow's own raw `rules[kind].note`,
  // which can diverge from what move.ts's judgeExtras() actually enforces — `g.noteRequired` (populated by
  // open.ts ONLY for a gate that carries walk semantics; `[]` otherwise, r14's own FR-070 behaviour) is the
  // ONE field a real submission is judged against, so the brief now reads the exact same field, never a
  // second, independently-derived copy of "which moves need a note" that could say something move.ts does not enforce.
  const noteRequired = g.noteRequired ?? [];
  const available = vocabulary.map((kind) => ({ kind, note: noteRequired.includes(kind) ? ("required" as const) : ("optional" as const) }));
  // every kind outside this gate's own stored vocabulary is unavailable for the exact reason move.ts's decide() already refuses it with — never re-derived separately.
  const unavailable = (MOVE_KINDS as readonly MoveKind[])
    .filter((kind) => !vocabulary.includes(kind))
    .map((kind) => ({ kind, reason: `"${kind}" is not a move of this gate (allowed: ${vocabulary.join(", ")})` }));
  return { available, unavailable };
}
