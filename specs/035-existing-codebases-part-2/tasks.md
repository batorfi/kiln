---

description: "Task list for Existing codebases, part 2 (r31)"
---

# Tasks: Existing codebases, part 2

**Input**: Design documents from `/specs/035-existing-codebases-part-2/`
**Prerequisites**: plan.md, spec.md, research.md, data-model.md, contracts/territory-baseline-process.md, quickstart.md

## Format: `[ID] [P?] [Story] Description`

- **[P]**: Can run in parallel (different files, no dependencies)
- **[Story]**: Which user story this task belongs to (US1–US4)

## Phase 1: Setup

**Purpose**: record the clean baseline this row must not regress, before any real logic is written. No new package
is created (plan.md's own Structure Decision), so there is no package/boundary/import-map setup to do.

- [ ] T001 [P] Run `node kiln/tests/run.ts --new-only` and `kiln check` against the current branch HEAD, recording
  the clean baseline this row must not regress.
- [ ] T002 [P] Confirm `kiln/checks/boundaries.json` needs no new layer entries for this row (`durable`, `workers`,
  `workshop`, `director`, `contracts` all already exist with the import sets research.md R1/R3/R4/R5 rely on) —
  read the file directly rather than assuming.

**Checkpoint**: the baseline this row must not regress is recorded; the existing layer boundaries this row builds
inside are confirmed, not assumed.

---

## Phase 2: Foundational (Blocking Prerequisites)

**Purpose**: the shared glob primitive, the event catalog, and the widened `RoadmapRowDocData`/`editRoadmapRow`
shape every user story depends on (data-model.md §1/§8, research.md R6/R7).

**⚠️ CRITICAL**: no user story task can be implemented until this phase is complete.

- [ ] T003 [P] `kiln/packages/contracts/src/glob.ts`: `parsePattern(raw): GlobPattern` and `matches(pattern,
  relPath): boolean` — a pure, no-I/O, gitignore-style path-pattern matcher (data-model.md §8, research.md R7).
- [ ] T004 (depends on T003) `kiln/packages/scan/src/kilnignore.ts`: refactor its own inline pattern-matching logic
  to call `contracts/src/glob.ts`'s `matches` instead of reimplementing it — deny-semantics on the same shared
  primitive territory's own allow-semantics (T017) will use (research.md R7).
- [ ] T005 [P] `kiln/packages/contracts/src/events/catalog/process-fit.ts`: register the 3 real new event types —
  `baseline.refreshed`, `pull-request.opened`, `rebase.completed` — via `entry("type.name", obj({...fields},
  [requiredKeys]))` from `./builder.ts` (contracts/territory-baseline-process.md's own event table, research.md
  R6). Every type starts `emitted: false` until its own real commit site lands later (tracked per-task below).
- [ ] T006 [P] (depends on T005) `kiln/packages/contracts/src/events/factory-log-map.ts`: add an entry for each of
  the 3 new types above.
- [ ] T007 [P] (depends on T005) `kiln/packages/record/tests/support/examples.ts`: add a committed example for
  each of the 3 new types above.
- [ ] T008 [P] `kiln/packages/durable/src/types.ts`: add `territory?: string[]` to `RoadmapRowDocData`; widen
  `editRoadmapRow`'s own patch type to accept `territory?: string[]` alongside the existing `short`/`deps`/`pinned`
  fields (data-model.md §1). Add the new `BaselineDocData` type (data-model.md §2).
- [ ] T009 (depends on T008) `kiln/packages/durable/src/factory.ts` and `kiln/packages/durable/src/channel/{client,protocol}.ts`:
  propagate the widened `editRoadmapRow` patch type through the existing plumbing (mechanical — the same path
  `short`/`deps`/`pinned` already take).
- [ ] T010 (depends on T008) `kiln/packages/cli/src/gate-commands.ts`: the existing `POST /roadmap/row` handler's
  own body-parsing gains `territory?: string[]`, passed through to `factory.editRoadmapRow` unchanged otherwise
  (contracts/territory-baseline-process.md's own widened-endpoint contract). Validate each pattern via T003's
  `parsePattern` before the call; return a `Refusal` on an unparseable pattern rather than silently dropping it.

**Checkpoint**: the shared glob primitive, the 3 new event types, and the widened roadmap-row shape all exist and
compile; nothing real reads or writes `territory`/`BaselineDocData` yet.

---

## Phase 3: User Story 1 - Knowing what was already broken before anything changes (Priority: P1) 🎯 MVP

**Goal**: a 3-run baseline, refreshed at each Roadmap gate, that lets Verification and Code review separate new
failures from pre-existing ones and from requirements in untested areas (spec.md FR-001…006, BROWN-2).

**Independent Test**: seed one always-failing and one intermittently-failing test in a real repository; confirm
the baseline classifies them `failing`/`flaky` with `runsTotal: 3`, and that a feature's own Verification brief
shows new/pre-existing/not-provable as three distinct sections, with the pre-existing failure never blocking alone
(spec.md's own Independent Test for US1).

- [ ] T011 [P] [US1] `kiln/packages/durable/src/tasks/baseline.ts`: `runBaseline(repoPath, testCommands):
  Promise<BaselineResult>` — runs each test command 3 times, classifies `passing`/`failing`/`flaky` per
  `runsFailed` (data-model.md §2), captures build warnings/lint findings/untested areas.
- [ ] T012 [US1] (depends on T011) `kiln/packages/durable/src/gate/move.ts`: gate0's own `approve` move settling
  triggers a baseline refresh, committing `kiln.baseline` and the `baseline.refreshed` event (flip to `emitted:
  true` in `process-fit.ts`) — research.md R2.
- [ ] T013 [US1] (depends on T011, T012) `kiln/packages/cli/src/gate-commands.ts`: bridge r30's own
  `scan/src/build-ci.ts` test-command inventory through to T012's own trigger as plain data (the `cli`-layer
  bridge `durable`'s own layering requires — research.md R2, matching `scan-commands.ts`'s own precedent).
- [ ] T014 [US1] (depends on T011) Verification and Code review brief computations: add `VerificationClassification`
  (data-model.md §3) — compare a feature's own fresh test run against the current `BaselineDocData`, splitting
  `newFailures`/`preExistingFailures`/`notProvable`; a pre-existing failure alone never blocks the feature
  (FR-005).
- [ ] T015 [P] [US1] `kiln/packages/durable/tests/tasks/baseline.test.ts`: an always-failing test classifies
  `failing` (`runsFailed: 3`); an intermittent one classifies `flaky` (`0 < runsFailed < 3`); a refresh overwrites
  the document in place, never appending a history (SC-001, SC-002).
- [ ] T016 [P] [US1] A brief-classification test (wherever Verification/Code review brief tests already live):
  confirms new/pre-existing/not-provable never fold together, and a pre-existing-only failure does not block
  (SC-002).

**Checkpoint**: the baseline is real, refreshed at gate0, and read by Verification/Code review — independently
testable.

---

## Phase 4: User Story 2 - A factory only writes inside its own territory (Priority: P1)

**Goal**: an out-of-territory `write-file` call pauses at the tool level exactly like any other risky call, is
allowed only once per call, and is flagged (soft) at Code review (spec.md FR-010…015, BROWN-3).

**Independent Test**: set a territory on a factory; confirm a write inside it proceeds, a write outside it pauses
for a person and is recorded on decision, a second later out-of-territory call pauses again rather than reusing
the earlier allowance, and the feature's diff touching the out-of-territory file is flagged at Code review
(spec.md's own Independent Test for US2).

- [ ] T017 [P] [US2] `kiln/packages/durable/src/tasks/territory.ts`: `isPathOutsideTerritory(territory: string[]
  | undefined, path: string): boolean` using T003's `contracts/src/glob.ts` (`undefined`/absent territory means
  unrestricted — FR-015).
- [ ] T018 [US2] (depends on T017) `kiln/packages/durable/src/tasks/unit.ts`: build and inject an
  `isOutsideTerritory` closure (over `s`/the roadmap row's current `territory`) into the `runTurn` call, the same
  way `decisionFor` is already injected at line ~97 (research.md R1).
- [ ] T019 [US2] (depends on T018) `kiln/packages/workers/src/conversation.ts`: `TurnInput`'s own locally-duplicated
  shape gains `isOutsideTerritory?: (toolName: string, args: Record<string, unknown>) => boolean`; `executeOrPause`
  gains the second trigger — `decl.risky || (call.name === "write-file" && input.isOutsideTerritory?.(call.name,
  call.arguments))` — reusing the existing `waitForDecision`/`decideRisky` pause, which already commits
  `tool-approval.decided` on decision (no new event — research.md R1/R6). A later out-of-territory call is always
  a fresh pause (FR-013).
- [ ] T020 [US2] `kiln/packages/director/src/territory-flag.ts`: `flagOutOfTerritory(diffFacts, territory):
  { outOfTerritoryFiles: string[] }`, fed into the existing `code-reviewer` judge's own context assembly as an
  added finding, never a verdict (FR-014, Constitution I).
- [ ] T021 [P] [US2] `kiln/packages/durable/tests/tasks/territory.test.ts`: a path matching a territory glob is
  inside; one that doesn't is outside; `undefined` territory means nothing is outside (SC-003).
- [ ] T022 [P] [US2] `kiln/packages/workers/tests/conversation.test.ts` (new cases): an out-of-territory
  `write-file` call pauses and is recorded on decision; an in-territory call never pauses for this reason; a
  second out-of-territory call on the SAME unit pauses again rather than reusing an earlier allowance (SC-003).

**Checkpoint**: territory is settable, enforced at the tool level, and flagged (soft) at Code review —
independently testable, with no dependency on US1.

---

## Phase 5: User Story 3 - The Merge gate opens a real pull request, fitting the team's own process (Priority: P2)

**Goal**: branch/commit conventions, a real `CODEOWNERS` parse, CI shown as evidence (never marked passed by
KILN), and the Merge gate opening a real pull request via `gh` when a real remote is configured — direct-commit
otherwise; a teammate's edit to an open KILN pull request is recorded and triggers re-verification before merge
(spec.md FR-020…025, BROWN-5).

**Independent Test**: walk a feature to an approved Merge gate against a repository with a real remote and `gh`
authenticated; confirm a real pull request opens using the team's own branch/commit/PR-template conventions, CI
result and required-reviewer data show in the brief, and a teammate's direct push to that open PR is recorded with
its real author and triggers re-verification; separately confirm a factory with no remote configured commits
directly, unchanged from today (spec.md's own Independent Test for US3, plus the 2026-12-22 clarification).

- [ ] T023 [P] [US3] `kiln/packages/workshop/src/codeowners.ts`: `parseCodeowners(text): CodeownersRule[]` (real
  `CODEOWNERS` gitignore-style syntax) and `ownersFor(rules, path): string[]` (last-matching-rule-wins —
  data-model.md §4, research.md R4), fed by r30's own `profile.ts`'s already-captured raw `CODEOWNERS` text.
- [ ] T024 [P] [US3] `kiln/packages/workshop/src/pull-request.ts`: `hasRealRemote(worktreeDir): Promise<boolean>`
  (shells to `git remote get-url origin`, asked fresh every time — never cached from setup time, research.md R3);
  `openPullRequest(worktreeDir, opts): Promise<PullRequestResult>` (shells to `gh pr create`, data-model.md §5);
  teammate-edit detection (`gh pr view --json commits` or equivalent) returning `TeammateEdit[]` (data-model.md
  §6).
- [ ] T025 [US3] (depends on T024) The Merge gate's own approve-move handling: when `hasRealRemote` is true, calls
  `openPullRequest` and commits `pull-request.opened` (flip to `emitted: true`) instead of committing directly;
  when false, commits directly exactly as today — no new event, no behavior change (FR-023, the 2026-12-22
  clarification). Merge gate brief gains `ciResult`, `requiredReviewers` (via T023), `pullRequest`,
  `teammateEdits` (contracts/territory-baseline-process.md's own brief-additions table). KILN never writes a
  passed/failed verdict back to any check — `ciResult` is read-only evidence (FR-022).
- [ ] T026 [US3] (depends on T023) Work plan brief gains `codeOwners` (via T023's `ownersFor`, one entry per
  work-plan-named path) and `sharedPaths` (paths outside every territory the work plan names as needed — FR-011,
  FR-021).
- [ ] T027 [US3] `kiln/packages/server/src/setup/machine.ts`: add a `gh` on-PATH check to `kiln doctor`'s existing
  machine-check list, following the same honest-degrade pattern already used for `ollama` (plan.md's own
  Technical Context).
- [ ] T028 [US3] `kiln/checks/network-allowlist.json`: add the one new non-loopback entry for
  `workshop/src/pull-request.ts`'s own `gh pr create`/`gh pr view` calls — the first entry in this file that is
  not `loopbackOnly` (plan.md's own Technical Context).
- [ ] T029 [P] [US3] `kiln/packages/workshop/tests/codeowners.test.ts`: last-matching-rule-wins precedence; a path
  matching no rule returns no owners.
- [ ] T030 [P] [US3] `kiln/packages/workshop/tests/pull-request.test.ts`: `hasRealRemote` true/false against a
  real local git repo with/without a configured `origin`; `openPullRequest`'s own `status` discriminates
  `opened`/`no-remote`/`failed` (SC-005, SC-006).

**Checkpoint**: a real pull request opens when a real remote exists, conventions/CODEOWNERS/CI show in the
briefs, direct-commit is unchanged when no remote exists, and a teammate's edit is recorded — independently
testable, depending only on Foundational (reads territory for `sharedPaths` but does not require US2's own
tool-level enforcement to be exercised).

---

## Phase 6: User Story 4 - Drift from the rest of the team is shown before it becomes a conflict (Priority: P2)

**Goal**: a rebase at the two defined points (before Implementation, before opening the pull request), with drift
in the feature's own touched files shown in the next brief and a genuine conflict left for a person to decide
(spec.md FR-030…032, BROWN-8).

**Independent Test**: change a file the feature's own work plan also names from outside the factory while a
feature is mid-flight; confirm the next rebase shows it as drifted in the following brief; repeat with a
same-line conflicting change and confirm the rebase stops, surfaced as a decision for a person (spec.md's own
Independent Test for US4).

- [ ] T031 [P] [US4] `kiln/packages/workshop/src/rebase.ts`: `rebaseAt(worktreeDir, point): Promise<RebaseResult>`
  — shells to `git rebase`, then calls `record/config/diff-facts.ts`'s own `diffFactsOf` again to compute which
  work-plan-named files also changed upstream (data-model.md §7, research.md R5); a genuine conflict (non-zero
  exit, `.git/rebase-merge` present) returns `outcome: "conflict"` without attempting to resolve it.
- [ ] T032 [US4] (depends on T031) Wire `rebaseAt` at the two defined points — before the Implementation gate and
  before opening the pull request (T025) — committing `rebase.completed` on every outcome (flip to `emitted:
  true`) (FR-030).
- [ ] T033 [US4] (depends on T032) The next brief after any rebase point reads the most recent `rebase.completed`
  event and shows `drifted`/`conflict` (contracts/territory-baseline-process.md's own Merge-gate-brief addition);
  a conflict is surfaced as a decision for a person, never resolved by a worker (FR-032).
- [ ] T034 [P] [US4] `kiln/packages/workshop/tests/rebase.test.ts`: a clean rebase with no upstream change to a
  work-plan-named file returns `outcome: "clean"`; one with a non-conflicting upstream change to such a file
  returns `"drifted"` naming it; one with a same-line conflicting change returns `"conflict"` without resolving it
  (SC-007, SC-008).

**Checkpoint**: rebase runs at both defined points, drift and conflicts are both shown and never silently
resolved — independently testable, depending on US2 only for which files are named (not for its own enforcement
to be exercised).

---

## Phase 7: Polish & Cross-Cutting Concerns

- [ ] T035 [P] Exercise the Edge Cases section end to end: no territory set (unrestricted), the baseline's own
  run-to-run instability, a shared-path write not pre-named in the work plan, missing PR-template/CODEOWNERS, a
  PR-open failure distinct from no-remote-at-all, a teammate edit arriving mid-Merge-gate-review, a long-undecided
  rebase conflict (spec.md Edge Cases).
- [ ] T036 [P] Run `node kiln/tests/run.ts` and `kiln check` — confirm the same clean baseline T001 recorded, no
  new dead-type or boundary-check failures.
- [ ] T037 Run `quickstart.md`'s four scenarios end to end against a real repository with a real git remote and
  `gh` authenticated.
- [ ] T038 [P] Confirm `docs/concepts/brownfield.md` needs no edit — this row implements §5.2/§8/§9's own
  already-decided shape rather than redefining it; note any real divergence found while implementing, rather than
  silently absorbing it.

---

## Dependencies & Execution Order

### Phase Dependencies

- **Setup (Phase 1)**: no dependencies — can start immediately.
- **Foundational (Phase 2)**: depends on Setup — BLOCKS all user stories.
- **User Stories (Phase 3-6)**: all depend on Foundational completion.
  - US1 (Phase 3) has no dependency on any other story.
  - US2 (Phase 4) has no dependency on US1.
  - US3 (Phase 5) reads territory (T026's `sharedPaths`) but does not need US2's own tool-level pause to be
    exercised — the two are independently testable.
  - US4 (Phase 6) reads territory for "files the feature touches" and shares US3's own worktree/git discipline,
    but does not depend on US3's own pull-request-opening being exercised — only on the SAME worktree existing.
- **Polish (Phase 7)**: depends on every user story actually wanted being complete.

### Within Each User Story

- The pure/data-producing module (baseline/territory/codeowners/rebase) before the task- or gate-commit-path
  wiring that calls it.
- Gate-commit-path wiring before the brief additions that read its own output.
- Implementation before its own tests.

### Parallel Opportunities

- All Setup tasks marked [P] can run in parallel.
- T003/T005/T008 (the three independent Foundational primitives) can all run in parallel; T004/T006/T007/T009/T010
  each depend on exactly one of them.
- US1 and US2 can be fully built and tested in parallel with each other — neither shares a file with the other.
- US3's T023 (codeowners) and T024 (pull-request) are independent files and can run in parallel; T025/T026 each
  depend on one of them.
- US4 can start as soon as Foundational lands — it does not need to wait for US3, despite sharing `workshop`.

---

## Parallel Example: User Story 2's territory mechanism

```bash
# Launch the two independent write-ups for User Story 2:
Task: "isPathOutsideTerritory in kiln/packages/durable/src/tasks/territory.ts"
Task: "territory.test.ts in kiln/packages/durable/tests/tasks/territory.test.ts"
```

---

## Implementation Strategy

### MVP First (User Stories 1 and 2 Only)

1. Complete Phase 1: Setup.
2. Complete Phase 2: Foundational (CRITICAL — blocks all stories).
3. Complete Phase 3: User Story 1 — the baseline.
4. Complete Phase 4: User Story 2 — territory.
5. **STOP and VALIDATE**: both of BROWN-2/BROWN-3's own safety foundations work end to end, independently, before
   any pull-request-opening or rebase mechanism exists.

### Incremental Delivery

1. Setup + Foundational → foundation ready.
2. Add US1 (the baseline) → test independently → Verification/Code review already separate new-vs-pre-existing.
3. Add US2 (territory) → test independently → out-of-territory writes already refused at the tool level.
4. Add US3 (process-fit) → test independently → a real pull request opens, fitting the team's own process.
5. Add US4 (base drift) → test independently → drift is shown before it becomes a conflict.

## Notes

- Tests are included because the codebase this row ships into already follows a one-file-per-module,
  `node:test`-via-`tests/run.ts` testing convention throughout (not because spec.md explicitly requested TDD) —
  matching `specs/034-existing-codebases-part-1/tasks.md`'s own precedent.
- `[P]` tasks touch different files with no dependency between them.
- `[Story]` labels map every user-story-phase task to US1-US4 for traceability.
- Every new event type starts `emitted: false` (T005) and flips to `emitted: true` at its own first real commit
  site, named task by task above — never flipped ahead of the implementation that makes it true.
- research.md R6 already revised spec.md's own guessed 5-event list down to 3 real new events — no task above
  invents a 4th or 5th; territory's own set/edit and refusal/allowance both reuse existing events
  (`roadmap.row-edited`, `tool-approval.decided`), confirmed in Foundational (T008-T010) and US2 (T019).
