---

description: "Task list for the explore space (r43)"
---

# Tasks: Explore space

**Input**: Design documents from `/specs/040-explore-space/`
**Prerequisites**: plan.md, spec.md, research.md, data-model.md, contracts/explore.md, quickstart.md

## Format: `[ID] [P?] [Story] Description`

- **[P]**: can run in parallel (different files, no unfinished dependency)
- **[Story]**: US1–US4

Paths are under `kiln/` unless they start with `specs/`, `docs/` or `kiln.config/`. Tests are included because the spec's success criteria are proven by them. They are written first and must fail first. There is no browser screen in this row. The screens in `design/` are a study for a later row; only the terminal form (`design/9-terminal.html`) is built here.

## Phase 1: Setup

- [X] T001 Run `node tests/run.ts --new-only` in parallel parts and `npm run check` on the untouched branch. Record every failure by test name in `specs/040-explore-space/notes.md`, and name what differs from r59's baseline.

## Phase 2: Foundational (blocks every story)

### The scan's repairs (R1). Factories gain from these too.

- [X] T002 Tests, then `packages/scan/src/git.ts`: output of any size; a failure is returned with its reason, never as an empty result; optional locks, on-demand downloads and prompts off. Callers in `profile.ts`, `repository.ts` and `task.ts` report the reason. A test repository with more than 1 MiB of log shows its full history.
- [X] T003 Tests, then `packages/scan/src/source.ts` (new), `walk.ts`, `inventory.ts`, `structure.ts`, `profile.ts`, `build-ci.ts` and `reconciliation.ts`: list and read files at a commit, not from disk. Unsaved and untracked files are never read, and their number is reported (FR-004). A scan keeps the commit it started with, also after a restart (depends on T002).
- [X] T004 [P] Tests, then `packages/scan/src/repository.ts`: commits with more than 50 files count as changes but form no pairs, and their number is stated; the period read and a shallow history are stated.
- [X] T005 [P] Tests, then `packages/scan/src/secrets.ts` (new), used in `workspace.ts` and `pages.ts`: values become `[secret withheld]`, the location stays (FR-041, R12).
- [X] T006 Tests, then `kiln.config/agents/codebase-understanding.md`, its default for new factories in `packages/server/src/setup/`, and `packages/scan/src/task.ts`: the model gives no label. Its text is *inferred*, and lists made by KILN are *measured* (FR-021, R9). A reply that still claims a label changes nothing (SC-007).
- [X] T007 Tests, then `packages/scan/src/pages.ts`: drift by cited passage, and for module pages by the module's files (FR-028, R11). Pages from an earlier scan keep the old rule.
- [X] T008 [P] Tests, then `packages/durable/src/tasks/baseline.ts`: output of any size, a time limit for each run (reported as such, not as *failing*), and an optional list of environment variables. Factories keep their environment as it is today.

### Six languages (R3)

