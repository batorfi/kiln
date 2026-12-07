# Phase 0 Research: Gates on the web

Every decision below is grounded in a direct reading of the current code (cited by path), not assumption. Each resolves a "NEEDS CLARIFICATION"-shaped question the Technical Context or the spec's own Assumptions raised; none required a new user-facing clarification, since each has a single, code-grounded answer.

## R1 — What is "the state version a move was made against," mechanically?

**Decision**: a `stateVersion` is `sha256Hex(canonicalJson(liveFacts))`, where `liveFacts` is exactly the set of facts that can change on an open gate between two renderings of its brief: `gateBrief()`'s own existing output (`applicability`, `recross`, `triage`/skipped, `fix.used`/`fix.verdicts` — `packages/durable/src/walk/brief.ts`) plus the set of granted more-evidence results (R6) at render time. It reuses the exact `canonicalJson`/`sha256Hex` pair `packages/durable/src/canonical.ts` already exports and already uses for `briefRef` — the same pattern, applied to different (live, not opening-time) content.

**Rationale**: `briefRef` (stored on `kiln.gate`, never changes after opening — `packages/durable/src/gate/open.ts`) answers "which brief did the gate open with"; it cannot answer "has anything about this gate's *current* facts changed since I last read them," because it is fixed at opening. The real, already-possible scenario that must be caught is an automatic `mitigate` round completing (`packages/durable/src/gate/move.ts` line 77; `walk.fix-round` event, `packages/contracts/src/events/catalog/walk.ts`) while a person reads a review gate's brief — this changes `w.fix.used`/`w.fix.verdicts`, which `gateBrief()` already surfaces, but `briefRef` never reflects. A content digest of the *live* `gateBrief()` output, recomputed on every render and named by the move, catches exactly this.

**Alternatives considered**: a monotonic per-gate counter (rejected — would need a new stored field bumped on every walk-state mutation touching this gate, a wider and more invasive change than a pure digest of facts already computed); reusing `briefRef` itself (rejected — proven insufficient above, since it is fixed at opening).

**Where it's computed, and by whom**: `packages/durable/src/walk/full-brief.ts` (new) computes it as part of assembling the full ten-part brief, for display. `packages/durable/src/gate/move.ts`'s `decide()` recomputes the *same* digest, from the *same* walk-state read, inside the move's own transaction, and compares it to the move's submitted `stateVersion` — never trusting a cached or client-reported "current" value. Both call one shared, pure function (`liveFactsOf(walkState, gate)` in `full-brief.ts`, exported for `move.ts` to import) so the two can never compute it differently.

## R2 — Is "recorded as seen" a new event, or a new field?

**Decision**: a new `Move.stateVersion` field (parallel to the existing `Move.briefRef`), carried in the *same* atomic commit `move.ts` already makes (the `kiln.move` document write + the `gate.settled` event, one transaction). No new event type and no separate "seen" step.

**Rationale**: BRIEF-3 says the "seen" fact and the move commit must be "one atomic unit — never two separate steps a person could skip between." `briefRef` already proves this pattern works: a move cannot commit without naming the brief it claims to have been shown, and that claim is checked server-side (`move.briefRef !== g.briefRef` → refused) inside the same commit as the settlement. `stateVersion` is checked exactly the same way, against the same-moment-computed live facts (R1) rather than a stored, fixed value. Adding a second, separate "brief seen" event would duplicate a fact the move record (the record is the compliance evidence — constitution VII) already carries, and would reopen exactly the two-step gap BRIEF-3 forbids.

**Alternatives considered**: a distinct `brief.seen` event fired when the brief is rendered, committed before the move (rejected — this is the exact "two separate steps a person could skip between" BRIEF-3 names as the failure mode: showing the brief is a pure read, and constitution IX forbids a surface writing anything on a read).

## R3 — What does each of the ten parts actually draw from?

