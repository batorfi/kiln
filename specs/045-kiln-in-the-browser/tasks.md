---

description: "Task list for the whole of KILN in the browser (r61)"
---

# Tasks: The whole of KILN in the browser

**Input**: Design documents from `/specs/045-kiln-in-the-browser/`
**Prerequisites**: plan.md, spec.md, research.md, data-model.md, contracts/, quickstart.md, design/ (approved)

## Format: `[ID] [P?] [Story] Description`

- **[P]**: can run in parallel (different files, no unfinished dependency)
- **[Story]**: US1–US6, the six parts

Paths are under `kiln/` unless they start with `specs/`, `docs/` or `.specify/`. Tests come first and must fail first. Never use this repository's own `knowledge/`, a real KILN home or a person's real folders in a test or a trial. No test runs a command that a real model wrote outside a contained scratch folder. Every page has a test in a browser: its acts, the keyboard, 390 pixels, dark.

## Phase 1: Setup

- [X] T001 Charter 0.9.0 and the approved designs: `.specify/memory/experience-charter.md`, `specs/045-kiln-in-the-browser/design/`.
- [x] T002 The baseline: the whole suite in parallel parts and `npm run check` on `main`'s code, failures by name in `specs/045-kiln-in-the-browser/notes.md`.
- [x] T003 Measure in a scratch store: reading 100,000 events and 1,000 features once, and the memory it takes. Result in `notes.md`, and what follows for R5.

## Phase 2: Part 1 — Pages that say what is true (US1, P1) 🎯

**Goal**: one address, a true frame, nothing invented.
**Independent test**: quickstart 1 and 2.

### The model and the door

- [x] T004 [US1] Tests, then `packages/server/src/read-model.ts` and `cli/src/gate-commands.ts`: built from the record at start, no event counted twice, all open gates, the same after ten restarts (R5, SC-003; depends on T003).
- [x] T005 [P] [US1] Tests, then `packages/server/src/door/address.ts`: port and secret kept, readable by the person only; port taken; file damaged (R2).
- [x] T006 [P] [US1] Tests, then `packages/durable/src/channel/` and `packages/server/src/supervisor/`: `web.door`, `workshop.owner-up`, the end of a connection, a workshop that starts after its owners (R4).
- [x] T007 [US1] Tests that try what must not work, then `packages/server/src/door/pass-on.ts`: only listed paths; no secret or cookie across; other hosts and origins; paths that climb; large bodies; the event stream; an owner that ends in the middle (R3; depends on T005, T006).
- [x] T008 [US1] Tests, then `packages/server/src/door/{door,frame}.ts`: pages and data of the contract, old addresses lead on, *not built* and *no such page*; one stream for the frame; memory measured or *unknown* (FR-003 to FR-005; depends on T004, T007).
- [x] T009 [US1] `packages/cli/src/workshop-commands.ts` serves the door; `kiln owner` alone serves the same pages for one factory; `checks/network-allowlist.json` (R1; depends on T008).

### The pages

- [x] T010 [US1] `packages/web/public/frame.js` and `screen-kit.js`: the frame of the design on every page; the factory's part of the address before each path; KILN ended and back, with typed text kept; `feed-dialog.js` (depends on T008).
- [x] T011 [US1] Knowledge, Bench, Feed and Concepts under their new addresses with the new frame, and their browser tests (depends on T010).
- [x] T012 [P] [US1] The pages with sample data and `data/*.js` move to `packages/web/samples/`; the content policy for every page that is served; no script inside a page (R15, FR-002, FR-011).
- [x] T013 [US1] A test that looks for every name and number of the samples in all that a real KILN serves (FR-001, SC-001; depends on T012).
- [x] T014 [US1] `packages/cli/src/places.ts` and its test against `main.ts`, the usage texts and the pages, with "not yet, part n" allowed. What Knowledge, Bench, Feed and Concepts still lack is found here and added (R10, FR-070, FR-071).
- [x] T015 [P] [US1] Tests, then `packages/cli/src/confirm.ts`, taken from `bench-routes.ts` (R8, FR-007).
- [x] T016 [US1] The person's name in every act of the browser; old `human@web` still recognised (R7, SC-005).
- [x] T017 [US1] Security review of the door, repairs, suite, documents. *Pull request 1 is opened when the person asks for it.*

**Checkpoint**: quickstart 1 and 2. A person merges.