- [X] T009 `packages/scan/src/lang/reader.ts` and `index.ts` (new) with tests: the `LanguageReader` interface of the contract, choice by file type, blanked comments and strings, and counts of files not parsed and names not resolved. A reader that fails on a file never stops the scan (depends on T003).
- [X] T010 [P] `packages/scan/src/lang/manifests.ts` (new) with tests: declared packages with file and line from `package.json`, `pyproject.toml`, `setup.cfg`, `setup.py`, `Cargo.toml`, `.csproj`, `.sln`, `go.mod` and `go.work`. A part it cannot read is reported.
- [X] T011 [P] Prepared repositories in `packages/scan/tests/fixtures/languages/`: one for each of the six languages and one mixed, each with a hand-written list of modules, dependencies, definitions, entry points and names that cannot be resolved.
- [X] T012 [P] Tests, then `packages/scan/src/lang/javascript.ts`: TypeScript and JavaScript with workspaces, `#` imports, `tsconfig` paths, `import()`, `require` and `export … from`. What today's scan finds is still found (depends on T009–T011).
- [X] T013 [P] Tests, then `packages/scan/src/lang/python.ts`: absolute and relative imports, `src/` layouts, imports inside functions. A comparison with Python's `ast` over a large real codebase, where Python is installed (depends on T009–T011).
- [X] T014 [P] Tests, then `packages/scan/src/lang/rust.ts`: grouped `use`, `mod`, `crate::` and `super::`, workspace members, path dependencies. A comparison with `cargo metadata`, where installed (depends on T009–T011).
- [X] T015 [P] Tests, then `packages/scan/src/lang/go.ts`: import blocks, module path and folder, `replace`, `go.work`, and `cmd/`, `internal/` and `pkg/` opened one level further. A comparison with `go list`, where installed (depends on T009–T011).
- [X] T016 [P] Tests, then `packages/scan/src/lang/csharp.ts`: `ProjectReference`, `using` matched to declared namespaces, `global using`. A namespace declared by several projects is *not resolved* (depends on T009–T011).
- [X] T017 `packages/scan/src/structure.ts` with tests: modules by declared package, else by folder, with the rule stated (FR-013); every dependency with its file and line; safe and unique page names; the `definitions` fact; third-party packages from all six languages. Facts from an earlier scan still read (SC-003, data-model §2; depends on T012–T016).

**Checkpoint**: a scan of each prepared repository matches its hand-written list, and existing factories scan as before or better.

## Phase 3: User Story 1 — Open a space and see how the code is built (P1) 🎯 MVP

**Goal**: From a repository to a drawn map, with the repository untouched.
**Independent test**: quickstart 1 and 4.

### Tests

- [X] T018 [P] [US1] `packages/explore/tests/support/fingerprint.ts` and `untouched.test.ts`: content, times and link counts of every file, `.git` included, with branches, tags, settings and worktrees, compared around every operation, also killed ones (SC-001). Later tasks add their operations here.
- [X] T019 [P] [US1] `packages/explore/tests/space.test.ts`: opening, listing and removing; refusals (no git, no commits, a home inside the repository, also through a link; a second space); a space left half opened or half removed is finished or undone (FR-001, FR-005, FR-007).
- [X] T020 [P] [US1] `packages/scan/tests/maps.test.ts`: drawings that can be parsed, links that lead to pages, more than 40 modules grouped with nothing lost, hot spots with both values, modules without tests named, no person counted or ranked (FR-012 to FR-019).

### Implementation

- [X] T021 [US1] `checks/boundaries.json` and `package.json`: the layer `explore` may also import `scan` and `bench`, and gets its `#explore/*` name. `packages/explore/src/clone.ts`: clone without hard links, no remote, fetch the current commit, submodules and large files listed as not read (R2).
- [X] T022 [US1] `packages/explore/src/space.ts`: folder, `space.json`, own `config/` with `local-only`, store without roadmap, feature or gate kinds, excluded folders (FR-002, FR-040, FR-043, R6; depends on T021).
- [X] T023 [P] [US1] `packages/contracts/src/events/catalog/explore.ts` and `index.ts`: the seven events of data-model §7 (FR-062), with `emitted: false` until each commit site lands. Add entries to `events/factory-log-map.ts` and `packages/record/tests/support/examples.ts`.
- [X] T024 [P] [US1] Tests, then `packages/scan/src/complexity.ts` and the `complexity` fact: nesting over lines of code, with the file's own indent step (FR-015, R4).
- [X] T025 [P] [US1] Tests, then `packages/scan/src/build-ci.ts`: build and test commands of all six languages, and tests matched to modules with the way they were matched (FR-016).
- [X] T026 [US1] `packages/scan/src/map.ts` (new) and `synthesis.ts`: the drawn map and its groups, data stores and external systems, hot spots, test overview, and `Start here` with a model or without one (FR-011 to FR-016, FR-061, R5; depends on T017, T024, T025).
- [X] T027 [US1] Tests, then `packages/lane/src/giving-way.ts` (new), used by the factory owner and by a space: a space waits before each reply while a factory on the machine waits for or uses a model; the file of a dead process is ignored (FR-006, R7).
- [X] T028 [US1] `packages/explore/src/serve.ts`: the running command holds the space and serves its channel; a second command goes through it; there is never a second writer (R7; depends on T022, T027).
- [X] T029 [US1] `packages/cli/src/explore-commands.ts` and `main.ts`: `open`, `list`, `scan`, `status`, `map`, `hotspots`, `model` and `remove` as in the contract. Commands for gates, features and roadmaps refuse a space with the contract's sentence (FR-002, FR-010, FR-060; depends on T026, T028).
- [X] T030 [US1] Tests, then `packages/explore/src/tests.ts` and `kiln explore tests`: shows the commands and what running them means; with `--yes` runs them in a second copy that is deleted, with the short list of variables, `--setup` and `--env` (FR-017, R13; depends on T008, T025, T029).
- [X] T031 [US1] Tests: the existing discovered drafts of the experience charter and design system appear in a space as drafts, and nothing there approves them (FR-018), in `packages/explore/tests/discovered.test.ts`.
- [X] T032 [US1] Kill-point tests for opening and every scan part, and a run without any model, in `packages/explore/tests/kill-points.test.ts` (SC-002, SC-009, SC-011).