| Part | Real source |
|---|---|
| Orientation | `kiln.gate` (gate key/flow/round), flow's `GateDefinition` (name, phase), `gateBrief()`'s `applicability`/`triage` |
| The decision | `GateDefinition.question` (`packages/contracts/src/flow/v2.ts`) |
| The work | the feature's `unit`/step history for this round, via r19's read model (`packages/server/src/read-model.ts`'s `FeatureHistory.steps`) or, where more detail is needed than the read model folds, the committed `unit.*` events directly |
| The yardstick | `GateDefinition.judge`/`check`; for `2a-experience`/`6a-ui-review`, the charter/design-system version ids read from their own committed frontmatter (R5) |
| The evidence | `gateBrief()`'s `fix.verdicts`, plus any granted more-evidence results (R6) |
| Risks and open issues | `gateBrief()`'s `fix.used`/cap, `recross.changedSince` |
| Provenance | `openedBy`, prior gates' `decidedBy` (from the feature's gate history) |
| History | the feature's full gate/move history (read model `FeatureHistory.gates`, already complete at any render since `waitForCaughtUp` runs at owner startup) |
| The options | `g.vocabulary` filtered through a shared explain function (R4) — never re-derived separately from what `move.ts` actually enforces |
| Other actions | "request more evidence" (R6) where the gate kind has an evidence-gathering unit available; nothing else this row |

**Decision**: one new pure function, `assembleBrief(flow, feature, walkState, gate, round, …)` in `packages/durable/src/walk/full-brief.ts`, builds the whole ten-part JSON object from these real sources in one pass — mirroring `gateBrief()`'s own existing style (pure, deterministic, no I/O beyond the snapshot reads already taken by its caller).

## R4 — How are "the moves not available, and why" computed, without a second, divergent rulebook?

**Decision**: one shared function, `moveOptions(g: GateDocData, walkState, …)` in `packages/durable/src/gate/options.ts`, returns, for every move kind the gate's flow defines (not just the stored `vocabulary`): whether it is offered now, and if not, the same reason `move.ts`'s own `judgeExtras`/vocabulary check would give if it were actually submitted. `move.ts`'s `decide()` is refactored to call the *same* function for its own enforcement (`judgeExtras` becomes a thin wrapper, or is folded into `options.ts` directly) — so display and enforcement are one source of truth, never two.

**Rationale**: FR-001/FR-009 of r19-adjacent spirit and this row's own User Story 1 Acceptance Scenario 3 both require that an unavailable move's *reason* shown in the brief exactly matches what a real submission would be refused with. Computing it twice (once to display, once to enforce) is exactly the kind of drift r19's own SSE-replay and IPv6 findings warn against repeating.

**Alternatives considered**: duplicating the logic inline in `full-brief.ts` (rejected — the two-source-of-truth risk above is concrete and has already bitten this project once, in a different row).

## R5 — Charter/design-system citation: pinned at admission, or read live?

**Decision**: read the version id live, directly from each file's own frontmatter, at brief-render time (`.specify/memory/experience-charter.md`'s `version: 0.1.0`; `.specify/memory/design-system/design-system.md`'s `version: 0.2.1`) — never a stored per-feature pin.

**Rationale**: confirmed (`grep` across `packages/durable`, `packages/contracts`) that no code pins either version to a feature at admission, and `packages/contracts/src/events/catalog/experience.ts`'s own comment states the four charter/design-system event types are "schemas and tests only; the setup artifacts that emit them are later rows'" — there is no amendment mechanism yet through which a pinned and a current version could ever actually differ. Reading live is honestly equivalent to "pinned" under present conditions, and never fabricates a stored pin that doesn't exist (spec Assumptions).