## Phase 3: Part 2 — Decide everything that waits (US2, P1)

**Independent test**: quickstart 3 and 4.

- [x] T018 [P] [US2] Tests, then `packages/cli/src/gate-service.ts`: one gate with its ten parts as fields for reading, allowed targets, settings of the Roadmap gate; every move as the terminal makes it; a brief that changed (FR-021 to FR-023).
- [x] T019 [P] [US2] Tests, then reading a feature from the record on demand: gates, deciders, steps, models, cost, what left; archived; archive gone; factory not running (R5, R6, FR-025).
- [x] T020 [P] [US2] Tests, then the table `visit` in `packages/workshop/src/store.ts` and the account of *Coming back*: since when, recovered, decided under a delegation, nothing decided (FR-026).
- [x] T021 [US2] The overview `/`: factories, today, being away, *Notify me about* (design 1).
- [x] T022 [US2] *Needs you*, from all factories, the workshop and the team, each item leading to its page; a factory that does not answer is named and not left out silently (design 2, FR-020; depends on T018).
- [x] T023 [US2] The gate brief (design 2b): ten parts, moves only with the whole brief, reject with a target, more evidence and opinion with model and cost named first and no path asked, delegation, hand over (depends on T018, T015).
- [x] T024 [US2] The Roadmap gate (design 2c) with its settings and what they change (depends on T023).
- [x] T025 [US2] *Now* (design 2d): the running step, a risky call by its digest, steering, delegation, *Send back* (FR-024, FR-027; depends on T018).
- [x] T026 [US2] *Records* and the feature's page (design 2e and r57), search, older ones on demand, whether the record is whole (depends on T019).
- [x] T027 [US2] *Coming back* (r57; depends on T020).
- [x] T028 [US2] The old `index.html` goes. What stood on it and has no page yet is named in `notes.md` and keeps a page until its part (depends on T021 to T027).
- [x] T029 [US2] Terminal and browser make every move, and leave the same events and files (SC-004). Ten gates and a restart (SC-003).
- [x] T030 [US2] Lists with 1,000 features and 100,000 events (SC-010).
- [x] T031 [US2] Security review, suite, documents, pull request 2.

**Checkpoint**: quickstart 3 and 4. A person merges.

## Phase 4: Part 3 — Shape the roadmap without ids (US3, P2)

**Independent test**: quickstart 5.

- [X] T032 [P] [US3] Tests, then `packages/cli/src/roadmap-service.ts`: model, workspace, tier, session and draft are found by KILN and not asked for; which model answers, where, at most how much (FR-009, FR-028).
- [X] T033 [US3] *Roadmap* (design 3): inputs, the planner's questions, proposals, rows added, changed and pinned, corrections, evidence (depends on T032).
- [X] T034 [US3] Comparing versions and alternatives (design 3b; depends on T032).
- [X] T035 [US3] The director: questions with the events behind the answer, drafts to accept or decline (FR-029; depends on T032).
- [X] T036 [US3] Every act of `kiln roadmap` and `kiln director` from both sides (SC-004).
- [X] T037 [US3] Security review, suite, documents, pull request 3.

## Phase 5: Part 4 — Look after the workshop (US4, P2)

**Independent test**: quickstart 6.

- [X] T038 [P] [US4] `packages/cli/src/health-service.ts` out of `health-commands.ts`, its tests unchanged.
- [X] T039 [P] [US4] `packages/cli/src/policy-service.ts` out of `config-commands.ts`, `model-commands.ts` and `gate-commands.ts`, their tests unchanged; before and after of a change.
- [X] T040 [US4] *Health* (design 4): every signal, *unknown*, acknowledge, leave for a time, the bundle after its content was shown (FR-031; depends on T038).
- [X] T041 [US4] *Models & policy* (design 4b): each setting confirmed by digest; refusals of the terminal; settings changed on disk, checked and used; blocked requests; concepts (FR-032, FR-033; depends on T039, T015).
- [X] T042 [US4] *Roles* (design 4c) and trying a model, with its cost named (FR-034; depends on T039).
- [X] T043 [US4] Factories registered and retired; files stay (FR-030).
- [X] T044 [US4] Every kind of problem brought about; every setting from both sides (SC-004, SC-008).
- [X] T045 [US4] Security review, suite, documents, pull request 4.

## Phase 6: Part 5 — Work with the team (US5, P2)

**Independent test**: quickstart 7.

