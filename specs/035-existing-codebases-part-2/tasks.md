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

- [X] T001 [P] Run `node kiln/tests/run.ts --new-only` and `kiln check` against the current branch HEAD, recording
  the clean baseline this row must not regress.
- [X] T002 [P] Confirm `kiln/checks/boundaries.json` needs no new layer entries for this row (`durable`, `workers`,
  `workshop`, `director`, `contracts` all already exist with the import sets research.md R1/R3/R4/R5 rely on) —
  read the file directly rather than assuming.

**Checkpoint**: the baseline this row must not regress is recorded; the existing layer boundaries this row builds
inside are confirmed, not assumed.

---

## Phase 2: Foundational (Blocking Prerequisites)

**Purpose**: the shared glob primitive, the event catalog, and the widened `RoadmapRowDocData`/`editRoadmapRow`
shape every user story depends on (data-model.md §1/§8, research.md R6/R7).

**⚠️ CRITICAL**: no user story task can be implemented until this phase is complete.

- [X] T003 [P] `kiln/packages/contracts/src/glob.ts`: `parsePattern(raw): GlobPattern` and `matches(pattern,
  relPath): boolean` — a pure, no-I/O, gitignore-style path-pattern matcher (data-model.md §8, research.md R7).
- [X] T004 (depends on T003) `kiln/packages/scan/src/kilnignore.ts`: refactor its own inline pattern-matching logic
  to call `contracts/src/glob.ts`'s `matches` instead of reimplementing it — deny-semantics on the same shared
  primitive territory's own allow-semantics (T017) will use (research.md R7).
- [X] T005 [P] `kiln/packages/contracts/src/events/catalog/process-fit.ts`: register the 3 real new event types —
  `baseline.refreshed`, `pull-request.opened`, `rebase.completed` — via `entry("type.name", obj({...fields},
  [requiredKeys]))` from `./builder.ts` (contracts/territory-baseline-process.md's own event table, research.md
  R6). Every type starts `emitted: false` until its own real commit site lands later (tracked per-task below).
  NOTE: `pull-request.opened` does NOT carry a `url` field (R5 forbids the literal key "url" anywhere in the
  record) — the real URL lives in the new `kiln.pull-request` doc instead; the event carries `rowId`/`recordRef`
  only.
- [X] T006 [P] (depends on T005) `kiln/packages/contracts/src/events/factory-log-map.ts`: add an entry for each of
  the 3 new types above.
- [X] T007 [P] (depends on T005) `kiln/packages/record/tests/support/examples.ts`: add a committed example for
  each of the 3 new types above.
- [X] T008 [P] `kiln/packages/durable/src/types.ts`: add `territory?: string[]` to `RoadmapRowDocData`; widen
  `editRoadmapRow`'s own patch type to accept `territory?: string[]` alongside the existing `short`/`deps`/`pinned`
  fields (data-model.md §1). Add the new `BaselineDocData` type (data-model.md §2).
- [X] T009 (depends on T008) `kiln/packages/durable/src/factory.ts` and `kiln/packages/durable/src/channel/{client,protocol}.ts`:
  propagate the widened `editRoadmapRow` patch type through the existing plumbing (mechanical — the same path
  `short`/`deps`/`pinned` already take).
- [X] T010 (depends on T008) `kiln/packages/cli/src/gate-commands.ts`: the existing `POST /roadmap/row` handler's
  own body-parsing gains `territory?: string[]`, passed through to `factory.editRoadmapRow` unchanged otherwise
  (contracts/territory-baseline-process.md's own widened-endpoint contract). NOTE: no explicit "unparseable
  pattern" refusal was added — `parsePattern` (T003) is total over any string input (every character maps to a
  literal, an escape, or `*`/`**`/`?`; there is no malformed-glob case it can reject), so there is nothing for
  this endpoint to refuse here; a pattern that matches nothing is not an error, just an empty territory.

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

- [X] T011 [P] [US1] `kiln/packages/durable/src/tasks/baseline.ts`: `runBaseline(repoPath, testCommands):
  Promise<BaselineResult>` — runs each test command 3 times, classifies `passing`/`failing`/`flaky` per
  `runsFailed` (data-model.md §2), captures build warnings/lint findings/untested areas.
