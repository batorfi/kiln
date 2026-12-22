---

description: "Task list for New codebases (r29)"
---

# Tasks: New codebases

**Input**: Design documents from `/specs/037-new-codebases/`
**Prerequisites**: plan.md, spec.md, research.md, data-model.md, contracts/framing-decisions-skeleton.md, quickstart.md

## Format: `[ID] [P?] [Story] Description`

- **[P]**: Can run in parallel (different files, no dependencies)
- **[Story]**: Which user story this task belongs to (US1–US3)

All paths are under `kiln/` unless they start with `specs/`. Every new module gets one sibling `*.test.ts` in the
package's `tests/` directory (the existing one-file-per-module convention).

## Phase 1: Setup

**Purpose**: record the clean baseline this row must not regress. No new package is created (plan.md Structure
Decision), so there is no package/import-map setup.

- [X] T001 [P] Run `node kiln/tests/run.ts --new-only` and `npm run check` on the current branch HEAD, recording the
  clean baseline (the one known pre-existing `agent.try-run` dead-type failure is expected and not this row's).
- [X] T002 [P] Read `kiln/checks/boundaries.json` and confirm no new layer entries are needed: `director`, `server`,
  `durable`, `contracts`, `record`, `workshop`, `cli`, `knowledge` already exist with the import sets plan.md relies on
  (`cli` may import `durable`, `scan`, `workshop`, `director`, `server`; `durable` imports only `contracts`, `record`).

**Checkpoint**: baseline recorded; layer boundaries confirmed by reading, not assumed.

---

## Phase 2: Foundational (Blocking Prerequisites)

**Purpose**: the event catalog, the new document/port types, the flow-file key and the Decider guard that every user
story depends on (data-model.md §5/§8/§9, research.md R5/R8/R10).

**⚠️ CRITICAL**: no user story task can start until this phase is complete.

- [X] T003 [P] `packages/contracts/src/events/catalog/greenfield.ts`: register the 4 new event types via
  `entry("type.name", obj({...}, [required]))` from `./builder.ts` — `brief.approved {by, origin, digest, hasInterface}`,
  `decision.recorded {decisionId, choiceId, by, bindsConstitution}`, `decision.superseded {decisionId, supersededBy}`,
  `skeleton.verified-from-clean-clone {feature, commit, result}` (data-model.md §8). Every type starts `emitted: false`
  until its own commit site lands (flipped per-task below; `kiln check record` refuses an `emitted: true` type with no
  commit site). Register the new array in `events/catalog/index.ts`.
- [X] T004 [P] (depends on T003) `packages/contracts/src/events/factory-log-map.ts`: an entry per new event type.
- [X] T005 [P] (depends on T003) `packages/record/tests/support/examples.ts`: one committed example per new event type.
- [X] T006 [P] `packages/durable/src/types.ts`: add `ProductBriefDocData`, `OpenChoiceDocData`, `DecisionDocData`,
  `CleanCloneDocData` / `CleanCloneStep` (data-model.md §1/§3/§4/§6) and the two port types `CharterApi`, `CleanCloneApi`
  (§9).
- [X] T007 (depends on T006) `packages/durable/src/services.ts` and `packages/durable/src/factory.ts`: thread the two new
  optional ports `charter?: CharterApi` and `cleanClone?: CleanCloneApi` onto `Services` and `FactoryOptions`, the same
  way `codeOwners` is threaded (absent ⇒ never acting).
- [X] T008 [P] `packages/contracts/src/flow/types.ts`: add optional `verifyFromCleanClone?: boolean` to
  `FlowDefinition`; `packages/record/src/config/flow-files.ts`: `readFlowFile` reads `verify_from_clean_clone` beside
  `no_triage_skip` (research.md R8). A flow without the key is unchanged.
- [X] T009 [P] `packages/server/src/setup/approver.ts`: `requireDecider(configDir, actor)` over `readWorkshopConfig` +
  `rosterEntries` + `roleFor(..., "Decider")`, a no-op when no `workshop.yaml` exists (research.md R5).
- [X] T010 [P] Tests for T008 and T009: `packages/record/tests/flow-files.test.ts` (key read; absent key ⇒ false/absent;
  `no_triage_skip` unaffected) and `packages/server/tests/approver.test.ts` (Decider ok; non-Decider refused; no
  `workshop.yaml` ⇒ ok; a solo owner holds `decider`).

**Checkpoint**: event types, document/port types, the flow-file key and the Decider guard all exist and compile;
nothing real reads or writes them yet.

---

## Phase 3: User Story 1 - Framing a new product before any code exists (Priority: P1) 🎯 MVP

**Goal**: an approved product brief, a brief-drafted constitution and — where the brief names an interface — a charter
and a design system, each approved by the right person (spec.md FR-002…FR-008, GREEN-1/2/3).

**Independent Test**: on a fresh `new-empty` factory, write a brief that names an interface, draft and approve the
constitution, charter and design system citing the brief; confirm a non-Decider is refused for charter/design system;
repeat with `--interface false` and confirm neither is offered.

### Tests for User Story 1

- [X] T011 [P] [US1] `packages/director/tests/framing-checks.test.ts`: brief with a missing/empty heading fails; a
  constitution principle with no `citedFrom` fails; charter/design-system missing a required section fail; hand-written
  and drafted documents pass the same checks.
- [X] T012 [P] [US1] `packages/director/tests/brief-feed.test.ts`: Outcomes→`goals`, Non-goals→`mustNots`,
  Constraints→`constraints`; an exact-duplicate entry is not added twice; an entry a person already wrote is never
  overwritten.
- [X] T013 [P] [US1] `packages/cli/tests/brief-commands.test.ts`, `framing-commands.test.ts`: the contract's refusals —
  approve with an empty heading; approve without `--interface`; charter/design-system draft refused before a brief
  exists and refused for `hasInterface:false`; non-Decider refused on charter/design-system approve and amend; amend
  refused while a feature's gate is open (gate0 not open); design-system `--add` allowed during that feature's
  `2a-experience` gate; a placeholder constitution approved at init is amended to a higher `version`, never replaced.

### Implementation for User Story 1

- [X] T014 [P] [US1] `packages/director/src/framing-checks.ts`: pure checks over a `FramingOutput`/document text per
  research.md R1 (seven brief headings non-empty; every constitution principle cites a source; charter has users,
  principles, journeys, screen map, voice, accessibility floor; design system has foundations, three token tiers,
  core components, specimen page).
- [X] T015 [P] [US1] `packages/director/src/roadmap/brief-feed.ts`: the pure merge of an approved brief into
  `roadmap-brief.md`'s shape (data-model.md §2), reusing `record/config/roadmap-brief.ts`'s read/write.
- [X] T016 [US1] (depends on T014) `packages/director/src/framing.ts`: `runFramingUnit(f, key, model, workspace, kind,
  inputs)` — schedules the bare `kiln.unit` with `role:"planner"` exactly as `schedulePlannerUnit` does, waits with the
  same bounded poll, runs T014's checks on the result, and returns a `FramingOutput`; a unit that settles with no result
  fails loudly (research.md R1). Add `framing.test.ts` for the schedule/check path using the existing planner fixture
  pattern in `kiln/fixtures/planner-drafts/`.
- [X] T017 [US1] (depends on T006, T014, T015) `packages/cli/src/brief-commands.ts`: `kiln brief draft|approve|show` per
  contracts/framing-decisions-skeleton.md — approve writes the vault page via `knowledge/src/vault.ts`
  (`writeVaultFile` + `commitUnitWork`), the `kiln.product-brief` document and `brief.approved` in one transaction, then runs the
  roadmap-brief feed. Flip `brief.approved` to `emitted: true` in T003's file.
- [X] T018 [US1] (depends on T009, T014, T016) `packages/cli/src/framing-commands.ts`: `kiln constitution|charter|
  design-system draft|approve|amend` — drafts via `runFramingUnit`, writes through r28's `settleConstitution`/
  `settleCharter`/`settleDesignSystem` (`origin:"drafted"`), commits through r28's `commit*Approved` at the right
  `version`; charter/design-system approve and amend call `requireDecider`; amendments call the gate0-open guard
  (T019). Constitution approve/amend is not role-guarded (spec scope).
- [X] T019 [P] [US1] `packages/cli/src/amendment-guard.ts`: `amendmentAllowed(store, kind, feature?)` — true when gate0 is
  open, or (design-system additions only) that feature's `2a-experience` gate is open; reads open gates from the store
  (research.md R6). Test in `packages/cli/tests/amendment-guard.test.ts`.
- [X] T020 [US1] (depends on T009) `packages/cli/src/init-commands.ts`: guard the existing `--charter-approve` and
  `--design-system-approve` branches with `requireDecider` only; no other `kiln init` behaviour changes (plan.md
  revision 3). Extend `init-commands.test.ts` with a non-Decider case and confirm every existing r28 test still passes.
- [X] T021 [US1] (REVISED during implementation: no owner route — drafting opens a real factory exactly as `kiln scan start` does, via `cli/src/framing-common.ts`'s `draftWithPlanner`; the `POST /framing/draft` route this task named was dropped) (depends on T016) `packages/cli/src/gate-commands.ts`: an owner route `POST /framing/draft`
  (`{kind, inputs}`) beside `/roadmap/shape` that calls `runFramingUnit`; the CLI's drafting subcommands call it over the
  channel, falling back to a clear "start `kiln owner` first" refusal.
- [X] T022 [US1] `packages/cli/src/main.ts`: dispatch `brief`, `constitution`, `charter`, `design-system` by dynamic
  import; extend `cli-usage` text.
- [X] T023 [P] [US1] `packages/durable/src/walk/full-brief.ts`: gate0 evidence gains `productBrief` (`{digest,
  approvedBy, hasInterface}` or "not yet available") read from `kiln.product-brief`; test in the existing
  `packages/durable/tests/full-brief.test.ts`.

**Checkpoint**: User Story 1 works on its own — a brief, constitution and (where applicable) charter/design system can
be drafted, approved and read back before any skeleton exists.

---

## Phase 4: User Story 2 - Deciding the technology a new product will be built on (Priority: P1)

**Goal**: a persisted open-choice list, decision pages with freeform evidence, supersession, constitution binding, and
the decisions visible in Architecture briefs and gate0 readiness (spec.md FR-010…FR-015, GREEN-4).

**Independent Test**: approve an open-choice list, decide one choice with evidence, see it in an Architecture brief,
decide it again and see both pages with the later one authoritative; gate0 readiness shows decided vs open and does not
block admission.

### Tests for User Story 2

- [X] T024 [P] [US2] `packages/cli/tests/decision-commands.test.ts`: `approve-list` persists one doc per choice; `decide`
  writes page + doc + `decision.recorded` in one transaction; a second `decide` on the same `choiceId` marks the first
  `superseded` and commits `decision.superseded` in the same transaction; `decide` without `--option` is refused (no
  default is ever selected); `--binds-constitution` refuses to report done until the constitution is re-approved at the
  next version; `bench:` evidence is accepted unvalidated.
- [X] T025 [P] [US2] Extend `packages/durable/tests/full-brief.test.ts`: gate0 `openChoices` shows decided/open correctly;
  `2-architecture` `decisions` lists current first and superseded marked; neither affects `judgeExtras` (admission is
  never blocked by open choices).

### Implementation for User Story 2

- [X] T026 [US2] (depends on T006, T016) `packages/cli/src/decision-commands.ts`: `kiln decision propose|approve-list|
  list|decide|show` per the contract; `propose` uses `runFramingUnit` kind `open-choices`; `decide` commits the vault
  page (`pages/decision-<id>.md`, frontmatter `origin: person`), `kiln.decision` and the events atomically. Flip
  `decision.recorded` and `decision.superseded` to `emitted: true`.
- [X] T027 [US2] (depends on T006) `packages/durable/src/walk/full-brief.ts`: gate0 `evidence.openChoices`
  (`{decided, open}`, derived per research.md R3); `2-architecture` `evidence.decisions`.
- [X] T028 [US2] `packages/cli/src/main.ts`: dispatch `decision`; usage text.
- [X] T029 [P] [US2] (REVISED: no route; `open-choices` kind is accepted by `runFramingUnit`; planner fixture not needed — the framing tests use a fake WorkersApi) `packages/cli/src/gate-commands.ts`: route `POST /framing/draft` already covers `open-choices` and
  `decision-recommendation` kinds (T021) — extend its `kind` validation and add the fixture
  `kiln/fixtures/planner-drafts/open-choices.json`.

**Checkpoint**: User Stories 1 and 2 both work independently; a decision page is recordable and readable before any
skeleton exists.

---

## Phase 5: User Story 3 - The first feature is a walking skeleton, proven from a clean clone (Priority: P2)

**Goal**: the foundation flow, a skeleton feature measured against the product's *own* charter/design system, and a
clean-clone check that blocks `approve` at Verification (spec.md FR-009, FR-020…FR-026, GREEN-5).

**Independent Test**: admit a tiny skeleton on the foundation flow (Concept and Architecture both open); leave one needed
file uncommitted and confirm `skeleton verify` fails and `approve` at Verification is refused; commit it and confirm
`pass` and an accepted `approve`; confirm UI review's yardstick cites the product's own charter version.

### Tests for User Story 3

- [X] T030 [P] [US3] `packages/workshop/tests/clean-clone.test.ts`: against a real temp git repository — a committed
  project passes build/test/thin-path in the clone; a file present in the worktree but never committed makes the clone
  fail; a repo with no commit fails honestly; the temp directory is removed on both outcomes; no network remote is
  contacted (a repo with no remotes works).
- [X] T031 [P] [US3] `packages/durable/tests/clean-clone-task.test.ts` and an addition to
  `packages/durable/tests/gate-move.test.ts`: the task runs when a `7-verification` gate opens on a flow with
  `verifyFromCleanClone`, never on the standard flow; `approve` is refused when the latest `kiln.clean-clone` is
  absent/`fail`/for an older commit, allowed when `pass` for the head; `reject`/`revise` unaffected; an absent
  `CleanCloneApi` records `fail` with `"no clean-clone port wired"` and never passes.
- [X] T032 [P] [US3] `packages/durable/tests/charter-port.test.ts` and updates to every existing `durable` test that
  relied on the fixed KILN-own charter path (research.md R4 risk): a wired `CharterApi` is what the yardstick cites; an
  absent port reads "not yet available"; a factory repo's charter, not this repository's, is what a UI-review brief
  cites; `roadmap/versions.ts` journey coverage reads the passed `charterText`.
- [X] T033 [P] [US3] `packages/cli/tests/skeleton-commands.test.ts`: `init` refused without an approved brief and
  constitution; `init` writes `foundation.yaml` with the three keys and a skeleton row; `verify` writes the document and
  event on pass and fail and never settles a gate; a missing `kiln.skeleton.yaml` fails the thin-path step honestly.

### Implementation for User Story 3

- [X] T034 [US3] `packages/workshop/src/clean-clone.ts`: `cloneAndRun(repoPath, commands, thinPath)` per the contract —
  `git clone` of the local path into `os.tmpdir()`, run build then test then thin-path via a shell, stop at first
  failure, always remove the clone in a `finally`, return per-step results with a 2 KB output tail. Add its
  `checks/network-allowlist.json` entry (`loopbackOnly: true`, "shells to the system's own git binary, read-only on the
  local checkout, no npm dependency" — the `team/src/git.ts` phrasing), and bump `kiln/packages/cli/tests/
  check-network.test.ts`'s hardcoded `allowlist: N entries` assertion by one (it was 20).
- [X] T035 [US3] (depends on T006, T034) `packages/cli/src/clean-clone-port.ts`: `makeRealCleanClonePort(repoPath)` —
  reads the build/test command inventory from `scan`'s `buildBuildAndTest` (the `baseline-port.ts` seam), reads
  `thin_path` from the repository's `kiln.skeleton.yaml`, and calls T034; wire it in `gate-commands.ts` beside
  `baseline`/`codeOwners` when `kiln owner` starts.
- [X] T036 [US3] (depends on T006, T008) `packages/durable/src/tasks/clean-clone-task.ts`: the
  `kiln.clean-clone-verify` task kind, created in the same commit that opens a `7-verification` gate whose pinned flow
  has `verifyFromCleanClone` (the `kiln.baseline-refresh` precedent in `walk/walk.ts`); writes `kiln.clean-clone` and
  commits `skeleton.verified-from-clean-clone` on every run. Register the kind in `tasks/index.ts` (not in
  `CREATABLE`). Flip the event to `emitted: true`.
- [X] T037 [US3] (depends on T036) `packages/durable/src/gate/move.ts`: in `judgeExtras`, refuse `approve` at
  `7-verification` when the pinned flow has `verifyFromCleanClone` and the latest `kiln.clean-clone` is not `pass` for
  the current head (the exact detail string in the contract).
- [X] T038 [US3] `packages/durable/src/walk/full-brief.ts`: `7-verification` `evidence.cleanClone` (document or "not yet
  available").
- [X] T039 [US3] (depends on T006, T007) the charter fix, R4: `packages/durable/src/walk/charter-version.ts` becomes a
  thin shim over `s.charter`; `full-brief.ts` yardstick reads `s.charter` (absent ⇒ "not yet available", never KILN's own
  files); `packages/cli/src/charter-port.ts` `makeRealCharterPort(repoPath)` reads `.specify/memory/` at the factory
  repository root and is wired in `gate-commands.ts`; `director/src/roadmap/versions.ts`'s `produceVersionEffect` takes
  `charterText` as a parameter, and `rows.ts`/`first-draft.ts` receive it from `cli/src/roadmap-port.ts`, which becomes
  `makeRealRoadmapPort(repoPath)`.
- [X] T040 [US3] `packages/cli/src/skeleton-commands.ts`: `kiln skeleton init|verify` per the contract; `init` writes
  `kiln.config/flows/foundation.yaml` through r26's flow-file route and adds the skeleton roadmap row through
  `editRoadmapRow`; `verify` calls the same `CleanCloneApi` the task does. Dispatch `skeleton` in `main.ts`.
- [X] T041 [P] [US3] Confirm `kiln check flow` accepts `foundation.yaml` unchanged and add a fixture
  `kiln/fixtures/kiln.config-valid/flows/foundation.yaml` plus an assertion in the existing flow-check test.

**Checkpoint**: all three user stories work; an empty repository can reach a merged skeleton that builds and passes from
a clean clone.

---

## Phase 6: Polish & Cross-Cutting

- [ ] T042 [P] (PARTIAL — see report: CLI smoke of brief/decision via the real binary and automated equivalents of §1–§3 ran; NOT run: a live planner `draft`, and a foundation feature walked under a real `kiln owner`) Run `quickstart.md` end to end against a scratch directory with an isolated `HOME`; record any divergence
  and fix the plan artifacts or the code, whichever is wrong.
- [X] T043 Run `npm run check` (types, `kiln check network`, `kiln check record`, boundaries) and
  `node kiln/tests/run.ts --new-only`; the only failure allowed is the one pre-existing `agent.try-run` dead type from
  T001's baseline. Confirm all four new event types are `emitted: true`.
- [X] T044 [P] Documentation: add a short "greenfield commands" section to the existing CLI usage text and cross-reference
  `docs/concepts/greenfield.md` §14 from `kiln/README` where first-run commands are already listed.
- [X] T045 Close the row: `specs/ROADMAP.md` r29 `status: "done"` with `spec` and `outcome` once the PR number is known
  (separate `ROADMAP.md: close r29 done at PR #N` commit, per the program's precedent) — done after merge-readiness, not
  during implementation.

---

## Dependencies & Execution Order

- **Setup (Phase 1)** → **Foundational (Phase 2)** blocks everything.
- **US1 (P1)** and **US2 (P1)** are independent after Phase 2; US2's `propose`/`decide` reuse US1's `runFramingUnit`
  (T016), so run T016 before T026 if working in parallel.
- **US3 (P2)** depends on Phase 2 only for code, but is *verified* against US1's approved artifacts (T040 `init` requires
  them), so it ships last.
- Within a story: tests, then pure modules, then commands, then wiring in `main.ts`/`gate-commands.ts`.
- Same-file tasks are sequential: `full-brief.ts` (T023, T027, T038, T039), `gate-commands.ts` (T021, T029, T035, T039),
  `main.ts` (T022, T028, T040).

### Parallel opportunities

T003/T006/T008/T009 in Phase 2; T011/T012/T013 and T014/T015/T019 in US1; T024/T025 in US2; T030/T031/T032/T033 in US3.

## Implementation Strategy

- **MVP**: Phase 1 + 2 + US1 — a framed new product. Stop and validate with quickstart §1.
- **Increment 2**: US2 — decisions, validate quickstart §2.
- **Increment 3**: US3 — the skeleton and the clean-clone block, validate quickstart §3 including its negative check.

## Notes

- Each new event flips `emitted:false → true` only in the task that adds its commit site (T017, T026, T036).
- No task adds a web screen (plan.md; grounding point 11).
- Commit after each task or logical group; the program's own two-commit convention (`r29 spec+plan+tasks`, `r29
  implement`) applies at the row level.
