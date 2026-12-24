---

description: "Task list for Knowledge on the web (r56)"
---

# Tasks: Knowledge on the web

**Input**: Design documents from `/specs/042-knowledge-on-the-web/`
**Prerequisites**: plan.md, spec.md, research.md, data-model.md, contracts/knowledge.md, quickstart.md

## Format: `[ID] [P?] [Story] Description`

- **[P]**: can run in parallel (different files, no unfinished dependency)
- **[Story]**: US1–US7. T050 to T063 came with the wider scope of 2026-12-24 and stand where they belong

Paths are under `kiln/` unless they start with `specs/`, `docs/`, `.specify/` or `kiln.config/`. Tests are included because the success criteria are proven by them; within a story they are written first and must fail first.

Each story is built for the terminal first (part A). The screen (part B) comes after a person has approved the designs. Never use this repository's own `knowledge/` in a test or a trial.

# Part A: in the terminal

## Phase 1: Setup

- [x] T000 The repair of R1, restricted pages and models elsewhere, on its own branch `fix-restricted-pages` and pull request #45 (FR-026, SC-006).
- [X] T001 When #45 and the repair of the judges (`fix-remote-judges`) are merged: merge `main` into this branch. Run the whole suite in parallel parts and `npm run check`, and record every failure by test name in `specs/042-knowledge-on-the-web/notes.md` as the baseline.

## Phase 2: Foundational (blocks every story)

- [X] T002 [P] Prepared knowledge bases in `packages/knowledge/tests/support/vaults.ts`: factory, workshop and team; fifty pages; one with each flag; the same name in two bases; broken front matter; no title; a link in place of a file; unreadable characters; one with markup, a script and an address. A maker of 5,000 pages (quickstart 2).
- [X] T003 Tests, then `packages/knowledge/src/flags.ts`: `flagsOf(vault, page, {code, findings})` gives `{flag, state, reason}` from `checkDrift`, `checkPageDrift`, `sayStanding`, `checkReviewAges`, `restrictedIn` and the open findings. *Unknown* when code or commit cannot be read; a page that cites no code has no drift flag (R5, FR-010 to FR-012; depends on T001, T002).
- [X] T004 Tests, then `packages/cli/src/labels-port.ts`: gate briefs and `kiln wiki` take their judgement from `flagsOf`. For every prepared page the brief and the terminal say the same (FR-013, SC-002; depends on T003).
- [X] T005 `packages/cli/src/knowledge-service.ts`: which knowledge bases are covered and where they are, what the person may do in each, and who has the role they lack. The factory's copies `workshop/` and `team/` are not listed twice (R7, FR-003; depends on T001).

**Checkpoint**: one page has one judgement, wherever it is named.

## Phase 3: User Story 1 — Find a page and read it (P1) 🎯 MVP

**Goal**: Every page can be found by its words and read with its flags, without a model.
**Independent test**: quickstart 2, parts 1 to 5.

### Tests

- [X] T006 [P] [US1] `packages/knowledge/tests/find.test.ts`: every page is found by a word of its title; all words must occur; case and accents do not matter; the order of R6; at most 50 hits and the number of all; the words around the hit; a broken page is listed with what is wrong and harms no other (FR-001, FR-015, FR-016, SC-001).
- [X] T007 [P] [US1] `packages/knowledge/tests/find.test.ts`: 5,000 pages in under one second (SC-003). A link that leads out of the folder is not followed, and a name that is not in the listing opens nothing (FR-042).
- [X] T008 [P] [US1] `packages/knowledge/tests/concepts-blocks.test.ts`: tables, nested lists, code, quotations and pictures of ordinary pages become blocks; what is not known becomes plain text and is never lost (FR-004).
- [X] T009 [P] [US1] `packages/cli/tests/wiki-search.test.ts`: `kiln wiki search` with `--vault` and `--json`, its exit codes, and that it asks no model and changes no file (FR-017, SC-009).

### Implementation

- [X] T010 [US1] `packages/knowledge/src/find.ts`: list and search over several knowledge bases, read from the files each time. Flags that need git are worked out for the hits shown only (FR-002; depends on T003, T006, T007).
- [X] T011 [US1] `packages/knowledge/src/concepts/blocks.ts`: what ordinary pages need, without changing how a concept is read (depends on T008).
- [X] T012 [US1] `packages/cli/src/knowledge-service.ts`: overview, search, and one page with its links, whether each leads somewhere, sources, flags, findings and path. A concept page says that it belongs to the Concepts screen (FR-006, FR-007; depends on T005, T010, T011).
- [X] T013 [US1] `packages/cli/src/wiki-commands.ts` and `wiki-usage.ts`: `kiln wiki search` (depends on T009, T012).

