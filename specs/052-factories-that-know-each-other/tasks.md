---

description: "Task list for Factories that know of each other (r66)"
---

# Tasks: Factories that know of each other

**Input**: spec.md, plan.md, research.md, data-model.md, contracts/meet.md, quickstart.md, design/ (approved)

**[P]**: can run in parallel. Paths are under `kiln/packages/` unless they start with `specs/`, `docs/` or `kiln/`. Tests come first and must fail first. Every test uses scratch repositories, scratch knowledge bases and played models, and none uses this repository's own knowledge or a real KILN home. Each phase ends with its tests, `npm run check` and one commit.

## Phase 1: Setup

- [X] T001 The seven events in `contracts/src/events/catalog/`, with examples in `record/tests/support/examples.ts`, their schemas and their lines in the factory's log; the documents `kiln.wait` and `kiln.pair` in `durable/src/{store,types}.ts`.

## Phase 2: Turns in a knowledge base (part A, US3)

**Goal**: what several processes write at once is all kept. **Independent test**: `knowledge/tests/turns.test.ts`.

- [X] T002 [US3] The trial of the specification as a test in `knowledge/tests/turns.test.ts`: four processes, 60 pages, one base. It must lose pages first.
- [X] T003 [US3] Tests in `durable/tests/turns.test.ts`, then `durable/src/turns.ts`: one holder over several processes, order within one, a turn inside a turn, free after a kill, held while memory is cleaned up, who has it (R8, FR-016, FR-017).
- [X] T004 [US3] `inTurn` in `knowledge/src/vault.ts` on it. Page, list and commit in one turn at each place that writes: `knowledge/src/{operations,story,file-answer,edit-page,reference,link-fix,take-back,workshop-pin,team-pin}.ts`, `knowledge/src/related/`, `knowledge/src/concepts/`, `scan/src/pages.ts`, `explore/src/{keep,adopt}.ts`, `cli/src/{knowledge-ingest,scan-service,foundation-service,concept-team}.ts`. A test looks for a place that commits outside of a turn.
- [X] T005 [US3] Tests, then the list of what is half written, putting it back, and Git's own lock: `knowledge/src/vault.ts`. What a person changed stays (R9, FR-018, FR-019).
- [X] T006 [US3] A kill at each point of a turn in `knowledge/tests/turn-kill.proof.test.ts` (SC-004).
- [X] T007 [US3] Tests, then two keepers on one page: both texts are kept, `knowledge/src/operations.ts` (R9).
- [X] T008 [US3] Tests, then pages that are missing in the list, once for each process and base, with their number in the record: `knowledge/src/index-lines.ts` (FR-020).
- [X] T009 [US3] T002 ten times over (SC-003). The numbers go into `specs/052-factories-that-know-each-other/notes.md`.

**Checkpoint**: this part helps without the others.

## Phase 3: The board and the meetings (part B, foundation for US1, US2 and US4)

- [ ] T010 [P] Tests in `contracts/tests/meetings.test.ts`, then `contracts/src/meetings.ts`, pure: files, patterns, folders as remarks, documents left out, no warning, restricted features; the ten pairs (R3, FR-002, SC-001).
- [ ] T011 [P] Tests in `workshop/tests/board.test.ts`, then `workshop/src/board.ts`: rows, one project in two clones, two projects from one template, a retired factory, a circle of waits refused in one transaction, the change counter (R1, R2, R4, SC-006).
- [ ] T012 Tests, then telling the board: `durable/src/walk/meet.ts` and the port in `durable/src/types.ts`, `cli/src/feature-start.ts` and `server/src/board-port.ts`: at each gate, each commit of a task, each stop, at the end and at a start (FR-001, FR-007).
- [ ] T013 `workshop/src/overlap.ts`, its test, its call in `server/src/supervisor/supervisor.ts` and its operation on the workshop's channel are taken out. Old events stay readable.

## Phase 4: I hear early (part C, US1)

**Goal**: a person hears of a meeting at the gate, and can let the feature wait. **Independent test**: `durable/tests/walk/wait.test.ts`.

