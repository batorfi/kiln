# Contract: the state-version check on a move

Covers FR-006–010, BRIEF-2, BRIEF-3. See research.md R1/R2; data-model.md §2–3. Extends `packages/durable/src/gate/move.ts` and `contracts/gate-contract.md` (r11) — every rule that contract already states keeps holding exactly as written; this contract adds one more.

## The new field

Every `Move` now carries `stateVersion: string` alongside its existing `briefRef`. A move missing it, or carrying an empty string, is `refused("invalid-move", { detail: "the move names no state version: a decision is made on facts that were shown" })` — checked in the same place and the same way `briefRef`'s own absence already is.

## The new check

Inside the existing transaction `decide()` already opens to judge a move (the one that reads the gate's stored document and the walk state), after the existing `briefRef` equality check passes:

1. Recompute `stateVersion(flow, currentWalkState, gate)` (data-model.md §2) from the walk state *as read in this same transaction* — never from a cached value, never from anything the caller supplies beyond the move's own claimed version.
2. Compare it to `move.stateVersion`.
3. On a mismatch: `refused("stale", { detail: "the gate's own facts changed since this brief was shown; re-read the brief and move again" })`.

This is **additive**: every existing refusal kind (`lost-race`, `key-conflict`, `invalid-move`, `unknown-gate`, `not-ready`, `store-error`, and the *existing* use of `stale` for "another move already settled the gate") keeps firing exactly as before, in the same order, for the same reasons. The new staleness check only fires once every prior check has already passed — it never pre-empts or masks an existing refusal.

## Two `stale`s, one reason code, two distinct details

Both "someone else's move already settled this gate" and "this gate's own facts changed since your brief was shown" are reported as `reason: "stale"` — no new `RefusalReason` is added to the closed set types.ts already defines (the flow invariants name a *closed* set of move kinds, and `RefusalReason` is this project's own closed-set convention for the same reason). They are told apart by `detail` text and by whether `winner` is present (the existing settle-race case always has one; the new staleness case never does) — User Story 4's own Acceptance Scenario 3 depends on exactly this distinction staying intact.

## Recovery is the expected path, never a dead end

A `stale`-by-state-version refusal is followed, in the normal case, by: re-render the brief (gets a fresh `stateVersion` reflecting the change that caused the refusal), then resubmit. The resubmission is judged fresh, against whatever is current *then* — if nothing has changed again, it succeeds. Nothing about a staleness refusal marks the gate, the key, or the person as blocked beyond that one submission.

## `kiln gate move`'s shape

Unchanged except for the one new required value: `--state-version <digest>`, alongside the existing `--brief-ref`. The CLI never computes this value itself — it is read from whatever rendered the brief (`kiln gate brief`'s own output, or the browser's), exactly as `--brief-ref` already works today.
