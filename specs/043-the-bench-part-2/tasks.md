---

description: "Task list for the bench, part 2 (r35)"
---

# Tasks: The bench, part 2

**Input**: Design documents from `/specs/043-the-bench-part-2/`
**Prerequisites**: plan.md, spec.md, research.md, data-model.md, contracts/bench.md, quickstart.md, design/ (approved)

## Format: `[ID] [P?] [Story] Description`

- **[P]**: can run in parallel (different files, no unfinished dependency)
- **[Story]**: US1–US7

Paths are under `kiln/` unless they start with `specs/`, `docs/`, `.specify/` or `kiln.config/`. Tests are included because the success criteria are proven by them; within a story they are written first and must fail first. Never use this repository's own `knowledge/` in a test or a trial. **No test runs a command that a real model wrote outside a contained scratch folder.**

## Phase 1: Setup

- [X] T001 Every private session names its longest reply: `packages/bench/src/session-task.ts` (R17).
- [X] T002 Charter 0.7.0 and the approved designs: `.specify/memory/experience-charter.md`, `specs/043-the-bench-part-2/design/`.
- [X] T003 Live trial with the local models: one question, three tools, one refusal, in a contained scratch folder. Result in `specs/043-the-bench-part-2/notes.md`: which model can do it, and how long its longest reply was (plan, step 1).
- [X] T004 The baseline: the whole suite in parallel parts and `npm run check` on `main`'s code, failures by name in `notes.md`.

## Phase 2: Foundational (blocks every story)

- [X] T005 Tests, then `packages/bench/src/store.ts`: tables `spike`, `command`, `measurement`, `bench_link`; session kind `spike` and state `asking` with their transitions; an existing `bench.db` is brought up without loss (data-model).
- [X] T006 [P] Tests, then `packages/contracts/src/events/catalog/bench.ts`: the events of the data model, without a field that could hold content (FR-080).
- [X] T007 [P] Move running one command from `packages/explore/src/tests.ts` to `packages/bench/src/spike/command.ts`; `explore` imports it. Behaviour and tests of `explore` stay (R4).

## Phase 3: User Story 1 — Try an idea in real code (P1) 🎯 MVP

**Goal**: a spike can be started, worked in and ended, and its code cannot reach `main` through KILN.
**Independent test**: quickstart 2, 3 and 6.

### The guard, before any spike can be started

- [X] T008 [US1] `packages/workshop/tests/spike-guard.test.ts`: the branch itself, a merge of it, a cherry-picked commit, a squashed spike, one commit of several, a clean branch, a check that cannot run, 100 kept branches in under two seconds (FR-020, SC-002).
- [X] T009 [US1] `packages/workshop/src/spike-guard.ts`: ancestry, mark, same change (R6; depends on T008).
- [X] T010 [US1] `packages/workshop/src/pull-request.ts` and the opening of the Merge gate ask it and refuse with the reason. Taking any one check away makes a test fail (depends on T009).

### Worktree and commands

- [X] T011 [P] [US1] `packages/bench/tests/spike-worktree.test.ts`: clone and factory worktrees unchanged; hooks not run; the mark on every commit; the branch kept after the worktree goes; no commit yet; uncommitted changes named; a worktree deleted by hand; a person's own edits beside an agent (FR-002, FR-004, FR-023, SC-007).
- [X] T012 [P] [US1] `packages/bench/tests/spike-command.test.ts`: variables passed on and KILN's keys not; limits of time and output; children ended; one with its own session named; a moved branch reported; invisible characters shown as codes; a secret in the output (FR-008, FR-009).
- [X] T013 [US1] `packages/bench/src/spike/worktree.ts` (depends on T005, T011).
- [X] T014 [US1] `packages/bench/src/spike/command.ts`: saved as running before it starts; interrupted after a restart (depends on T007, T012).
- [X] T015 [P] [US1] Tests, then `packages/bench/src/spike/clock.ts`: minutes in use, pause, sleep, extending, time up (R8, FR-010).

### The agent

- [X] T016 [US1] `packages/bench/tests/spike-session.test.ts` with a played model: asks and waits without the lane; allowed once; the same words again; an extra space; refused with a reason; the same words asked again after a no, with the earlier no shown; steered; stopped; time up; ended at every kill point; caps (FR-005 to FR-007, FR-011, SC-003, SC-006, SC-008).
- [X] T017 [US1] `packages/contracts/src/tools.ts`, `packages/workers/src/conversation.ts`: `change-file` and `run-command` for this kind of session only; every other private session still can only read (R1, R2).
- [X] T018 [US1] `packages/bench/src/spike/session.ts`, `packages/bench/src/session-task.ts`: the session that waits for a yes; paths checked by their real place, `.git` and links that lead out refused (depends on T013 to T017).
- [X] T019 [US1] `kiln.config/agents/spike-engineer.md`, the tier, and what `kiln init` writes. Without the role only asking an agent is refused (R16).
- [X] T020 [US1] `packages/cli/src/bench-service.ts`, `spike-commands.ts` and their tests: start, list, show, ask, steer, run, commands, allow, refuse, extend, pause, resume, stop, abandon, branches, forget. `allow` has no `--yes` (contract). Only a person starts, extends, concludes or abandons; others cannot see it (FR-001, FR-003).
- [X] T055 [US1] *Ungated* wherever a spike's code or branch is named, no gate and no judge; in a team, whether branch protection backs the guard up, or that KILN cannot tell (FR-021, FR-022).

**Checkpoint**: quickstart 2, 3 and 6 pass in the terminal.

## Phase 4: User Story 2 — End with a report that was measured (P1)

