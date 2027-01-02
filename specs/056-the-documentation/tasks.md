# Tasks: The documentation of KILN

**Input**: spec.md, outline.md, plan.md, research.md, data-model.md, contracts/commands.md, quickstart.md, design/ (approved)

Tests come first and must fail first. Nothing is pushed before a yes. **[P]**: can run in parallel.

## Phase 1: The first page (part A, US1)

- [x] T001 [US1] `docs/site/understand/what-is-an-ai-software-factory.md` in full, with its diagram and its sources.
- [x] T002 [US1] The person reads it and says what the tone should be (FR-009). What they say is written into `docs/site/_writing.md` for all other pages.

## Phase 2: The frame (part B)

- [x] T003 Tests in `kiln/packages/cli/tests/documentation.test.ts`, with six prepared mistakes (FR-026, FR-027, SC-006).
- [x] T004 `docs/site/_config.yml`, `_sass/`, `_includes/`: the theme with KILN's look, light and dark, title lines, the page before and after (FR-003, FR-019, FR-020).
- [x] T005 [P] `kiln/release/draw.ts` and its test: one look for all diagrams (FR-010).
- [x] T006 [P] `.github/workflows/website.yml`: builds with a release or by hand, every step named by its exact version (FR-018, FR-021).
- [x] T007 The website on this Mac after a yes, compared with the designs (SC-007, SC-008).

## Phase 3: Understand, start, concepts (part B, US1, US2)

- [x] T008 [US1] Part 1, the other three pages. Sources are searched, opened and read (FR-008).
- [x] T009 [US2] Part 2, from the five documents of r32, and the first page with its three ways (FR-003, FR-004).
- [x] T010 [US2] Part 3, eight pages.
- [x] T011 The person reads parts 1 to 3.

## Phase 4: Pipeline, product, knowledge (part C, US2)

- [x] T012 [US2] Part 4, seven pages with sequences.
- [x] T013 [US2] Part 5, seven pages.
- [x] T014 [US2] Part 8, eight pages on knowledge bases (FR-028).
- [x] T015 The person reads parts 4, 5 and 8.

## Phase 5: The story (part D, US3)

- [x] T016 [US3] `kiln/release/screens.ts`: the story's workshop with played models, and its pictures (FR-011, FR-015).
- [x] T017 [US3] Part 6, nine pages (FR-014).
- [x] T018 The person reads the story.
- [x] T018a [US2] Two parts of their own, asked for on 2027-01-02: concept engineering with eight pages, experience design with seven. The parts after them move by two in the outline; the part numbers in the tasks below are those from before.
- [x] T018b The person reads these two parts.

## Phase 6: Every day, editors, services, teams (part E, US2)

- [x] T018c [US2] A page on writing the constitution, in part 5, asked for on 2027-01-02. Older pages that said too much about who gets the constitution are corrected.
- [x] T018d Found while writing, and put right (approved by human@batorfi on 2027-01-02 where it changes a rule or a text of an agent): approving the constitution needs the role Decider; the planner is asked to number the journeys of a charter; the texts for Zed and for other agents name the version in use and no number, so that they hold after an update; `kiln wiki search`, `read` and `for-zed` look into the only factory when none is named.
- [x] T018e Found while writing parts 12 and 13, and put right: whoever went through setup could not found or join a team under their own name; a team can begin in an empty repository at an address (`kiln team init --remote`); what a colleague wrote in the team space no longer counts as settings of this workshop; of two claims only the shared paths are named; `kiln team roadmap show` asks for no name; a factory says when the web opens its setting "only on this machine"; `kiln now` and `kiln needs` find the factories of a workshop that was never started; the help names how one more factory is made.
- [x] T019 [US2] Part 7 (now 9), five pages.
- [x] T020 [US2] Part 9, seven pages, Zed in full (FR-029).
- [x] T021 [US2] Part 10, seven services.
- [x] T022 [US2] Part 11, five pages.
- [x] T023 The person reads parts 7, 9, 10 and 11 (now 9 and 11 to 13). Approved by human@batorfi on 2027-01-02, with one thing for after 0.1.1: designs for two forms in the browser, a team at an address and a second factory.

## Phase 7: Architecture and reference (part F, US4)

- [x] T024 [US2] Part 12 (now 14), six pages with six diagrams.
- [x] T025 [US4] `kiln/release/reference.ts` and its test: the commands (FR-016, SC-004). `npm run release -- pages` makes them. Options have a table of their own only where KILN's usage texts explain them one by one.
- [x] T026 [US4] Gates, agents, settings, words, with a test that compares them with KILN (FR-007, FR-017).
- [x] T027 The person reads parts 12 and 13.

## Phase 8: The bundle and the end (part G, US5, US6)

- [x] T028 [US5] Tests, then `kiln/release/bundle.ts`, and `make`, `try` and `publish` with the bundle (FR-022 to FR-024).
- [ ] T029 [US5] The page for AI assistants (FR-025), and the ten questions without and with the bundle (SC-003).
- [x] T030 `docs/start/*` and `docs/editor-zed.md` lead to the new pages; README, the package and `RELEASE-NOTES.md` (FR-004).
- [ ] T031 The whole suite, `npm run check`, a search for names and keys, `notes.md`.

## Phase 9: After a yes for each (part H)

- [ ] T032 Push and pull request. Then merge, with the roadmap row closed.
- [ ] T033 The website is switched on.
- [ ] T034 0.1.1 is made from `main` and tried. The person publishes it.
- [ ] T035 People try it: SC-001, SC-002, SC-009.