- [X] T046 [US5] `packages/cli/src/team-service.ts` out of `team-commands.ts`, in steps: joining and trust; publishing and fetching; proposals and signatures; claims; requests; knowledge. Its tests unchanged after each.
- [X] T047 [P] [US5] `packages/cli/src/roster-service.ts` out of `roster-commands.ts`, its tests unchanged.
- [X] T048 [US5] *Team space* (design 5): roadmap, claims, requests, what is not published; publishing shows what leaves; conflicts with both sides (FR-040; depends on T046).
- [X] T049 [US5] Founding, joining, trusting (design 5c): nothing counts by opening a page; changed rules; the old state put back (FR-041; depends on T046).
- [X] T050 [US5] Reading and signing (design 5b): exactly the text that was shown (FR-042, SC-008; depends on T046, T015).
- [X] T051 [US5] *People* (design 5d): the last person who can decide stays (FR-043; depends on T047, T015).
- [X] T052 [US5] Hand over at a gate; a colleague's request leads to its page.
- [X] T053 [US5] Two workshops, one in the browser and one in the terminal, both ways round, every act (SC-004).
- [X] T054 [US5] Text from a colleague that tries to be markup, a command, an address or a name (FR-011).
- [X] T055 [US5] Security review, suite, documents, pull request 5.

## Phase 7: Part 6 — Begin in the browser (US6, P3)

**Independent test**: quickstart 8 and 9.

### Setup

- [ ] T056 [US6] `packages/cli/src/setup-service.ts` out of `init-commands.ts`: each step in two halves; the terminal's walk and its tests unchanged (R12).
- [ ] T057 [US6] The setup pages (design 6), for all seven steps, resumed after being ended in each; the checks of `doctor`; download only after name, source and size (FR-050, FR-054; depends on T056).
- [ ] T058 [US6] `kiln init` opens the browser, starts the owner after the first factory and ends it with itself; nothing is left running after a kill (R12).

### Foundations and scan

- [ ] T059 [P] [US6] `packages/cli/src/foundation-service.ts` out of the commands `brief`, `constitution`, `charter`, `design-system`, `decision`, `skeleton`, their tests unchanged.
- [ ] T060 [US6] *Foundations* (design 6b): draft, read, change, approve by digest, decide; product brief leads to Concepts where they replaced it (FR-051; depends on T059, T015).
- [ ] T061 [P] [US6] `packages/cli/src/scan-service.ts` out of `scan-commands.ts`, its tests unchanged; the estimate before the start.
- [ ] T062 [US6] *Code* (design 6c): estimate, start, follow, stop, correct, answer (FR-052; depends on T061).

### Explore

- [ ] T063 [P] [US6] `packages/cli/src/explore-service.ts` out of `explore-commands.ts`, its tests unchanged.
- [ ] T064 [US6] *Explore* (designs 6d, 6e): spaces, map with its list, ask, entries, hot spots, tests after a yes to exactly these commands, questions, traces, keep, correct, forget (FR-053, FR-054; depends on T063, T015).
- [ ] T065 [US6] Nothing is written into the explored repository, proven for every act.
- [ ] T066 [US6] From an empty home to the first Roadmap gate in the browser with a played model, for an existing and an empty repository.
- [ ] T067 [US6] Security review, suite, documents, pull request 6.

## Phase 8: The whole

- [ ] T068 The list of places without "not yet" (FR-070, SC-002).
- [ ] T069 Everything by keyboard, at 390 and 1280 pixels, light and dark, on every page (FR-073, SC-009). No page asks for a path, key or id (SC-007).
- [ ] T070 Quickstart 1 to 10 in a live KILN with a local model; result in `notes.md`.
- [ ] T071 PRD, concepts, roadmap: the row is closed, r44 is next.
- [ ] T072 A person goes from `kiln init` to the first Roadmap gate and says how long it took (SC-006). Someone who never used the terminal tries SC-011. *Needs people.*

## Dependencies

- T004 to T010 are needed by everything after them. Part 2 is needed by parts 3 to 6 for *Needs you* and the way to a gate. Parts 3, 4 and 5 do not depend on each other. Part 6 uses the page of part 4 for its models.
- Services (T038, T039, T046, T047, T056, T059, T061, T063) can be begun before their part. They change nothing for a person.

## How it is delivered

Six pull requests, each merged by a person. The first useful one is part 1. If time runs short before the release, the person decides which parts wait; the roadmap has them all in it.
