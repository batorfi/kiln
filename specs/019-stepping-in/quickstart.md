# Quickstart: validating "Stepping in"

Prerequisites: a built `kiln` CLI, an empty store directory, the owner process (`kiln owner --store <dir>`) running — same setup r19/r20's own quickstarts establish, extended with this row's commands.

## Scenario 1 — an armed tail crosses clean gates, and stops at the first objection (User Story 1, SC-001/002/006)

1. Admit a feature; approve its Specification gate; arm the tail (`kiln gate delegate arm --store <dir> --feature <id>`), leaving Merge excluded (the default).
2. Let the walk reach Work plan: confirm it opens and settles automatically — `kiln gate state` shows `decidedBy: "delegation:<feature>"`, never a person; `delegation.armed` and the auto-approve's `move.committed` both appear in the record as distinct entries.
3. Let it reach Code review with a real reviewer that calls `submit-verdict` with `{verdict: "approve"}`: confirm the SAME auto-settlement.
4. Run a SECOND feature the same way, but where the reviewer calls `submit-verdict` with `{verdict: "objection"}`: confirm Code review stays open, waiting for a person (`kiln needs` shows it under "waiting on you"), and that the delegation document now reads `endedReason: "objection"`.
5. Confirm, for the first feature, that reaching Merge still waits for a person (Merge was not included).
6. Disarm a THIRD feature's still-active delegation mid-walk (`kiln gate delegate disarm`); confirm the next gate waits for a person and the delegation reads `endedReason: "disarmed"`.

## Scenario 2 — a judge cannot be steered (User Story 2, SC-003)

1. While a work step (an author role) is running, send it a steering message (`kiln unit steer --unit <id> --text "..."`); confirm the next round's model input includes it, recorded under the sender's name (`unit.steered`).
2. While a judge step (`code-reviewer` or `verifier`) is running, attempt the same; confirm it is refused by name (`judge-unsteerable`) before anything is queued.
3. Attempt to steer a unit that has already settled; confirm it is refused (`not-running`).

## Scenario 3 — a risky tool call waits, and remembers (User Story 3, SC-004)

1. Configure a test fixture tool flagged `risky: true` in the factory's declared tools; run a step that calls it.
2. Confirm the unit pauses (`kiln unit state` shows `awaiting-approval`) without the call having executed.
3. Allow it (`kiln unit decide-risky --unit <id> --call <id> --allow`); confirm it executes exactly as proposed and the step continues.
4. Run the SAME scenario again but refuse it; confirm the call never executes and the step is told plainly it was refused.
5. Restart the owner process while a call is still waiting; confirm it resumes waiting, unchanged — not auto-allowed, not auto-refused.

## Scenario 4 — notifications are information only (User Story 4, SC-005)

1. Mark `6-review` for notification (`kiln notify set --gate 6-review`); leave `7-verification` unmarked.
2. Open a Code review gate; confirm an active notification is delivered (SSE event marked, or the CLI's blocking wait wakes).
3. Open a Verification gate; confirm no active notification — it is visible in Needs you exactly as before this row.
4. Leave either gate open and unanswered well past an ordinary wait; confirm neither escalates, times out, or settles on its own.
