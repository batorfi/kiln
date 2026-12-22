---

description: "Task list for Existing codebases, part 1 (r30)"
---

# Tasks: Existing codebases, part 1

**Input**: Design documents from `/specs/034-existing-codebases-part-1/`
**Prerequisites**: plan.md, spec.md, research.md, data-model.md, contracts/codebase-scan.md, quickstart.md

## Format: `[ID] [P?] [Story] Description`

- **[P]**: Can run in parallel (different files, no dependencies)
- **[Story]**: Which user story this task belongs to (US1–US4)

## Phase 1: Setup

**Purpose**: stand up the new package and confirm the exact seams this row reuses, before any real logic is written.

- [X] T001 [P] Create `kiln/packages/scan/src/` and `kiln/packages/scan/tests/` directories.
- [X] T002 [P] Add `scan` to `kiln/checks/boundaries.json`'s `layers` with imports `["contracts", "record", "durable", "workers"]` — the exact set `knowledge` already has (research.md R1), confirmed against the file, not guessed. **Found during implementation (T014)**: corrected to add `knowledge` too — see research.md R1's own correction note.
- [X] T003 [P] Add `"#scan/*": "./packages/scan/src/*"` to the root `kiln/package.json`'s own `imports` map, alongside the 13 entries already there.
- [X] T004 Run `node kiln/tests/run.ts --new-only` and `kiln check` against the current `main` branch once, recording the clean baseline this row must not regress. Confirmed: `kiln check record` already fails on a clean `main` (pre-existing `catalog-dead-type: agent.try-run`, unrelated to r30); `packages/cli/tests/check-network.test.ts`'s own hardcoded "8 entries" assertion was already stale at HEAD too (real count was 14) — both pre-existing, not caused by this row.

**Checkpoint**: the package exists, is boundary-clean, and the baseline this row must not regress is recorded.

---

## Phase 2: Foundational (Blocking Prerequisites)

**Purpose**: the event catalog, the `kiln.scan` task skeleton, the new role file, and the CLI dispatch skeleton every user story depends on (data-model.md, research.md R2/R7/R9).

**⚠️ CRITICAL**: no user story task can be implemented until this phase is complete.

- [X] T005 [P] `kiln/packages/contracts/src/events/catalog/codebase.ts`: register all 7 event types — `codebase.profiled`, `codebase.profile-corrected`, `scan.estimated`, `scan.started`, `scan.pass-completed`, `scan.module-written`, `scan.completed` — via `entry("type.name", obj({...fields}, [requiredKeys]))` from `./builder.ts` (research.md R7, contracts/codebase-scan.md's own event table). Every type starts `emitted: false` until its own real commit site lands later (tracked per-task below) — `kiln check record`'s own dead-type scanner refuses `emitted: true` with no commit site in the tree.
- [X] T006 [P] (depends on T005) `kiln/packages/contracts/src/events/factory-log-map.ts`: add an entry for each new type above.
- [X] T007 [P] (depends on T005) `kiln/packages/record/tests/support/examples.ts`: add a committed example for each new type above.
- [X] T008 [P] `kiln/packages/scan/src/task.ts`: define the `kiln.scan` TaskKind skeleton (data-model.md §2) via `defineKilnTask` — phases `inventory | structure | repository | build-ci | understanding-run | understanding-collect | reconciliation | synthesis`; `initial()` returns `{phase: "inventory"}`; each phase initially a no-op that transitions straight to the next (real logic filled in per user story below); `abort()` commits a terminal `aborted` outcome, same shape every other task kind already uses.
- [X] T009 [P] `kiln.config/agents/codebase-understanding.md`: new role file — frontmatter `role: codebase-understanding`, `kind: work`, `tools: [read-file, write-file]`, `judges_gate: null`, `version: 1` (data-model.md §10); system prompt instructing it to read only the files staged into its own workspace, write one module page describing what the module does/how data flows/its domain terms/why the code looks as it does, and end with a plain JSON result naming the page it wrote.
- [X] T010 (depends on T008) `kiln/packages/cli/src/scan-commands.ts`: skeleton `scanCommand(sub, args): Promise<number>` dispatching `profile | correct | start | status | report` to not-yet-implemented placeholder handlers (research.md R9); argument parsing via the existing `flags()`/`need()` helpers from `./cli-flags.ts`; `--json` output flag; exit codes 0/1/2.
- [X] T011 (depends on T010) `kiln/packages/cli/src/main.ts`: add the one new dispatch line — `if (command === "scan") return import("./scan-commands.ts").then((m) => m.scanCommand(rest[0], rest.slice(1)));`.
- [X] T012 [P] `kiln/packages/scan/src/kilnignore.ts`: `.kilnignore` parser (gitignore-style syntax, additive-only against `.gitignore`) plus built-in generated/vendored/binary heuristics (header-comment markers, common vendor directory names and lockfiles, null-byte sniffing) — data-model.md §9, research.md R6.

**Checkpoint**: the `scan` package, its task skeleton, its role file, and `kiln scan`'s own dispatch all exist and compile; every new event type is registered as `emitted: false`; nothing real happens yet.

---

## Phase 3: User Story 1 - A quick, correctable profile of the codebase (Priority: P1) 🎯 MVP

**Goal**: a fast, read-only, correctable first read of an existing repository — shape, build/test, conventions, guidance, history, risk — that doubles as the plan the full scan starts from (spec.md FR-001…004).

**Independent Test**: point the profile step at a real, existing repository; confirm it returns within minutes with every category populated or honestly marked unavailable, that a person's correction persists and is never silently overwritten, and that nothing in the repository itself changes (spec.md's own Independent Test for US1).

