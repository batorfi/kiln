// `contracts/src/director/draft.ts` (r18, data-model.md §2/§4): the `Draft`/`Proposal` shapes, as pure types
// plus the one helper that assigns a draft its id. Lives in `contracts` (zero imports, `builtins: "none"`) —
// not `director` — specifically so `durable/src/record/proposal.ts` (the owner-channel's accept/reject commit
// path, research R8) can share the exact same shape without `durable` importing `director` (`checks/
// boundaries.json`: `durable: imports: [contracts, record]` only; `director` is not and must not become one of
// durable's own imports — that direction would invert the layering `director` itself depends on `durable` for).
//
// `newDraft` uses the Web Crypto API's global `crypto.randomUUID()`, not `node:crypto` — `contracts` has
// `builtins: "none"`: no `node:` import is allowed here at all, but a global (present in every supported Node
// version, no import needed) is not an import.

export type DraftKind = "roadmap-proposal" | "work-plan" | "split";

export interface DraftChoice {
  reason: string;
}

export interface DraftCitation {
  claim: string;
  source: string;
}

/** The part of a draft that would change something attributed to a person (data-model.md §4). Embedded in its
 * owning draft, but addressed independently once the draft exists — `proposalId` is what `proposal.decide`
 * names, never the whole draft. */
export interface DraftProposal {
  proposalId: string;
  targetRef: string;
  originalDigest: string;
  proposedRef: string;
  proposedDigest: string;
  reason: string;
  decision: "pending" | "accepted" | "rejected";
}

/** What a draft names, for `checkDraft` to resolve against committed state. */
export interface DraftReferences {
  roles?: readonly string[];
  rows?: readonly string[];
  dependencies?: readonly { from: string; to: string }[];
}

/** A change a draft folds into its own content as if already applied — FR-010's "unattributed-change" rule
 * catches one of these when it targets a person-attributed row with no matching `DraftProposal`. */
export interface DraftAppliedChange {
  targetRef: string;
}

export interface DraftFault {
  code: string;
  detail: string;
}

export interface DraftCheckResult {
  result: "pass" | "fail";
  faults: DraftFault[];
}

export interface Draft {
  draftId: string;
  kind: DraftKind;
  unit: string;
  role: "planner";
  tier: string;
  choices: DraftChoice[];
  /** Always `[]` this row — no knowledge index exists (spec Clarifications, constitution X). */
  citations: DraftCitation[];
  proposals: DraftProposal[];
  references: DraftReferences;
  appliedChanges: DraftAppliedChange[];
  /** `null` until `checkDraft` runs once; never mutated after (research R5 — the stored value is a cache of a
   * pure function's output, not a second source of truth). */
  checked: DraftCheckResult | null;
}

export interface NewDraftInput {
  kind: DraftKind;
  unit: string;
  tier: string;
  choices: DraftChoice[];
  citations?: DraftCitation[];
  proposals?: DraftProposal[];
  references?: DraftReferences;
  appliedChanges?: DraftAppliedChange[];
}

/** Assigns a fresh `draftId` and fills in every optional field's empty default. Never checked yet — `checked`
 * is always `null` here; `director/src/checks.ts`'s `checkDraft` sets it exactly once. */
export function newDraft(input: NewDraftInput): Draft {
  return {
    draftId: crypto.randomUUID(),
    kind: input.kind,
    unit: input.unit,
    role: "planner",
    tier: input.tier,
    choices: input.choices,
    citations: input.citations ?? [],
    proposals: input.proposals ?? [],
    references: input.references ?? {},
    appliedChanges: input.appliedChanges ?? [],
    checked: null,
  };
}
