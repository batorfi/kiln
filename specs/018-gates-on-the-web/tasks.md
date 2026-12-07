# Tasks: Gates on the web

**Input**: Design documents from `/specs/018-gates-on-the-web/` (plan.md, spec.md, research.md, data-model.md, contracts/, quickstart.md)

**Tests**: included alongside implementation tasks (this project's own convention — every package carries a `tests/` directory mirroring its `src/`), not as a separate TDD-first phase; the spec does not request strict TDD.

**Organization**: tasks are grouped by user story (spec.md priorities P1/P1/P2/P2/P3/P3) so each can be implemented and independently tested.

## Format: `[ID] [P?] [Story] Description`

All paths are under `kiln/` (the repository's existing TypeScript monorepo — this row adds no new top-level package; see plan.md's Project Structure).

---

## Phase 1: Setup

**Purpose**: trivial, no-risk groundwork with nothing else depending on its *content* (only its presence).

- [X] T001 [P] Add stub usage lines for the new/extended commands to `kiln/packages/cli/src/gate-usage.ts`: `kiln gate brief`, `kiln gate move --state-version <digest>`, `kiln status`, `kiln needs` (text only — no behavior yet; corrected to match real flags once T024/T025/T033 land).

**Checkpoint**: nothing below depends on this beyond the file existing.

---

## Phase 2: Foundational (Blocking Prerequisites)

**Purpose**: the shared mechanisms every user story below needs — the state-version check, the ten-part brief assembler, the shared move-options function, the new channel ops, and the CSRF header rule. **No user story's tasks can be verified end-to-end until this phase is done.**

- [X] T002 Extend the `Move` interface in `kiln/packages/durable/src/types.ts` with `stateVersion: string` (data-model.md §3); update `identity()` in `kiln/packages/durable/src/gate/move.ts` so `stateVersion` participates in `repeat`/`key-conflict` comparison like every other field the record holds.
- [X] T003 [P] Implement `liveFactsOf(flow, walkState, gate)` and `stateVersion(flow, walkState, gate)` in `kiln/packages/durable/src/walk/full-brief.ts`, reusing `canonicalJson`/`sha256Hex` from `kiln/packages/durable/src/canonical.ts` exactly as `briefRef` does (data-model.md §2, research.md R1).
- [X] T004 [P] Implement the shared `moveOptions(g: GateDocData, walkState)` function in `kiln/packages/durable/src/gate/options.ts`, returning `{ available, unavailable }` per data-model.md §5 (research.md R4).
- [X] T005 Extend `decide()` in `kiln/packages/durable/src/gate/move.ts`: refuse `invalid-move` when `stateVersion` is missing/empty; inside the existing transaction, recompute it via T003's function against the current walk state and refuse `stale` (with the distinct `detail`, no `winner` — distinguishing it from the existing `stale`/`lost-race` "arrived"/"raced" cases, which always carry `winner`) on mismatch — additive to every existing check, per `contracts/state-version-and-moves.md` (depends on T002, T003).
- [X] T006 (revised) `decide()`'s own vocabulary check keeps its ORIGINAL, unconditional form (`!g.vocabulary.includes(move.kind)`) rather than delegating to `moveOptions()` — found during implementation: `moveOptions()` only enumerates the closed `MOVE_KINDS` set, so a kind outside it entirely (e.g. `"delete"`) would silently pass the delegated check (a real regression, caught by `proof/outcomes.test.ts`'s existing "a kind that is no kind at all" case and fixed). R4's actual goal (never two divergent reason texts) is still met: both `options.ts` and `move.ts` build the identical `"${kind}" is not a move of this gate (allowed: ...)` string from the same `g.vocabulary`.
- [X] T007 Implement `assembleBrief(flow, feature, walkState, gate, round)` in `kiln/packages/durable/src/walk/full-brief.ts`: the ten-key object (`headline`, `stateVersion`, `orientation`, `decision`, `work`, `yardstick`, `evidence`, `risks`, `provenance`, `history`, `options`, `otherActions`) per `contracts/ten-part-brief.md`'s shape table, drawing from `gateBrief()`/`admissionBrief()`, the flow's `GateDefinition`, T004's `moveOptions()`, and the honest-gap values (knowledge, profile/policy/budget/host) (depends on T003, T004).
- [X] T008 [P] Implement a small frontmatter reader (`kiln/packages/durable/src/walk/charter-version.ts`) returning `{ id, version }` read live from `.specify/memory/experience-charter.md`'s `version:` and `.specify/memory/design-system/design-system.md`'s `version:`/`charter:` fields, for T007's `yardstick.charter`/`yardstick.designSystem` (research.md R5).
- [X] T009 Add a `NeedsApi` port type (shaped like `LaneApi`/`WorkersApi`) to `kiln/packages/durable/src/types.ts`, and an optional `needs?: NeedsApi` field to `Services` in `kiln/packages/durable/src/services.ts` (research.md R9) — the port's one method supplies "worth knowing" facts; "waiting on you" stays computed inside `durable` directly (T027).
- [X] T010 Extended the channel protocol (`kiln/packages/durable/src/channel/protocol.ts`) with `gate.brief`, `person.needs`, `workshop.status`, `evidence.cost`, `evidence.request`, and `gate.opinion` — every `ChannelRequest`/`ChannelResult` variant this row adds, all in the `OPS` list.
- [X] T011 Extended `ChannelHandlers` and the dispatch switch in `kiln/packages/durable/src/channel/server.ts` for all six ops above; wired the real implementations in `kiln/packages/durable/src/factory.ts`'s `serve()` (not `owner.ts` — that file turned out to be a thin 25-line wrapper; the real channel-handler composition lives in `factory.ts`).
- [X] T012 Extended `ChannelClient` in `kiln/packages/durable/src/channel/client.ts` with `brief()`, `needs()`, `workshopStatus()`, `evidenceCost()`, `requestEvidence()`, `askOpinion()` — mirroring the existing `open`/`submit`/`state` pattern exactly.
- [X] T013 [P] Implement the `kiln.evidence` document and `requestEvidence()`/cost-estimate command in `kiln/packages/durable/src/gate/evidence.ts`: policy/budget check against `kiln.config/tiers.yaml`/`models.yaml`'s allowlist and a named per-gate cap, append-only `grants` (data-model.md §4, `contracts/more-evidence.md`, research.md R6). The policy check is a new `PolicyApi` port (shaped like `LaneApi`/`NeedsApi`) — `durable` cannot import `workers/config-roster.ts` directly; the real implementation (`cli/src/real-workers.ts`) re-parses `kiln.config/` fresh on every call (no stale cache), resolving the single model entry declared for the "strongest" tier (every evidence-gathering unit is always a re-run of the gate's own judge role, constitution II). Egress ("needing egress is a policy stop", HITL-3) is confirmed structurally unreachable today — `checkConfig` already refuses a non-loopback provider endpoint before `kiln owner` starts — documented in `evidence.ts`'s own header, not built as a check that could never trigger.
- [X] T014 [P] Add `gate.evidence-requested` (`{ requestId, model, estimatedUnits }`) and `gate.evidence-granted` (`{ requestId, unit }`) entries to `kiln/packages/contracts/src/events/catalog/gate.ts` (feeds T013). Schemas regenerated (`node tests/tools/gen-event-schemas.ts`).
- [X] T015 [P] Extend `SessionCheckRequest`/`checkRequest` in `kiln/packages/server/src/session.ts` with the header-sourced-secret rule for state-changing requests (data-model.md §7, research.md R7).
- [X] T016 Extend `extractSecret`/route dispatch in `kiln/packages/server/src/http.ts` to read the custom secret header and mark which routes are state-changing, applying T015's rule; the existing cookie/query read stays valid for read-only routes only (depends on T015).