- [ ] T014 [US1] Tests, then `meets` and `underWay` in the briefs of Roadmap, Architecture, Work plan and Merge: `durable/src/walk/{meet,full-brief}.ts`. It is no part of the state that a decision is bound to (FR-003, FR-004).
- [ ] T015 [US1] Tests, then `durable/src/walk/wait.ts` and the operations `gateWait` and `gateWaitEnd` through `durable/src/{factory,types}.ts` and `durable/src/channel/`: who may, each way it ends, a decision ends it, a circle, a restart (R4, FR-005, FR-006).
- [ ] T016 [US1] Tests, then `durable/src/needs/waiting.ts`: a gate that waits is not under "Needs you", and is again afterwards, with what happened.
- [ ] T017 [US1] Tests, then `noWarning` (FR-008).

## Phase 5: Two features together (part D, US2)

**Goal**: what breaks only together comes out before the merge. **Independent test**: `durable/tests/walk/pair-task.test.ts`.

- [ ] T018 [P] [US2] The prepared pairs in `workshop/tests/support/pairs.ts`: six that break together, six that fit, and one each for lines, unsteady, another list of packages, and fails alone.
- [ ] T019 [US2] Tests in `workshop/tests/pair.test.ts`, then `workshop/src/pair.ts`: the place for two, from one repository and from two clones; nothing of either feature changes; its Git data is out of reach for a command (R5, FR-009).
- [ ] T020 [US2] Tests, then the trial in `cli/src/feature-start.ts` with `bench/src/spike/contained.ts`: the steps of R6, packages, low priority, one at a time on this machine (FR-010, FR-012, SC-002).
- [ ] T021 [P] [US2] Tests in `scan/tests/touches.test.ts`, then `scan/src/touches.ts`: changed or removed here, newly used there, in six languages (R7, FR-013).
- [ ] T022 [US2] Tests, then the task `kiln.pair` in `durable/src/walk/pair-task.ts`: begun at Merge, the gate opens first, a decision ends it, a restart, an old result, again, all together (R6, FR-011, FR-014, SC-005).
- [ ] T023 [US2] Tests, then telling the other one: the finding at its next gate, and in its worker's repair when the same command fails: `durable/src/walk/{meet,told}.ts`, `durable/src/tasks/build-task.ts` (R10, FR-015).
- [ ] T024 [US2] A kill at each new point: `durable/tests/walk/meet-kill.proof.test.ts`.

## Phase 6: Browser and terminal (part E)

- [ ] T025 [US1] The gates as designs f1 to f3: `cli/src/{meet-view,gate-service}.ts`, `web/public/{meet.js,gate.html,roadmap-pages.js}`, with tests in `cli/tests/meet-browser.test.ts`: keyboard, 390 pixels, dark (SC-007).
- [ ] T026 [US2] Merge as designs f5 and f6. Same files.
- [ ] T027 [US4] Factories as design f4: `server/src/door/`, `cli/src/factory-service.ts`, `web/public/factory-pages.js` (FR-021).
- [ ] T028 [US3] The knowledge base as design f7: who writes now after two seconds, and the completed list: `cli/src/knowledge-service.ts`, `web/public/s8-knowledge.js`.
- [ ] T029 [US4] Tests in `cli/tests/meet-commands.test.ts`, then the commands of the contract as design f8: `cli/src/{gate-commands,gate-usage,factory-service}.ts`.

## Phase 7: The end (part F)

- [ ] T030 A review of the diff for security: names from other features on pages and in the terminal, a path in "needs no warning", commands of another feature's branch, what leaves this machine (nothing).
- [ ] T031 The whole suite, the proofs, `npm run check`, pictures of the built pages against the designs, notes, the gate log and `specs/ROADMAP.md`.

## Order

T001 first. Phase 2 needs nothing else. Phases 4 and 5 need phase 3. Within phase 6 each task needs the phase of its story. T010 and T011, and T018 and T021, can be done side by side. The smallest useful result is phase 2; the next is phases 3 and 4 with T025.
