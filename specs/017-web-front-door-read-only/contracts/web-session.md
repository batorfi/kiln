# Contract: the session (secret, Host/Origin)

Covers FR-001–004 (WEB-2, Must). See research.md R3/R5.

## Issuing the secret

The first time the owner process serves a given store over HTTP, it commits (or reads back) `kiln.web-session/secret` (data-model.md §1) inside one commit. Every later request against that same store, including after a restart, is checked against this same value — never regenerated as long as the store itself persists.

## Checking a request

Every request this row serves — the shell page, any static asset, the SSE connection's own opening request — passes through the same check, in this order:

1. `Host`/`Origin` (where present) must name the server's own loopback address. A mismatch refuses.
2. The secret (carried however the plan's own Phase 1 design decides — a query parameter or a cookie are the two realistic options; neither is a spec-level decision) must equal the stored value. A missing, empty or wrong one refuses.

Both refusals look identical from outside: the same status code, the same generic body, no detail distinguishing *why* (FR-002, User Story 1 Acceptance Scenario 2) — the whole point being that a second tab without the secret learns nothing about what it's missing.

## What this contract does not cover

CSRF tokens for a state-changing request — this row adds none (FR-004); the mechanism above is built so r20 can add one without a redesign, not because this row's own surface is attacked by one.
