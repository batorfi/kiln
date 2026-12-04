# Quickstart: Web front door, read-only (row r19)

Runnable validation scenarios proving this row's own acceptance lines — "a second browser tab without the secret sees nothing" and "a reconnect resumes from its last seq with no polling." Each names the contract it validates.

## Prerequisites

- A running `kiln owner --store <dir>`, now also serving HTTP (this row's own new behavior) on a printed loopback port, with a printed URL carrying the per-launch (per-store) secret.
- A feature admitted and walked a few gates already (reuse an existing fixture store or drive one through the CLI as earlier rows' own tests do).

## Scenario 1 — a second tab without the secret sees nothing (User Story 1, SC-001)

1. Fetch the server's root page with no secret, an empty one, and a wrong one. Confirm all three are refused identically — same status, same body, no hint of what's missing.
2. Fetch the same with the correct secret. Confirm it works.
3. Repeat step 1 against the SSE endpoint itself, not only the page.
4. Fetch with a mismatched `Host`/`Origin` header and the *correct* secret. Confirm it's still refused, identically.

**Validates:** `contracts/web-session.md` in full.

## Scenario 2 — live, no polling (User Story 2, SC-002)

1. Open the factory live view (with the correct secret).
2. Through the existing `kiln` CLI (unchanged), cause a real state change — admit a feature, move a gate.
3. Confirm the screen reflects it with no further request from the browser.
4. Watch the browser's own network activity for 60 idle seconds; confirm nothing repeats on a timer — only the one open SSE connection.

**Validates:** `contracts/web-live-push.md`'s "what the live tail delivers" and "no polling, ever."

## Scenario 3 — reconnect resumes exactly once (User Story 3, SC-003)

1. Open the factory live view; note its last-seen `seq` (visible via the SSE connection's own `id:` lines).
2. Disconnect (close the tab, or kill the network).
3. Cause several real state changes while disconnected.
4. Reconnect. Confirm every missed event arrives, in order, exactly once.
5. Repeat with the *server* restarted (same `--store`) between steps 2 and 4. Confirm the same guarantee holds, and the secret from step 1's URL still works (Clarifications).

**Validates:** `contracts/web-live-push.md`'s "what a new connection receives"; `contracts/web-session.md`'s secret-persistence guarantee.

## Scenario 4 — the three screens agree with the record (User Story 4/5, SC-004)

1. Open Workshop overview, Factory live view, and Feature record for a feature with real history.
2. Compare each against the equivalent `kiln` CLI output (`kiln feature state`, `kiln record show`) for the same facts.
3. Confirm they agree exactly, in both directions.

**Validates:** `contracts/web-screens.md`'s S1/S4/S5 sections.

## Scenario 5 — basic metrics are honest counts (User Story 6)

1. Drive a feature through a couple of gates and a model swap.
2. Confirm each displayed metric matches a direct count of the one real event type it names.
3. Ask for (or inspect the markup for) a metric this row does not build — human-loop timing, cost, throughput. Confirm it simply isn't there, never a fabricated number.

**Validates:** `contracts/web-screens.md`'s "Basic metrics" section.

## Scenario 6 — the server adds zero state-changing requests (SC-005)

1. Enumerate every request this server's own surface accepts (the three screens, the SSE endpoint, static assets).
2. Confirm none of them is a move, a command, or anything else that would change factory state — only the existing `kiln` CLI can do that, unchanged by this row.

**Validates:** the row's own read-only boundary, directly.
