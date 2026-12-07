# Phase 1 Data Model: Gates on the web

Every entity below is either an extension of a real, already-committed shape (cited) or a new document/field this row adds, in the same store, through the same commit discipline (`runCommand`, `tx.doc`, `appendEvent`) every existing one already uses. Nothing here is a second source of truth (constitution IX): every field is either read fresh from the record on each render, or written exactly once, atomically, with the event that causes it.

## 1. Gate brief (assembled, never stored)

The ten-part JSON object `packages/durable/src/walk/full-brief.ts`'s `assembleBrief()` returns. **Never persisted** — recomputed on every read, same discipline as `gateBrief()`/`admissionBrief()` already follow (`walk/brief.ts`).

| Part | Type | Source (research.md R3) |
|---|---|---|
| `orientation` | `{ feature, gateKey, gateName, phase, round, flow, applicability, triage }` | `kiln.gate`, flow `GateDefinition`, `gateBrief()` |
| `decision` | `{ question: string }` | `GateDefinition.question` |
| `work` | `{ steps: { unit, label, status }[] }` | read model `FeatureHistory.steps` for this round |
| `yardstick` | `{ judge?, check?, charter?: { id, version }, designSystem?: { id, version } }` | `GateDefinition`; for `2a-experience`/`6a-ui-review` only: charter/design-system frontmatter (R5) |
| `evidence` | `{ verdicts: JSON, granted: EvidenceGrant[] }` | `gateBrief().fix.verdicts`; `kiln.evidence` (§4) |
| `risks` | `{ fixUsed?, fixCap?, recross?: JSON }` | `gateBrief().fix`, `.recross` |
| `provenance` | `{ openedBy, openedAt, priorDeciders: { gateKey, decidedBy }[] }` | `kiln.gate`, read model `FeatureHistory.gates` |
| `history` | `{ gates: GateEntry[] }` | read model `FeatureHistory.gates` (complete — `waitForCaughtUp` runs at startup) |
| `options` | `{ available: { kind, note }[]; unavailable: { kind, reason }[] }` | `moveOptions()` (§5, shared with `move.ts`) |
| `otherActions` | `{ requestEvidence?: { available: boolean; why?: string; cost: JSON } }` | gate-kind → evidence-unit lookup (R6) |