**Checkpoint**: useful by itself. Knowledge can be searched in the terminal.

## Phase 4: User Story 2 — Ask, and check the answer (P1)

**Goal**: An answer names only pages that exist and were read, says what was left out, and is private to the person who asked.
**Independent test**: quickstart 3, with the played model.

### Tests

- [X] T014 [P] [US2] `packages/bench/tests/knowledge-question.test.ts`: citations of pages that do not exist or were not read are removed and named; no citation left; plain words once, and twice; nothing found; stopped halfway. Each ends in its state of data-model, and no reply is lost (FR-022 to FR-024, SC-004, SC-005).
- [X] T015 [P] [US2] `packages/bench/tests/knowledge-reader.test.ts`: the best hits go in front within a third of the model's context; what was read and held back is counted; with a model elsewhere no planted text of a restricted page is in any request; with one here it is read (FR-026, SC-006).
- [X] T016 [P] [US2] `packages/bench/tests/store.test.ts`: session kind `knowledge` and its table; an older database opens and keeps its data; deleting a question deletes its rounds, sources and answer, and leaves a filed page.
- [X] T017 [P] [US2] `packages/cli/tests/wiki-query.test.ts`: planted text of a question and its answer is nowhere in the factory's store, events, errors or knowledge base; another name than the bench's owner is refused; the model and where it runs are said before anything is sent; the fields of `--json` (FR-020, FR-025, FR-028, SC-007).
- [X] T018 [P] [US2] `packages/cli/tests/wiki-query.test.ts`: a kill before, during and after the reply gives one answer, asked once; work of a feature or gate goes first; a stopped question sends nothing more (FR-021, FR-027).

### Implementation

- [X] T019 [US2] `packages/bench/src/store.ts`: the kind and the table `knowledge_question` (depends on T016).
- [X] T020 [US2] `packages/bench/src/knowledge/reader.ts`: `list-sources`, `search-sources` and `read-source` over the covered bases, using `find.ts` and `restrictedIn` (depends on T010, T015).
- [X] T021 [US2] `packages/bench/src/knowledge/question.ts`: the session's handler, reading the reply, the checks, one more attempt, and the outcome (depends on T014, T019, T020).
- [X] T022 [US2] `kiln.config/agents/keeper.md` version 7 and the same default for new factories: a question is answered from the three reading tools in the form of the contract; the part on ingest is unchanged (R3).
- [X] T023 [US2] `packages/cli/src/bench-port.ts` and `knowledge-service.ts`: wire the handler to the keeper's model, budget and estimate; start, stop, list, show and forget (depends on T021, T022).
- [X] T024 [US2] `packages/cli/src/wiki-commands.ts` and `wiki-usage.ts`: `query`, `questions`, `stop` and `forget`. The old path of `wiki.query` through the channel and `runQuery` goes, and nothing else may still call it (depends on T017, T018, T023).
- [X] T025 [US2] `packages/contracts/src/events/catalog/`, `packages/durable/src/walk/full-brief.ts` with tests: `wiki.query-answered` is no longer written and is still read; a brief lists filed answers and old events (R8). `npm run check` accepts a type that is read only, or says why not.
- [ ] T026 [US2] The old and the new way on the same ten questions, on a scratch copy of a real knowledge base, with a model on this machine. Record what a person who knows it judges right. **With the configured cloud keeper only after the user's yes** (plan, Risks).

**Checkpoint**: `kiln wiki query` is honest and private.

## Phase 5: User Story 3 — Keep a good answer (P2)

**Goal**: An answer becomes a page that says what it is.
**Independent test**: quickstart 4, parts 1 to 3.

### Tests

- [X] T027 [P] [US3] `packages/knowledge/tests/file-answer.test.ts`: the page holds question, answer, citations as links, labels, who filed it and which model wrote it, and never says that a person wrote it. It is restricted when a cited page is. Its line is in `index.md`, and it is found by searching (FR-032).
- [X] T028 [P] [US3] `packages/cli/tests/wiki-file.test.ts`: a taken name, a concept's name, a name that leads out, a changed draft, an answer without a citation, a person without the role, and filing twice: nothing is written, and the reason is said. A kill between page and record gives one page and one event (FR-030, FR-031, FR-035).