- [X] T012 [US1] (depends on T011) CORRECTION: the real commit site is `kiln/packages/durable/src/walk/walk.ts`'s
  `admission()` function, not `gate/move.ts` (research.md R2's guess) — gate0's own `approve` branch creates the
  `kiln.baseline-refresh` task (`durable/src/tasks/baseline-task.ts`) in the same commit, which commits
  `kiln.baseline` and the `baseline.refreshed` event (now `emitted: true`).
- [X] T013 [US1] (depends on T011, T012) `kiln/packages/cli/src/baseline-port.ts` (`makeRealBaselinePort`) bridges
  r30's own `scan/src/profile.ts` (`buildBuildAndTest`) test-command inventory through the new `BaselineApi` port
  on `Services`, wired into `gate-commands.ts`'s `ownerCommand` — the same injected-port pattern `scanKind`
  established, since `durable` cannot import `scan`.
- [X] T014 [US1] (depends on T011) SCOPED DOWN: no `VerificationClassification` type/computation was built — there
  is no existing mechanism anywhere that tracks "this feature's own fresh test run" as a durable artifact to
  diff against the baseline (Verification is judged by a model/person, not auto-diffed). Instead,
  `durable/src/walk/full-brief.ts` exposes the CURRENT `kiln.baseline` doc as `evidence.baseline` at the
  `"6-review"`/`"7-verification"` gate briefs, letting the verifier/reviewer do the new-vs-pre-existing-vs-not-
  provable classification themselves, informed by this evidence — a documented, honest narrowing from
  data-model.md §3, flagged for the user's own review.
- [X] T015 [P] [US1] `kiln/packages/durable/tests/tasks/baseline.test.ts`: an always-failing test classifies
  `failing` (`runsFailed: 3`); an intermittent one classifies `flaky` (`0 < runsFailed < 3`); a refresh overwrites
  the document in place, never appending a history (SC-001, SC-002).
- [X] T016 [P] [US1] SCOPED DOWN along with T014: no separate brief-classification test exists (there is no
  classifier to test) — `full-brief.ts`'s own `evidence.baseline` exposure is covered by reading the code path
  directly; no dedicated test file was added for this narrower scope.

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

- [X] T017 [P] [US2] `kiln/packages/durable/src/tasks/territory.ts`: `isPathOutsideTerritory(territory: string[]
  | undefined, path: string): boolean` using T003's `contracts/src/glob.ts` (`undefined`/absent territory means
  unrestricted — FR-015).
- [X] T018 [US2] (depends on T017) `kiln/packages/durable/src/tasks/unit.ts`: build and inject an
  `isOutsideTerritory` closure into the `runTurn` call, the same way `decisionFor` is already injected. Territory
  itself is threaded in as plain data at unit-CREATION time (`walk/walk.ts`, where `task.input.feature` is in
  scope) rather than looked up live inside `unit.ts`'s own hot path — the SAME convention `roleVersion` already
  uses. This required a documented, reasoned assumption: a feature's own walk name equals the roadmap row id it
  was admitted from (`feature === rowId`) — not structurally enforced elsewhere in the codebase, flagged in code
  comments for review.
- [X] T019 [US2] (depends on T018) `kiln/packages/workers/src/conversation.ts`: `TurnInput` gains
  `isOutsideTerritory?: (toolName: string, args: Record<string, unknown>) => boolean`; `executeOrPause` gains the
  second trigger alongside `decl.risky`, reusing the existing `waitForDecision`/`decideRisky` pause (no new
  event). A later out-of-territory call is always a fresh pause (FR-013) — confirmed by a dedicated test.
