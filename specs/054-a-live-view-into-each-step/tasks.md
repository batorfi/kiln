---

description: "Task list for a live view into each step (r69)"
---

# Tasks: A live view into each step

**Input**: spec.md, plan.md, research.md, data-model.md, contracts/watching.md, quickstart.md, design/ (approved)

**[P]**: can run in parallel. Paths are under `kiln/packages/` unless they start with `specs/`, `docs/` or `kiln/`. Tests come first and must fail first. Every test uses scratch workshops and played models. Each phase ends with its tests, `npm run check` and one commit.

## Phase 1: Setup

- [ ] T001 The lines of a course in `contracts/src/course.ts`. The events `unit.word-read`, `unit.stop-asked` and `course.kept-changed` in `contracts/src/events/catalog/`, with examples in `record/tests/support/examples.ts`, schemas, and their lines in the log of the first program.
- [ ] T002 A played model in `workers/tests/support/` that gives text, thinking and calls of tools piece by piece.

## Phase 2: The course (part A, US1, US4, US6)

**Goal**: every step writes down what it does, without what must not be seen. **Independent test**: `workers/tests/listening.test.ts`, `server/tests/insight/course.test.ts`.

- [ ] T003 [US6] Tests in `workers/tests/listening.test.ts`, then the sieve in `workers/src/listening.ts`: the last word is held back, a key in two halves, a line with a key, a long line, the whole reply again at its end (FR-019, R4).
- [ ] T004 [US1] In the same files: pieces of text, thinking and files, at most twice a second; a reply that comes as a whole; a model without thinking (FR-004, FR-005, R1).
- [ ] T005 [US1] Tests in `workers/tests/course.test.ts`, then `workers/src/conversation.ts`: `stream()` in place of `complete()`, and lines for given, read, search, change, tool and reply. The requests are byte for byte the same as before (FR-003, FR-007, SC-003, R9).
- [ ] T006 [US6] A restricted page, a restricted background, a restart after it: no words, no search, no lines from then on (FR-019).
- [ ] T007 [US1] Tests in `server/tests/insight/course.test.ts`, then `server/src/insight/course.ts`: the file and its rights, reading from a line on, half a line, 8 MB, a full disk, names that a disk could confuse (R2).
- [ ] T008 [US4] A judge's words are held until it has decided, for each of the judges; after a stop or a failure never (FR-015, SC-006, R5).
- [ ] T009 [US1] The port in `durable/src/types.ts` and `durable/src/tasks/unit.ts`, bound in `cli/src/real-workers.ts` and the owner: begin, end with the reason, tries (FR-001).
- [ ] T010 [US1] The commands of KILN: `bench/src/spike/command.ts` gives what is said while it runs; `durable/src/tasks/build-task.ts` and the run before a judge write it into the course of the step it belongs to (FR-001, FR-003).

## Phase 3: Limits, words and stopping (part B, US2, US3)

**Goal**: a person sees a limit coming and can do something. **Independent test**: `durable/tests/unit-stop.test.ts`, `cli/tests/watch-limits.test.ts`.

- [ ] T011 [US2] Tests, then `server/src/insight/course.ts`: what is used of each limit, and the warning at four fifths (FR-008, FR-009, R7).
- [ ] T012 [US2] A writer or worker is told how many replies are left, a judge and the bench are not (FR-010).
- [ ] T013 [US3] Tests in `durable/tests/steer.test.ts`, then `durable/src/tasks/steer.ts`: when a word was read, and before which reply (FR-012, R8).
- [ ] T014 [US3] Tests in `durable/tests/unit-stop.test.ts`, then `durable/src/tasks/stop-unit.ts`: before a reply, in the middle of one, while it waits for the lane, for a person's yes, for money, in a tool; a step that is over; twice; the lane is free; the reservation stays (FR-013, FR-014, R6).
- [ ] T015 [US3] Stopping a task of the build and the command that KILN runs for it, a writer, and a judge, in a walk: the ways on, and the judge begins from nothing (US4).
- [ ] T016 [US3] The command over the owner's channel, `durable/src/channel/*`, and `act: "stop-step"` in `cli/src/gate-service.ts`, asked once more with what is kept and what it may cost.

## Phase 4: The terminal (part C, US1 to US5)

- [ ] T017 [US1] Tests in `cli/tests/watch-commands.test.ts`, then `cli/src/watch-service.ts` and `cli/src/watch-commands.ts`: following, once, one kind of line, everything; a finished step; several at work (FR-021).
- [ ] T018 [US3] `kiln watch say` and `kiln watch stop`.
- [ ] T019 The commands in `cli/src/places.ts` and `cli/src/command-list.ts`, the lists of the plugin made anew, and what Claude Code gets.

## Phase 5: The pages (part D, US1 to US6)

- [ ] T020 [US1] `/record/step` in `server/src/door/`, and the page in `server/src/door/pages.ts`.
- [ ] T021 [US1] Tests in `cli/tests/watch-browser.test.ts`, then `web/public/{step.html,step-page.js,step.css}`: a writer and a worker (designs w2, w3); the text under the eyes stays; following (FR-006, FR-022).
- [ ] T022 [US4] A judge while it works and after (design w4).
- [ ] T023 [US2] [US3] Limits, words and stopping (design w5). The text of a word that was not read goes into the draft of the gate that waits.
- [ ] T024 [US5] Going through a finished step, its tries, one kind of line, the way back to the gate (design w6).
- [ ] T025 [US6] What is not shown, and a lost connection (design w7).
- [ ] T026 [US1] The ways to it: Now with the last words and "Watch it" (design w1), the gate, the record, the trace (FR-002). Raising the money there and on Now before it is reached (FR-011).
- [ ] T027 At 390 pixels, in dark, with the keyboard, with less motion, and what a screen reader hears (SC-010, FR-022).

## Phase 6: Keeping (part E, US5, US6)

- [ ] T028 [US5] Tests, then `server/src/insight/course-settings.ts`: days for each factory, 0 deletes at the end of the step, what is too old is gone also before anybody took it away (FR-017).
- [ ] T029 [US5] `kiln watch keep` and the settings page (design w8), asked twice when text goes.
- [ ] T030 [US6] The course stands in no trace that is sent, no team space, no diagnostic file and no copy that KILN makes (FR-018).

## Phase 7: The end (part F)

- [ ] T031 A whole feature in `cli/tests/watch-walk.test.ts` (SC-001, SC-003).
- [ ] T032 Killed at any moment, `durable/tests/course-kill.proof.test.ts` (SC-009).
- [ ] T033 Measured with `cli/tests/tools/watch-times.ts` (SC-002, SC-004).
- [ ] T034 A review for security: marked sentences and a made-up key in every place (SC-005), text that looks like a page, paths in names.
- [ ] T035 The whole suite and the crash tests against `main`.
- [ ] T036 `docs/architecture/overview.md`, the README, and `notes.md` with what was found.
- [ ] T037 After a yes: one small feature with real models.
- [ ] T038 With people: SC-008.

## Order

T001 and T002 first. Part A before all others. T011 to T016 before the terminal and the pages. T017 and T020 to T027 can go side by side. Part E after D.