- [X] T013 [P] [US1] `kiln/packages/scan/src/profile.ts`: `buildProfile(repoPath)` → `CodebaseProfile` (data-model.md §1) — shape (languages/size/modules/entry points, generated-or-vendored via T012), build/test commands and CI config, conventions (formatter/linter/commit style/branch naming/PR template/code owners), existing guidance (CONTRIBUTING/ADRs/architecture notes/agent instruction files, each citing its own source — FR-001), a light first read of history (active/stale areas, maintainers — not pass 3's own deep history), risk areas (untested/frequently-fixed/secrets-like — FR-002: a secrets-like finding's location only, never the matched text itself).
- [X] T014 [US1] (depends on T013) `kiln/packages/scan/src/pages.ts`: the measured/inferred page-writing wrapper around `knowledge/src/vault.ts`'s `ensureVault`/`writeVaultFile`/`addRawSource` — a page-level `label: measured | inferred` frontmatter field plus an inline per-claim tag convention for exceptions (research.md R5); used here to write the profile as the first page of the knowledge base (FR-004).
- [X] T015 [US1] (depends on T013, T014) `kiln/packages/cli/src/scan-commands.ts`: real `kiln scan profile [--json]` — calls `buildProfile`, writes it via T014, commits `codebase.profiled` (its first real commit site — flip to `emitted: true` in `codebase.ts`).
- [X] T016 [US1] (depends on T013) `kiln/packages/scan/src/profile.ts`: `recordCorrection(field, value, by)` — appends to `CodebaseProfile.corrections`, append-only (never mutates or removes an earlier entry — FR-003).
- [X] T017 [US1] (depends on T016) `kiln/packages/cli/src/scan-commands.ts`: real `kiln scan correct <field> <value> --by <person>` — commits `codebase.profile-corrected` (flip to `emitted: true`).
- [X] T018 [P] [US1] `kiln/packages/scan/tests/profile.test.ts`: every category populated or honestly marked unavailable (SC-001); a secrets-like finding never carries the matched text (SC-004); a correction persists through a later disagreeing scan finding, recorded as a contradiction, never a silent overwrite (SC-005).
- [X] T019 [P] [US1] `kiln/packages/cli/tests/scan-commands.test.ts` (profile/correct subset): `--json` shape; exit codes; the scanned repository's own `git status` stays clean after a profile run (FR-001).

**Checkpoint**: `kiln scan profile`/`kiln scan correct` are real, end-to-end, and independently testable.

---

## Phase 4: User Story 2 - The full scan's structural passes write a knowledge base the team can read (Priority: P1)

**Goal**: the deterministic, model-free passes (inventory, structure, repository history, build/CI/test inventory, reconciliation, synthesis) write cited, labelled pages into the knowledge base, durably and resumably (spec.md FR-010…027).