- [X] T021 [P] [US2] `packages/bench/tests/spike-report.test.ts`: invented, changed and rounded numbers; repeats with middle and range; a busy machine; an edited value; a report without a model; an output with a secret left out (FR-030 to FR-034, SC-004).
- [X] T022 [US2] `packages/bench/src/spike/report.ts`: draft, check, note in the notebook (depends on T021).
- [X] T023 [US2] `packages/bench/src/promote.ts`: *spike-measured* as an origin of a promoted report; maturity *exploratory*.
- [X] T024 [US2] `kiln spike measure`, `conclude`, `--times`; the worktree goes, the branch stays, uncommitted work is committed first.
- [X] T025 [US1] [US2] Privacy: a phrase planted in question, command, output and draft is in no event, record, brief or log (SC-005).

**Checkpoint**: a first pull request is possible here.

## Phase 5: User Story 3 — Collect candidates with their evidence (P1)

- [ ] T026 [P] [US3] Tests, then `packages/contracts/src/candidate.ts`: readiness for every prepared case, among them a *no*, a drifted and a contradicted page (R10, FR-043, SC-009).
- [ ] T027 [P] [US3] `packages/director/tests/roadmap/candidates.test.ts`: propose, evidence, edit with an old digest, merge, close, reopen, rights, a similar closed one, the same act twice (FR-040 to FR-045).
- [ ] T028 [US3] `packages/director/src/roadmap/candidates.ts`, its events, and the owner's channel (depends on T026, T027).
- [ ] T029 [US3] `packages/cli/src/candidate-commands.ts`: what others will see is shown before it is sent; private evidence is refused with the way to promote it.
- [ ] T030 [US3] Work linked to a candidate counts into its totals, without names (FR-045).

## Phase 6: User Story 4 — Decide the roadmap with evidence in view (P1)

- [ ] T031 [P] [US4] Tests: the brief with each kind of evidence, with none, with what was learned since the last approval, with a correction; every move possible at every readiness; nothing settles by waiting (FR-050 to FR-056, SC-009, SC-012).
- [ ] T032 [US4] A candidate becomes a proposed row and its state follows: `packages/director/src/roadmap/{candidates,reshape}.ts` (FR-046).
- [ ] T033 [US4] The planner reads open candidates as material and names the one a row came from; an unknown one is refused (FR-052).
- [ ] T034 [US4] Corrections: flag, settle, *worth knowing*, the next brief (FR-054).
- [ ] T035 [US4] Evidence in `kiln brief`, `/roadmap/evidence`, the live Roadmap page and gate brief in `packages/web/public/index.html`; saved with the decision (R11).
- [ ] T036 [US4] The Concept or Architecture brief begins with the report (FR-055).
- [ ] T037 [US4] The walk of quickstart 1 with a played model, from question to gate, in one test (SC-001).

**Checkpoint**: the row's proof stands. If the rest should wait, the row can be closed here.

## Phase 7: User Story 5 — Work at the bench in the browser (P2)

- [ ] T038 [P] [US5] `packages/cli/tests/bench-routes.test.ts`: every route and act, the digests, somebody else's bench, markup in notes and outputs (FR-060, FR-061, FR-063).
- [ ] T039 [US5] `packages/cli/src/bench-routes.ts` over `bench-service.ts`.
- [ ] T040 [US5] `packages/web/public/s17-bench.{html,js,css}`: notes and research, spikes, candidates; `data/s17-bench.js` goes. As designed.
- [ ] T041 [US5] A waiting command and an ended time box in *Needs you*, read from the private store and only for their owner.
- [ ] T042 [US5] *Note this* on gate briefs, findings, knowledge pages and Feed items (FR-062).
- [ ] T043 [US5] `packages/cli/tests/bench-browser.test.ts`: every action with the keyboard alone, light and dark, wide and narrow (FR-064, SC-010).

## Phase 8: User Story 6 — Links and focus (P3)

- [ ] T044 [US6] Tests, then links to gates and candidates, shown in the brief only once promoted; suggestions when a gate opens (FR-065).
- [ ] T045 [US6] Tests, then focus: what is held back, what comes through, what is listed afterwards; `packages/durable/src/notify.ts` (FR-066, R13).

## Phase 9: User Story 7 — Share bench work in a team (P3)

- [ ] T046 [P] [US7] `packages/team/tests/bench.test.ts`: claims, shared results, signatures, a changed file (FR-070, FR-071).
- [ ] T047 [US7] `packages/team/src/bench.ts` and the commands and screen parts for claims and sharing.
- [ ] T048 [US7] Handing on: every commit checked for secrets, the push confirmed, the colleague goes on, earlier yeses do not travel, the guard holds there too (FR-072, R14).
- [ ] T049 [US7] A candidate to the team roadmap with its evidence (FR-073).

## Phase 10: Finish

- [ ] T050 Security review of commands, paths, the guard, the screen and the push, and that nothing outside the row was built (FR-081). Written down with what was found.
- [ ] T051 One spike by hand with a local model and one with a cloud model, which costs money and needs a person's yes first.
- [ ] T052 [P] Documents: `docs/concepts/the-bench.md` as built, its open question about kept branches, README, PRD note.
- [ ] T053 A person who has not used the bench tries it (SC-011).
- [ ] T054 The whole suite, `npm run check`, `specs/ROADMAP.md`, pull request.

## Dependencies

- Phase 2 before everything. T008 to T010 before T013: no spike without the guard.
- US2 needs US1. US3 needs neither, but its best evidence comes from US2. US4 needs US3. US5 needs US1 to US4. US6 and US7 need US1 and US3.

## Pull requests

1. Phases 1 to 4. 2. Phases 5 and 6. 3. Phase 7. 4. Phases 8 to 10. Each is pushed only after a person's yes.
