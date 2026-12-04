# Quickstart: The director (row r18)

Runnable validation scenarios proving this row's own acceptance lines — "planner drafts that fail checks never reach a person" and "the same situation yields the same next step every time." Each scenario names the contract it validates (`contracts/director-*.md`) rather than repeating field shapes.

## Prerequisites

- `kiln.config/agents/planner.md` exists (`kind: planner`, matching `worker.md`'s shape — data-model.md §1).
- A running factory store with at least one admitted feature mid-walk (reuse `fixtures/stores/r14-interface-done/factory.sqlite` or equivalent), and the owner running against it (`kiln owner --store <dir>`).

## Scenario 1 — a clean draft is checked, passes, and stays a draft (User Story 1 AC2)

1. Trigger a planner unit (test harness equivalent of a director-scheduled `kiln.unit` with `role: planner`) against a feature whose every referenced role/row/dependency is real.
2. Confirm `director.draft-created` then `director.draft-checked` with `result: "pass"`, `faults: []` commit, in that order.
3. `kiln director ask-draft <draftId> --store <dir>` → labelled a **draft**, never **decided**.

**Validates:** `contracts/director-draft.md` Steps 1–3.

## Scenario 2 — a broken draft fails its check, by name, and is never shown as valid (User Story 1 AC1/AC3, SC-001)

1. Trigger a planner unit whose draft names a role with no `agents/<role>.md` file.
2. Confirm `director.draft-checked` commits `result: "fail"`, `faults: [{ code: "unresolved-role", ... }]`.
3. `kiln director ask-draft <draftId>` → labelled **failed check**, naming `unresolved-role` — never shown as if it had passed.
4. Run the same input a second time (same feature, same committed state) → identical `result`/`faults` (FR-012, User Story 1 AC4).

**Validates:** `contracts/director-draft.md` Step 2; data-model.md §3.

## Scenario 3 — a proposal changing an engineer's row is accepted, and only then takes effect (User Story 2, all four ACs)

1. Draft a work plan proposing a change to a row the engineer wrote. Confirm the draft's `proposals[]` holds `targetRef`, `originalDigest`, `proposedRef`/`proposedDigest`, `reason` — and the engineer's row is unchanged (data-model.md §4).
2. `kiln director accept <proposalId> --store <dir> --by human@batorfi --key <key>` → `"applied"`; confirm exactly that row changed and nothing else.
3. Repeat step 2 with the identical `--key` → `"repeat"`, no second effect (FR-021, SC-004).
4. On a fresh proposal, `kiln director reject <proposalId> ...` → the engineer's original value stays in effect, recorded as declined, never retried automatically (FR-022).

**Validates:** `contracts/director-proposal.md` in full.

## Scenario 4 — a stale accept is refused by name (Edge Cases, FR-021)

1. Draft a proposal targeting row `R`. Before accepting, directly edit `R` through the engineer's own normal path.
2. `kiln director accept <proposalId> ...` → `refused: "stale"` — never silently applied over the newer value.

**Validates:** `contracts/director-proposal.md`'s outcomes table.

## Scenario 5 — the deterministic core is unchanged with a planner step in the mix (User Story 4, SC-003/SC-007)

1. Run a feature's flow twice: once with no planner step, once with a planner step inserted. Confirm step order, every gate's `applies_when` evaluation, and fix-round counts are identical except for the planner step's own presence (r14's own existing test suite, re-run unmodified against both).
2. Change `tiers.yaml`'s planner binding *after* a unit is planned but *before* it starts; let it start. Confirm the recorded `roleVersion`/tier on `unit.started` matches the **new** binding, never the one true when the unit was planned (research.md R6, FR-031, SC-007).

**Validates:** `contracts/director-draft.md`'s "who calls this" paragraph; data-model.md §2's "no gate" guarantee.

## Scenario 6 — a factual question is answered from the record, cited, and commits nothing (User Story 5, all four ACs, SC-005/SC-006)

1. `kiln director ask order --feature <id> --gate <key> --store <dir>` → an `answer` naming `sources` that resolve to real event ids.
2. Repeat with nothing changed → identical answer (FR-041, SC-005).
3. `kiln director ask foo --store <dir>` (unsupported) → `refused: "unsupported-template"`, never guessed.
4. Confirm the record's event count and every gate's state are unchanged before and after all three calls (FR-043, SC-006).

**Validates:** `contracts/director-question.md` in full.