**Independent Test**: start the scan against a real repository, kill the process mid-pass, restart it, and confirm it resumes without re-running a completed pass; confirm every page cites the scanned commit, and the scan report names what was read/skipped/why and how long it took (spec.md's own Independent Test for US2).

- [X] T020 [P] [US2] `kiln/packages/scan/src/inventory.ts`: pass 1 — deterministic file enumeration honoring `.gitignore` and `.kilnignore` (T012), recording language/size/generated-or-vendored-or-binary per file (FR-020).
- [X] T021 [P] [US2] `kiln/packages/scan/src/structure.ts`: pass 2 — modules/packages, entry points, symbols, imports and the dependency graph, public interfaces (APIs/CLIs/events), config/schemas/migrations, third-party dependencies with licences (FR-021); territory-scoping input defaulting to the whole repository with no additional cap when none is configured (FR-013, research.md R8).
- [X] T022 [P] [US2] `kiln/packages/scan/src/repository.ts`: pass 3 — extends `knowledge/src/code.ts`'s own git-log seam for full history in scope, churn and co-change, code owners, tags/releases/branches; the most recent 2 years in commit-level detail, everything older summarised per module (FR-014, FR-022).
- [X] T023 [P] [US2] `kiln/packages/scan/src/build-ci.ts`: pass 4 — build/CI/test configuration inventory only, zero execution, zero flaky-versus-failing measurement (FR-023; the real baseline is explicitly r31's scope, FR-070).
- [X] T024 [US2] (depends on T020, T021, T022, T023) `kiln/packages/scan/src/reconciliation.ts`: pass 6 — checks existing docs/ADRs/Spec Kit specs/agent instruction files against what passes 1-5 found, recording a lint-style contradiction (both sides shown) wherever they disagree (FR-024).
- [X] T025 [US2] (depends on T020, T021, T022, T023, T024) `kiln/packages/scan/src/synthesis.ts`: pass 7 — codebase overview, architecture map, glossary, open-questions page, scan report (data-model.md §6/§7; FR-025, FR-026; FR-027 — no per-person ranking).
- [X] T026 [US2] (depends on T014, T020, T021, T022, T023, T024, T025) `kiln/packages/scan/src/task.ts`: fill in the `inventory | structure | repository | build-ci | reconciliation | synthesis` phases for real — each calls its own pass module, writes raw facts under `wiki/raw/scan/<commit>/` and pages under `wiki/pages/codebase/` via T014, commits `scan.pass-completed` once per phase (flip to `emitted: true`).
- [X] T027 [US2] (depends on T010, T026) `kiln/packages/cli/src/scan-commands.ts`: real `kiln scan start [--estimate-only]` (shows scope/passes/a machine-time estimate; commits `scan.estimated` always, `scan.started` only once confirmed — flip both to `emitted: true`), real `kiln scan status`, real `kiln scan report`.
- [X] T028 [P] [US2] `kiln/packages/scan/tests/inventory.test.ts`, `structure.test.ts`, `repository.test.ts`, `build-ci.test.ts`, `reconciliation.test.ts`, `synthesis.test.ts`: one generated, one vendored, one binary, and one `.kilnignore`-excluded file each named with its reason in the scan report (SC-006); the 2-year history boundary (US2 Acceptance Scenario 5); every written page cites the scanned commit and carries a label (SC-003).
- [X] T029 [US2] (depends on T026, T027) `kiln/packages/scan/tests/task.test.ts`: killing the process mid-pass and restarting resumes from the last completed phase, never re-running a finished one or duplicating its pages (SC-002, US2 Acceptance Scenario 3).

**Checkpoint**: the full scan's structural passes run durably end to end, independent of pass 5 — US2 is independently testable.

---

## Phase 5: User Story 3 - Module-by-module understanding, cited and labelled (Priority: P2)

**Goal**: pass 5 reads each module in turn, on the lane, yielding to any waiting gate work, checkpointed per module (spec.md FR-030…032, FR-040…043).

**Independent Test**: let the understanding pass run against a handful of modules; confirm each resulting module page cites real file/line/commit locations, that pausing and resuming continues from the next unfinished module, and that it only runs when no gate work is waiting on the lane (spec.md's own Independent Test for US3).

- [X] T030 [US3] (depends on T021, T026) `kiln/packages/scan/src/task.ts`: fill in the `understanding-run`/`understanding-collect` phases — the run/collect loop over pass 2's own module list (research.md R2, data-model.md §2): `understanding-run` stages the next not-yet-processed module's own scoped workspace (its files, dependency-graph-neighbor excerpts, and relevant knowledge pages — nothing else, per research.md R3), then creates its `kiln.unit` (role `codebase-understanding`, `needsLane: true`) and parks on it; `understanding-collect` reads its outcome and advances to the next module.
- [X] T031 (depends on T030, T009) Confirm `resolveModelFor(parsedConfig, "codebase-understanding")` (`cli/src/real-workers.ts`) resolves the new role against `kiln.config/agents/codebase-understanding.md` and the factory's own tier map, the same way `worker`/`keeper` already resolve (data-model.md §10) — no code change expected if the existing resolution is already role-name-generic; fix it if it is not.
- [X] T032 [US3] (depends on T030) `kiln/packages/scan/src/pages.ts`: write each finished module's page with its own file/line/commit citations and measured/inferred labelling (FR-040-042); commit `scan.module-written` once per module (flip to `emitted: true`).
- [X] T033 [US3] (depends on T030) Drift flagging: when the scanned commit moves on, mark a page's own citations drifted rather than silently current (FR-043) — a commit-comparison check, not a re-scan (that is r40's own later scope).
- [X] T034 [US3] (depends on T030, T032) `kiln/packages/scan/src/task.ts`: the `synthesis` phase commits `scan.completed` once every module has been processed (flip to `emitted: true`).
- [X] T035 [P] [US3] `kiln/packages/scan/tests/task.test.ts` (understanding subset): the understanding pass yields to waiting gate work and resumes automatically (US3 Acceptance Scenario 2, SC-008); pausing mid-module and resuming continues at the next unfinished module, never re-summarizing a finished one (US3 Acceptance Scenario 3, SC-002); an uncertain claim is labelled inferred with an open question recorded (US3 Acceptance Scenario 4).
- [X] T036 [P] [US3] `kiln/packages/cli/tests/scan-commands.test.ts` (status subset): `kiln scan status --json` reports `waitingOnLane`/`moduleIndex` correctly during the understanding pass.

**Checkpoint**: pass 5 runs durably, per module, yielding to gate work — US3 is independently testable on top of US2's own output.

---

## Phase 6: User Story 4 - A real discovered draft feeds the experience charter and design system (Priority: P3)

**Goal**: real screens/routes/flows/tokens/components replace r28's placeholder signal, still approved through r28's own unchanged mechanism (spec.md FR-050…052).

**Independent Test**: run the profile and scan against a repository with a real frontend and confirm the resulting drafts name real screens/routes or tokens/components instead of the placeholder's bare marker-directory list; run the same flow against a repository with no interface and confirm both drafts stay honestly empty (spec.md's own Independent Test for US4).

- [X] T037 [P] [US4] `kiln/packages/scan/src/discovery.ts`: produce `DiscoveredSignal[]` (data-model.md §8) — screens/routes/flows from pass 2's own interface inventory, tokens/components from the same, each labelled measured or inferred; an honestly empty array when no interface exists (FR-050, FR-051).
- [X] T038 [US4] (depends on T037) `kiln/packages/cli/src/init-commands.ts`: the one changed call site — format `DiscoveredSignal[]` into the flat `string[]` shape `settleCharter`/`settleDesignSystem` already accept (research.md R4), using the scan's own real signals in place of `discoverCharterSignals()`'s own placeholder once a scan has already run for this factory (falling back to the existing placeholder when it has not) — **zero change** to `server/src/setup/artifacts.ts` itself.
- [X] T039 [P] [US4] `kiln/packages/scan/tests/discovery.test.ts`: a repository with real screens/tokens produces named, labelled signals (SC-007); a repository with no interface produces an honestly empty signal set.
- [X] T040 [P] [US4] `kiln/packages/cli/tests/init-commands.test.ts` (added case): the discovered draft names real screens/routes or tokens/components once a scan has run, instead of the placeholder's bare marker-directory list; approval still lands through the existing, unchanged `settleCharter`/`settleDesignSystem` + `registry.ts` commit path.

**Checkpoint**: all four user stories are independently functional. US4 depends only on US2's own structural output (pass 2's interface inventory), not on US3.

