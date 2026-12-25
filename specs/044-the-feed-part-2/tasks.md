---

description: "Task list for the Feed, part 2 (r54)"
---

# Tasks: The Feed, part 2

**Input**: Design documents from `/specs/044-the-feed-part-2/`
**Prerequisites**: plan.md, spec.md, research.md, data-model.md, contracts/feed.md, quickstart.md, design/ (approved)

## Format: `[ID] [P?] [Story] Description`

- **[P]**: can run in parallel (different files, no unfinished dependency)
- **[Story]**: US1–US5

Paths are under `kiln/` unless they start with `specs/`, `docs/`, `.specify/` or `kiln.config/`. Tests are included because the success criteria are proven by them; within a story they are written first and must fail first. Never use this repository's own `knowledge/`, a real KILN home or a person's real folders in a test or a trial.

## Phase 1: Setup

- [X] T001 Charter 0.8.0 and the approved designs: `.specify/memory/experience-charter.md`, `specs/044-the-feed-part-2/design/`.
- [X] T002 Trial with the local model: can it sort? Invented items, two of them with orders to the model. Result in `specs/044-the-feed-part-2/notes.md` (plan, step 1).
- [X] T003 `kiln.config/agents/feed-sorter.md` version 2 as tried in T002, `kiln.config/tiers.yaml` with `feed-sorter: local`, and what `kiln init` writes.
- [X] T004 The baseline: the whole suite in parallel parts and `npm run check` on `main`'s code, failures by name in `notes.md`.

## Phase 2: Foundational (blocks every story)

- [X] T005 Tests, then `packages/workshop/src/store.ts`: the new columns, tables and states; a database of r53 is brought up without loss; `not-now` becomes *put aside* (data-model).
- [X] T006 [P] Tests, then `packages/contracts/src/events/catalog/feed.ts` and `packages/workshop/src/feed-events.ts`: the events of the data model, none with a field that could hold an item's words; old events are still read (FR-060, R10).
- [X] T007 Tests, then `packages/cli/src/feed-service.ts`: one act saved as *sending*, carried out under its own key, then *active*; carried on after a restart; two windows at once (R4, R5; depends on T005).

## Phase 3: User Story 1 — Drop something, see a draft, decide (P1) 🎯 MVP

**Goal**: what is fed gets a draft by itself, and every place there is works and can be taken back as it says.
**Independent test**: quickstart 2 and 3.

### Sorting

- [X] T008 [US1] `packages/bench/tests/feed-session.test.ts` with a played model: every kind of item; a bad answer of each sort; a candidate without words keeps its draft; orders inside an item, and one that closes the mark around it; ended at every kill point; caps (FR-001, FR-002, SC-010).
- [X] T009 [US1] `packages/bench/src/feed-session.ts`, `packages/bench/src/store.ts`, `packages/workshop/src/feed-sort.ts`: the private session and the rules for a draft; gates get short codes that KILN translates back; the step in the factory and `feed.sort-pending` go (R1; depends on T008).
- [X] T010 [US1] `packages/cli/src/bench-port.ts`: the owner looks each minute and after feeding; one at a time; claims between owners; a model elsewhere only when it is set; never what may hold a secret (R2, R3, SC-008).
- [X] T011 [US1] A mixed set is sorted without anybody asking, or says why not; feature work goes first, also with 50 items waiting (SC-002, SC-009; depends on T010).

### Every place, there and back

- [X] T012 [P] [US1] Tests, then `packages/durable/src/gate/feed-evidence.ts`: with title and text, taken back while the gate is open, refused once it is decided; no judge is started (FR-008, FR-012).
- [X] T013 [P] [US1] Tests, then `packages/durable/src/walk/feed-question.ts` and `walk.ts`: a question waits for its step, is taken in the commit that makes the step, once, as quoted material (R11, FR-007).
- [X] T014 [US1] `packages/cli/src/feed-service.ts`: roadmap input found by the item's identifier; a suggestion can be taken back; *not now* creates nothing; without a running factory nothing is recorded as sent (FR-008, FR-009; depends on T007, T012, T013).
- [X] T015 [US1] `packages/cli/src/feed-commands.ts` with its tests: `sort`, `clear`, `settings --sorting`, filters, output for reading, `--json` as in r53, confirmation before others can read; sorting again and turning it off (FR-003, FR-004; contract).
- [X] T016 [US1] What came from an item says so and leads to the original, in the terminal: brief, roadmap inputs, *Needs you* (FR-010).

**Checkpoint**: quickstart 2 and 3 pass in the terminal.

## Phase 4: User Story 2 — Keep it as a note, or make it a candidate (P1)

