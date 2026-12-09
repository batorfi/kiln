# Tasks: Shaping the roadmap together

**Input**: Design documents from `/specs/020-shaping-the-roadmap-together/` (plan.md, spec.md, research.md, data-model.md, contracts/, quickstart.md)

**Tests**: included alongside implementation tasks (this project's own convention — every package carries a `tests/` directory mirroring its `src/`), not as a separate TDD-first phase.

**Organization**: tasks are grouped by user story (spec.md priorities P1/P1/P1/P2/P2/P3) so each can be implemented and independently tested.

## Format: `[ID] [P?] [Story] Description`

All paths are under `kiln/` — this row adds no new top-level package (plan.md's own Project Structure). This row never touches `specs/ROADMAP.md` (research.md R1).

---

## Phase 1: Setup

- [X] T001 [P] Add stub usage lines for the new `kiln roadmap *` command family to `kiln/packages/cli/src/roadmap-usage.ts` (new file) — real, final text added alongside each story's own CLI task, not a separate earlier stub.

**Checkpoint**: nothing below depends on this beyond the file existing.

---

## Phase 2: Foundational (Blocking Prerequisites)

**Purpose**: the shared document kinds, catalog events, and channel surface every story below needs. **No user story's tasks can be verified end-to-end until this phase is done.**

- [X] T002 Extend `DocName` in `kiln/packages/durable/src/store.ts` with `"kiln.roadmap-row"`, `"kiln.roadmap-version"`. **Also added `"kiln.roadmap-session"`** (found during implementation — see T004's own note).
- [X] T003 [P] Add `RoadmapRowDocData`, `RoadmapVersionDocData`, `JourneyCoverageEntry` to `kiln/packages/durable/src/types.ts` (data-model.md §1, §3, §5). Also added `RoadmapSessionDocData` and `RoadmapVersionDocData.rowDigests` (needed for `diffVersions`'s own "changed" row detection, FR-032 — not named in the original data-model.md shape).
- [X] T004 [P] Add `kiln/packages/contracts/src/events/catalog/roadmap.ts`: `roadmap.planner-asked`, `roadmap.synthesis-answered`, `roadmap.alternative-requested` (data-model.md §6). **Found during implementation, a real design bug**: the first draft of these three events inlined each turn's own free text (`text`/`question`/`answer`/`request`) directly on the event — `contracts/src/events/grammar.ts`'s `CONTENT_KEYS`/FR-006 already forbid this (`"answer"` is a named forbidden key); `validate.test.ts`'s own "every catalog type validates" test caught it immediately. Fixed the SAME way `kiln.steer` already solves this for a steering message: added a new `kiln.roadmap-session` document (append-only `turns` array) and a new `RefLocator` kind (`roadmap-session:<id>#<n>`, `contracts/src/events/grammar.ts`); the three events now carry `turnRef`/`turnDigest` (`contentPair("turn")`) instead of the text itself. Also added two more events not in the original plan, for the SAME "everything is recorded" reason every other write in this codebase has one: `roadmap.row-edited` (a direct edit) and `roadmap.version-produced` (a version). Schemas regenerated (`tests/tools/gen-event-schemas.ts`); `factory-log-map.ts`/`record/tests/support/examples.ts`'s exhaustive tables updated for all five new types. data-model.md §6 and contracts/shaping-session.md corrected to match.
- [X] T005 Extend `kiln/packages/durable/src/channel/protocol.ts`. **Revised set of ops** (found during implementation): no `roadmap.brief.edit`/`roadmap.row.pin`/`roadmap.ask-planner` — the brief turns out to be a plain `kiln.config/` file (r17 convention), read/written directly by `cli`/the web route with no owner/channel involvement at all, and pinning is just `roadmap.row.edit`'s own `pinned` field, not a separate op. The real set: `roadmap.row.edit`, `roadmap.rows.list`, `roadmap.versions.list`, `roadmap.versions.diff`, `roadmap.version.produce-after-proposal`, `roadmap.shape`, `roadmap.ask`, `roadmap.alternative` (`proposal.decide`, r18, reused unmodified for accept/reject, exactly as planned).
- [X] T006 Extend `ChannelHandlers` and the dispatch switch in `kiln/packages/durable/src/channel/server.ts` for the eight ops above (see T005). **Found during implementation, the central architectural finding of this row's whole build**: these ops' real logic needs `checkDraft` (`director/src/checks.ts`), and `durable` cannot import `director` (checks/boundaries.json — the dependency runs the other way). Resolved with a new INJECTED PORT, `RoadmapApi` (`durable/src/factory.ts`), the exact same pattern `PolicyApi`/`WorkersApi` already use: `durable` declares the port's TYPE only, `factory.ts`'s own channel dispatch calls `opts.roadmap?.<method>(...)`, and the REAL implementation (`cli/src/roadmap-port.ts`, T022's own file) is built from `director`'s functions and injected at `kiln owner` start-up (`gate-commands.ts`'s existing `startOwner({...})` call). `shape`/`ask`/`alternative` take the FULLY-BUILT `Factory` object itself (needed to schedule and wait on a real `kiln.unit`, r18's own mechanism) — `factory.ts`'s own return value was refactored from an anonymous object literal to a named `const factory: Factory = {...}; return factory;` specifically so its own `serve()` method could reference it by name before it was done being defined (safe: `serve()`'s body only runs later). Every op is ALSO exposed as a plain in-process `Factory` method (`editRoadmapRow`, `roadmapRows`, etc.), mirroring `armDelegation`'s own precedent, so the web server (same process) never needs a channel round trip.
- [X] T007 [P] Extend `ChannelClient` in `kiln/packages/durable/src/channel/client.ts` with matching methods (names follow T005's revised op list: `editRoadmapRow`, `roadmapRows`, `roadmapVersions`, `roadmapDiff`, `produceRoadmapVersionAfterProposal`, `shapeRoadmap`, `askRoadmap`, `alternativeRoadmap`).

**Checkpoint**: the shared doc kinds, catalog events, and channel surface all exist and are unit-testable in isolation — proved end to end over a REAL channel in `cli/tests/roadmap-channel.test.ts` (5 tests, all passing). User story work can now begin.

---

## Phase 3: User Story 1 - Your inputs, read first (Priority: P1) 🎯 MVP

**Goal**: a per-factory roadmap brief the engineer writes directly; every roadmap-proposal planner step reads it first and cites specific entries in its reasons.

**Independent Test**: write a brief with a goal/must-not in tension, run a planner roadmap-proposal step, confirm its draft's reasons cite the specific brief entries by name; confirm an empty brief is accepted, never refused.

- [X] T008 [US1] Implement the roadmap brief. **File location revised** (found during implementation): the logic lives in `kiln/packages/record/src/config/roadmap-brief.ts` (`readRoadmapBrief`/`writeRoadmapBrief`/`writeRoadmapBriefFromYamlText`), not `durable/src/roadmap/brief.ts` — it is a pure `kiln.config/` file operation (no `Services`/store involved at all), exactly the same category as `read.ts`'s role/tiers readers, so it belongs in `record`, which already owns that convention. `durable/src/roadmap/brief.ts` is a thin thirteen-line wrapper (`currentRoadmapBrief(s)`), added only so `Factory.roadmapBrief()` can expose it in-process for the web server — `durable` gained a new `configDir` field (`Services`/`FactoryOptions`) for this, defaulting to the same repo-relative resolution `cli/src/real-workers.ts`'s own `DEFAULT_CONFIG_DIR` already uses. An absent file reads as every field empty (FR-004); an invalid write is refused, previous valid content kept (FR-002).
- [X] T009 [US1] Shape validation lives in the SAME file as T008 (`checkRoadmapBrief`), not a separate `record/src/config/` extension — there was no existing generic validator to extend for a shape this different from the role/tiers/provider/model tree `schema.ts` already covers (research.md R8).
- [X] T010 [US1] **Revised** (found during implementation): the brief does not need to be READ by `durable`/`director` at planner-schedule time at all — `ArtifactRef`'s own contract ("never the referenced content itself") means the planner unit is simply told the real path `kiln.config/roadmap-brief.md` as one of its `inputs`, and reads it itself through its own existing `read-file` tool. `director/src/roadmap/session.ts`'s `scheduleRoadmapProposalUnit` does exactly this.
- [X] T011 [US1] Wired `roadmap.row.edit`-style reads for the brief: **not a channel op** (see T005's note) — `kiln roadmap brief edit`/`show` (`cli/src/roadmap-commands.ts`) and `GET`/`POST /roadmap/brief` (`cli/src/gate-commands.ts`'s `webRoutes()`) call `record/src/config/roadmap-brief.ts` directly. `edit` reads new YAML from stdin (CLI) or a JSON body (web) — both validate before writing (FR-002).
- [X] T012 [US1] **Revised**: no separate `read-model.ts` projection — `Factory.roadmapBrief()` (durable, in-process) IS the projection; the web route calls it directly (`/roadmap/brief`, `webRoutes()`). `index.html` gained S7's own region (a minimal, functional pass — the teal-and-sand design system itself is r55's row, not this one's): "Your inputs" (brief show/edit form), "The roadmap, shaped together" (rows, pin toggle, add/edit form), "Every version checked, kept, and compared" (versions table), "The planner asks / Alternatives" (shape/ask forms), "A pending proposal" (accept/reject form).
- [X] T013 [US1] [P] Add tests: `kiln/packages/record/tests/config/roadmap-brief.test.ts` (9 tests: shape validation, empty-brief acceptance, previous-content preserved on an invalid write, the stdin-YAML path, a hand-edited malformed file throws rather than silently reading as empty).

**Checkpoint**: User Story 1 fully functional and testable independently.

---

## Phase 4: User Story 2 - A shaping session with the planner (Priority: P1)

**Goal**: the planner's own questions, the engineer's questions (record-answered or synthesis), and alternative-roadmap requests are each recorded, in order, as a running log read back as a conversation — no new interactive task kind.

**Independent Test**: have the planner ask a question naming a real brief tension; ask the planner "why is row X before row Y" via both a supported template and an unsupported one; request an alternative and confirm its cost is shown before it runs and it becomes its own separate, checked draft.

- [X] T014 [US2] Implemented `kiln/packages/director/src/roadmap/session.ts` (NOT `durable` — see T006's note; scheduling+waiting on a real `kiln.unit` needs the full `Factory`): `scheduleRoadmapProposalUnit`, `runRoadmapShapeUnit` (the planner-asks path, shape-sniffing a `PlannerQuestion` vs a real `PlannerOutput` — see research.md R10, a documented, pre-existing, inherited gap: no real model conversation can emit either shape yet, identical to r18's own `"work-plan"`/`"split"` kinds, not this row's to close), `ask` (template vs synthesis), `requestAlternative` (cost shown, request recorded, then a fully separate draft+version produced).
- [X] T015 [US2] Extended `kiln/packages/director/src/store.ts` with `commitPlannerAsked`/`commitSynthesisAnswered`/`commitAlternativeRequested` (one more than planned — see T004's note on `roadmap.alternative-requested` needing its own commit function too), each appending the turn's own text to `kiln.roadmap-session` in the SAME commit as its event.
- [X] T016 [US2] Wired `roadmap.shape`/`roadmap.ask`/`roadmap.alternative` (renamed from the plan's own `ask-planner`/`ask`/`alternative` op names — see T005).
- [X] T017 [US2] Implemented `kiln roadmap shape`, `kiln roadmap ask <question>`, `kiln roadmap alternative <request>` CLI subcommands and `/roadmap/shape`, `/roadmap/ask`, `/roadmap/alternative` web routes.
- [X] T018 [US2] **Revised**: no separate session-log projection — the running log is read directly from the committed events (`roadmap.planner-asked`/`roadmap.synthesis-answered`/`roadmap.alternative-requested`/`director.draft-created`/`director.proposal-decided`), same as every other event-sourced view in this codebase; `index.html`'s "The planner asks / Alternatives" region (T012) covers the UI.
- [X] T019 [US2] [P] Add tests: `kiln/packages/director/tests/roadmap/session.test.ts` (6 tests, using the SAME fake-`WorkersApi` precedent `director/tests/planner.test.ts` established) and `kiln/packages/cli/tests/roadmap-channel.test.ts` (5 tests, the real channel round trip).

**Checkpoint**: User Story 2 works independently of US1 beyond reading the same brief; independent of US3-US6.

---

## Phase 5: User Story 3 - Direct edits and pins the planner never silently changes (Priority: P1)

**Goal**: an engineer can add/edit/pin a row directly, taking effect immediately; a planner's proposed change to a pinned or person-owned row is only ever a proposal, reusing r18's `DraftProposal`/`decideProposal` unmodified.

**Independent Test**: write a row directly, have the planner draft a change to it, confirm it is only proposed; pin a planner-authored row, have the planner draft a change to it, confirm the same; accept one proposal and reject another, confirm each outcome.

- [X] T020 [US3] Implemented `kiln/packages/director/src/roadmap/rows.ts`'s `editRoadmapRow` (NOT `durable` — needs `checkDraft` via `produceVersionEffect` in the SAME transaction, see T006's note): writes `kiln.roadmap-row` AND `kiln.draft-target` at `targetRef: "roadmap-row:<id>"` in one commit; no check gates the edit itself (FR-020); also commits `roadmap.row-edited` (T004).
- [X] T021 [US3] Implemented `rowOwnerOf` (`director/src/roadmap/versions.ts`) folding `pinned`/`lastChangedBy` into `rowOwner`, keyed by the SAME `"roadmap-row:<id>"` string a `DraftProposal.targetRef` uses (not a bare row id — `checkDraft`'s own `appliedChanges` check matches on this exact string). `director/src/checks.ts` itself untouched.
- [X] T022 [US3] Wired `roadmap.row.edit`; implemented `kiln roadmap row add/edit/pin/unpin` and `kiln roadmap proposal accept/reject` (the latter calling the EXISTING `proposal.decide` channel op, r18, unmodified, THEN `roadmap.version.produce-after-proposal` as a documented, non-atomic follow-up — `decideProposal` itself can never produce a version, same durable/director boundary as T006) and matching `/roadmap/row` and `/roadmap/proposal` web routes. Added `cli/src/roadmap-port.ts` (the real `RoadmapApi` binding from `director`'s functions, injected at `kiln owner` start-up).
- [X] T023 [US3] Extended `index.html`'s "The roadmap, shaped together" region (rows table with a pin/unpin toggle, add/edit form) and "A pending proposal" region (accept/reject form) — see T012's note on scope (minimal, functional; r55 does the design pass).
- [X] T024 [US3] [P] Add tests: `kiln/packages/director/tests/roadmap/rows.test.ts` (6 tests) including a full end-to-end proposal accept against a real direct-edit row through the UNMODIFIED `decideProposal` (r18) — proving research.md R4's own claim directly, not merely asserted.

**Checkpoint**: User Story 3 works independently of US1/US2/US4-US6.

---

## Phase 6: User Story 4 - Every version checked, kept, and compared (Priority: P2)

**Goal**: every committed edit or redraft produces a new, individually addressable, checked version; two versions can be compared.

**Independent Test**: make three edits, confirm three distinct versions exist; introduce a dependency cycle, confirm that version fails by name while the one before it stays intact; diff two versions and confirm only the changed rows are named.

- [X] T025 [US4] Implemented `kiln/packages/director/src/roadmap/versions.ts`: `produceVersionEffect` (the in-transaction core, takes an already-known row set — lets `rows.ts` fold it into its OWN commit for true atomicity) + `produceVersion` (the standalone, read-then-commit wrapper the proposal-accept follow-up uses, since `decideProposal` cannot itself call `produceVersionEffect`). Builds a SYNTHETIC whole-roadmap `Draft` (`newDraft`, r18, unmodified) to feed `checkDraft` — `checkDraft` itself was never going to accept a bare row list, only a `Draft`-shaped reference set; this is the one way to reuse it unmodified for a non-draft commit (research.md R3). `diffVersions` added (`added`/`removed`/`reordered`/`changed`, the last via a new `rowDigests` field — see T003's note).
- [X] T026 [US4] Wired `produceVersionEffect`/`produceVersion` into all three producers: `rows.ts`'s `editRoadmapRow` (same transaction), `session.ts`'s `requestAlternative` (separate call, tagged `{kind:"draft"}` — re-checks CURRENT rows, since actually applying a draft's own `appliedChanges` to build a hypothetical future state is a separate, unresolved mechanism this row does not need, see session.ts's own comment), and the proposal-accept CLI/web path (`roadmap.version.produce-after-proposal`, a documented non-atomic follow-up to `decideProposal`).
- [X] T027 [US4] Implemented `kiln roadmap version list`/`diff` and `/roadmap` (rows+versions)/`GET` with a client-side diff lookup — `diffVersions` is pure, so the CLI/route just fetches both versions and calls it locally, no separate "diff" computation needed server-side beyond the channel op that lets a separate CLI process reach the owner's own in-memory versions at all.
- [X] T028 [US4] [P] Add tests: `kiln/packages/director/tests/roadmap/versions.test.ts` (8 tests: empty-roadmap pass, a cycle fault names the cycle, a ghost dependency fails, three edits produce three distinct versions, `latestPassingVersion` walks back past a failure, `rowOwnerOf`, `diffVersions` added/removed/reordered/changed).

**Checkpoint**: User Story 4 depends on US3 existing (rows to version) but is otherwise independently testable; independent of US1/US2/US5/US6.

---

## Phase 7: User Story 5 - The Roadmap gate decides exactly the version read (Priority: P2)

**Goal**: gate0's own `stateVersion` reflects the current roadmap for the first time; its brief names a specific passing version; approve is refused if a newer version exists, and never blocked by a pending proposal.

**Independent Test**: assemble a gate0 brief, edit the roadmap, attempt to approve against the stale version (refused), re-read and approve (admits exactly that version), with one proposal still pending throughout (approve still succeeds).

- [X] T029 [US5] Extended `kiln/packages/durable/src/walk/full-brief.ts`'s `liveFactsOf` with an early `gateKey === "gate0"` return. **Found during implementation**: reading the latest version needs `latestPassingVersion`-style logic, which lives in `director` (needs nothing special, but the FUNCTION does) — resolved by adding a SEPARATE, small, deliberately-duplicated READ-ONLY function in `durable/src/roadmap/read.ts` (`latestPassingRoadmapVersion`, reading via `s.store.docs(...)` directly rather than `director`'s own offline-reader version) — reading a committed document needs no `checkDraft`, so this duplication is safe and small, unlike T006's WRITE-side problem which needed the full port. `gate/move.ts`'s existing staleness check (unmodified) starts refusing a stale gate0 move with no further code.
- [X] T030 [US5] Extended `full-brief.ts`'s `assembleBrief` gate0 branch: `evidence.proposal` now names the latest PASSING version's `versionId`/`rowIds`/`ordering`; `evidence.coverage` carries its `coverage` field; `orientation.roadmapVersionId` names the version explicitly (FR-040).
- [X] T031 [US5] **Revised**: no new move-form region needed — the EXISTING move form (unmodified) already carries `stateVersion`; S7's own rows/versions regions (T012/T023) already show the version a gate0 brief would name.
- [X] T032 [US5] [P] Add tests: `kiln/packages/durable/tests/walk/full-brief.test.ts` additions (3 tests: `stateVersion` changes when a row is edited and a stale move is refused; a pending proposal never blocks approve, FR-045; a failing version is never named current, FR-044, walking back to the last passing one).

**Checkpoint**: User Story 5 depends on US3/US4 (a real version to bind to) but its OWN mechanism is independently testable — proved against a REAL factory, not a synthetic version.

---

## Phase 8: User Story 6 - Journey coverage, read from the charter (Priority: P3)

**Goal**: a deterministic coverage map, computed from the experience charter and the roadmap's own rows, flags journeys no row serves — never blocking, never a model call.

**Independent Test**: a roadmap with no row citing `J3`'s step ids shows `J3` uncovered; adding a row citing `J3.2` clears the flag; a row citing a non-existent step id is flagged as a separate defect.

- [X] T033 [US6] Implemented `kiln/packages/director/src/roadmap/coverage.ts`'s `computeCoverage` (NOT `durable` — lives alongside `versions.ts`, which calls it; `durable/src/walk/charter-version.ts` gained an `experienceCharterText()` export for the raw file text, reused here). Parses the charter's own `- J3 **title** — build: J3.1 ... → J3.2 ...` lines; a row's `short` text citing a step id literally covers it; a citation to a step id the charter does not name is a SEPARATE fault (`unknown-journey-step`), not folded into `uncovered` (FR-052).
- [X] T034 [US6] Folded into `index.html`'s versions table (T023) as an "uncovered step(s)" count per version, rather than a wholly separate region — the coverage map itself is already part of each version's own JSON, shown in full via the version data; a dedicated, richer region is left to r55's design pass.
- [X] T035 [US6] [P] Add tests: `kiln/packages/director/tests/roadmap/coverage.test.ts` (5 tests: an uncovered journey is named, a citing row clears it, a fake citation is a separate fault, a missing charter yields nothing, pure/deterministic).

**Checkpoint**: all six user stories independently functional — the row's own acceptance line in full.

---

## Phase 9: Polish & Cross-Cutting Concerns

- [X] T036 [P] Ran `kiln check` (network/boundaries/flow/record/config): all PASS. **Found and fixed one real violation**: `cli/src/roadmap-commands.ts` originally imported `"yaml"` directly to parse `kiln roadmap brief edit`'s stdin — `"yaml"`'s external seam is `onlyIn: ["record"]` (checks/boundaries.json). Fixed by moving the parse+validate+write into a new `record/src/config/roadmap-brief.ts` function, `writeRoadmapBriefFromYamlText`, so `cli` never imports `"yaml"` at all. No allowlist entries needed.
- [X] T037 [P] Ran real end-to-end scenarios against a REAL `kiln owner` subprocess (`cli/tests/web-front-door.test.ts`'s own existing harness, extended with one new test): brief show → edit → show round trip, a row add through the live web front door, `/roadmap` reading the real rows+versions, the no-secret refusal. All passing; no notes.md findings beyond what's already annotated above (this row's "found during implementation" items are folded into this tasks.md directly, following r19's own precedent of annotating in place rather than a separate file when the findings are this closely tied to a specific task).
- [X] T038 Confirmed the new state-changing routes (`/roadmap/row`, `/roadmap/brief` POST, `/roadmap/shape`, `/roadmap/ask`, `/roadmap/alternative`, `/roadmap/proposal`) each derive their actor from the session (`WEB_OPERATOR`, the SAME constant `/gate/move`'s own `decidedBy` already uses), never from the request body — confirmed by direct code reading (every handler passes the literal `WEB_OPERATOR`, never a body field, as the actor/by/decidedBy/askedBy/requestedBy argument).
- [X] T039 Ran the full relevant suite (`contracts`, `record`, `durable`, `director`, `cli` — excluding `tests/proof/` and `real-worker*` files, which need a live Ollama model and are environment-dependent, same exclusion r21's own notes.md already documents): 47+ new tests across 8 new test files, all passing; zero regressions in the existing suite. Two pre-existing failures reconfirmed unrelated to this row by reproducing them identically against a clean `main` worktree: `durable/tests/seam.test.ts`'s `questions.ts` layering violation (dates to r18) and `cli/tests/channel.test.ts`'s `director-commands.ts` boundary check (also pre-existing). `model-commands.test.ts`/`owner-wiring.test.ts` failures in a full-suite run need a live local Ollama model — environment-dependent, not a regression.

---

## Dependencies & Execution Order

### Phase Dependencies

- **Setup (Phase 1)**: no dependencies.
- **Foundational (Phase 2)**: depends on Setup; **blocks every user story**.
- **User Stories (Phase 3-8)**: all depend on Foundational. US1/US2/US3 (P1) can proceed in parallel once Phase 2 lands; US4 depends on US3 (versions need rows to version); US5 depends on US3/US4 (a real version to bind gate0 to); US6 is independent of US4/US5 beyond needing rows to exist (US3).
- **Polish (Phase 9)**: depends on every user story phase actually attempted.

### User Story Dependencies

- **US1 (P1)**: needs Foundational only.
- **US2 (P1)**: needs Foundational + US1's brief (reads it, does not modify its mechanism) — independently testable once T008 exists.
- **US3 (P1)**: needs Foundational only; independent of US1/US2.
- **US4 (P2)**: needs US3 (rows to produce a version from).
- **US5 (P2)**: needs US3/US4 (a real, checked version to name in a gate0 brief).
- **US6 (P3)**: needs US3 (rows to compute coverage against); independent of US4/US5.

### Parallel Opportunities

- T003, T004, T007 ran in parallel within Phase 2 (distinct files, no cross-dependency).
- US1, US2, US3 were staffed sequentially in this build (one engineer, one session) but remain independent as designed.

---

## Implementation Strategy

### What actually shipped vs. the plan's own module placement

The single biggest departure from this file's original plan: almost everything that needs `checkDraft` (`director/src/checks.ts`) lives in `kiln/packages/director/src/roadmap/{rows,versions,coverage,session}.ts`, not `kiln/packages/durable/src/roadmap/*.ts` as first planned — `durable` cannot import `director` (checks/boundaries.json), a constraint the original plan did not account for. `durable`'s own `roadmap/` directory ended up holding only two small, read-only files (`brief.ts`, `read.ts`) that never need `checkDraft`. The channel/CLI/web surface reaches the `director`-layer logic through a new injected port (`RoadmapApi`, `durable/src/factory.ts`), the same pattern `PolicyApi`/`WorkersApi` already established for exactly this kind of cross-layer need.

### Incremental Delivery (as it happened)

1. Setup + Foundational (including the `kiln.roadmap-session` content-discipline fix and the `RoadmapApi` port).
2. US1 (the brief) + US3 (rows/pins, since versions need rows) landed together, both grounded directly in real factory tests.
3. US4 (versions) followed immediately, reusing US3's rows.
4. US2 (the shaping session) added, using the same fake-`WorkersApi` precedent `director/tests/planner.test.ts` set.
5. US5 (gate0 binding) and US6 (coverage) added last, both depending on US3/US4's real rows/versions.
6. Channel integration tests (`cli/tests/roadmap-channel.test.ts`), CLI commands + their own tests, web routes + a minimal S7 region, then one real-subprocess end-to-end test, then polish (`kiln check`, full regression, this file).