---

## Phase 7: Polish & Cross-Cutting Concerns

- [X] T041 [P] Exercise the Edge Cases section end to end: a person's profile correction that later disagrees with a full-scan finding is recorded as a contradiction, never a silent overwrite (spec.md Edge Cases).
- [X] T042 [P] Run `node kiln/tests/run.ts` and `kiln check` — confirm the same clean baseline T004 recorded, no new dead-type or boundary-check failures.
- [X] T043 Run `quickstart.md`'s four scenarios end to end against a real repository (this repository itself is a reasonable target).
- [X] T044 [P] Confirm `docs/concepts/brownfield.md` needs no edit — this row implements §5.1/§5.3's own already-decided shape rather than redefining it; note any real divergence found while implementing, rather than silently absorbing it.

---

## Dependencies & Execution Order

### Phase Dependencies

- **Setup (Phase 1)**: no dependencies — can start immediately.
- **Foundational (Phase 2)**: depends on Setup — BLOCKS all user stories.
- **User Stories (Phase 3-6)**: all depend on Foundational completion.
  - US1 (Phase 3) has no dependency on any other story.
  - US2 (Phase 4) has no dependency on US1, but US1's `pages.ts` (T014) is reused by US2 (T026) — built once, in US1.
  - US3 (Phase 5) depends on US2's own module list and dependency graph (pass 2, T021) and its task skeleton (T026).
  - US4 (Phase 6) depends on US2's own interface inventory (pass 2, T021) — **not** on US3.