### Implementation

- [X] T029 [US3] `packages/knowledge/src/file-answer.ts`: compose the page and its digest; write and commit it under a new name (depends on T027).
- [X] T030 [US3] `packages/contracts/src/events/catalog/`: `wiki.answer-filed` gains optional `feature`, `by`, `digest` and `scope`; schemas regenerated; old events read unchanged.
- [X] T031 [US3] `packages/cli/src/knowledge-service.ts` and `wiki-commands.ts`: draft and file; `kiln wiki file` and `query --file-as` with `--yes`. Factory knowledge needs a Curator (depends on T023, T028, T029, T030).

## Phase 6: User Story 4 — Findings (P2)

**Goal**: A finding leads to its page and can be settled by a person who may.
**Independent test**: quickstart 4, part 4.

- [X] T032 [P] [US4] `packages/cli/tests/wiki-findings.test.ts`: one finding of each kind with its page and date, as in `kiln wiki findings`; settling needs the right and records the name; the page is unchanged; the second person who settles is told (FR-033 to FR-035).
- [X] T033 [US4] `packages/cli/src/knowledge-service.ts`: list and settle, with the role check in one place for terminal and browser (depends on T005, T032).

## Phase 6b: User Story 5 — Give KILN a document (P1)

**Goal**: What `kiln wiki ingest` does can be started, left alone and looked at again, safely.
**Independent test**: story 5, with the played model, in the terminal and through the service.

- [X] T050 [P] [US5] `packages/cli/tests/knowledge-ingest-service.test.ts`: what is said before sending; nothing written without a confirmation; the same files and record as `kiln wiki ingest`; restricted with a keeper elsewhere; a planted secret, too large, no text, a name taken; a failure, a restart and a kill halfway (FR-060 to FR-065, SC-012, SC-013).
- [X] T051 [P] [US5] `packages/cli/tests/feed-commands.test.ts`: first show the fault: an item of several paragraphs routed to `knowledge-page` leaves its whole text in `raw/` (FR-066).
- [X] T052 [US5] `packages/cli/src/knowledge-service.ts`: start an ingest and answer at once; list work from the record; the check for secrets before anything is stored (depends on T005, T050).
- [X] T053 [US5] `packages/cli/src/feed-commands.ts`: hand over the item's text, through the same service (depends on T051, T052).

## Phase 6c: User Story 6 — Write or correct a page (P2)

- [X] T054 [P] [US6] `packages/knowledge/tests/edit-page.test.ts`: a new page and a change; labels; one commit with that page only, while other changes wait on disk; a change made elsewhere; a concept, a source, KILN's own files, a copy, a team page, a name that leads out; a link in place of a file (FR-067 to FR-071, SC-014).
- [X] T055 [US6] `packages/knowledge/src/edit-page.ts` and `packages/cli/src/knowledge-service.ts`: source with digest, preview, save (depends on T011, T054).

## Phase 6d: User Story 7 — Look after the knowledge base (P3)

- [X] T056 [P] [US7] `packages/cli/tests/knowledge-care.test.ts`: lint, maturity, revert and proposing a learning, each through the service and in the terminal on two copies: the same files and record; what a revert would change; a revert that conflicts changes nothing (FR-072 to FR-075, SC-012).
- [X] T057 [P] [US7] `packages/cli/tests/knowledge-rights.test.ts`: every act with and without the role, in the terminal and through the service; the name of who has it is said (FR-077).
- [X] T058 [US7] `packages/cli/src/knowledge-service.ts` and `wiki-commands.ts`: these acts and the one place for rights (depends on T033, T056, T057).

## Phase 7: Proof of part A

- [X] T034 Whole suite compared by name with T001; `npm run check`; quickstart 1 to 4 by hand in the terminal, on scratch knowledge bases. Record what was found in `notes.md`.

# Part B: on the screen

## Phase 8: Designs

- [X] T035 `specs/042-knowledge-on-the-web/design/`: the states of R9 in the approved markup, in light and dark, wide and narrow: hits; a page with each flag; restricted; the question with its model before it is sent; waiting; no answer; unchecked; a citation removed; filing; findings with a page; empty; adding a document, before sending, under way, done and refused; editing, preview and a conflict; a check under way; maturity; taking back; learnings; sending a Feed item. Say whether the charter's regions of S8 change.
- [X] T036 **Needs a person**: approve the designs, and the charter's text if it changes. No screen code before.