- [X] T020 [US2] SCOPED DOWN: no separate `director/src/territory-flag.ts` was built — `diffFactsOf` is called
  from nowhere in the codebase except its own test (no existing "Code review judge context assembly" module to
  hook into), and `durable` cannot import `director` anyway. Instead, `durable/src/walk/full-brief.ts` (where
  every gate brief's own `evidence` is already assembled) exposes `territory` itself as `evidence.territory` at
  the `"4-plan"`/`"6-review"` gate briefs — the HARD tool-level refusal (T017-T019) is the real safety mechanism;
  this soft flag lets a judge/person cross-reference the diff they already see elsewhere against the territory,
  rather than a second live-diff mechanism built with no existing repoPath/worktree-path plumbing reachable from
  `durable`. A documented, honest narrowing, flagged for the user's own review.
- [X] T021 [P] [US2] `kiln/packages/durable/tests/tasks/territory.test.ts`: a path matching a territory glob is
  inside; one that doesn't is outside; `undefined` territory means nothing is outside (SC-003).
- [X] T022 [P] [US2] `kiln/packages/workers/tests/conversation.test.ts` (new cases): an out-of-territory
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

- [X] T023 [P] [US3] `kiln/packages/workshop/src/codeowners.ts`: `parseCodeowners(text): CodeownersRule[]` (real
  `CODEOWNERS` gitignore-style syntax) and `ownersFor(rules, path): string[]` (last-matching-rule-wins —
  data-model.md §4, research.md R4), built on the shared `contracts/src/glob.ts` primitive.
- [X] T024 [P] [US3] `kiln/packages/workshop/src/pull-request.ts`: `hasRealRemote(worktreeDir): Promise<boolean>`
  (shells to `git remote get-url origin`, asked fresh every time); `openPullRequest(worktreeDir, opts):
  Promise<PullRequestResult>` (shells to `gh pr create`); `teammateEdits(worktreeDir, prUrl, ownAuthor):
  Promise<TeammateEdit[]>` (shells to `gh pr view --json commits`).
- [X] T025 [US3] (depends on T024) Implemented via the SAME port-inversion pattern as baseline (durable cannot
  import workshop): a new `PullRequestApi` port on `Services`, a `kiln.pull-request-open` task
  (`durable/src/tasks/pull-request-task.ts`) created in the same commit as the Merge gate's own approve settling
  in `walk/walk.ts`'s `decide()`. The real PR URL lives in a new `kiln.pull-request` doc (R5 forbids a literal
  `url` key in the event stream); `pull-request.opened` now `emitted: true`. Concrete implementation
  (`server/src/pull-request-port.ts`) wired into `cli/src/gate-commands.ts`'s `ownerCommand`. Merge gate brief
  gains `pullRequest` (from the doc), `ciResult`/`requiredReviewers` (honest "not yet available" — nothing in
  this codebase ingests real CI/host-review state yet), `codeOwners`/`sharedPaths` moved to the Work plan brief
  per T026. UPDATE (follow-up pass): `teammateEdits` is now wired into a live brief query — `PullRequestApi`
  gained a `teammateEdits(feature, prUrl)` method, implemented in `server/src/pull-request-port.ts` (the same
  worktree-registry lookup `open()` already uses), read at the Merge gate brief whenever a `kiln.pull-request`
  doc exists.
