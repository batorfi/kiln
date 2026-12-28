---

description: "Task list for Deep research (r67)"
---

# Tasks: Deep research

**Input**: spec.md, plan.md, research.md, data-model.md, contracts/research.md, quickstart.md, design/ (approved)

**[P]**: can run in parallel. Paths are under `kiln/packages/` unless they start with `specs/`, `docs/`, `kiln/` or `kiln.config/`. Tests come first and must fail first. Every test uses scratch folders, played models, a played search service and sites on this machine. None uses this repository's own knowledge, a real KILN home, the real search or a real model. Each phase ends with its tests, `npm run check` and one commit.

## Phase 1: Setup

- [x] T001 The session kind `deep`, a purse for a session and the stop code `limit` in `bench/src/{store,session-task}.ts`; tests in `bench/tests/session-task.test.ts`.
- [x] T002 [P] Seven events `research.*` in `contracts/src/events/catalog/bench.ts` and two `concept.link-*` in `concept.ts`, with examples in `record/tests/support/examples.ts` and the map in `factory-log-map.ts`.
- [ ] T003 [P] An invented topic in `bench/tests/support/deep.ts`: 24 pages on played sites (industrial, academic, abstract only, behind a login, one that gives the model instructions), a played search service, a played model that answers each step, and planted false quotes.

## Phase 2: Records, brief and plan (part A, foundation)

- [x] T004 Tests in `bench/tests/deep/records.test.ts`, then `bench/src/deep/records.ts`: the tables, the states and their moves, an approved plan that cannot change, versions that cannot change, a step that exists once, dropping (R2, data-model.md).
- [x] T005 Tests in the same file, then the purse: reserve, settle, a reservation left by a kill, the share for writing, a higher limit, searches paid from it (R6, SC-008).
- [x] T006 [P] Tests in `bench/tests/deep/brief.test.ts`, then `bench/src/deep/brief.ts`: three lengths, one to three questions, what is missing, something that looks like a key, restricted notes and pages, a digest (FR-002, FR-003, FR-005, FR-029).
- [x] T007 Tests in `bench/tests/deep/plan.test.ts`, then `bench/src/deep/plan.ts`: sections changed, added, removed and ordered; a question that no section serves; limits, likely cost, what leaves the machine; `local-only`; no key (FR-006 to FR-010).
- [x] T008 Tests in `bench/tests/deep/next.test.ts`, then `bench/src/deep/next.ts`: each state and its next step, two researches, nothing before an approval (FR-009, FR-013).

**Checkpoint**: a research can be begun, planned by hand and approved, and nothing has left the machine.

## Phase 3: Asking and planning (part B, US1 and US2)

**Goal**: KILN asks what is missing and proposes sections. **Independent test**: `bench/tests/deep/ask.test.ts`.

- [ ] T009 [US1] The text of `deep-researcher` is shown to the person. After their yes: `kiln.config/agents/deep-researcher.md`, `kiln.config/tiers.yaml`, `server/src/setup/{roles.ts,delivered-roles.json}`.
- [ ] T010 [US1] Tests in `bench/tests/deep/ask.test.ts`, then `bench/src/deep/{session.ts,steps/ask.ts}`: at most five questions with a reason and a suggestion, a clear brief, answered, taken, skipped, ended; an answer that cannot be read (FR-004).
- [ ] T011 [US1] The factory's pages: which are proposed, restricted ones and code never, one taken out, each at its version in force: `cli/src/deep-pages.ts`, tests in `cli/tests/deep-pages.test.ts` (FR-005a).
- [ ] T012 [US2] Tests, then `bench/src/deep/steps/plan.ts`: sections within the length, each question served, another plan with the person's words (FR-006, FR-007).

## Phase 4: Researching (part C, US3)

**Goal**: findings with their sources, within the limits. **Independent test**: `bench/tests/deep/section.test.ts`.

- [ ] T013 [US3] Tests in `bench/tests/deep/sources.test.ts`, then `bench/src/deep/sources.ts`: academic or industrial with the reason, abstract only, title, authors, date, corrected by a person (FR-017).
- [ ] T014 [US3] Tests in `bench/tests/deep/section.test.ts`, then `bench/src/deep/steps/section.ts`: search words, choice, reading, findings of one source, whether something is missing; planted false quotes are dropped and counted; a page with instructions; only search words and limits on sites reach the search service (R1, R3, FR-010 to FR-012, SC-002, SC-006).
- [ ] T015 [US3] Tests, then limits and going on: sources, searches and dollars; stop, go on, a higher limit, no key, no credit, the month used up; features go first (FR-013 to FR-015).
- [ ] T016 [US3] `bench/tests/deep/deep-kill.proof.test.ts`: a kill at each point of each step; nothing is searched, read or paid for twice (SC-004).
- [ ] T017 [US3] The wiring in `cli/src/bench-port.ts`: the model, the web's permission, the driver at start, after a step and each minute; the usage in the record.

## Phase 5: Writing (part D, US3)

**Goal**: a page of technical prose from the template. **Independent test**: `bench/tests/deep/write.test.ts`.