Plus, carried alongside the ten parts (not one of them, per BRIEF-2's "a headline... a move is possible only where the full brief is available"):

- `stateVersion: string` — the live-facts digest (R1).
- `headline: { gateKey, gateName, feature, waitingSince }` — the same small projection Needs you/the live view/the tab title use; **never** carries a move control itself (FR-005).

## 2. State version

Not a document — a **pure function's output**, named by this spec only because a move must carry it.

```
stateVersion(flow, walkState, gate) = sha256Hex(canonicalJson(liveFactsOf(flow, walkState, gate)))
liveFactsOf = { applicability, recross, triage/skipped, fix: { used, verdicts } }  // == gateBrief()'s own fields, minus the static `instruction`/`kind`/`feature`/`gate`/`round` envelope
            + { evidenceGrants: EvidenceGrant[] }  // R6 — more evidence changes the facts a brief shows
```

Reuses `packages/durable/src/canonical.ts`'s `canonicalJson`/`sha256Hex` verbatim — the same pair `briefRef` already uses, applied to different (live, not opening-time) content.

## 3. Move (extended)

Extends the existing `Move` interface (`packages/durable/src/types.ts`):

```ts
export interface Move {
  kind: MoveKind;
  decidedBy: string;
  briefRef: string;       // unchanged — the brief the gate was OPENED with
  stateVersion: string;    // NEW — the live-facts digest the brief carried WHEN SHOWN (research.md R1)
  note?: string;
  target?: Target;
  admit?: Admit;
  noteDigest?: string;
}
```

- **Validation** (`move.ts`'s `decide()`, additive to every existing check): `typeof move.stateVersion !== "string" || move.stateVersion === ""` → `invalid-move` ("the move names no state version: a decision is made on facts that were shown"). Then, inside the same transaction that already reads the walk state to judge the move: recompute `stateVersion(flow, currentWalkState, gate)` and compare; a mismatch → `refused("stale", { detail: "the gate's own facts changed since this brief was shown; re-read the brief and move again" })` — **distinct** from the existing `lost-race`/`stale` (another move already settled the gate) refusal, which keeps its own shape unchanged (User Story 4 Acceptance Scenario 3).
- **Identity for `repeat`/`key-conflict`** (`identity()` in `move.ts`): `stateVersion` is included like every other field the record holds — a resubmission of the exact same key+move (same `stateVersion` too) is still a `repeat`, never a new refusal class.

## 4. Evidence grant (`kiln.evidence`, new document, one per gate)

```ts
export interface EvidenceDocData {
  grants: EvidenceGrant[];
}
export interface EvidenceGrant {
  requestId: string;        // the command key that requested it
  requestedBy: string;      // an actor id, same shape as decidedBy
  requestedAt: number;
  cost: { model: string; estimatedUnits: number };  // shown BEFORE it runs (FR-018)
  result?: { unit: TaskId; outcome: UnitResult };    // present once the unit settles
}
```

- **Written** by `packages/durable/src/gate/evidence.ts`'s `requestEvidence()`, through `runCommand` (the same exactly-once ledger every command already uses) — `tx.doc("kiln.evidence", gateId, { grants: [] })`, then `grants.push(...)`. **Additive only**: nothing in `EvidenceDocData` is ever removed or overwritten (FR-017) — a grant is appended, never replaces one that came before.
- **Policy/budget check**, run *before* the commit (so a refusal never half-happens): the requested model is in `kiln.config/tiers.yaml`'s/`models.yaml`'s allowlist for this gate's judge role, and `grants.length` at this gate is under the named per-gate cap (R6) — a failure of either is `refused("invalid-move", { detail: "<named policy: budget cap reached | model not allowed by policy | egress required but not permitted>" })`, visible to the person as a decision, never a silent skip (FR-018).
- **New events** (`packages/contracts/src/events/catalog/gate.ts`, extended): `gate.evidence-requested` (`{ requestId, model, estimatedUnits }`), `gate.evidence-granted` (`{ requestId, unit: TaskId }`) — cataloged, versioned, like every existing event type (EVT-3).

## 5. Move options (shared explain function)

```ts
// packages/durable/src/gate/options.ts
export function moveOptions(g: GateDocData, walkState: WalkState | undefined): {
  available: { kind: MoveKind; note: "optional" | "required" }[];
  unavailable: { kind: MoveKind; reason: string }[];
};
```

Not a stored entity — a pure function over the same `GateDocData` and walk-state `move.ts`'s `decide()` already reads, called by **both** `full-brief.ts` (to display) and `move.ts` (to enforce, replacing `judgeExtras`'s ad hoc vocabulary-filtering with one shared source — research.md R4). Guarantees User Story 1 Acceptance Scenario 3's "that unavailable move and its reason appear in the options part — never silently absent" can never drift from what a real submission would actually be refused with.

## 6. Needs you item (assembled, never stored)

```ts
export interface NeedsYouItem {
  section: "waiting-on-you" | "suggestions" | "worth-knowing";
  headline: string;        // same headline shape as a gate brief's own (§1)
  blocks: string | null;    // "what it blocks" — a feature name, a row, null if nothing
  stakes: number;           // the default sort's primary key — derived, not stored (e.g. gate phase/kind weight)
  blockingOthers: boolean;  // secondary sort key
  waitingSince: number;      // tertiary sort key (ms epoch)
  gateId?: string;           // present for "waiting-on-you" items — links to §1's gate brief
}
```

- **`waiting-on-you`**: one item per currently-open gate (`TaskApi.list()` filtered to `kiln.gate` tasks whose decision is pending, or equivalently `GateApi.state()` per open gate the read model already tracks as `factory.liveGate`/`features.*.gates`).
- **`worth-knowing`**: one item per recently-settled gate/move, read from r19's existing read model (`FeatureHistory`) — reused unchanged (research.md R9).
- **`suggestions`**: always present as a section; empty array in this row (Clarifications) — never a fabricated item.
- **Ordering**: a pure sort over the assembled list — `(stakes desc, blockingOthers desc, waitingSince asc)` by default; an alternate order (`oldest-first`, `teammates-first`, `by-factory`) only **re-sorts**, never filters (FR-022). `teammates-first`/`by-factory` are accepted values that currently produce the *same* order as `oldest-first` (single-person, single-factory — inert but present, per spec Assumptions).

## 7. Session / secret extension (no new document)

Extends `packages/server/src/session.ts`'s `SessionCheckRequest`:

```ts
export interface SessionCheckRequest {
  host?: string;
  origin?: string;
  secret?: string;
  /** NEW: true when the secret arrived by a header a cross-site form/script cannot attach (research.md R7). */
  secretFromHeader?: boolean;
}
```

`checkRequest` gains one more rule, applied only to routes the server marks state-changing: `stateChanging && !req.secretFromHeader` → `{ ok: false }`, even if the secret itself is otherwise correct. `extractSecret` (`http.ts`) gains a header-reading branch (checked first; falls back to the existing query/cookie reads for non-state-changing routes, unchanged).

## Relationships

```
Feature ──1:N── GateDocument (kiln.gate, unchanged)
GateDocument ──1:1── MoveRecord (kiln.move, Move extended with stateVersion)
GateDocument ──1:1── EvidenceDocData (kiln.evidence, NEW, additive grants list)
GateDocument ──(computed, not stored)── Gate brief (§1), carrying stateVersion (§2) and options (§5)
Person (one per store, this row) ──(computed, not stored)── NeedsYouItem[] (§6), drawn from every open GateDocument + the read model's settled history
```
