# Quickstart: validating "Gates on the web"

Prerequisites: a built `kiln` CLI (`npm run build` or the repo's own dev-run equivalent, as r19's quickstart already used), an empty store directory, and the owner process (`kiln owner --store <dir>`) running — same setup r19's own quickstart establishes, extended with this row's moves.

## Scenario 1 — the full brief, then a move (User Story 1, SC-001/005/006)

1. Admit a feature and let its walk reach an open gate (reuse r19/r14's own admit flow: `kiln feature admit ...`, or a scripted walk in a test).
2. Open `http://127.0.0.1:<port>/?secret=<secret>` in a browser; navigate to the open gate's brief.
3. Confirm all ten parts render before any move control appears, and that none contains a recommended move (inspect `evidence`/`decision`/`options` — SC-005).
4. Choose an offered move; confirm it commits and that the response/record shows the move and its `stateVersion` together, in one commit (inspect `kiln gate state --store <dir> --gate <id>`).
5. Repeat the same walk-through via `kiln gate brief --store <dir> --gate <id>` as plain text (User Story 2); confirm the same facts appear, then `kiln gate move ... --state-version <the digest the text output showed>` succeeds with the same outcome.

## Scenario 2 — a stale move is refused, honestly (User Story 4, SC-003)

1. Open a Code review gate's (`6-review`) brief; capture its `stateVersion`.
2. Force an automatic `mitigate` round to complete (a scripted verifier failure/fix cycle, as `walk.fix-round` events already prove possible in r14's own test suite).
3. Submit `kiln gate move ... --state-version <the CAPTURED, now-outdated value>`; confirm `refused: stale` with a detail naming the staleness (not a settle-race) reason, and no `winner` field.
4. Re-render the brief (gets a fresh `stateVersion`), resubmit the same move with it; confirm it now succeeds.

## Scenario 3 — Needs you: present, honest, re-orderable (User Story 3, SC-004)

1. With two or more gates open across features, open Needs you (browser) and `kiln needs` (CLI); confirm every open gate appears once under "waiting on you," with its headline and what it blocks, in both surfaces identically.
2. Settle one gate; reopen Needs you; confirm it now appears under "worth knowing," and "suggestions" still renders, empty, as its own section (Clarifications).
3. Switch the order to `oldest-first`; confirm the same set of items reappears, merely resorted.

## Scenario 4 — Roadmap and Merge gates degrade honestly (User Story 5, FR-004/011-014)

1. Render the Roadmap gate's brief for a real admission; confirm the proposal (from the director's draft, where one exists) is shown in full, and `profile`/`policy`/`budget`/`host` each read `"not yet available"` rather than a fabricated value.
2. Render a Merge gate's brief for a completed walk; confirm the end-to-end story (every settled gate, every step) is told from real history, and "what this adds to knowledge" reads `"not yet available"`.
3. Render an `2a-experience` or `6a-ui-review` gate's brief (admit a feature whose `facts` make it apply); confirm `yardstick.charter`/`yardstick.designSystem` carry the real ids/versions read from the committed charter/design-system files.

## Scenario 5 — more evidence: additive, costed, policy-bound (User Story 6, FR-017/018)

1. At an open gate with an evidence-gathering unit defined, request its cost; confirm a named model and unit estimate are shown before anything runs.
2. Grant it; confirm the new evidence appears in the brief's `evidence` part *alongside* the prior verdict — nothing already shown changes or disappears.
3. Repeat the request past the gate's named cap; confirm a refusal naming the policy stop by name, not a silent no-op.

## Scenario 6 — CSRF: a cookie-only write is refused (FR-029/030, WEB-2)

1. With the owner running, issue a move request carrying the correct secret **only** as the `kiln_secret` cookie (no custom header) — e.g. `curl -b "kiln_secret=<secret>" -X POST ...`.
2. Confirm it is refused exactly as a wrong secret would be (same generic shape, `contracts/web-session.md`).
3. Repeat the same request with the secret in the required custom header; confirm it succeeds (subject to every other check already passing).
