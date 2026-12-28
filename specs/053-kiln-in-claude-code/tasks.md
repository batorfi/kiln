---

description: "Task list for KILN in Claude Code (r68)"
---

# Tasks: KILN in Claude Code

**Input**: spec.md, plan.md, research.md, data-model.md, contracts/plugin.md, quickstart.md, design/ (approved)

**[P]**: can run in parallel. Paths are under `kiln/packages/` unless they start with `specs/`, `docs/`, `kiln/` or `.claude-plugin/`. Tests come first and must fail first. Every test uses scratch workshops and a played Claude Code, and none uses this repository's own knowledge or a real KILN home. Each phase ends with its tests, `npm run check` and one commit.

## Phase 1: Setup

- [X] T001 The three events in `contracts/src/events/catalog/client.ts`, with examples in `record/tests/support/examples.ts`, their schemas and their lines in the log of the first program; `preparedWith` at a decision and at a draft in `durable/src/types.ts`.
- [X] T002 The start commands of the tests in `kiln/package.json` take the marks of Claude Code away; `AS_CLAUDE` in `cli/tests/support/kiln.ts` sets them for one command.

## Phase 2: Who runs it, and the list of all commands (part A)

**Goal**: KILN knows Claude Code, and knows of each command what it is. Everything after this needs it.

- [X] T003 Tests in `cli/tests/acting.test.ts`, then `cli/src/acting.ts`: any one mark is enough, the plugin's own mark too, none is the person (R1, FR-007).
- [X] T004 Tests in `cli/tests/command-list.test.ts`: the list and `cli/src/places.ts` name the same commands; each has one of the eleven skills, a kind, and a sentence; those for the person say what they cost, send or delete; three prepared mistakes are found (FR-002, FR-008, SC-001).
- [X] T005 `cli/src/command-list.ts` for all commands, with the options that change the kind. Each kind is read from the code of the command and not guessed from its name (R2, FR-009).
- [X] T006 A new command without an entry fails. (As a test in `cli/tests/command-list.test.ts` and not as a check: `kiln/checks/` may not import `cli`.)

## Phase 3: Claude prepares, I decide (part B, US2, US3)

**Goal**: nothing that is for the person happens by Claude's hand. **Independent test**: `cli/tests/acting.test.ts`.

- [X] T007 [US2] The test of SC-003 in `cli/tests/prepared-all.test.ts`: every command for the person, with every option that skips a question, run as Claude Code on a scratch workshop. The stores are the same before and after, but for the prepared step.
- [X] T008 [US2] Tests, then the table `prepared_step` and its states in `workshop/src/prepared.ts`: the same step once, seven days, its gate over, taken once also when two confirm at the same moment (R3, FR-015).
- [X] T009 [US2] Tests in `cli/tests/prepared.test.ts`, then `cli/src/prepared.ts`: keeping a step with words, texts, copies of files and fingerprint; refusing what looks like a key (FR-010, FR-011).
- [X] T010 [US2] The place in `cli/src/main.ts` through which every command goes: it runs, is prepared, or gives the line for a terminal. An unknown option makes a reading command one of the person.
- [X] T011 [US3] What a step costs at most, and what leaves the machine and to whom, for research, concepts, spikes, clarifying, merging and the team space, taken from the same functions that their pages use: `cli/src/prepared-words.ts` (FR-011).
- [X] T012 [US2] Tests, then `kiln confirm` in `cli/src/prepared-commands.ts`: the list, one step, dropping, an older state, a kill in between; refused for Claude Code (R4, FR-012, FR-013).
- [X] T013 [US2] Drafts and decisions at a gate say that they were prepared with Claude Code, until the person changes a draft: `durable/src/walk/`, `cli/src/gate-paper-commands.ts`, and the sentences of the record (FR-016).

**Checkpoint**: the gap of today is closed, also without a plugin.

## Phase 4: What Claude may see (part C, US4)

**Goal**: restricted content does not reach Claude. **Independent test**: `cli/tests/shown.test.ts`.

