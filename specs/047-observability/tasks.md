---

description: "Task list for Observability in full (r36)"
---

# Tasks: Observability in full

**Input**: spec.md, plan.md, research.md, data-model.md, quickstart.md, design/ (approved)

**[P]**: can run in parallel. Paths are under `kiln/` unless they start with `specs/`, `docs/` or `.specify/`. Tests come first and must fail first. Expected numbers are worked out by hand and written into the test, never taken from the code. No test uses this repository's own `knowledge/`, a real KILN home, or a real collector.

## Phase 1: Setup

- [X] T001 Charter 0.11.0, design system 0.3.0 and the approved designs.
- [x] T002 The baseline: suite and `npm run check` on `main`'s code; and how long it takes to read a real database with 100,000 entries (R1, SC-007). Result in `notes.md`.

## Phase 2: New facts (part A)

- [x] T003 Tests, then `unit.settled` with `role`, `model`, `verdict` and `findings`, all optional, in `packages/contracts/src/events/catalog/unit.ts` and `packages/durable/src/{tasks/unit,record/unit-events}.ts`; entries without them stay valid (R7).
- [x] T004 [P] Tests, then `unit` and `ms` in `model.request-settled`: `packages/workers/src/conversation.ts`, `packages/explore/src/model.ts` (R7).
- [x] T005 Tests, then `server.started`, written when the owner of a factory starts, once per start, and by nothing else that opens a record (R5).

## Phase 3: The journey (part A, US1)

- [x] T006 Tests with prepared events, then `packages/server/src/insight/journey.ts`: approvals, revision, restart, a move of the whole feature, skipped, does not apply, handed over, steps side by side. The three times add up in each (R3, R4, FR-001, FR-002).
- [x] T007 Tests, then KILN not running, the clock set back, a step taken up again, under way, given up, archive gone (R5).
- [x] T008 Tests, then the gates ahead from the pinned flow, and which gates were passed again.
- [x] T009 `workedMs` and `waitedMs` give way to the journey everywhere.
- [x] T010 The feature page with its tabs, opening at *Journey*, as designs 1 and 1b: tokens in `shared.css`, the bar, the table; 390 pixels, keyboard, dark. *Trace* comes with part D and has no tab until then.
- [x] T011 `kiln feature journey`, as design 7, with its place (FR-003, FR-070).
- [x] T012 A real walk with a stop in between, compared with times worked out by hand (SC-001).
- [x] T013 Security review, suite, notes of part A.

## Phase 4: Numbers (part B, US2)

- [x] T014 Tests with 0, 4, 5, 19 and 20 cases, then the one function that decides the form of a number, and "a colleague" (FR-011, FR-016).
- [x] T015 Tests, then the measures of people and gates, time, fixes and flows in `packages/server/src/insight/measures.ts` (FR-013).
- [x] T016 Tests, then the measures of models and judges, each with since when it counts (FR-013, FR-019).
- [x] T017 Tests, then going on from the last entry, a record that is not whole, factories taken off the list (R13).
- [x] T018 *Insights* in the menu with its tabs, as designs 2, 2b, 2c, 2d; every number to its cases; tables beside charts; 390 pixels, dark (FR-012, FR-071).
- [x] T019 The line in a gate's brief, on the page and in the terminal (FR-020).
- [x] T020 `kiln insights`, with its place.
- [x] T021 Nothing in KILN reads an insight to act: a test over the imports (FR-017).
- [x] T022 Time at 100,000 entries (SC-007); security review, suite, notes of part B.

## Phase 5: The past (part C, US3)

- [x] T023 Tests, then an upper limit in `packages/server/src/records.ts`; the last entry gives the same as now, for every kind of entry (FR-030, FR-035).
- [x] T024 Tests, then what the record does not keep: from today, or not known (FR-032).
- [x] T025 Tests, then what led to an entry, and where the record names no cause (R6, FR-034).
- [x] T026 Tests, then the workshop at a time (FR-033).
- [x] T027 The pages as designs 3 and 3b, with the blue bar and nothing that decides (FR-031).
- [x] T028 `kiln record at` and `kiln record why`, with their places.
- [x] T029 Security review, suite, notes of part C.

## Phase 6: Traces (part D, US4)

- [x] T030 Tests, then tools in a file of their own, 90 days, with a setting; a full disk stops no step (R8, FR-043).
- [x] T031 Tests, then `packages/server/src/insight/trace.ts`: parts, stable numbers, stopped, older, aged out (R9, FR-040 to FR-042).
- [x] T032 The tab *Trace* as designs 4 and 4b; entries and parts lead to each other; `kiln feature trace`.

## Phase 7: Export (part D, US6)

- [x] T033 Tests with a played collector, then the format, checked against the specification (R10).
- [x] T034 Tests, then this machine only, no redirect, slow, gone, refusing in part; the cursor (R11, FR-051, FR-052).
- [x] T035 The setting with a second look, as design 6, with `trace.settings-changed`; `kiln trace export`; one entry more in `checks/network-allowlist.json` (FR-050).
- [x] T036 Planted phrases, names and paths appear in no trace and in no export (FR-042, FR-051).

## Phase 8: Flows (part D, US5)

- [x] T037 Tests, then reading each flow file by itself; the tab *Flows* as design 5; `kiln flow list` (R16, FR-060).

## Phase 9: The whole

- [x] T038 After everything: repository, gates and roadmap are the same (FR-072).
- [x] T039 Quickstart 1 to 6 in a live KILN with a local model; result in `notes.md`. *Two walks, neither to Merge: a step of the local model failed in each.*
- [x] T040 PRD, concepts, roadmap; the new row for targets and the comparison between workshops; the note on the trace field in `docs/concepts/the-record.md`.
- [x] T041 Security review, suite, notes of part D.
- [ ] T042 **Needs a yes first**: one real collector, tried before the release. It is a program to install.
- [ ] T043 *Needs people*: SC-009, SC-010.

## Order

Phases 1 to 3 are part A, 4 is part B, 5 is part C, 6 to 9 are part D. Each part has its own pull request. B needs the journey; C and D need only phase 2. Within a phase the order is as written.
