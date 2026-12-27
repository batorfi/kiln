---

description: "Task list for KILN builds a real feature (r63)"
---

# Tasks: KILN builds a real feature

**Input**: spec.md, plan.md, research.md, data-model.md, contracts/, quickstart.md, design/ (approved)

**[P]**: can run in parallel. Paths are under `kiln/packages/` unless they start with `specs/`, `docs/`, `kiln.config/` or `.specify/`. Tests come first and must fail first. Every test uses scratch projects and played models. No test uses this repository's own knowledge or a real KILN home, starts the real Zed or browser of the person, or runs what a real model wrote outside of containment. Everything stays on `048-the-factory-flow`; nothing is pushed before the last task.

## Phase 1: Setup

- [x] T001 Charter 0.12.0, design system 0.4.0, the flow, the approved designs and the full agent files.

## Phase 2: Steps that can be trusted (part A, foundation)

- [x] T002 Tests, then a step is told of an interruption only after a real one: `workers/src/conversation.ts` (R16, FR-006).
- [x] T003 Tests, then a step that used up its rounds fails with a reason, and roles have their own number of rounds (R16).
- [x] T004 [P] Tests, then `list-files`, `find-in-files` and `edit-file` in `contracts/src/tools.ts` and `workers/src/tools.ts`, inside the copy only, also through links; for the roles that need them in `kiln.config/agents/` (R17).

## Phase 3: A feature begins (part A, US1)

- [x] T005 Tests, then `workshop/src/copies.ts`: a copy and a branch for each feature, a name that is taken, twice after a crash, removed only when nothing is unsaved (R2).
- [x] T006 Tests, then `contracts/src/flow/work.ts`: who works at which gate, with which document and command (FR-004, contract *steps*).
- [x] T007 Tests, then `cli/src/spec-kit.ts`: the installed command in both forms, what is missing, hooks that are named and not run (R4, FR-005).
- [x] T008 Tests, then `durable/src/walk/told.ts` and the event `step.told`: each step gets what the contract says, material apart from instruction (R3, FR-003).
- [x] T009 Tests with a kill at each point, then approving the Roadmap gate creates the feature in the same commit and the gate opens again when it ends: `durable/src/tasks/{roadmap,copy-task}.ts`, `durable/src/walk/{input,walk}.ts`. A walk from before goes on as it was (R1, R22, FR-001).
- [x] T010 Tests, then the limit of cost: reservation, stop before the request, raising it, a crash in between, a model without a price: `durable/src/spend.ts`, `workers/src/conversation.ts` (R11, FR-050, FR-051).
- [x] T011 Tests, then what is missing is said before the approval: `cli/src/feature-start.ts` (FR-002).
- [x] T012 The Roadmap gate's page as design g01, with the limit and what approving begins; in the terminal too.
- [x] T013 Security review of part A, `npm run check`, the suite, notes.

## Phase 4: Documents and answers (part B, US2)

- [x] T014 [P] Tests, then parts of a document and the difference of two rounds: `contracts/src/documents/{parts,compare}.ts` (R5).
- [x] T015 [P] Tests with 20 faulty documents, then `contracts/src/documents/check.ts` (R6, FR-011, SC-003).
- [x] T016 Tests, then the check between writer and gate, two more tries, then a stop: `durable/src/walk/document-check.ts`.
- [x] T017 Tests, then drafts, comments, own words, questions, sent with the move in one commit: `durable/src/gate/answers.ts` (R18, FR-012 to FR-016).
- [x] T018 Tests, then the answers of the writer in the next round, those that are missing, own words that were changed (FR-014, FR-015).
- [x] T019 Tests with a kill at each point, then one commit for each approval, without hooks: `workshop/src/commit.ts` (R10, FR-017).
- [x] T020 The document at the gate as designs g02, g05, g05b, g06: `web/public/document.js`, `gate.html`; keyboard, 390 pixels, dark.
- [x] T021 `kiln gate read|comment|answer|change` as design 5.
- [x] T022 A walk with 12 comments over three rounds, with a restart while comments are written (SC-004). Security review, suite, notes of part B.

