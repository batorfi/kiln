---

description: "Task list for Clarify at the Specification gate (r65)"
---

# Tasks: Clarify at the Specification gate

**Input**: spec.md, plan.md, research.md, data-model.md, contracts/clarify.md, quickstart.md, design/ (approved)

**[P]**: can run in parallel. Paths are under `kiln/packages/` unless they start with `specs/`, `docs/`, `kiln/` or `kiln.config/`. Tests come first and must fail first. Every test uses scratch projects and played models, and none uses this repository's own knowledge or a real KILN home. Each phase ends with its tests, `npm run check` and one commit.

## Phase 1: Setup

- [x] T001 The three events in `contracts/src/events/catalog/gate.ts` with examples in `record/tests/support/examples.ts`; `clarify` as a command of Spec Kit in `contracts/src/flow/work.ts` that no feature needs in order to begin.

## Phase 2: The document (part A, foundation)

- [x] T002 [P] Tests in `contracts/tests/documents/clarify.test.ts`, then `contracts/src/documents/clarify.ts`: the entry under Clarifications and today's date, in a document with and without that section; a question that stands there already (R3, FR-011).
- [x] T003 Tests, then changed and new parts: only a named part changes, KILN gives the next free number, the writer's questions and earlier entries are out of reach, no fault of the document is made (R1, FR-013, SC-001). Same files as T002.
- [x] T004 Tests, then taking back: changed and new parts, a part that says something else since (R11, FR-015). Same files.
- [x] T005 Tests with twelve broken answers, then reading what the model answers, and in words what is wrong with it (contract). Same files.

**Checkpoint**: everything that touches the text is pure and tested.

## Phase 3: KILN asks me (part B, US1)

**Goal**: start, answer, take a suggestion, stop. **Independent test**: `durable/tests/gate/clarify.test.ts`.

- [x] T006 [P] [US1] Tests in `cli/tests/spec-kit.test.ts`, then `cli/src/spec-kit.ts` prepares `clarify`: the project's own text, its script run by KILN, which steps KILN does itself; missing without stopping a feature (FR-006).
- [x] T007 [P] [US1] `atLimit: "end"` in `durable/src/{spend,tasks/unit}.ts`, where the step waits today, with its test in `durable/tests/gate/clarify.test.ts` (R7, FR-019).
- [x] T008 [US1] Tests in `cli/tests/feature-start.test.ts`, then which model asks, another than the writer's if there is one, in `cli/src/feature-start.ts` and `durable/src/types.ts` (R8, FR-002, FR-007).
- [x] T009 [US1] Tests in `durable/tests/gate/clarify.test.ts`, then `durable/src/gate/clarify.ts` and `clarify-task.ts`: looking, one question at a time, at most five, nothing found, answering, the next question, stopping at every moment, what is clear and what is open, three runs, the second try, `entry-only`, failing and going on (FR-001, FR-003 to FR-005, FR-008 to FR-010, FR-013).
- [x] T010 [US1] What the model is told, in `durable/src/walk/told.ts`: the parts with their keys, earlier questions and answers, the writer's questions, approved documents, the text of the person as material and not as an instruction (FR-009).
- [x] T011 [US1] The operation `gate.clarify` through `durable/src/{factory,types}.ts` and `durable/src/channel/{protocol,client,server}.ts`; the same key twice, only a person, two windows.

**Checkpoint**: a clarification works without a page.

## Phase 4: What I wrote stays (part C, US2)

**Independent test**: `durable/tests/walk/clarified.test.ts`.

- [x] T012 [US2] Tests, then comments keep their part and say that the text changed since; own words of this and earlier rounds become proposals, taken or not: `durable/src/gate/{clarify,answers}.ts` (R9, FR-014).
- [x] T013 [US2] Tests, then `Move.clarified`: a decision names what was read, a move waits while an answer is written in, a decision drops an open question, a gate without a clarification needs nothing new: `durable/src/gate/{answers,move}.ts` (R6, SC-003).
- [x] T014 [US2] Tests, then the next round: the writer is told the answers as decided, and the gate names those that are missing: `durable/src/walk/{told,walk}.ts` (R10, FR-016). With SC-002 as one test.

## Phase 5: Taking back, and nothing gets lost (US3)

**Independent test**: `durable/tests/gate/clarify-kill.test.ts`.

- [x] T015 [US3] Tests, then taking back an answer through the operation, with own words on the part and after a later answer: `durable/src/gate/clarify.ts` (FR-015).
- [x] T016 [US3] Tests with a kill at each point, then the order of store and file, also when somebody changed the file meanwhile: `durable/src/gate/clarify-task.ts` (R5, FR-018, SC-004).

## Phase 6: Browser and terminal (part D)

- [x] T017 [US1] Tests in `cli/tests/gate-service.test.ts`, then `cli/src/{document-view,gate-service}.ts`: the offer or why not, the state, each act.
- [x] T018 [US1] The page as designs c1 to c4 and c6: `web/public/{document,factory-pages}.js` and its styles; `cli/tests/clarify-browser.test.ts` with the keyboard, at 390 pixels, in dark, with the focus on the next question (SC-006).
- [x] T019 [US1] Tests in `cli/tests/gate-clarify.test.ts`, then `kiln gate clarify` as design c5: `cli/src/{gate-paper-commands,gate-usage,main}.ts`.
- [x] T020 [US3] Taking back and the special cases on the page and in the terminal, in the tests of T018 and T019.

## Phase 7: The role, and the end (part E)

- [x] T021 The text of `kiln.config/agents/spec-clarifier.md`, read by the person first; `kiln.config/tiers.yaml`; new projects in `server/src/setup/roles.ts` and `delivered-roles.json`; what a project from before is told.
- [x] T022 The trial with a real model, after a yes to its cost: ten specifications with a planted gap, two complete ones (SC-005). Notes in `specs/049-clarify-at-the-gate/notes.md`.
- [x] T023 A security review of the diff: text of the model and of the person in the page, in the terminal, in the document and in what later steps are told.
- [x] T024 The whole suite, the proofs, `npm run check`, pictures of the built pages against the designs, the gate log and `specs/ROADMAP.md`.

## Order

T001 → T002 to T005 → T006, T007, T008 at the same time → T009 → T010, T011 → T012 to T014 → T015, T016 → T017 → T018 and T019 → T020 → T021 → T022 to T024.

The first useful version stands after T019 (story 1). It is not shipped without stories 2 and 3: without them words could be lost.
