# Contract: the three screens and basic metrics

Covers FR-020–024, FR-030–031 (EXP-6, OBS-1 Should). See research.md R4/R6/R7, data-model.md §2/§5.

## Workshop overview (S1)

Reads `ReadModel.workshop` (data-model.md §2). Shows the one factory this row knows about as exactly one (FR-021) — no plural affordance, since `workshop`/`host` packages do not exist yet (Assumptions). Updates live, the same connection every other screen uses (`web-live-push.md`).

## Factory live view (S4, read-only regions only)

Reads `ReadModel.factory`. Shows the gate rail, the currently-running step (or plainly that nothing is running — Edge Cases), and what's next (FR-022). Never renders a move, a steer, a pause, or an "end delegation" action — those regions of the charter's own S4 (delegation, step-in) are not built this row; r20's.

## Feature record (S5)

Reads `ReadModel.features.get(feature)`. Every gate, decider and step is rendered from the fold of that feature's own events — nothing it shows is independently verifiable against the live record because it *is* a rendering of the record (FR-023), checkable directly against `kiln record show`'s own output for the same feature.

## Basic metrics (OBS-1, Should)

Reads `ReadModel.metrics`. Each displayed number names the one real, cataloged event type it counts (FR-030); zero matching events renders as `0`, never blank (FR-031). No rate, no trend, no cross-type derivation.

## Accessibility (FR-024, SC-006)

A Phase 1 design constraint on the markup `packages/web` ships for all three screens above: every state readable without colour alone, full keyboard operation with visible focus, a screen-reader label on every charter region id these screens use, and respecting the browser/OS's reduced-motion and contrast settings — the already-approved charter's own floor, applied for the first time (research R7).