## Phase 5: Judges (part C, US3, US5)

- [x] T023 Tests, then author, judge, answer, second look; numbered objections: `contracts/src/flow/engine.ts`, `durable/src/walk/walk.ts` (R14, FR-020).
- [x] T024 Tests, then a reason for each objection that is approved over, shown at every later gate (FR-021).
- [x] T025 Tests, then repairs at Verification follow the real verdict; no verdict is no approval (R15, FR-022, FR-023).
- [x] T026 Tests, then what a judge has not seen, and *look again* (FR-024).
- [x] T027 The pages as designs g03, g04 with drawings that run no script (R19), and `g-moves`.
- [x] T028 Security review, suite, notes of part C.

## Phase 6: Building (part D, US4, US5)

- [x] T029 Tests that try to get out, then `bench/src/spike/contained.ts` with the rules of R8, and the trial of a machine (FR-034, SC-007).
- [x] T030 Tests, then allowing commands, asking again when they change, and the separate command for packages (R9, FR-033).
- [x] T031 Tests, then reading `tasks.md` and the order of tasks, those held back with a failing test (R7, FR-030).
- [x] T032 Tests with a kill at each point, then the loop of building with a commit for each task, two repairs, then a stop: `durable/src/tasks/build-task.ts` (FR-031, FR-032, SC-005).
- [x] T033 Tests, then the ways on after a stop (FR-043).
- [x] T034 Tests, then what the reviewers get: changes, approved documents, output at this commit; start again at the safe commit.
- [x] T035 Tests, then the state of each requirement with its proof (SC of US5, FR-021).
- [x] T036 The pages as designs g07 (with the command for packages added), 3-building, 3-task-stopped, g08, g08b, g09, g10.
- [x] T037 The first whole walk with played models, from the Roadmap gate to Verification. Security review, suite, notes of part D.

## Phase 7: Merging (part E, US7)

- [x] T038 Tests, then the search for keys and private paths in commits and text (FR-036, US7.9).
- [x] T039 Tests with a local "remote" and a played `gh`, then push and one pull request, also after a failure or a crash: `workshop/src/publish.ts` (R12, FR-035, FR-036).
- [x] T040 Tests, then the state on the code host, merged elsewhere, somebody else's commit, main moved on (R13, FR-037, FR-039).
- [x] T041 Tests, then merging the approved commit, and without a code host into the local main branch (FR-038).
- [x] T042 The pages as designs g11, g12, g12b, g12c; `kiln feature merge|publish`.
- [x] T043 Security review, suite, notes of part E.
- [x] T051 Asked for by the user on 2026-12-26, to be done after part E: the screen of the Implementation gate shows all tasks of `tasks.md`, each with its state (not started, in work, completed, stopped), and stays true while KILN builds.

## Phase 8: Seeing, and new projects (part F, US6, US8)

- [x] T044 Tests, then the track with its ten states: `web/public/track.js`; Now, Factories and the gates as designs 1, 1b, 2 (R20, FR-040 to FR-042, SC-006).
- [x] T045 Tests, then setup writes the same agent files and tiers, overwrites none and names newer ones (R21, FR-060).
- [x] T046 The tab Agents as design 4; `kiln now` as design 5; 390 pixels as design 6.
- [x] T047 A scratch project from the Roadmap gate to a merge in the browser alone (SC-001), and a kill at each point (SC-005).
- [x] T048 The same with real models, *after a yes to its estimated cost* (SC-002). Done for $2.50 of the $5 allowed; what it found is in `notes.md`.
- [x] T049 Documents, places of the commands, `quickstart.md` followed step by step, the whole suite and the slow tests. *SC-008 needs people.*
- [x] T050 Push and pull request, *after a yes*.

## Order

Phase 2 before all others. Then A, B, C, D, E in this order; T029 needs nothing and may come earlier. T044 needs only part A.