**Alternatives considered**: building the pinning mechanism now (rejected — out of this row's scope per the explainer's own "Not in this row" list; would be new work unrelated to BRIEF-1/2/3/6/WEB-3/WEB-6/DIR-6, the row's actual PRD scope).

## R6 — "Request more evidence": what gets built, what gets reused?

**Decision**: a new, narrow command, `requestEvidence(s, gateId, key, …)` in `packages/durable/src/gate/evidence.ts`, additive (writes a new `kiln.evidence` document per gate, never touching `kiln.move`/`kiln.gate`), costed before it runs (a static, named cost per gate-kind's evidence unit — no live pricing call needed to *estimate* a cost), and gated by:
- a **model allowlist** read from the existing `kiln.config/tiers.yaml`/`models.yaml` (real, factory-wide config already read by `createRealWorkers`/`config-roster.ts`) — "a model the policy allows" (BRIEF-6) is this allowlist, not a new policy engine;
- a **simple per-gate request cap** (a small integer, config-provided or a sensible built-in default) — "bounded by budget... no count cap" (BRIEF-6) reads as: no *arbitrary* ceiling invented by this row, but a real, visible, policy-named bound is still required by FR-018's own "refused... if it would exceed budget" — these two PRD lines are reconciled by making the bound a *named, visible policy value*, never a silent, unexplained cap.
Granting it *reuses* the existing worker/judge invocation primitives already wired into `Services` (`LaneApi`/`WorkersApi`, `packages/durable/src/types.ts`) — a new unit of the gate's own existing judge role (e.g. `code-reviewer` for `6-review`) is created through the *same* `TaskApi.create`/lane-acquire/`runTurn` path a normal walk step already uses, just triggered by a person's explicit command instead of the walk's own automatic progression.

**Rationale**: confirmed (`grep` across `packages/durable`, `packages/record`, `packages/contracts`) that **no budget or policy engine exists anywhere in the codebase today** — only a per-move `cost` object (`gate.settled`'s own schema, `switches`/`wallClock`) that is recorded, never checked against a limit. BRIEF-6's "costed... bounded by budget and policy... limited to models the policy allows" therefore cannot be satisfied by *reusing* an existing check (there is none) — this row must build the minimal one. It is kept deliberately narrow (one allowlist read, one small cap) so it is never mistaken for, or grown into, a general-purpose policy engine — that remains explicitly out of scope.

**Alternatives considered**: deferring "request more evidence" entirely as a Should (rejected — BRIEF-6 names it Must in the PRD; the spec's own Assumptions already commit to building the request/grant contract, only *not* a new evidence-gathering mechanism, which is honored above).

## R7 — CSRF: custom header vs. a stored token

**Decision**: every state-changing request must carry the secret in a custom request header (e.g. `X-Kiln-Secret`), checked in `packages/server/src/session.ts` alongside the existing Host/Origin check; `packages/server/src/http.ts`'s `extractSecret` gains a header-reading path for these routes, and the *cookie*-only path (`kiln_secret=`) is accepted for reads only (unchanged from r19) — never for a route this row adds that changes state.

**Rationale**: confirmed `packages/server/src/http.ts`'s `extractSecret` currently accepts the secret from a query parameter *or* a `kiln_secret` cookie; a cookie is attached ambiently by the browser on a cross-site request, which is exactly the CSRF vector a read-only surface (r19) could safely ignore and a write-capable one (this row) cannot. A custom header cannot be attached by a plain cross-site HTML form submission, and a cross-site script cannot set it either without the server granting cross-origin access (which it never does — loopback-only, no CORS headers emitted). This needs no new persisted state (unlike a server-held, per-session CSRF token), fitting a single-user, loopback-only server.

**Alternatives considered**: a server-held CSRF token with its own lifecycle (rejected — real, but unnecessary complexity for a single-secret, single-user, loopback-only server; the custom-header requirement achieves the same protection with the *same* secret already in play, zero new state).

## R8 — `decidedBy` on a web-submitted move

**Decision**: the web route that submits a move derives `decidedBy` from the authenticated session's own identity (today: a fixed, configured operator identity tied to the one secret this store issues — `packages/server/src/session.ts`'s `loadOrCreateSecret`) — never from a field the request body supplies. The CLI path (`kiln gate move --by <actor>`) is unchanged — it already requires `--by` explicitly, and is a trusted local caller, not a network-facing one.

**Rationale**: `move.ts`'s own `decide()` already refuses an empty or non-actor-shaped `decidedBy` (constitution V: "a move with no decider is refused") — but it trusts whatever string it's handed. A browser client is the first caller in this system that could be made, by a hostile page, to submit a move with a *forged* `decidedBy` naming someone else; deriving it server-side from the session closes that gap. Since this is a single-secret, single-operator store (no multi-person identity system exists yet — confirmed no `person`/`identity` document kind exists in `packages/durable/src/types.ts`), the "session's own identity" is, today, one fixed, named actor per store — multi-person web identity remains later rows' work, same scope line as Needs you's single-person slice.

## R9 — Needs you: where "waiting on you" and "worth knowing" actually come from, and how the CLI and the browser see the SAME one

**Decision**: "waiting on you" is computed from the real set of currently-open gates (`TaskApi.list()`/`GateApi.state()`, no new storage). "Worth knowing" is r19's own read model's `FeatureHistory` (recently-settled gates/moves) — the exact items r19's Factory live view and Feature record screens already fold from the same committed events. "Suggestions" renders its own, always-present, honestly-empty section (per Clarifications) until a later row's suggestion-producing mechanism exists.

**The cross-process wrinkle, found while mapping this to real modules**: the read model (`packages/server/src/read-model.ts`) is built and held in memory *inside* `ownerCommand` (`packages/cli/src/gate-commands.ts`), for the web server's own, same-process use. `kiln needs` is a **separate CLI process**, reaching the owner only through its channel (`packages/durable/src/channel`) — and `durable` may not import `server` (`checks/boundaries.json`: `durable: imports: [contracts, record]` only). The channel's dispatcher therefore cannot read `read-model.ts` directly.

**Resolution**: add one more optional port to `Services` (`packages/durable/src/services.ts`), named `NeedsApi`, shaped exactly like the existing `LaneApi`/`WorkersApi` injection (`packages/durable/src/types.ts`) — `durable` defines and calls the port; `ownerCommand` supplies the *implementation*, closing over the very same `model`/`sseHub` instance `webRoutes()` already builds. The channel's new `person.needs`/`workshop.status` ops call this port. The web route (`server` package, which *is* allowed to import `durable`) reads the identical in-process `model` object directly — no channel round-trip needed, since it's the same process. Both paths end up reading the **same object**, never two independently-folded copies — stronger than "reuse the same logic," which could still drift; this is "read the same data."

**Rationale**: this is the exact pattern `LaneApi`/`WorkersApi` already prove works for "durable owns the port, something outside it supplies the real implementation, wired at owner-startup time" — no new injection mechanism is invented, and the layering rule `checks/boundaries.json` enforces is never bent.

## R10 — `kiln status`/`kiln needs`: new commands, same channel

**Decision**: two new, thin CLI command files (`packages/cli/src/status-commands.ts`, `packages/cli/src/needs-commands.ts`), following `gate-commands.ts`'s/`feature-commands.ts`'s own established shape exactly — one request over the owner's existing channel (a new `ChannelRequest` op each, `workshop.status`/`person.needs`, `packages/durable/src/channel/protocol.ts`), never a direct store open from the CLI (the same rule every existing CLI command already follows). `kiln gate brief` renders the *existing* `kiln gate state`-shaped channel round-trip's result as readable text via one new, shared renderer (`packages/cli/src/brief-text.ts`), mirroring `main.ts`'s own `render()` function for `kiln check` — never a second, divergent text format invented per command.

**Rationale**: every existing gate/feature/director CLI command already follows exactly this shape (`connect` → one `request` → JSON out, exit codes 0/2/3/4); introducing a different shape for `status`/`needs`/`gate brief` would be the first inconsistency of its kind in this CLI, with no reason for it.