- [X] T017 [P] [US2] `packages/cli/tests/feed-note.test.ts`: every kind of item; the label *fed*; a file beside the note, unchanged; taken back; changed, linked, promoted or shared since, so it stays; ended in between (FR-020, FR-025).
- [X] T018 [US2] The note in `packages/cli/src/feed-service.ts`; *Note this* uses the same act (R6; depends on T007, T017).
- [X] T019 [P] [US2] `packages/cli/tests/feed-candidate.test.ts`: the exact words are shown first; readiness with and without items in every prepared case; taken back; refused when somebody else worked on it or it is on the roadmap (FR-021 to FR-024, SC-004).
- [X] T020 [US2] The candidate in `packages/cli/src/feed-service.ts` (R7; depends on T007, T019).
- [X] T021 [US2] Privacy: a phrase planted in items is in no event, log, error, factory record or candidate; after one was sent to a gate it is there only (SC-007).

## Phase 5: User Story 3 — Feed from the editor (P2)

- [X] T022 [US3] Tests, then `kiln feed capture --code`: lines, commit, uncommitted changes, a path outside, lines that do not exist (FR-040, R12).
- [X] T023 [US3] `docs/editor-zed.md`: the task and a key for it, with the variables from Zed's own documentation.

**Checkpoint**: quickstart 1 passes, and the first part of the row's proof stands (SC-001). A first pull request is possible here.

## Phase 6: The Feed screen (US1 to US3)

- [ ] T024 Tests, then `packages/cli/src/feed-routes.ts`: the addresses of the contract; the person from the session; two calls with a digest; only known pictures shown, everything else a download (R13).
- [ ] T025 `packages/web/public/s19-feed.{html,js,css}`: list, feeding, files, filters, the page of one item, its trail, taking back, every state of `design/5-states`; nothing is selected beforehand, and each place says what it does (FR-004, FR-006).
- [ ] T026 The candidate's form, choosing a gate and a step, and the settings page, without the folder.
- [ ] T027 `packages/web/public/feed-dialog.js`: *Feed KILN* on every screen that shows it, with the page it was fed from (FR-005).
- [ ] T028 The gate page shows what came from the Feed (FR-012), and the rail shows how many wait.
- [ ] T029 `packages/web/tests/s19-feed.browser.test.ts`: all of it with the keyboard alone, at 390 px, in dark; markup in an item is text; no request to another machine; opens under one second with 1,000 items (FR-011, SC-003, SC-011).

**Checkpoint**: a second pull request is possible here.

## Phase 7: User Story 4 — A folder that feeds (P3)

- [ ] T030 [US4] `packages/workshop/tests/feed-folder.test.ts`: off at first; files from before; slow, renamed, changed, too large, empty, hidden, linked, a folder; 200 at once; a restart; the folder gone; two owners; the folder unchanged with its times; 1,000 files under 100 ms (FR-050 to FR-053, SC-006).
- [ ] T031 [US4] `packages/workshop/src/feed-folder.ts` and the look in `packages/cli/src/bench-port.ts` (R9; depends on T030).
- [ ] T032 [US4] Folders that are refused, by their real place and at every start (FR-054).
- [ ] T033 [US4] `kiln feed settings --folder`, the folder on the settings page, and both settings under *Changes* without the folder's name.

## Phase 8: User Story 5 — Share one item with the team (P3)

- [ ] T034 [US5] Tests, then `packages/team/src/bench.ts` and `packages/cli/src/feed-service.ts`: kind `item`; preview, secret, restricted material, signature; a file refused; an older KILN skips it; the team space unreachable (FR-030 to FR-034, R8).
- [ ] T035 [US5] The team's roadmap, knowledge, claims and rules are the same, byte for byte (SC-005).
- [ ] T036 [US5] `kiln feed share`, the page before sharing, and the item in the team space.

## Phase 9: Polish

- [ ] T037 Security review of the whole change: orders inside items, files, links, addresses, the folder, the session's secret. Nothing of FR-061 was built. Findings and fixes in `notes.md`.
- [ ] T038 Live walk with the local model: quickstart 1 to 7 in a scratch home.
- [ ] T039 [P] Documents: `docs/concepts/the-feed.md` as built with its open questions, `open-decisions.md`, README, PRD note, `s19-feed` sample.
- [ ] T040 The whole suite, the slow files with a local model, `npm run check`, compared with T004. `specs/ROADMAP.md`.
- [ ] T041 A person feeds from Zed, and somebody who has not used the Feed tries it (SC-012).

## Dependencies

- Phase 2 blocks everything. T007 blocks every place an item can go.
- US2 and US3 need only Phase 2 to be built, and US1's sorting to be drafted for.
- Phase 6 needs US1 to US3. US4 and US5 are independent of each other; their pages need Phase 6.

## Parallel work

T005 and T006; T012 and T013; T017 and T019; US4 and US5.

## Order

Phases 1 to 5 first: that is the smallest part that is useful, in the terminal. Then the screen, the folder and sharing.