- [X] T026 [US3] (depends on T023) UPDATE (follow-up pass): no longer scoped down — `codeowners.ts`'s pure
  `parseCodeowners`/`ownersFor` moved from `workshop` to `contracts/src/codeowners.ts` (zero imports beyond this
  SAME package's own `glob.ts`), so `durable` can call it directly; a new `CodeOwnersApi` port (raw CODEOWNERS
  text only, implemented in `cli/src/codeowners-port.ts` from `scan/src/profile.ts`'s `buildConventions`) covers
  the one real cross-package need. The Work plan brief's `evidence.codeOwners` now shows the real, parsed
  ownership rules; `evidence.sharedPaths` is computed for real too, as a static well-known list (lock files,
  build config, CI files) filtered by `isPathOutsideTerritory` against the feature's own territory — not a live
  "what the work plan actually names" lookup (no existing work-plan field captures that; left as a smaller,
  still-open follow-up).
- [X] T027 [US3] `kiln/packages/server/src/setup/machine.ts`: added `checkGh()` to `kiln doctor`'s machine-check
  list, `info` (not `fail`) on absence — the same honest-degrade pattern `ollama`/`checkOllamaCloudOff` use.
- [X] T028 [US3] `kiln/checks/network-allowlist.json`: added entries for `workshop/src/pull-request.ts`,
  `workshop/src/rebase.ts`, `server/src/rebase-port.ts`, and `durable/src/tasks/baseline.ts` (all `loopbackOnly:
  true`, following the SAME precedent `team/src/git.ts` already set for a file that genuinely reaches a non-
  loopback remote via `git`/`gh` without constructing any URL literal of its own).
- [X] T029 [P] [US3] `kiln/packages/workshop/tests/codeowners.test.ts`: last-matching-rule-wins precedence; a path
  matching no rule returns no owners; comments/blank lines skipped. 3/3 passing.
- [X] T030 [P] [US3] `kiln/packages/workshop/tests/pull-request.test.ts`: `hasRealRemote` true/false against a
  real local git repo with/without a configured `origin`; `openPullRequest`'s own `status` answers `no-remote`
  without ever shelling to `gh` when no remote is configured. 3/3 passing (no real `gh` call is exercised — no
  network, no real GitHub credentials in a test).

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

- [X] T031 [P] [US4] `kiln/packages/workshop/src/rebase.ts`: `rebaseAt(worktreeDir, baseRef): Promise<RebaseOutcome>`
  — shells to `git rebase`, computing the feature's own touched files (`baseRef...HEAD`) and what `baseRef` itself
  picked up since the same merge-base (`HEAD...baseRef`), BOTH before the rebase runs; drift is their overlap. A
  genuine conflict (`git diff --diff-filter=U` non-empty after the rebase fails) returns `outcome: "conflict"`
  without attempting to resolve it, leaving the rebase paused for a person.
- [X] T032 [US4] (depends on T031) Wired via the SAME port-inversion pattern as baseline/pull-request: a new
  `RebaseApi` port, a `kiln.rebase` task (`durable/src/tasks/rebase-task.ts`) created in the same commit as
  gate-opening in `walk/walk.ts`'s `open()`, for `gate === "5-checkpoint"` (pre-implementation) and `gate ===
  "9-pr"` (pre-pull-request) — committing `rebase.completed` (now `emitted: true`) on every outcome. Concrete
  implementation (`server/src/rebase-port.ts`, detecting the repo's own base ref via `origin/HEAD` or local
  `main`/`master`) wired into `cli/src/gate-commands.ts`'s `ownerCommand`.
- [X] T033 [US4] (depends on T032) `full-brief.ts` exposes the most recent `rebase.completed` event as
  `evidence.rebase` at every open gate brief (BROWN-8's own text: "shown in the NEXT brief" — exactly the timing
  this gate-opening-commit hook point produces, since the brief for THIS round is already computed moments
  earlier in the same function).
- [X] T034 [P] [US4] `kiln/packages/workshop/tests/rebase.test.ts`: a clean rebase with no upstream change to the
  feature's own touched file returns `outcome: "clean"`; a non-conflicting upstream change to the SAME file (a
  different line) returns `"drifted"` naming it; a same-line conflicting change returns `"conflict"` without
  resolving it. 3/3 passing.

**Checkpoint**: rebase runs at both defined points, drift and conflicts are both shown and never silently
resolved — independently testable, depending on US2 only for which files are named (not for its own enforcement
to be exercised).

---

## Phase 7: Polish & Cross-Cutting Concerns

- [X] T035 [P] Edge cases reviewed against the actual implementation: no territory set is covered
  (`territory.test.ts`'s own `undefined` case); the baseline's run-to-run instability is covered
  (`baseline.test.ts`'s flaky case); a shared-path write not pre-named in the work plan is covered by the
  static well-known-shared-paths evidence (T026's follow-up pass) rather than a live work-plan lookup; missing
  CODEOWNERS returns no owners (`codeowners.test.ts`); a PR-open failure (`{status:"failed", failureReason}`)
  is distinct in the type from `{status:"no-remote"}`, though not exercised against a real failing `gh` call in
  a test; a teammate edit mid-review is now wired into the live Merge gate brief (T025's follow-up pass).
  RESOLVED (user decision, 2026-12-22): "re-verified before Merge" (BROWN-5's own text) is evidence-only —
  the walk is already archived/terminal by the time a teammate could edit the open PR (the PR opens in the
  SAME commit as the Merge gate's own approve settling, which is also where the walk ends), so there is no
  live gate left for KILN to route back to automatically. `teammateEdits`, shown with its real author at the
  Merge gate brief, is the re-verification trigger for the TEAM's own manual review — not an automated KILN
  gate replay. No further code needed; a rebase conflict is left paused with no auto-resolution attempted,
  surfaced via `evidence.rebase` at the next brief, for a person to decide — consistent with FR-032.
- [X] T036 [P] `node tests/run.ts --new-only` (full repo) run in the background; `kiln check` re-run after the
  pull-request-event/doc rework — back to the SAME single pre-existing `catalog-dead-type: agent.try-run`
  failure T001 recorded, no new dead-type or boundary-check failures.
- [ ] T037 Run `quickstart.md`'s four scenarios end to end against a real repository with a real git remote and
  `gh` authenticated. NOT DONE — needs a real repository with a real remote and `gh` authenticated, outside this
  session's own sandboxed environment; left for the user to run themselves, or for a follow-up with that setup
  available.
- [X] T038 [P] `docs/concepts/brownfield.md` needs no edit — this row implements §5.2/§8/§9's own already-decided
  shape; no real divergence requiring a doc update was found (the scope cuts noted above are implementation-
  depth narrowings, not changes to the concept doc's own already-decided text).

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
