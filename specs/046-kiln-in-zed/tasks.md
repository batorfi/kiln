---

description: "Task list for KILN in Zed, part 1 (r44)"
---

# Tasks: KILN in Zed, part 1

**Input**: spec.md, plan.md, research.md, data-model.md, contracts/editor.md, quickstart.md, design/ (approved)

**[P]**: can run in parallel. Paths are under `kiln/` unless they start with `specs/`, `docs/` or `kiln.config/`. Tests come first and must fail first. No test starts the real Zed, uses this repository's own `knowledge/`, or a real KILN home.

## Phase 1: Setup

- [X] T001 Charter 0.10.0 and the approved designs.
- [x] T002 The baseline: whole suite and `npm run check` on `main`'s code, names of failures in `notes.md`.
- [x] T003 [P] A stand-in for Zed in `packages/cli/tests/support/editor.ts`, which writes down its arguments; and a check that no test can start the real one.

## Phase 2: Places (part A, US1)

- [x] T004 Tests, then `place-service.ts`: seal, real path inside the repository, no request with a file name (R2, FR-004).
- [x] T005 Which copy: find out what a factory of Setup knows of its origin; tests, then factory's copy, own copy, named folder (R4, FR-002).
- [x] T006 Tests, then the comparison: same, moved, changed, gone, cannot compare; odd names, links, large files (R3, FR-003).
- [x] T007 Tests, then opening with a list of arguments, finding Zed on macOS and Linux, and its failures (R1, FR-007).
- [x] T008 Routes `/place/open`, `/place/lines` and `kiln editor open`, with their entries in `places.ts` and the lists of the checks.
- [x] T009 `web/public/place.js` with every state of design 2; Explore uses it.
- [x] T010 Knowledge pages, answers, *Code*, concepts and the brief's claims use it too; a test finds places that do not (FR-001).

## Phase 3: Findings with places (part A, US1)

- [x] T011 Tests, then `places` in `submit-verdict`; one that cannot be read never costs the verdict (R5).
- [x] T012 Tests, then the lookup at the judged commit when the verdict is recorded; older verdicts stay readable.
- [x] T013 The role files of code reviewer, UI reviewer and verifier, with their versions.
- [x] T014 The brief on the screen and in the terminal as design 1, with the hint about the factory's copy.
- [x] T015 Trial with a local model: how often does it name a place, and a right one? Result in `notes.md`.
- [x] T016 Security review, suite, notes of part A.

## Phase 4: Other agents (part B, US2)

- [X] T017 Tests, then the tables and the five events; a phrase of a question or an answer is found in none (FR-036).
- [X] T018 Tests, then `agent-service.ts`: allow, change, end, second yes, *Changes* (FR-031, FR-032).
- [x] T019 Tests, then `agent-protocol.ts`: both versions, broken input, nothing but the protocol on standard output, the end (R6).
- [x] T020 Tests, then the lookups: who builds, search, module, calls, territory, status; the same as in the terminal (FR-030, FR-039).
- [x] T021 Tests, then what is held back: rules, restricted pages and paths, secrets, private things, with planted phrases (R8, FR-033 to FR-035).
- [x] T022 Find out whether questions wait for feature work; tests, then `kiln_ask`: only here, one at a time, session deleted (R9, FR-037).
- [x] T023 `kiln mcp` and `kiln agent …`, with their places.
- [x] T024 *Other agents*, *Allow* and one agent, as designs 3, 3b, 3c; keyboard, 390 pixels, dark.
- [x] T025 A played agent asks everything, allowed and not, while permission and rules change (SC-004 to SC-006).
- [x] T026 Time in a repository of 5,000 files (SC-008).
- [x] T027 Security review, suite, notes of part B.

## Phase 5: Tasks (part C, US3)

- [X] T028 Tests, then finding the factory or space from a folder; several, none, a second working copy (R10, FR-012).
- [X] T029 Tests, then `kiln here needs, status, gate, ask, known` with the words of design 5.
- [X] T030 The browser opens a question with the place filled in.
- [X] T031 The tab *Zed* as design 4, with the texts ready to copy (FR-013).
- [X] T032 `docs/editor-zed.md` with all six tasks, the keys and the agent; a test runs every command in it.

## Phase 6: Knowledge bases (part C, US4)

- [X] T033 Tests, then `for-zed`: shows, asks, adds one file, overwrites none; KILN's check passes as before (FR-020, FR-022).
- [X] T034 The page as design 6, and *Open in Zed* for a knowledge base and for specifications.

## Phase 7: The whole

- [X] T035 Every place in every kind of brief, compared with what was cited (SC-001 to SC-003).
- [X] T036 After everything: repository, gates and roadmap are the same (SC-007).
- [X] T037 Quickstart 1 to 8 in a live KILN with a local model; result in `notes.md`.
- [ ] T038 **Needs a yes first**: try an extension for `[[links]]` in Zed (R11). It downloads a program into the person's Zed.
- [X] T039 Security review, suite, PRD, concepts, roadmap, notes; r36 is next.
- [ ] T040 *Needs people*: Quickstart 9 and 10, SC-010, SC-011.

## Order

Phases 1 to 3 are part A, phase 4 is part B, phases 5 to 7 are part C. B does not need A. Within a phase the order is as written.