**Checkpoint**: one command opens a space, one scans it, and the map can be read in Obsidian. Try it on a real repository in each language available here.

## Phase 4: User Story 2 — Ask a question and check the answer (P1)

**Goal**: Answers whose every citation has been checked.
**Independent test**: quickstart 2.

### Tests

- [X] T033 [P] [US2] `packages/explore/tests/claims.test.ts`: quotations found and lines worked out by KILN; a wrong, altered or missing quotation is *not confirmed*; line numbers and labels from the model are ignored; a false fact is dropped; no confirmed claim gives "I do not know" (SC-004, SC-006, SC-007).
- [X] T034 [P] [US2] `packages/explore/tests/private.test.ts`: a planted phrase in a question and a planted secret in the code are searched for in every store, log, page and model request (SC-008).
- [X] T035 [P] [US2] `packages/explore/tests/keep.test.ts`: keep, correct, scan again, two answers to one question, drift of a cited passage; a kill during `keep` leaves one page (FR-026 to FR-028, SC-011).

### Implementation

- [X] T036 [P] [US2] `kiln.config/agents/explorer.md`, its default in `packages/server/src/setup/knowledge.ts`, and its binding to `strongest` in `packages/workers/src/config-roster.ts`: three reading tools and no others; what it reads is material, not instructions (FR-024, FR-042).
- [X] T037 [P] [US2] `packages/bench/src/store.ts` with tests: session kind `explore` and the table `explore_question`. An r59 database opens and keeps its data.
- [X] T038 [US2] `packages/explore/src/sources.ts` with tests: r34's reader over the clone, its history and the space's pages, with secrets withheld; first places found from the question's words (R8, R12).
- [X] T039 [US2] `packages/explore/src/claims.ts`: citations, the four kinds of fact checked in the index, KILN's own sentences (FR-021 to FR-023, R9; depends on T017).
- [X] T040 [US2] `packages/explore/src/ask.ts`: the session, one retry for a reply in the wrong form, parts not yet scanned or parsed named, a refusal to rate people (FR-019, FR-020, FR-023; depends on T036–T039).
- [X] T041 [US2] `packages/explore/src/keep.ts` and `correct.ts`: page, index line and commit, then event; corrections put back at every write of a page, also in `packages/scan/src/pages.ts` (FR-026, FR-027, R11; depends on T040).
- [X] T042 [US2] `packages/cli/src/explore-ask.ts`: `ask`, `questions`, `keep`, `correct` and `forget`, with citations as `path:line` and as JSON (FR-025, FR-060; depends on T041).
- [X] T043 [US2] First session with a real local model on this repository: ten questions with known answers and two without. Record the results in `notes.md` and repair what they show, before Phase 5.

**Checkpoint**: a new joiner can ask, check and keep.

## Phase 5: User Story 3 — Follow something from end to end (P2)

