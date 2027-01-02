---

description: "Task list for the release of KILN (r32)"
---

# Tasks: The release of KILN

**Input**: spec.md, plan.md, research.md, data-model.md, contracts/commands.md, quickstart.md, design/ (approved)

**[P]**: can run in parallel. Paths are under `kiln/packages/` unless they start with `specs/`, `docs/` or `kiln/`. Tests come first and must fail first. Every test uses scratch home folders and played hosts. Each phase ends with its tests, `npm run check` and one commit.

## Phase 1: Where things lie (part A, US4)

**Goal**: an installed KILN writes nothing into its program, and KILN from source is as it was. **Independent test**: `record/tests/places.test.ts`, `cli/tests/installed.test.ts`.

- [x] T001 [US4] Tests in `record/tests/places.test.ts`, then `record/src/places.ts` and `record/src/release.ts`: from source, installed, `KILN_HOME`, the chosen folder (FR-008 to FR-011, R1).
- [x] T002 [US4] All 25 files take their folders from there: `cli/src/*`, `durable/src/{paths,factory,admin}.ts`, `knowledge/src/{paths,code}.ts`, `server/src/setup/roles.ts`. A test finds any file that works them out itself.
- [x] T003 [US4] `cli/tests/installed.test.ts`: an installed KILN with an empty home and a write-protected program: `doctor`, setup, a factory, a feature to Merge with played models. Not one file of the program changed. What fails is put right (FR-008, FR-009, SC-003).
- [x] T004 [US4] The version in Health and in the file for reporting a fault: `server/src/health/bundle.ts` (FR-011).

## Phase 2: The package (part B, US5)

**Goal**: the same file twice, with nothing in it that does not belong. **Independent test**: `kiln/release/tests/make.test.ts`.

- [x] T005 [US5] Tests, then `kiln/release/look.ts`: allowed places, keys, addresses, paths of a machine, unknown files (FR-027, FR-028).
- [x] T006 [US5] Tests, then `kiln/release/make.ts`: from one commit, the parts of others, order and time, the list with licences, twice the same (FR-026, FR-029).

## Phase 3: Getting it (part C, US1)

**Goal**: one line, and `kiln` works. **Independent test**: `kiln/release/tests/install.test.ts`.

- [x] T007 [US1] Tests, then `kiln/release/install.sh` and `launcher.sh`: what it says, what is missing, the checksum, another system, a `kiln` of somebody else, a terminal that does not know the folder (FR-001 to FR-004, FR-006).
- [x] T008 [US1] Broken off at each step, and run again (FR-005, SC-005).
- [x] T009 [US1] `kiln uninstall` in `cli/src/update-commands.ts` (FR-007).

## Phase 4: A new version (part D, US4)

**Goal**: `kiln update` from GitHub, and everything of the person stays. **Independent test**: `cli/tests/update.test.ts`.

- [x] T010 [US4] A played GitHub in `cli/tests/support/`, then `cli/src/release/github.ts` with its entry in `kiln/checks/network-allowlist.json`: newest, by tag, withdrawn, silent, too large (FR-020, R10).
- [x] T011 [US4] `cli/src/release/{install,versions}.ts`: fetched, checked, unpacked, write-protected, the link, the version before (FR-020, FR-021, R4).
- [x] T012 [US4] `cli/src/release/restart.ts` and the launcher: stop as at Ctrl+C, try the new one, start in place, fall back (R5).
- [x] T013 [US4] `cli/src/release/form.ts`: the number, the copy, the steps, the way back with what would be missing, an older version refuses. With an invented form 2 (FR-021, FR-025, R6).
- [x] T014 [US4] Not while a step runs; "when the step is over" (FR-024).
- [x] T015 [US4] `cli/src/release/source.ts`: forward on `main`, refused with changes or on another branch (FR-023).
- [x] T016 [US4] `kiln update` with all its options, and the weekly look (FR-020 to FR-022).
- [x] T017 [US4] The two events, with examples, schemas and their lines in the log of the first program.
- [x] T018 [US4] `cli/src/update-service.ts`, the addresses, and the page: `web/public/version.html`, `version-page.js`, from p4 and p5. Health leads to it (FR-020 to FR-024, SC-010).

## Phase 5: Finding one's way (part E, US2)

**Goal**: a newcomer types little and is understood. **Independent test**: `cli/tests/{help,pick-factory,credit}.test.ts`.

- [x] T019 [US2] `cli/src/help.ts` from the list of commands: one screen, a word, all; `--version`; no internal number in any help text (FR-011, FR-012).
- [x] T020 [US2] `cli/src/pick-factory.ts`: the only factory, `--in` everywhere, several are named, the nearest word (FR-013, R7).
- [x] T021 [US2] `workers/src/credit.ts` with its entry for the network, and the look before a feature begins, in setup and on the pages, from p7 (FR-015, R9).
- [x] T022 [US2] The skills of the plugin know the new commands: `cli/src/command-list.ts`, `node cli/tests/tools/gen-skills.ts`. An installed KILN is found.

## Phase 6: The demo (part F, US3)

**Goal**: a finished feature to read, without a model. **Independent test**: `cli/tests/demo.test.ts`.

- [x] T023 [US3] `kiln/release/demo.ts`: the tea shop, walked through all twelve gates with played models, invented people and written answers (FR-016, FR-019).
- [x] T024 [US3] The front door that only reads: every address that changes something is refused, held by a test over all addresses (FR-018).
- [x] T025 [US3] `kiln demo`, `--remove`, the offer in setup, the page from p2 and p3. The old demo of r28 goes (FR-017, FR-018).

## Phase 7: The documents (part G, US1, US2)

- [ ] T026 [US2] Five documents in `docs/start/`: getting started, the first feature, costs and where words go, when something goes wrong, the words. **Their text is shown to the person before it counts** (FR-014).
- [x] T027 [US1] The first page `README.md` from p8, and what the line does, step by step (FR-001, FR-006, FR-032).
- [x] T028 [US2] `cli/tests/start-documents.test.ts`: every line in them runs (SC-006).

## Phase 8: The end of building (part H)

- [x] T029 [US5] `kiln/release/try.ts`: the package itself, from nothing to removed (FR-030).
- [x] T030 [US5] `kiln/release/publish.ts`: refused without a trial, without a typed number, and for Claude Code. A draft first (FR-031, R11).
- [x] T031 The pages with the keyboard, at 390 pixels, in dark (SC-011).
- [x] T032 Killed at any moment while it updates: `kiln/release/tests/update-kill.proof.test.ts` (SC-004, SC-005).
- [x] T033 A look for security: what is fetched, unpacked and started.
- [ ] T034 The whole suite, all crash tests, `npm run check`. SETUP-3 in the product requirements. `notes.md`, with what is known to be wrong. The release notes: one file, `RELEASE-NOTES.md`, and `npm run release -- notes` (asked for on 2027-01-02).

## Phase 9: After a yes for each (part I)

- [ ] T035 Push, pull request, merge.
- [ ] T036 Publish 0.1.1, install it with the line on a real Mac.
- [ ] T037 With a person who did not build KILN: SC-001. What they stumble over is written down.
- [ ] T038 Put it right and publish the next version, which is also the first real update.

## Order

A comes before all. B before C, C before D. E and F can go beside D. G needs E and F. H needs all.
**First of use**: phases 1 to 4 alone already give an installed KILN that can be updated.