- [x] T014 [US4] The test of SC-004 in `cli/tests/shown.test.ts`: a marked sentence in a restricted page, a document of a restricted feature, a held-back path, a note, a Feed item, a concept, a research, the record and a secret; every reading command run as Claude Code. It must find some first.
- [x] T015 [US4] Tests, then the permission: "Claude Code" among the other agents, always elsewhere, the knock, a factory that works only on this machine, and what works without a permission: `cli/src/{agent-service,agent-rules,acting}.ts` (R6, FR-017).
- [x] T016 [US4] The first net in the commands that show content or list several factories: `cli/src/viewer.ts`, and `hidePages` in `knowledge/src/find.ts`. It stands where pages, factories, spaces and documents are listed, and not in each command (R5, FR-018).
- [x] T017 [US4] Tests, then the second net in `cli/src/shown.ts`: output held to its end, secrets, lines of restricted texts, the sentence that something is missing, 2 MB.
- [x] T018 [US4] What Claude Code was given and what it prepared, in the workshop's record and for the page: `cli/src/agent-service.ts` (FR-020).

## Phase 5: The pages (part D, US2, US3, US5)

- [ ] T019 [US2] Tests, then `cli/src/prepared-service.ts`: `GET /prepared`, `POST /prepared/act`, which starts the command as a process of its own without the marks (R4). Both in `server/src/door/pass-on.ts` or the front door's own list, and in `cli/src/places.ts`.
- [ ] T020 [US2] The card at the gate, with an older state: `web/public/{prepared.js,gate.html,screen-kit.css}`, from c4.
- [ ] T021 [US3] The page of the prepared steps and its line under "Needs you", from c5. They are not counted in the number (FR-014).
- [ ] T022 [US5] Claude Code on the page Other agents, from c8.
- [ ] T023 [US2] `cli/tests/prepared-browser.test.ts`: confirming, changing, dropping, two windows, the keyboard, 390 pixels (SC-008). Pictures beside the designs.

## Phase 6: The plugin (part E, US1, US5)

**Goal**: a person asks in their own words. **Independent test**: `cli/tests/plugin.test.ts`.

- [ ] T024 [US5] Tests in `cli/tests/plugin.test.ts`, then `.claude-plugin/marketplace.json`, `kiln/plugin/.claude-plugin/plugin.json` and `kiln/plugin/bin/kiln`: finding KILN in the order of R7, its own mark, the number that must fit (`kiln agent fits`). `claude plugin validate` passes.
- [ ] T025 [US1] A tool that makes `commands.md` for each skill from the list and the usage texts, and the check that they are current: `cli/tests/tools/gen-skills.ts` (FR-002, FR-003).
- [ ] T026 [US1] The eleven texts as drafts in `specs/053-kiln-in-claude-code/skills/`. **The person reads and approves them before they go into the plugin.**
- [ ] T027 [US1] The approved texts in `kiln/plugin/skills/*/SKILL.md`; tests for length, for commands and options that exist, and for what is added to a conversation (FR-001 to FR-006, SC-007).
- [ ] T028 [US4] Tests, then the guard in `kiln/plugin/hooks/{hooks.json,guard.mjs}`: the marks taken away, the front door spoken to, a restricted page or KILN's store opened, and nothing else held up (R8, FR-019, FR-023).
- [ ] T029 [US5] How to put it in: `kiln/plugin/README.md` and a part in the README of the repository.

## Phase 7: To the end (part F)

- [ ] T030 The review for security on the whole branch. What is found is put right first.
- [ ] T031 The whole suite, the crash tests, `npm run check`, and `quickstart.md` step by step.
- [ ] T032 **After a yes of the person**: 40 questions to a real Claude Code on an invented workshop (SC-002), and the time from nothing to the first answer (SC-006). Texts of skills that lead astray are changed and shown again.
- [ ] T033 `specs/053-kiln-in-claude-code/notes.md`: what came out differently, the numbers, and what stays open, such as SC-005, which needs people.

## Order

T001 to T006 come before everything else. Part B needs A. Part C needs A, and can be built beside B. Part D needs B and C. In part E, T024 to T026 need only A; T027 needs the person's yes; T028 needs C. F is last.

**In parallel**: T008 and T015; T020, T021 and T022 after T019; T024, T025 and T028.

**If it had to stop early**: parts A, B and C alone are worth merging. They close what is open today, whether a plugin exists or not.