- **Polish (Phase 7)**: depends on every user story actually wanted being complete.

### Within Each User Story

- Models/data-producing modules before the task-kind phases that call them.
- Task-kind phases before the CLI commands that trigger them.
- Implementation before its own tests.

### Parallel Opportunities

- All Setup tasks marked [P] can run in parallel.
- All Foundational tasks marked [P] can run in parallel once T005 lands (T006/T007 both depend on it).
- US2's four independent pass modules (T020-T023) can all run in parallel — each is a separate file with no
  dependency on the others.
- US1 can be fully built and tested in parallel with US2's own pass modules (T020-T023), since US1 only shares
  `pages.ts` (T014) as a read dependency, not a write conflict.
- US4 can start as soon as US2's pass 2 (T021) lands — it does not need to wait for US3.

---

## Parallel Example: User Story 2's structural passes

```bash
# Launch all four independent pass modules together:
Task: "pass 1 (inventory) in kiln/packages/scan/src/inventory.ts"
Task: "pass 2 (structure) in kiln/packages/scan/src/structure.ts"
Task: "pass 3 (repository) in kiln/packages/scan/src/repository.ts"
Task: "pass 4 (build-ci) in kiln/packages/scan/src/build-ci.ts"
```

---

## Implementation Strategy

### MVP First (User Story 1 Only)

1. Complete Phase 1: Setup.
2. Complete Phase 2: Foundational (CRITICAL — blocks all stories).
3. Complete Phase 3: User Story 1 — the codebase profile.
4. **STOP and VALIDATE**: run `kiln scan profile`/`kiln scan correct` against a real repository independently.

### Incremental Delivery

1. Setup + Foundational → foundation ready.
2. Add US1 (the profile) → test independently → it is already useful on its own, before any full scan exists.
3. Add US2 (structural passes) → test independently → the knowledge base is readable before pass 5 exists.
4. Add US3 (understanding pass) → test independently → module pages exist, cited and labelled.
5. Add US4 (discovered charter/design-system draft) → test independently → real signal replaces r28's placeholder.

## Notes

- Tests are included because the codebase this row ships into already follows a one-file-per-module,
  `node:test`-via-`tests/run.ts` testing convention throughout (not because spec.md explicitly requested TDD) —
  matching `specs/033-first-run/tasks.md`'s own precedent.
- `[P]` tasks touch different files with no dependency between them.
- `[Story]` labels map every user-story-phase task to US1-US4 for traceability.
- Every new event type starts `emitted: false` (T005) and flips to `emitted: true` at its own first real commit
  site, named task by task above — never flipped ahead of the implementation that makes it true.
