---

description: "Task list for Knowledge that links itself by meaning (r64)"
---

# Tasks: Knowledge that links itself by meaning

**Input**: spec.md, plan.md, research.md, data-model.md, contracts/related.md, quickstart.md, design/ (approved)

**[P]**: can run in parallel. Paths are under `kiln/packages/` unless they start with `specs/`, `docs/`, `kiln/` or `kiln.config/`. Tests come first and must fail first. Every test uses scratch knowledge bases and played models, and none uses this repository's own knowledge or a real KILN home. Each phase ends with its tests, `npm run check` and one commit.

## Phase 1: Setup

- [x] T001 The five events in `contracts/src/events/catalog/knowledge.ts` with examples in `record/tests/support/examples.ts`; the three documents in `durable/src/{store,types}.ts`.
- [x] T002 [P] An invented base in `knowledge/tests/support/related-base.ts`: 40 pages, 20 planted relations of all six kinds, of which five share hardly a word, and eight pairs that only look alike.

## Phase 2: The section and the likely pages (part A, foundation)

- [x] T003 [P] Tests in `knowledge/tests/related/section.test.ts`, then `knowledge/src/related/section.ts`: the ten phrases and their other direction; reading the section, with lines of a person in it; a line in and out, letter for letter, for files that end with no, one and several line ends, and with front matter or code at the end (R4, FR-001, FR-002, FR-004).
- [x] T004 [P] Tests in `knowledge/tests/related/likely.test.ts`, then `knowledge/src/related/likely.ts` on the measure in `knowledge/src/find.ts`: the best eight, what is left out, a pair asked once, 1,000 pages in under ten seconds (R1).
- [x] T005 The measurement, in the same test: how many of the 20 pairs are picked. At least 18, or the way of picking changes first. The number goes into `specs/050-links-by-meaning/notes.md`. *17 by words; with a first request that shows the model a list of titles, 20.*

**Checkpoint**: the text is pure and tested, and it is known what the model can find at most.

## Phase 3: Asking and deciding (part B, US2)

**Goal**: a relation is found, checked, accepted, turned down and removed. **Independent test**: `knowledge/tests/related/decide.test.ts`.

- [x] T006 [US2] Tests in `knowledge/tests/related/ask.test.ts`, then `knowledge/src/related/ask.ts`: the list and what is named from it, the message to judge, its price in letters, reading twelve broken answers, each check of R3 with its count, a page that gives the model instructions (R2, R3, FR-003).
- [x] T007 [US2] Restricted pages, in the tests of T006: left out before the message is built when the model runs elsewhere, a suggestion only for the restricted page, no name of one in a reason or in words to a reader of an open page (FR-019, SC-006).
- [x] T008 [US2] Tests, then `knowledge/src/related/decide.ts`: accept one and several in one commit, turn down, bring back, remove from both pages, undo; a place that is gone; two people; concepts and reference pages; a finding for "contradicts" (FR-006, FR-009, FR-016, FR-017).
- [x] T009 [US2] Tests, then the file counts: a line taken out in an editor is turned down, a renamed page is followed, a deleted one takes its relations along: `knowledge/src/related/decide.ts` (R4).
- [x] T010 [US2] The operation `wikiRelated` through `durable/src/{factory,types}.ts` and `durable/src/channel/{protocol,client,server}.ts`: the same key twice, only a person, only with the right to write.
- [x] T011 [US2] Tests with a kill at each point in `knowledge/tests/related/related-kill.proof.test.ts`, with the points declared in `knowledge/src/related/decide.ts`, as the private bench declares its own: intention, files, commit, store.

**Checkpoint**: relations work without a page and without anybody adding something.

## Phase 4: What I add finds its place (part C, US1)

**Independent test**: `knowledge/tests/related/after-adding.test.ts`.

- [x] T012 [US1] Tests, then `knowledge/src/related/after-adding.ts`, registered in `cli/src/gate-commands.ts`: each way of adding, only new pages, at most five, nothing found, the model fails and "Look again", pages from before the update stay as they are, workshop pages (R5, FR-007, FR-008, SC-001).
- [x] T013 [US1] Tests, then taking back with all lines and open suggestions, also after accepting and after a second addition: `knowledge/src/take-back.ts` (R6, FR-010, SC-002).
- [x] T014 [US1] Tests, then rewritten pages keep their section: `knowledge/src/{operations,story,edit-page}.ts`; a commit of links is no update in `knowledge/src/vault.ts`; `knowledge/src/link-fix.ts` leaves the section out (R7).

## Phase 5: The whole base (part D, US3)

**Independent test**: `knowledge/tests/related/look.test.ts`.

- [x] T015 [US3] Tests, then the offer in `knowledge/src/related/look.ts`: size, left out, model, likely and most, without asking a model (R9, FR-013).
- [x] T016 [US3] A unit that pays from a look's limit and ends there: `durable/src/{spend,tasks/unit}.ts` (R9, SC-007).
- [x] T017 [US3] Tests, then running: two units for each page, how far it is, stop, go on, leave, the limit, the model fails, another model in the settings, a feature that gets its turn in between: `knowledge/src/related/look.ts` (R8, FR-012, FR-014, FR-015).
- [x] T018 [US3] Tests, then a later look: only new and changed pages, nothing to read, a full one, ten that were turned down (R8, FR-017, FR-018, SC-005).
- [x] T019 [US3] A kill at each point of a look, in `knowledge/tests/related/related-kill.proof.test.ts`; going on after a start in `cli/src/gate-commands.ts` (SC-004).

## Phase 6: Browser and terminal (part E)

- [x] T020 [US2] Tests in `cli/tests/knowledge-service.test.ts`, then what the pages are told, and each act: `cli/src/{knowledge-routes,knowledge-acts,knowledge-service}.ts`, `cli/src/places.ts` (FR-005, FR-011).
- [x] T021 [US2] The page as design l1, with removing: `web/public/s8-knowledge.js` and its styles; `cli/tests/related-browser.test.ts`, with the keyboard, at 390 pixels and in dark (SC-008).
- [x] T022 [US1] Added as design l2, with taking back and "Look again". Same files.
- [x] T023 [US3] Upkeep and the suggestions as designs l3 to l5. Same files.
- [x] T024 [US3] Tests in `cli/tests/wiki-links.test.ts`, then `kiln wiki links` as design l6, and the section in the terminal's page: `cli/src/{wiki-commands,wiki-usage}.ts`.

## Phase 7: The role, and the end (part F)

- [x] T025 The text of `kiln.config/agents/page-linker.md`, read by the person first; `kiln.config/tiers.yaml`; new projects in `server/src/setup/roles.ts` and `delivered-roles.json`; what a project from before is told.
- [x] T026 The trial with a real model, after a yes to its cost: the base of T002, three runs, found and wrong ones counted (SC-003). Notes in `specs/050-links-by-meaning/notes.md`.
- [x] T027 A security review of the diff: text of the model in a page's file, on the screen and in the terminal; restricted pages; instructions in a page.
- [x] T028 The whole suite, the proofs, `npm run check`, pictures of the built pages against the designs, the gate log and `specs/ROADMAP.md`.

## Order

T001 and T002 → T003 and T004 at the same time → T005 → T006, T007 → T008, T009 → T010, T011 → T012 to T014 → T015 to T019 → T020 → T021 to T023, and T024 beside them → T025 → T026 to T028.

The first useful version stands after T014, seen in the files alone; with T020 to T022 a person can use it. The look through a whole base comes on top. All three stories are shipped together.