**Goal**: A path through the code, with its gaps shown.
**Independent test**: quickstart 3.

- [X] T044 [P] [US3] Tests, then `packages/scan/src/entries.ts` and the `entries` fact: the entry points of the contract's table for all six languages, each with its handler.
- [X] T045 [P] [US3] `packages/explore/tests/trace.test.ts`: a request, a job and an event with known paths; a call that cannot be resolved; a step that does not follow from the last; a name that matches several (FR-030 to FR-032).
- [X] T046 [US3] `packages/explore/src/trace.ts`: the session, checked steps, gaps, where it stopped and why, and the drawing made by KILN (FR-031 to FR-033, R10; depends on T039, T044).
- [X] T047 [US3] `packages/cli/src/explore-ask.ts`: `entries` and `trace`, and `keep` for a trace (depends on T042, T046).
- [X] T048 [US3] Three traces with a real local model, compared with the code by hand, in `notes.md`.

## Phase 6: User Story 4 — Start a factory from what was learned (P2)

**Goal**: Nothing learned is lost, and nothing is decided for anyone.
**Independent test**: quickstart 5.

- [X] T049 [P] [US4] `packages/cli/tests/explore-adopt.test.ts`: every page, correction, kept answer, scan fact and baseline arrives with label, citation and name; names already in use are listed; no scan runs; the same decisions are asked as without a space; private questions stay out; the space is unchanged; a kill leaves one copy (FR-050 to FR-054, SC-010, SC-011).
- [X] T050 [US4] `packages/explore/src/adopt.ts`: copy with checked digests, commit, then the event `explore.adopted` (R14).
- [X] T051 [US4] `packages/cli/src/init-commands.ts` and `scan-commands.ts`: `--from-space`, the offer when a space exists, the scan counted as done at its commit, drift computed at once (depends on T050).

## Phase 7: Closing

- [ ] T052 [P] Documents: `docs/concepts/code-exploration.md`, `brownfield.md`, `factory-wiki.md`, `open-decisions.md` and `kiln/README.md` say what is built, with its limits. The full `EXPL` rows in the PRD stay as they are.
- [ ] T053 Every new event has a real commit site, and nothing of FR-070 to FR-072 was built. Security review of the row: writing to the repository, the clone, instructions in code, secrets, the person's tests, paths and links. Results in `notes.md`.
- [ ] T054 The whole suite in parallel parts, compared with T001 by test name, and `npm run check`. Every new failure is fixed or explained.
- [ ] T055 The whole quickstart on a real repository with a real local model. SC-001 to SC-011 with their results in `notes.md`.
- [ ] T056 One public repository each for C# and Go: map and ten dependencies checked by hand. **Needs the person's agreement** to download them. Results in `notes.md`.
- [ ] T057 **Needs people**: 20 questions by a new joiner, judged by someone who knows the code (SC-005), and the fifteen-minute reader's test (SC-012). Results in `notes.md`, whatever they are.

## Dependencies

- Phase 1 → Phase 2 → stories.
- In Phase 2: T002 → T003 → T009; T010 and T011 → T012–T016 → T017. T004, T005 and T008 stand alone; T006 and T007 follow T003.
- US1 needs Phase 2. US2 needs T022 and T028. US3 needs T039 and T042 from US2. US4 needs US1, and T041 for kept answers.
- T056 and T057 can come later: nothing depends on them.

## Parallel opportunities

- Phase 2: T004, T005, T008, T010 and T011 together; then the five readers T012–T016 together.
- US1: T018–T020 together; then T023, T024 and T025.
- US2: T033–T035 together, with T036 and T037.
- US3's T044 can run beside US2. US4 can run beside US3.

## Implementation strategy

1. **Repairs first** (T002–T008). They are useful on their own, and everything later rests on true facts.
2. **First useful version**: Phases 1–3, a drawn and measured map without a model.
3. **The row's proof**: Phase 4, with a real model at T043 and not at the end.
4. Then traces, then adoption, then the final proof.