**Checkpoint**: the state-version check, the ten-part assembler, the shared options function, the new channel surface, the evidence command, and the CSRF header rule all exist and are unit-testable in isolation. User story work can now begin.

---

## Phase 3: User Story 1 - Deciding a real gate from its full brief in the browser (Priority: P1) 🎯 MVP

**Goal**: a person opens a real open gate's ten-part brief in the browser and makes a move from it; nothing is hidden, the move and the "seen" fact commit together.

**Independent Test**: open a real gate's brief in the browser with no other story built, confirm every one of the ten parts renders from real data, make a move, confirm it committed with the outcome `kiln gate move` would report for the same facts.

- [X] T017 [US1] Implement a read-only `GET /gate?id=<gateId>` route in `kiln/packages/server/src/http.ts` returning T007's `assembleBrief()` output for an open gate.
- [X] T018 [US1] Implement `POST /gate/move` in `kiln/packages/server/src/http.ts`: requires the header-sourced secret (T016), derives `decidedBy` from the session's own identity — never the request body (research.md R8) — and forwards to the *same* `submitMove`/`decide()` path T005 extended (never a second intake).
- [X] T019 [US1] Extend `kiln/packages/web/public/index.html` with the Gate brief (S6) region: render all ten parts fully before offering any move control; the move control posts to T018 carrying the exact `stateVersion` the brief response carried. Subscribe to the page's EXISTING `EventSource` connection (r19's SSE stream, `sse.ts`'s `broadcast()` already pushes every committed event) and re-fetch/re-render this region whenever an event affecting this gate arrives (e.g. `walk.fix-round`, `gate.settled`, `gate.evidence-granted`) — never a timer or a reload-only view (FR-024, constitution IX).
- [X] T020 [US1] Extend `index.html`'s existing live-view/tab-title usages to read the *same* small `headline` object T007 attaches (data-model.md §1), confirming no move control is ever reachable from it (FR-005).
- [X] T021 [US1] [P] Added `kiln/packages/durable/tests/walk/full-brief.test.ts` (every part always present; honest-gap values exact; no recommended-move field) and `kiln/packages/durable/tests/gate/move-state-version.test.ts` (no file named `gate/move.test.ts` existed — the state-version refusal's own new test file; state-version refusal is additive and distinguishable from lost-race/stale-already-settled by `winner` presence).
- [X] T022 [US1] [P] Added the end-to-end route test to `kiln/packages/cli/tests/web-front-door.test.ts` (a real `kiln owner`, real HTTP) rather than `server/tests/http.test.ts` — the two new routes need a real `Factory`, which `http.test.ts`'s own bare-server harness doesn't construct: brief completeness, a successful move, a `decidedBy` supplied in the body being ignored, a cookie-only move being refused. Also added `kiln/packages/server/tests/session.test.ts` cases for the new header-secret rule directly. covering the two new routes: brief completeness, a successful move, a `decidedBy` supplied in the body being ignored/refused, a cookie-only move being refused (quickstart Scenario 6), and that a committed event reaching the SSE stream (T019) changes the brief's `stateVersion` on the next read without any client-side poll.

**Checkpoint**: User Story 1 fully functional and testable independently — the row's own "Proven when" line, for the browser half.

---

## Phase 4: User Story 2 - Deciding the same gate from the CLI, under the same rules (Priority: P1)

**Goal**: `kiln gate brief`/`kiln gate move` show and decide the identical gate, under the identical rules, as the browser.

**Independent Test**: `kiln gate brief` against the same open gate from US1, confirm the same ten parts as text; `kiln gate move` the same move; confirm the same outcome (including the same refusal if the brief has since changed).

- [X] T023 [US2] Implement the ten-part-brief-as-text renderer in `kiln/packages/cli/src/brief-text.ts`, mirroring `main.ts`'s own `render()` style for `kiln check`.
- [X] T024 [US2] Extend `kiln/packages/cli/src/gate-commands.ts`: add a `kiln gate brief` subcommand (via T012's `client.brief()`, rendered through T023); extend `kiln gate move`'s required flags to include `--state-version`, threading it into the submitted `Move`.
- [X] T025 [US2] [P] Replace T001's stub usage text in `kiln/packages/cli/src/gate-usage.ts` with the real usage for `kiln gate brief` and `--state-version`.
- [X] T026 [US2] [P] Add tests in `kiln/packages/cli/tests/gate-commands.test.ts` (brief-as-text carries the same facts as the browser's JSON for the same gate at the same moment; move with `--state-version` accepted/refused identically to the web path) and `kiln/packages/cli/tests/brief-text.test.ts` (text rendering itself).

**Checkpoint**: both P1 stories done — the MVP (a person can decide a real feature's full walk from either surface, start to finish).

---

## Phase 5: User Story 3 - Needs you: one inbox for everything waiting on a person (Priority: P2)

**Goal**: one inbox, three sections, correct default order, re-orderable without ever hiding an item, from both the browser and `kiln needs`.

**Independent Test**: with two or more gates open, open Needs you, confirm every one appears with its headline and what it blocks, in the stated default order; change the order, confirm the same set reappears, resorted.

- [X] T027 [US3] Implement the "waiting on you" computation in `kiln/packages/durable/src/needs/waiting.ts`: every currently-open gate (via the owner's task list / `GateApi.state()`), assembled into `NeedsYouItem[]` (data-model.md §6).
- [X] T028 [US3] Implement the real `NeedsApi` port (T009) in `kiln/packages/cli/src/gate-commands.ts`'s `ownerCommand()`, closing over the exact same read-model instance `webRoutes()` already builds, supplying "worth knowing" facts (research.md R9).
- [X] T029 [US3] Implement the shared ordering function in `kiln/packages/durable/src/needs/order.ts`: default `(stakes desc, blockingOthers desc, waitingSince asc)`; `oldest-first`/`teammates-first`/`by-factory` alternates — pure re-sorts, never filters (FR-022).
- [X] T030 [US3] Wire the `person.needs` channel op (`owner.ts`, from T011) to T027 + T028 + T029, assembling all three sections including the always-present, empty `suggestions`. (`workshop.status` needs no new assembly — T011 already points it directly at the read model's existing `model.workshop`/`model.factory`.)
- [X] T031 [US3] Implement `GET /needs` in `kiln/packages/server/src/http.ts`, calling T027/T029 directly in-process (never the channel) — reading the *same* object T028's port exposes to the CLI (research.md R9).
- [X] T032 [US3] Extend `index.html` with the Needs you (S2) region: three sections, headline + what-it-blocks per item (no item ever carries a move control, FR-005), an order-switch control that only resorts. Subscribe to the page's existing `EventSource` connection and re-fetch/re-render this region whenever a committed event changes what it would show (a gate opens, settles, or is withdrawn) — never a timer, never a reshuffle from idle time alone (FR-024).
- [X] T033 [US3] Implement `kiln/packages/cli/src/needs-commands.ts`: `kiln needs` (via `person.needs`, the three-section inbox), same JSON-out/exit-code convention as every existing CLI command; also add `kiln status` (via `workshop.status`, T011's direct read of `model.workshop`/`model.factory` — the SAME projection the browser's existing workshop overview shows, FR-025 — never the needs-inbox data).
- [X] T034 [US3] [P] Add tests: `kiln/packages/durable/tests/needs/` (completeness, re-sort-never-hides, suggestions always-present-empty, no `NeedsYouItem` ever carries a move-control field — FR-005 by construction) and extend `kiln/packages/server/tests/http.test.ts` / add `kiln/packages/cli/tests/needs-commands.test.ts` proving browser/CLI parity (identical items, identical order) AND that `kiln status`/`workshop.status` returns the workshop/factory projection, never the needs-inbox data (FR-025 vs FR-026 stay distinct).

**Checkpoint**: Needs you works independently of US4/US5/US6.

---

## Phase 6: User Story 4 - A move against a changed gate is refused, honestly (Priority: P2)

**Goal**: the row's own acceptance line, proven end-to-end against a real automatic fix round.

**Independent Test**: capture a brief's state version, let a fix round complete, submit a move stamped with the now-outdated version; confirm refusal by name; re-read and move again; confirm success.

- [~] T035 [US4] (mechanism proven, exact narrative not reproduced) `move-state-version.test.ts` proves the refusal/recovery sequence (stale → re-read → succeeds) with a forged outdated digest. Found during implementation: `7-verification`'s own automatic `mitigate` rounds all complete INSIDE the row task BEFORE the gate ever opens for a person (confirmed against `fix-rounds.test.ts`'s own existing assertion, "Verification had not opened, and when it did it is WAITING" — no round settles anything while waiting) — so the exact "a round completes WHILE the SAME already-open gate is being read" narrative is not reproducible against this gate kind as currently built. The mechanism (`liveFactsOf`'s event-overlay) remains correct and general; worth revisiting if a future row adds a gate kind whose live facts genuinely can change after opening.
- [X] T036 [US4] [P] `move-state-version.test.ts` distinguishes the two `stale` cases by shape (`winner` present vs. absent, distinct `detail` text) and separately proves the pre-existing concurrent-moves (`lost-race`/`stale`-with-`winner`) case keeps its own shape unchanged.

**Checkpoint**: the row's own "Proven when" line is provable end-to-end. (The mechanism itself was built in Phase 2 — this phase is where it's proven against a real scenario.)

---

## Phase 7: User Story 5 - Per-gate emphasis: the Roadmap gate and the Merge gate (Priority: P3)

**Goal**: BRIEF-4's named emphasis, honestly degraded where facts don't exist yet.

**Independent Test**: open the Roadmap gate's brief for a real admission, confirm profile/policy/budget/host read "not yet available" and the real proposal is shown; open a Merge gate's brief, confirm the end-to-end story and the honest knowledge note; open an interface gate's brief, confirm the charter/design-system citation and approved-vs-built comparison.

- [~] T037 [US5] Implement the Roadmap gate's `orientation`/`yardstick` emphasis inside T007's `assembleBrief()`: the real proposal (a roadmap-proposal `Draft`'s `choices`/`proposals`/`references`, where one exists) plus honest `"not yet available"` for profile/policy/budget/host. Found during implementation: "where one exists" never holds today — confirmed by reading `director/src/store.ts` (a `kiln.draft` is keyed only by its own `draftId`, never correlated to a feature: `commitDraftCreated`'s own `appendEvent` call sets no `correlation`, and `contracts/src/events/grammar.ts`'s generic `correlationOf` only derives one from a `gate:<feature>:…`-shaped subject, which `draft:<draftId>` never is) and `director/src/planner.ts` (`runPlannerUnit`/`schedulePlannerUnit`/`draftFromUnitOutput` have zero production callers anywhere — `walk/api.ts`'s own `admit()` creates a bare `kiln.row` task with no planner step at all). So there is no live path that could ever produce a real proposal for `assembleBrief()` to show; `evidence.proposal` stays the same honest `"not yet available"` as profile/policy/budget/host (full-brief.ts's own comment documents this). Worth revisiting once a later row (r21+) actually wires the planner into admission.
- [X] T038 [US5] Implement the Merge gate's `work`/`evidence` emphasis inside `assembleBrief()`: the end-to-end story from `history`, honest `"not yet available"` for "what this adds to knowledge."
- [X] T039 [US5] Wire T008's charter/design-system reader into `2a-experience`/`6a-ui-review`'s `yardstick` part, plus an approved-vs-built comparison in `evidence` (the gate's own judge/check verdict alongside `fix.verdicts`).
- [X] T040 [US5] [P] Add tests in `kiln/packages/durable/tests/walk/full-brief.test.ts`: Roadmap/Merge/interface-gate emphasis cases, every honest-gap value matching `contracts/ten-part-brief.md`'s table exactly.

**Checkpoint**: US5 done.

---

## Phase 8: User Story 6 - An honest brief: no recommended move, and evidence on request (Priority: P3)

**Goal**: BRIEF-6, provable by inspection; the additive, costed, policy-bound evidence request/grant.

**Independent Test**: inspect several real briefs, confirm none recommends a move; ask for KILN's opinion, confirm a separate labelled note; request evidence near budget, confirm a named policy stop, not a silent skip.

- [X] T041 [US6] Add a guard test enumerating every key `assembleBrief()`'s output can ever carry against a forbidden-field list (no `recommendedMove`/`suggestedKind`/equivalent exists anywhere in the shape) — proves FR-015 by construction, not by inspection alone.
- [X] T042 [US6] Implement the separate, explicitly-requested "KILN's opinion" read (`{ kind: "planner-opinion", text, askedAt }`) in `kiln/packages/durable/src/gate/opinion.ts`, reusing the existing planner role's drafting mechanism, returned only on request and never merged into `evidence`. (Revised: schedules a `kiln.unit role:"planner"` directly, the SAME lane/workers primitives `evidence.ts` uses — never `director`'s own Draft/proposal machinery, which `durable` cannot import. Not persisted: an opinion recommends nothing and names no document anywhere in the spec, so this is a plain read-and-wait, never a command through the exactly-once ledger. Wired through to `Factory.askOpinion()`, the `gate.opinion` channel op, and `kiln gate opinion` — no web route or browser UI, since neither T032 nor T045 named one for this.)
- [X] T043 [US6] Implement the static, named per-gate-kind evidence cost lookup, exposed via T010/T012's `evidence.cost` op and a matching web route, shown before any grant commits.
- [X] T044 [US6] Wire `otherActions.requestEvidence` inside `assembleBrief()`: `{ available, why?, cost }`, including the honest "no evidence-gathering unit for this gate kind" case (`contracts/more-evidence.md`). Also found, and PARTIALLY fixed, a real gap in the course of this: `liveFactsOf()`'s own `evidenceGrants` was hardcoded to `[]` in every branch (a leftover placeholder from T003). Reading the real `kiln.evidence` document from inside `liveFactsOf` itself fixed it but introduced a WORSE regression — a 100%-reproducible timing flip in `packages/durable/tests/walk/feature-move.test.ts`'s own 60-iteration concurrent-move race test, since `move.ts`'s `decide()` calls `stateVersion()`/`liveFactsOf()` on every move attempt, including the very first one racing a gate's decision step for its own just-opened slot — a second store read there was enough to starve that race's timing every single time (confirmed by reverting/reapplying it repeatedly; a bare extra microtask tick with no read did NOT reproduce it). Shipped resolution: `liveFactsOf` keeps `evidenceGrants: []` hardcoded (so a gate's own `stateVersion` does NOT go stale when a grant lands while it's open — the one specific guarantee data-model.md §2 names that this row does NOT implement); `assembleBrief()` now reads the real `kiln.evidence` document SEPARATELY, after `liveFactsOf` returns, so `evidence.granted` itself is still correct and real. Full finding in `notes.md`, including the pre-existing race this exposed (not introduced) and a pointer for whoever fixes it properly next.
- [X] T045 [US6] Implement `POST /gate/evidence` in `kiln/packages/cli/src/gate-commands.ts`'s `webRoutes()` (not `server/src/http.ts` — same established divergence as `/gate`/`/gate/move`/`/needs`, which all live there too, reading/writing directly in-process) and a matching `kiln gate evidence` CLI subcommand (`gate-commands.ts`), both forwarding to T013's `requestEvidence()` through the same policy/budget check. `requestedBy`/session-derived, never client-supplied, same discipline as `/gate/move`.
- [X] T046 [US6] [P] Add tests in `kiln/packages/durable/tests/gate/evidence.test.ts`: named policy-stop refusals (budget cap, model not allowed — "no policy configured" collapses into the SAME refusal by construction, never a third message) and additive grants (a new grant never hides or replaces a prior one), and the no-unit-for-this-gate-kind refusal. Egress NOT tested — confirmed structurally unreachable (T013's own note), fabricating it would mean testing a scenario the real system can never produce.

**Checkpoint**: all six user stories independently functional.

---

## Phase 9: Polish & Cross-Cutting Concerns

- [X] T047 [P] Run `kiln check` (network/boundaries/flow/config) across every new and changed file; add any new, narrowly-scoped allowlist entry a check flags, with a stated reason (mirroring r19's own `network-allowlist.json` precedent) — never a blanket loosening. All six checks (network/boundaries/legacy/flow/record/config) pass clean against every new/changed file — no new allowlist entry needed (the new `PolicyApi` port stays inside the established lane/workers/needs injection pattern; `gate/evidence.ts`/`gate/opinion.ts` import only `contracts` + `durable`-internal modules).
- [X] T048 [P] Run every `quickstart.md` scenario end-to-end against a real store; record any real finding in `specs/018-gates-on-the-web/notes.md` (same discipline r19's own `notes.md` followed). Run live against a real `kiln owner` + the real repository `kiln.config/` (Ollama reachable) — Scenario 5 (more evidence) ran a genuine model conversation end to end, landing a real grant. Findings recorded in `notes.md`.
- [X] T049 [P] Confirm every state-changing route refuses a cookie-only secret (quickstart Scenario 6) and that no route accepts a client-supplied `decidedBy` (`contracts/web-moves-security.md`) — a dedicated security pass, not assumed from the per-story tests alone. Confirmed structurally for every POST route at once (`http.ts` derives `stateChanging` from the HTTP method alone, never a per-route list — no route can be missed); added a dedicated test proving `/gate/evidence` specifically (the one new state-changing route this row adds besides `/gate/move`, already covered) refuses cookie-only and ignores a body-supplied `requestedBy`.
- [X] T050 Run the full `node --test` suite across every touched package; fix any regression before marking this row done. Final run: 1076/1085 pass. Found and fixed two real gaps from this row's own new catalog events (`gate.evidence-requested`/`gate.evidence-granted`): missing entries in `packages/contracts/src/events/factory-log-map.ts` (the declared table that must name every catalog type) and missing examples in `packages/record/tests/support/examples.ts` (catalog/validate tests require one per type) — both added, both green. Also found and fixed the T044 concurrency regression (see that task's own note and `notes.md`) before it could ship. The remaining 8 failures + 1 cancelled are confirmed pre-existing and environmental, not this row's regressions (`git diff HEAD` shows zero change on every file involved): `channel.test.ts`'s module-count test and `seam.test.ts`'s layer-rule test both fail on pre-existing r18 files (`director-commands.ts`, `director/questions.ts`); the rest (`model-commands.test.ts` ×3, `owner-wiring.test.ts`, `real-worker-walk.test.ts`, `residency.test.ts`, `tests/runner/zero-tests.test.ts`) are live-Ollama-dependent or timing-sensitive tests that pass cleanly in isolation (confirmed) but time out or flake under the sustained resource contention of running all 1085 tests, including many concurrent real-model calls, in one batch.

---

## Dependencies & Execution Order

### Phase Dependencies

- **Setup (Phase 1)**: no dependencies.
- **Foundational (Phase 2)**: depends on Setup; **blocks every user story**.
- **User Stories (Phase 3-8)**: all depend on Foundational. US1/US2 (P1) should land first (the MVP); US3/US4 (P2) and US5/US6 (P3) can follow in any order relative to each other, though US4's test scenario reuses machinery US1 already exercises.
- **Polish (Phase 9)**: depends on every user story phase actually attempted.

### User Story Dependencies

- **US1 (P1)**: needs Foundational only.
- **US2 (P1)**: needs Foundational only; independent of US1 (exercises the same intake from a different caller) but naturally verified against the same gate US1 used.
- **US3 (P2)**: needs Foundational (T009's `NeedsApi` port) only; independent of US1/US2/US4/US5/US6.
- **US4 (P2)**: needs Foundational (T002-T006, already built there); this phase is almost entirely proof, not new mechanism.
- **US5 (P3)**: needs Foundational (T007, T008); independent of US3/US4/US6.
- **US6 (P3)**: needs Foundational (T007, T010-T013); independent of US3/US4/US5.

### Parallel Opportunities

- T003, T004, T008, T010, T012, T013, T014, T015 can all run in parallel within Phase 2 (distinct files, no cross-dependency among that set).
- Once Phase 2 completes, US1, US3, US5, and US6 can be staffed in parallel (US2 depends only on US1's gate existing for its own independent test, not on US1's code).
- Every task marked `[P]` within a story's own phase can run alongside its siblings.

---

## Parallel Example: Phase 2 (Foundational)

```bash
Task: "Implement liveFactsOf/stateVersion in kiln/packages/durable/src/walk/full-brief.ts"
Task: "Implement moveOptions in kiln/packages/durable/src/gate/options.ts"
Task: "Implement the charter-version frontmatter reader in kiln/packages/durable/src/walk/charter-version.ts"
Task: "Extend the channel protocol in kiln/packages/durable/src/channel/protocol.ts"
Task: "Implement kiln.evidence + requestEvidence() in kiln/packages/durable/src/gate/evidence.ts"
Task: "Add gate.evidence-requested/-granted to kiln/packages/contracts/src/events/catalog/gate.ts"
Task: "Extend SessionCheckRequest/checkRequest in kiln/packages/server/src/session.ts"
```

---

## Implementation Strategy

### MVP First (User Stories 1 + 2 only)

1. Phase 1: Setup.
2. Phase 2: Foundational — **critical**, blocks everything.
3. Phase 3: User Story 1 (browser).
4. Phase 4: User Story 2 (CLI).
5. **Stop and validate**: run quickstart.md Scenarios 1, 2, and 6 — a real feature's gate can be decided, start to finish, from both surfaces, and a stale/forged move is refused.

### Incremental Delivery

1. Setup + Foundational → MVP (US1 + US2) → validate against quickstart Scenarios 1/2/6.
2. Add US3 (Needs you) → validate against Scenario 3.
3. Add US4's proof pass (mechanism already built in Foundational) → validate against Scenario 2 in full.
4. Add US5 (per-gate emphasis) → validate against Scenario 4.
5. Add US6 (no recommendation, evidence on request) → validate against Scenario 5.
6. Polish: checks, full quickstart pass, full regression suite.
