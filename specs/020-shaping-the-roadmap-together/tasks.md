# Tasks: Shaping the roadmap together

**Input**: Design documents from `/specs/020-shaping-the-roadmap-together/` (plan.md, spec.md, research.md, data-model.md, contracts/, quickstart.md)

**Tests**: included alongside implementation tasks (this project's own convention — every package carries a `tests/` directory mirroring its `src/`), not as a separate TDD-first phase.

**Organization**: tasks are grouped by user story (spec.md priorities P1/P1/P1/P2/P2/P3) so each can be implemented and independently tested.

## Format: `[ID] [P?] [Story] Description`

All paths are under `kiln/` — this row adds no new top-level package (plan.md's own Project Structure). This row never touches `specs/ROADMAP.md` (research.md R1).

---

## Phase 1: Setup

- [ ] T001 [P] Add stub usage lines for the new `kiln roadmap *` command family to `kiln/packages/cli/src/roadmap-usage.ts` (new file) — real, final text added alongside each story's own CLI task, not a separate earlier stub.

**Checkpoint**: nothing below depends on this beyond the file existing.

---

## Phase 2: Foundational (Blocking Prerequisites)

**Purpose**: the shared document kinds, catalog events, and channel surface every story below needs. **No user story's tasks can be verified end-to-end until this phase is done.**

- [ ] T002 Extend `DocName` in `kiln/packages/durable/src/store.ts` with `"kiln.roadmap-row"`, `"kiln.roadmap-version"`.
- [ ] T003 [P] Add `RoadmapRowDocData`, `RoadmapVersionDocData`, `JourneyCoverageEntry` to `kiln/packages/durable/src/types.ts` (data-model.md §1, §3, §5).
- [ ] T004 [P] Add `kiln/packages/contracts/src/events/catalog/roadmap.ts`: `roadmap.planner-asked`, `roadmap.synthesis-answered`, `roadmap.alternative-requested` (data-model.md §6). Regenerate schemas; update `factory-log-map.ts`/`record/tests/support/examples.ts`'s exhaustive tables (r20/r21's own precedent).
- [ ] T005 Extend `kiln/packages/durable/src/channel/protocol.ts` with `roadmap.brief.edit`, `roadmap.row.edit`, `roadmap.row.pin`, `roadmap.ask-planner`, `roadmap.ask`, `roadmap.alternative` — every new `ChannelRequest`/`ChannelResult` variant this row adds (`proposal.decide`, r18, already exists and is reused unmodified for accept/reject).
- [ ] T006 Extend `ChannelHandlers` and the dispatch switch in `kiln/packages/durable/src/channel/server.ts` for the six new ops; wire placeholder implementations in `kiln/packages/durable/src/factory.ts`'s `serve()`, replaced by each story's own task (T011, T017, T022).
- [ ] T007 [P] Extend `ChannelClient` in `kiln/packages/durable/src/channel/client.ts` with matching methods (`editBrief`, `editRoadmapRow`, `pinRoadmapRow`, `askPlanner`, `askRoadmap`, `requestAlternative`).

**Checkpoint**: the shared doc kinds, catalog events, and channel surface all exist and are unit-testable in isolation. User story work can now begin.

---

## Phase 3: User Story 1 - Your inputs, read first (Priority: P1) 🎯 MVP

**Goal**: a per-factory roadmap brief the engineer writes directly; every roadmap-proposal planner step reads it first and cites specific entries in its reasons.

**Independent Test**: write a brief with a goal/must-not in tension, run a planner roadmap-proposal step, confirm its draft's reasons cite the specific brief entries by name; confirm an empty brief is accepted, never refused.

- [ ] T008 [US1] Implement `kiln/packages/durable/src/roadmap/brief.ts`: read/write `kiln.config/roadmap-brief.md` (contract: roadmap-brief-and-rows.md) — an absent file reads as every field empty (FR-004); an invalid write is refused, previous valid content kept (FR-002).
- [ ] T009 [US1] Extend `kiln/packages/record/src/config/` with the roadmap-brief shape validator (research.md R8), reusing the same generic discipline `checkRole` already established — no second validation code path.
- [ ] T010 [US1] Extend `kiln/packages/director/src/planner.ts`'s caller path (new `kiln/packages/durable/src/roadmap/session.ts`, stubbed here, filled in by T014): a `"roadmap-proposal"` planner step's input includes the CURRENT brief content, read fresh via `brief.ts`, every time.
- [ ] T011 [US1] Wire the real `roadmap.brief.edit` channel op (`factory.ts`) to `brief.ts`; implement `kiln roadmap brief edit`/`kiln roadmap brief show` CLI subcommands and matching `POST`/`GET /roadmap/brief` routes in a new `kiln/packages/cli/src/roadmap-commands.ts`.
- [ ] T012 [US1] Extend `kiln/packages/server/src/read-model.ts` with a `factory.roadmapBrief` projection (the current brief's parsed fields); extend `kiln/packages/web/public/index.html` with S7's **R2 Your inputs** region — a plain form over the brief's own fields, reading/writing through the routes above.
- [ ] T013 [US1] [P] Add tests: `kiln/packages/durable/tests/roadmap/brief.test.ts` (shape validation, empty-brief acceptance, previous-content preserved on an invalid write).

**Checkpoint**: User Story 1 fully functional and testable independently.

---

## Phase 4: User Story 2 - A shaping session with the planner (Priority: P1)

**Goal**: the planner's own questions, the engineer's questions (record-answered or synthesis), and alternative-roadmap requests are each recorded, in order, as a running log read back as a conversation — no new interactive task kind.

**Independent Test**: have the planner ask a question naming a real brief tension; ask the planner "why is row X before row Y" via both a supported template and an unsupported one; request an alternative and confirm its cost is shown before it runs and it becomes its own separate, checked draft.

- [ ] T014 [US2] Implement `kiln/packages/durable/src/roadmap/session.ts`: `scheduleRoadmapProposalUnit` (wraps `schedulePlannerUnit`, r18, unmodified, feeding it the brief per T010), `askPlanner` (schedules a planner step whose output is a `PlannerQuestion`, commits via T015's `commitPlannerAsked`), `ask` (template match → `director/src/questions.ts`'s `answerQuestion`, unmodified, research.md R6; else a new planner step → `commitSynthesisAnswered`), `requestAlternative` (shows the estimated cost, commits `roadmap.alternative-requested`, then calls `draftFromUnitOutput`, r18, unmodified).
- [ ] T015 [US2] Extend `kiln/packages/director/src/store.ts` with `commitPlannerAsked`/`commitSynthesisAnswered`, alongside the existing `commitDraftCreated`/`commitDraftChecked`, same `CommandApi.run` pattern (contract: shaping-session.md).
- [ ] T016 [US2] Wire the real `roadmap.ask-planner`/`roadmap.ask`/`roadmap.alternative` channel ops to `session.ts`.
- [ ] T017 [US2] Implement `kiln roadmap shape ask-planner`, `kiln roadmap ask <question>`, `kiln roadmap shape alternative <request>` CLI subcommands and matching routes in `roadmap-commands.ts`.
- [ ] T018 [US2] Extend `read-model.ts` with a `factory.roadmapSession` projection (ordered turns: planner-asked, synthesis-answered, alternative-requested, draft-created, proposal-decided, interleaved by event order); extend `index.html` with S7's **R3 The planner asks** region.
- [ ] T019 [US2] [P] Add tests: `kiln/packages/durable/tests/roadmap/session.test.ts` (planner question cites real brief entries; a supported-template question commits no event; an unsupported one schedules a synthesis step; an alternative's own draft is separate from the one already in front of the engineer).

**Checkpoint**: User Story 2 works independently of US1 beyond reading the same brief; independent of US3-US6.

---

## Phase 5: User Story 3 - Direct edits and pins the planner never silently changes (Priority: P1)

**Goal**: an engineer can add/edit/pin a row directly, taking effect immediately; a planner's proposed change to a pinned or person-owned row is only ever a proposal, reusing r18's `DraftProposal`/`decideProposal` unmodified.

**Independent Test**: write a row directly, have the planner draft a change to it, confirm it is only proposed; pin a planner-authored row, have the planner draft a change to it, confirm the same; accept one proposal and reject another, confirm each outcome.

- [ ] T020 [US3] Implement `kiln/packages/durable/src/roadmap/rows.ts`: `editRoadmapRow` (add/edit/pin/unpin, contract: roadmap-brief-and-rows.md) — writes `kiln.roadmap-row` AND `kiln.draft-target` at `targetRef: "roadmap-row:<id>"` (research.md R4) in the same commit; no check gates the edit itself (FR-020).
- [ ] T021 [US3] Implement the `CommittedStateSnapshot` builder (in `rows.ts`, used by T025's `versions.ts`) that folds a row's `pinned`/`lastChangedBy` into `rowOwner` as `"person"` when either is true (research.md R3) — `director/src/checks.ts` itself is NOT modified.
- [ ] T022 [US3] Wire the real `roadmap.row.edit`/`roadmap.row.pin` channel ops; implement `kiln roadmap row add/edit/pin` and `kiln roadmap proposal accept/reject` CLI subcommands (the latter a thin wrapper over the EXISTING `proposal.decide` channel op, r18, unmodified) and matching routes.
- [ ] T023 [US3] Extend `index.html` with S7's **R4 The roadmap, shaped together** region: the row list/editor, pin controls, and pending proposals shown with their original/proposed values side by side (accept/reject buttons calling the routes above).
- [ ] T024 [US3] [P] Add tests: `kiln/packages/durable/tests/roadmap/rows.test.ts` (direct edit takes effect immediately; pin respected regardless of origin) and an extension to `kiln/packages/durable/tests/record/proposal.test.ts` proving `decideProposal` works, unmodified, against a real `roadmap-row:<id>` target end to end.

**Checkpoint**: User Story 3 works independently of US1/US2/US4-US6 (it needs only `kiln.roadmap-row`/`kiln.draft-target`/`checkDraft`, all already real by Phase 2).

---

## Phase 6: User Story 4 - Every version checked, kept, and compared (Priority: P2)

**Goal**: every committed edit or redraft produces a new, individually addressable, checked version; two versions can be compared.

**Independent Test**: make three edits, confirm three distinct versions exist; introduce a dependency cycle, confirm that version fails by name while the one before it stays intact; diff two versions and confirm only the changed rows are named.

- [ ] T025 [US4] Implement `kiln/packages/durable/src/roadmap/versions.ts`: `produceVersion` (reads all `kiln.roadmap-row` docs, builds the snapshot via T021, calls `checkDraft` (r18, unmodified) and `coverage.ts`'s `computeCoverage` (T029) in the same commit, writes a new `kiln.roadmap-version`) and `diffVersions` (contract: versions-and-journey-coverage.md).
- [ ] T026 [US4] Wire `produceVersion` as the final step of every commit that changes row content: `rows.ts`'s `editRoadmapRow` (T020), `session.ts`'s `requestAlternative`'s draft commit (T014), and `decideProposal`'s accept path (r18, called via T022's CLI wrapper) — each of the three producers named in data-model.md §3's `producedBy`.
- [ ] T027 [US4] Implement `kiln roadmap version list`/`kiln roadmap version diff <a> <b>` CLI subcommands and matching routes.
- [ ] T028 [US4] [P] Add tests: `kiln/packages/durable/tests/roadmap/versions.test.ts` (a cycle fault is named and the prior version stays intact; three edits produce three addressable versions; diff names only the changed rows).

**Checkpoint**: User Story 4 depends on US3 existing (rows to version) but is otherwise independently testable; independent of US1/US2/US5/US6.

---

## Phase 7: User Story 5 - The Roadmap gate decides exactly the version read (Priority: P2)

**Goal**: gate0's own `stateVersion` reflects the current roadmap for the first time; its brief names a specific passing version; approve is refused if a newer version exists, and never blocked by a pending proposal.

**Independent Test**: assemble a gate0 brief, edit the roadmap, attempt to approve against the stale version (refused), re-read and approve (admits exactly that version), with one proposal still pending throughout (approve still succeeds).

- [ ] T029 [US5] Extend `kiln/packages/durable/src/walk/full-brief.ts`'s `liveFactsOf` with the `gateKey === "gate0"` branch (research.md R2, contract: gate0-binding.md) — reads the latest version's id/checked result into the facts `stateVersion` hashes; `gate/move.ts`'s existing staleness check (lines 100-101) is unmodified and starts working for gate0 for the first time.
- [ ] T030 [US5] Extend `full-brief.ts`'s existing `gateKey === "gate0"` branch in `assembleBrief`: replace `evidence.proposal = "not yet available"` with the latest PASSING version's real content (rows, origins, pending proposals shown); add `evidence.coverage` from that version's `coverage` field (T025).
- [ ] T031 [US5] Extend `index.html`'s existing gate-brief rendering so a gate0 brief shows the version id, row origins, and pending proposals in S7's **R8 Moves** region alongside the ordinary approve control (no new move kind — the existing move form, unmodified, now carries a real `stateVersion`).
- [ ] T032 [US5] [P] Add tests: `kiln/packages/durable/tests/walk/full-brief.test.ts` additions (gate0's `stateVersion` changes when a row is edited; a move against a stale version is refused; an approve with a pending proposal still succeeds and admits exactly the named version's rows — FR-045).

**Checkpoint**: User Story 5 depends on US3/US4 (a real version to bind to) but its OWN mechanism (the `liveFactsOf`/`stateVersion`/`move.ts` wiring) is independently testable against a synthetic version.

---

## Phase 8: User Story 6 - Journey coverage, read from the charter (Priority: P3)

**Goal**: a deterministic coverage map, computed from the experience charter and the roadmap's own rows, flags journeys no row serves — never blocking, never a model call.

**Independent Test**: a roadmap with no row citing `J3`'s step ids shows `J3` uncovered; adding a row citing `J3.2` clears the flag; a row citing a non-existent step id is flagged as a separate defect.

- [ ] T033 [US6] Implement `kiln/packages/durable/src/roadmap/coverage.ts`: `computeCoverage` (research.md R9, contract: versions-and-journey-coverage.md) — parses `.specify/memory/experience-charter.md`'s "Top journeys" section for journey/step ids, matches against each row's `short` text.
- [ ] T034 [US6] Extend `index.html` with S7's **R5 Journey coverage** region, reading the latest version's `coverage` field (already wired by T025/T030).
- [ ] T035 [US6] [P] Add tests: `kiln/packages/durable/tests/roadmap/coverage.test.ts` (an uncovered journey is named; a citing row clears it; a fake step id is a separate, named fault from "uncovered"; computing it commits no event).

**Checkpoint**: all six user stories independently functional — the row's own acceptance line in full.

---

## Phase 9: Polish & Cross-Cutting Concerns

- [ ] T036 [P] Run `kiln check` (network/boundaries/flow/record/config) across every new and changed file; add any narrowly-scoped allowlist entry with a stated reason if needed, mirroring r19-r21's own precedent.
- [ ] T037 [P] Run every `quickstart.md` scenario end-to-end against a real store with a real planner-role unit; record any real finding in `specs/020-shaping-the-roadmap-together/notes.md`, same discipline r19-r21's own notes followed.
- [ ] T038 Confirm every new state-changing route (brief edit, row add/edit/pin, ask-planner, ask, alternative, proposal accept/reject, version diff) refuses a cookie-only secret and ignores a body-supplied actor field — the same dedicated security pass r20/r21's own polish task ran, now covering this row's additions.
- [ ] T039 Run the full `node --test` suite across every touched package (`contracts`, `durable`, `director`, `record`, `cli`, `server`, `web`); fix any regression before marking this row done; check every non-passing result by name against r21's own documented pre-existing-issues list.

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

- T003, T004, T007 can run in parallel within Phase 2 (distinct files, no cross-dependency).
- US1, US2, US3 can be staffed in parallel once Phase 2 completes — US1 touches `roadmap/brief.ts` and config validation; US2 touches `roadmap/session.ts` and `director/store.ts`; US3 touches `roadmap/rows.ts` and the CLI's proposal wrapper. US4/US5/US6 each depend on US3's rows existing but are otherwise independent of each other.
- Every task marked `[P]` within a story's own phase can run alongside its siblings.

---

## Parallel Example: Phase 2 (Foundational)

```bash
Task: "Add RoadmapRowDocData/RoadmapVersionDocData/JourneyCoverageEntry to kiln/packages/durable/src/types.ts"
Task: "Add the roadmap event catalog file (planner-asked/synthesis-answered/alternative-requested)"
Task: "Extend ChannelClient in kiln/packages/durable/src/channel/client.ts"
```

---

## Implementation Strategy

### MVP First (User Story 1 only)

1. Phase 1: Setup.
2. Phase 2: Foundational — **critical**, blocks everything.
3. Phase 3: User Story 1 (the roadmap brief).
4. **Stop and validate**: run quickstart.md Scenario 1 — a planner step reads a real brief and cites it.

### Incremental Delivery

1. Setup + Foundational → MVP (US1) → validate against Scenario 1.
2. Add US2 (shaping session) → validate against Scenario 1's planner-question half.
3. Add US3 (direct edits and pins) → validate against Scenario 2.
4. Add US4 (versions) → validate against Scenario 3.
5. Add US5 (gate0 binding) → validate against Scenario 4.
6. Add US6 (journey coverage) → validate against Scenario 5.
7. Polish: checks, full quickstart pass, full regression suite.