- [ ] T018 [P] [US3] Tests in `bench/tests/deep/prose.test.ts`, then `bench/src/deep/prose.ts`: findings named, numbers and quotations that no source has, signs of poor prose (R4, FR-011, FR-016a, FR-019).
- [ ] T019 [P] [US3] Tests in `bench/tests/deep/page.test.ts`, then `bench/src/deep/page.ts`: parts, the template in its order, highlights, sources numbered as they are cited, two versions compared (R5, FR-016, FR-016b, FR-017).
- [ ] T020 [US3] Tests in `bench/tests/deep/write.test.ts`, then `bench/src/deep/steps/{write,read-again}.ts`: a chapter, written again once, the second reading, sentences taken out; sections that were not researched (FR-011, FR-014).
- [ ] T021 [US3] Tests, then the summary, three to seven insights, answers with how sure they are, disagreements, what was not found: `bench/src/deep/steps/write.ts` (FR-016b, FR-018).
- [ ] T022 [US3] Tests in `bench/tests/deep/meaning.test.ts`, then `bench/src/deep/steps/meaning.ts`: points with a passage and words of the factory's page, one that speaks against a decision, none; nothing of it in any other part (R7, FR-016c, FR-016d, SC-003b).

## Phase 6: Reviewing and completing (part E, US4)

**Goal**: only what was asked for changes, and a person completes. **Independent test**: `bench/tests/deep/review.test.ts`.

- [ ] T023 [US4] Tests in `bench/tests/deep/review.test.ts`, then `bench/src/deep/{review.ts,steps/revise.ts}`: comments, own words, a revision with and without new sources, each comment answered, all other parts letter for letter, versions, back to an earlier one (FR-021, FR-022, SC-005).
- [ ] T024 [US4] The kind "research" in `knowledge/src/find.ts`, and the name of a page that is written as it is in `knowledge/src/operations.ts` and `cli/src/wiki-port.ts`.
- [ ] T025 [US4] Tests in `cli/tests/deep-complete.test.ts`, then `cli/src/deep-service.ts`: the digest, the right to write, a name that is taken, the warning about names of the factory, a restricted research, the two pages, a kill in between, taking both back (R8, FR-020, FR-023, FR-029).
- [ ] T026 [US4] Linking by meaning after completing, and no line about the factory in the workshop's base: a test in `cli/tests/deep-complete.test.ts` (FR-024, SC-003b).

## Phase 7: Concepts (part F, US5)

**Goal**: a concept leads to the research after a yes. **Independent test**: `cli/tests/deep-concepts.test.ts`.

- [ ] T027 [US5] Tests in `knowledge/tests/concepts/link-version.test.ts`, then `knowledge/src/concepts/{link-version,blocks,set}.ts`: one line more, the same ideas, a second line, a draft that keeps the section, a kill (R9, FR-026).
- [ ] T028 [US5] Tests in `durable/tests/concept-pin.test.ts`, then `linkOnly` in `durable/src/concept/{commands,documents,pin}.ts`: no row, feature or requirement is marked, nothing newer is offered (FR-026).
- [ ] T029 [US5] Tests in `knowledge/tests/concepts/suggest.test.ts`, then `knowledge/src/concepts/suggest.ts`: which concepts belong, none of a team's set, restricted ones, turned down for good, brought back, a draft that is open (FR-025, FR-028, SC-007).
- [ ] T030 [US5] Both sides: the research shows the concepts that lead to it, to people of the factory only (FR-027): `cli/src/knowledge-routes.ts`, test in `cli/tests/deep-concepts.test.ts`.

## Phase 8: Browser and terminal (part G, all stories)

- [ ] T031 [US1] Tests in `cli/tests/deep-commands.test.ts`, then `cli/src/deep-commands.ts` and `kiln concept links`; places in `cli/src/places.ts` (FR-031, d11).
- [ ] T032 [US1] Routes in `cli/src/deep-routes.ts` and `server/src/door/pass-on.ts`: only the author, fields that are known, digests; tests in `cli/tests/deep-routes.test.ts` (FR-020).
- [ ] T033 [US1] [US2] `web/public/s17-research.{js,css}`: d1 to d5 and the states of d10.
- [ ] T034 [US3] [US4] The same: d6, d7 and their states; highlights in the shared renderer of pages.
- [ ] T035 [US5] d8 and d9; the research filter and the merged part under Knowledge; suggestions under Concepts.
- [ ] T036 Tests in `cli/tests/deep-browser.test.ts`: the whole way with the keyboard, at 390 pixels, in the dark; pictures compared with the designs (SC-009).

## Phase 9: Trial, notes and review (part H)

- [ ] T037 One whole way with the installed KILN, a played model and played sites, the browser closed in between.
- [ ] T038 The trial with a real model and the real search. **Asked for first, with its cost.** Five researches of standard length; the person reads them (SC-001, SC-003, SC-003a).
- [ ] T039 `specs/051-deep-research/notes.md`; BENCH-13 in `docs/prd/kiln-prd.md`, as approved with the specification; the guide for users.
- [ ] T040 A review of the whole change for security, read in full: what reaches a model elsewhere, a search word, the record and the workshop's page.
- [ ] T041 The whole suite against the known failures; the roadmap closes the row in the same pull request.

## Order

Phase 2 comes first. Then 3, 4, 5 and 6 follow each other, because each works on what the one before leaves. Phase 7 needs only T024 and can be built beside 4 and 5. Phase 8 needs all of them. T009 needs a yes of the person, and so does T038.