## Phase 9: The screen

- [X] T037 Tests, then `packages/cli/src/knowledge-routes.ts`: the routes of the contract. Reads are GET and cause no model call; one POST with a fixed list of acts; the page's secret; 400, 403, 404 and 409 as written there. Nothing of a question or a search is logged (FR-041, FR-042, FR-052; depends on T031, T033).
- [X] T038 [US1] `packages/web/public/s8-knowledge.{html,js,css}`: pages by kind, counts of flags, search, a page with its links and flags, stable addresses. `data/s8-knowledge.js` goes (FR-001 to FR-007, FR-044; depends on T036, T037).
- [X] T039 [US2] The same files: ask, waiting, stop, come back, the answer in each of its states, own questions and deleting one (depends on T038).
- [X] T040 [US3] The same files: the draft, its name, confirm, and who may file (depends on T039).
- [X] T041 [US4] The same files: findings, and settling one (depends on T038).
- [X] T059 [US5] The same files, and `s19-feed.html`: add a document by pasting or choosing a file, confirm, the work and its pages; send a Feed item to the knowledge base (depends on T038, T052, T053).
- [X] T060 [US6] The same files: write, change, preview, save and conflict; text that was not saved stays in the tab (depends on T038, T055).
- [X] T061 [US7] The same files: check, maturity, take back, learnings (depends on T041, T058).
- [X] T062 `packages/cli/tests/knowledge-routes.test.ts`: every command in `wiki-usage.ts` has an act or a route, and fails when a new one has none (FR-076; depends on T059 to T061).
- [X] T042 [P] Links to a page's address from the Concepts screen and gate briefs, where they name a page (FR-005; depends on T038).
- [X] T043 `packages/cli/tests/knowledge-browser.test.ts`: all stories with the keyboard alone, in light and dark, wide and narrow; a page that tries to run a script or fetch an address causes no request; a page changed on disk is shown after a reload; the files are unchanged after everything but filing (FR-040, FR-043, SC-008 to SC-010, SC-012, SC-014; depends on T038–T041, T059–T061).

## Phase 10: Close

- [X] T044 Security review of the row: text from pages and models, paths, the secret, private questions, restricted pages, and that nothing outside the scope was built (FR-050, FR-051). Findings are repaired and listed in `notes.md`.
- [ ] T045 **Needs a person, and a yes for a cloud model**: ten questions on a real knowledge base with the configured keeper. The share judged right is reported, whatever it is (SC-011).
- [ ] T063 **Needs a person**: an engineer who has not used the terminal adds a document and finds its pages (SC-015).
- [X] T046 [P] Documents: the guide on the knowledge base, `packages/cli/src/wiki-usage.ts`, PRD notes on WEB-3 and KNOW-1 to KNOW-6, and what stays open.
- [X] T047 Whole suite compared by name with T001; `npm run check`; the whole quickstart by hand.
- [X] T048 `specs/ROADMAP.md`: close r56 in the same pull request, with its limits.
- [X] T049 **Needs the user's yes**: push and open the pull request.

## Dependencies

- T001 waits for the merge of #45. Phase 2 → stories.
- US1 needs phase 2 only. US2 needs `find.ts` (T010). US3 needs an answer (T023). US4 needs T005 only and can run beside US1 or US2. US5 needs T005 only. US6 needs T011. US7 needs US4.
- Designs (T035) need no code and can be drawn beside phases 4 to 6.
- The screen (T038–T043) needs T036, without exception.
- T045 can come later than the pull request; it is then named as open.

## Parallel opportunities

- US1: T006–T009 together. US2: T014–T018 together. US3: T027 and T028 together.
- T022 beside T019–T021; T025 beside T024 after T017.
- Phase 6 beside phase 4. T042 and T046 beside T043.

## Implementation strategy

1. **First useful version**: phases 1 to 3. Knowledge can be searched in the terminal, and one page has one judgement.
2. **The repair of asking**: phase 4. T026 shows early whether the new way answers worse than the old.
3. **Stop at T036** until a person has approved the designs.
4. **One pull request** at the end. If part B waits long for approval, part A can be merged on its own. Stories 6 and 7 can follow in a second one.
