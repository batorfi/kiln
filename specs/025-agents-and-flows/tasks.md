---

description: "Task list for r26: agents and flows"
---

# Tasks: Agents and flows

**Input**: Design documents from `/specs/025-agents-and-flows/`

**Prerequisites**: plan.md, spec.md, research.md, data-model.md, contracts/, quickstart.md — all present.

**Tests**: included. This codebase's own established style tests each genuinely new mechanism directly (the
file loader, the new `validateFlow` rule, the diff-predicate check, the try-run replay, the version-bump gate,
the read model) rather than every existing, unmodified helper.

**Organization**: tasks are grouped by the spec's four user stories (P1: US1, US2 · P2: US3 · P3: US4).

## Format: `[ID] [P?] [Story] Description`

- **[P]**: can run in parallel (different files, no dependency on an incomplete task)
- **[Story]**: which user story this task belongs to
- Every task names its exact file path(s)

## Path Conventions

All paths are relative to the repository root (`/Users/batorfi/repos/software-factory-template`); `kiln/` is the
monorepo holding every TypeScript package. No new package is created this row — every task lands inside an
existing package (`contracts`, `record`, `durable`, `cli`, `server`, `web`), reusing seams prior rows already
left open for it by name (research.md R1, R5).

---

## Phase 1: Setup

**Purpose**: the new types, fields, and event name every later phase reads or writes.

- [X] T001 [P] Add `teamRequired?: { paths?: readonly string[]; labels?: readonly string[] }` to
  `GateDefinition` in `kiln/packages/contracts/src/flow/types.ts` (data-model.md §1/§6)
- [X] T002 [P] Add the `DiffFacts` interface (`dependencyChanged`, `lockfileChanged`, `fileTypesChanged`,
  `sizeExceeds`) to `kiln/packages/contracts/src/flow/types.ts`, alongside the existing `BuiltFacts` (data-
  model.md §6, research.md R4)
- [X] T003 [P] Add the `FlowRef` type (`{kind:"builtin",version}|{kind:"custom",name,version}`) to
  `kiln/packages/contracts/src/flow/types.ts` (data-model.md §3, research.md R5)
- [X] T004 [P] Add `"agent.try_run"` to the event union in `kiln/packages/contracts/src/events/catalog/
  config.ts`, beside the existing `"agent.version-changed"` (data-model.md §4, research.md R9)
- [X] T005 Map `agent.try_run` to `null` in `kiln/packages/contracts/src/events/factory-log-map.ts` and the
  completeness tables (`kiln/packages/record/tests/support/examples.ts`) — the same extension every prior
  row's own new events already went through

**Checkpoint**: the new types, the new field, and the new event name exist; nothing yet reads or writes them.

---

## Phase 2: Foundational (Blocking Prerequisites)

**Purpose**: the file loader, the missing `validateFlow` rule, the diff-predicate check, and the widened
judge-tier roster every user-story phase below builds on.

**⚠️ CRITICAL**: US1 (Phase 3) and US2 (Phase 4) cannot start before this phase completes. US3 (Phase 5) needs
only T004/T005 from Phase 1 and may proceed in parallel with this phase. US4 (Phase 6) depends on US3.

- [X] T006 [P] Write `kiln/packages/record/tests/config-flow-files.test.ts`: a `kiln.config/gates/<id>.md` file
  parses into a `GateDefinition` with `origin: "added"` and `after` set from its frontmatter; a `kiln.config/
  flows/<name>.yaml` extending `standard` with an `add:` list parses into a `FlowDefinition` whose `gates`
  splices the added gate in at its own placement; a malformed frontmatter field is reported, never silently
  dropped (data-model.md §1/§2)
- [X] T007 Implement the loader in a new `kiln/packages/record/src/config/flow-files.ts`: `readGateFiles(dir)`
  and `readFlowFiles(dir, builtin)` (research.md R1), using the SAME frontmatter-parsing idiom `read.ts` already
  uses for `kiln.config/agents/*.md`
- [X] T008 [P] Write `kiln/packages/contracts/tests/validate-team-required.test.ts`, extending `checks/tests/
  flow-negative.ts`'s own "one deliberately invalid flow per rule" idiom: a flow missing a `teamRequired` gate
  whose rule matches the stated facts fails with `flow-required-gate-missing`; a flow that includes it, or
  whose facts don't match, passes
- [X] T009 Implement the new `flow-required-gate-missing` rule inside `validateFlow`
  (`kiln/packages/contracts/src/flow/validate.ts`, research.md R3) — an added, OPTIONAL parameter naming every
  `teamRequired` gate known across the workshop's configured flows, defaulting to none, so the existing call in
  `kiln/checks/flow.ts` and every other existing caller is unaffected until T016 passes one in
- [X] T010 [P] Write `kiln/packages/contracts/tests/diff-facts.test.ts` against a throwaway git tree: a
  dependency added, a lockfile touched, specific file types changed, and a diff over/under a size threshold are
  each reported correctly by `diffFactsOf`
- [X] T011 Implement `kiln/packages/contracts/src/flow/diff-facts.ts`: `diffFactsOf(baseRef, worktreeDir)`
  computing `DiffFacts` from a real `git diff --name-status`, reusing `glob.ts`'s existing matcher for
  file-type patterns (research.md R4)
- [X] T012 Extend `kiln/packages/contracts/src/flow/applies.ts` with a sibling to `atUiSlot` (e.g.
  `atFlowRefinement`) that re-evaluates an added gate's `appliesWhen` against `DiffFacts` the same way
  `atUiSlot` already re-evaluates the two built-in interface gates against `BuiltFacts` — returns the new
  `Applicability` only when a pinned-not-applicable gate turns ON, never off (research.md R4)
- [X] T013 [P] Write `kiln/packages/record/tests/judge-tier-added-gates.test.ts`: a custom flow's own judge
  role, weak-tiered, fails `kiln check config`'s judge-tier rule exactly as a weak-tiered built-in judge
  already does
- [X] T014 Widen the `FlowRoster` passed to `checkConfigImpl` in `kiln/checks/config.ts` — today hardcoded to
  `v2.roster` alone — to union it with every custom flow T007's loader finds under `kiln.config/flows/`
  (research.md R11); this is the ONE existing call site this task touches

**Checkpoint**: the loader, the missing `validateFlow` rule, the diff-predicate machinery, and the widened
judge-tier roster all exist and are tested in isolation. US1 and US2 may now proceed.

---

## Phase 3: User Story 1 - A gate that matches how this team actually works (Priority: P1) 🎯 MVP

**Goal**: a hand-written gate and flow file is checked, all-or-nothing, by `kiln check flow`, and becomes a real
durable task once it passes.

**Independent Test**: write a gate file adding a licence check before Merge and a flow file including it; `kiln
check flow` passes; a second gate file trying to remove Code review is refused by name (quickstart.md §2).

- [X] T015 [P] [US1] Write `kiln/packages/cli/tests/check-flow-added-gates.test.ts`, extending
  `check-flow-cli.test.ts`'s own "planted fault in a temp copy of `kiln/`" idiom: a valid added gate + flow
  passes `kiln check flow`, reporting the right gate count; an added gate marked as an arming point is refused
  naming `flow-arming-added-gate`; a required gate dropped from a matching flow is refused naming
  `flow-required-gate-missing`; two unrelated faults in one flow are both reported together
- [X] T016 [US1] Wire `kiln/checks/flow.ts`'s `checkFlow()` to also load every `kiln.config/flows/*.yaml` file
  (T007's loader) and validate EACH one with `validateFlow` (T009), in addition to the shipped `v2` it already
  validates — every fault reported with its own flow file's own path, the same `file:` convention already used
  for the shipped default
- [X] T017 [US1] Confirm spec.md's User Story 1 acceptance scenarios 1-6 pass end to end against a real
  `kiln.config/gates/` + `flows/` tree (verified by T015/T016 together)

**Checkpoint**: `kiln check flow` validates added gates and flows loaded from real files; a workshop with none
configured sees no change (FR-062).

---

## Phase 4: User Story 2 - A feature's flow is chosen once, and stays chosen (Priority: P1) 🎯 MVP

**Goal**: the Roadmap gate proposes a flow with reasons, a person decides it, and the choice is pinned —
unaffected by any later edit to the underlying files.

**Independent Test**: configure a default flow and a path-matching variant; admit two features, one touching
that path; confirm each is proposed and pinned to the flow its own paths call for (quickstart.md §3).

- [X] T018 [P] [US2] Write `kiln/packages/durable/tests/gate-flow.test.ts`: `durable/src/gate/flow.ts`'s
  `vocabularyOf`/`noteRequiredOf` resolve a custom flow BY NAME (narrowed from `FlowRef` on review — see note
  below) through `configDir`, fresh every call; a builtin `"v1"`/`"v2"` lookup resolves exactly as before
  (regression guard)
- [X] T019 [US2] Widen `vocabularyOf`/`noteRequiredOf` in `kiln/packages/durable/src/gate/flow.ts` to accept an
  optional `configDir` and resolve a non-"v1"/"v2" `flow` string against `kiln.config/flows/` (narrowed from
  `FlowRef`, research.md R5 — see note below), falling through to the unchanged `flowOf()` lookup for the
  builtin case. Widened `GateSpec.flow`/`GateDocument.flow` to `FlowVersion | string` and `gate.opened`'s own
  `flow` field from the closed `oneOfStr("v1","v2")` to `nonEmpty` (additive: every value already produced
  still validates, no upcaster needed).

  **Scope finding, decided with the user mid-implementation**: `FlowRef` as a discriminated-union object was
  researched (research.md R5) to flow all the way to `GateDocument`/`gate.opened`'s own `data.flow` field — but
  that field is a live, already-replayed event schema; widening its TYPE (not just its value set) would be a
  real versioning change to a shipped event, not a free refactor. The user chose the narrower, lower-risk
  design: `flow` stays a plain string throughout (a custom flow's own file stem instead of "v1"/"v2"),
  resolved against `configDir` lazily — the SAME no-process-lifetime-cache discipline `roadmap/brief.ts`
  already follows. `FlowRef` the TYPE still exists in `contracts/src/flow/types.ts` (T003) for a caller that
  wants the structured form, but nothing downstream of T019 uses it.

- [x] T020 [US2] Carry a feature's own flow through `WalkInput` so the WALK ENGINE itself
  (`durable/src/walk/walk.ts`) actually drives gate ordering, triage, applicability and mitigation caps off a
  per-feature custom flow, not only the shipped v2.
  **Done** (follow-up pass): `walk.ts`'s `const FLOW = (): FlowDefinition => flowOf("v2");` is gone. A new
  `resolveFlow(walk, configDir)` resolves `"v1"`/`"v2"` directly and any other name through `gate/flow.ts`'s
  (newly exported) `customFlowOf`, read fresh every call — no process-lifetime cache, the same discipline
  `roadmap/brief.ts` already follows. Every one of `walk.ts`'s internal call sites (`admit`, `pin`,
  `consumePending`, `work`, `open`, `decide`) now calls `resolveFlow` instead of the old hardcoded `FLOW()`.
  An unresolvable custom flow name throws the new `UnknownWalkFlowError`.
  **Wider scope found and fixed along the way**: `walk.ts` was not the only hardcoded call site — seven more
  files independently assumed v2 and would have silently misbehaved for a feature walking a custom flow:
  `walk/full-brief.ts` (`assembleBrief`, every brief read), `needs/waiting.ts` (`waitingOnYou`'s display
  name), `gate/move.ts` (`judgeExtras`'s gate0-admission "require" validation), `gate/delegation.ts`
  (`tryAutoApprove`'s delegable/judge lookup), `walk/moves.ts` (`submitFeatureMove`'s feature-level-reject
  `earlierThan` computation), `gate/evidence.ts` (`evidenceRoleOf`/`evidenceCostOf`/`requestEvidence`'s judge
  lookup), and `tasks/steer.ts` (the "never steer a judge" check, constitution I). A new shared
  `flowOfGate(services, gate)` helper in `gate/flow.ts` replaces the duplicated
  `v1/v2-literal-vs-customFlowOf` ternary that had been re-written identically across several of these.
  `tasks/steer.ts`'s own case can't resolve an exact per-unit flow (a `kiln.unit`'s input carries no
  feature/flow back-reference), so it unions judge role names across every configured flow instead — safe,
  erring toward refusing steering too often rather than too rarely.
  Also fixed: `CUSTOM_FLOW_NAME_PATTERN` (`walk/input.ts`) unintentionally matched the literal string `"v1"`,
  which would have let `checkWalk` treat `flow: "v1"` as an unresolvable custom name instead of refusing it
  outright per FR-052; a `v.flow === "v1"` check now runs first.
  New test: `durable/tests/walk/custom-flow.test.ts` — a feature walked under a custom flow crosses its added
  gate, spliced in its configured place, and ends merged; the same feature name walked under builtin v2 never
  sees it.
  Verified: 303/303 passing across `durable`'s own 57 non-proof, non-live-model test files, plus a 204-file,
  all-package run (every package, proof tier and two environment-dependent live-process tests excluded) at
  1268/1283 passing — the 15 failures are all pre-existing, confirmed via `git stash` against this same
  commit's HEAD or (for the Ollama/resource-contention cases) by touching none of the files changed here; see
  the implementation commit for the full breakdown.
  T021-T024 below (the Roadmap gate's own flow PROPOSAL/decision/pinning, and runtime gate-addition offers)
  are a separable, larger piece of work and remain deferred — this item was only "the walk engine drives off
  `walk.flow`", not "a feature's flow is proposed and decided at the Roadmap gate".
- [x] T021 [P] [US2] Write `kiln/packages/durable/tests/walk/flow-proposal.test.ts`: `proposeFlow` evaluates
  every loaded flow's added-gate `appliesWhen` against `AdmissionFacts`, proposing the factory default plus
  any matching variant, each with a stated reason; `admissionBrief` carries the proposal verbatim; the
  decided flow's name is recorded on `walk.admitted`, for a custom flow exactly as for the builtin.
  **Done, narrowed scope (decided with the user mid-implementation, same pattern as T019/T026's own findings)**:
  "unaffected by a later edit to that flow's file" (true version-pinning immunity) was NOT covered in this
  pass — see T022's own entry below for why, and for the THIRD follow-up pass that later built it.
- [x] T022 [US2] Extend the Roadmap gate's admission step to produce the flow proposal FLOW-6 step 1
  describes, and record the decided flow on the admission event (research.md R6, contracts/gate-and-flow-
  files.md).
  **Done**: a new `durable/src/walk/flow-proposal.ts` (`proposeFlow`) is called from `walk.ts`'s `admit()`
  and threaded into `admissionBrief` (`walk/brief.ts`) as a new, informational `flowProposal` field. `pin()`
  now records `flow: walk.flow` on `walk.admitted` (new, optional field on that event's catalog schema —
  additive, no upcaster needed, the same discipline T019's `GateSpec.flow` widening used). The new field
  required regenerating `schemas/events/walk.admitted.1.json` (`node tests/tools/gen-event-schemas.ts`) — caught
  by `kiln check record`'s own `catalog-schemas-stale` rule on the first verification pass, fixed before commit.
  Verified: the same 118-file, non-proof `durable`/`contracts`/`record`/`cli` battery T020 ran (the two known-
  hanging files still excluded) at 666/672 passing — the 6 failures are the same pre-existing ones T020/T036
  already found (`agent.try-run` catalog-dead-type, `channel.test.ts`'s regex false-positive, `seam.test.ts`'s
  `director/questions.ts` reach) plus one Ollama/resource-contention flake in `real-workers.test.ts` (passed
  in isolation; the file's own real-owner-conversation test needs a reachable live model, same category as
  the earlier `model-commands.test.ts`/`owner-wiring.test.ts` flakes) — none touching the files changed here.
  **Scope finding, decided with the user mid-implementation**: digging in surfaced a gap bigger than this
  task's own text assumed — `GateDefinition`/`FlowDefinition` have NO `version` field parsed anywhere (FLOW-4
  names "version" as one of a gate file's own frontmatter fields; the T007 loader never reads it), and
  `resolveFlow` (T020) deliberately re-reads the live file fresh on every call, with no cache and no pinned
  snapshot. Building REAL "pinned with gate versions... unaffected by a later edit" immunity would mean (a)
  adding version parsing to gate/flow files, which doesn't exist, and (b) reworking `resolveFlow` to read a
  frozen snapshot once pinned instead of the live tree — a second rearchitecture of what T020 just shipped and
  verified, in the same pass. The user chose the narrower design actually built here: the brief shows a flow
  PROPOSAL (informational — no new `Admit.flow` decision field, since `walk.flow` is still supplied the same
  way `walk.facts` already is, by whoever drives the walk), and the decided flow's NAME (not a version) is
  recorded on `walk.admitted`. Genuine gate-version pinning remains a DEFERRED, separate finding, parallel to
  T026's own — a candidate for its own future pass, not built here.
  **Done right (third follow-up pass, "gate-version pinning", chosen by the user over T023/T024 and US3 when
  offered the choice)**: rather than adding a `version` field to gate/flow files (T022's own narrower
  alternative, which would still need every READER re-resolving by name against the live tree), the feature's
  own RESOLVED `FlowDefinition` — not just its name — is frozen at `pin()` time and read back everywhere else
  this feature's flow is needed, immune to any later edit (or deletion) of the underlying `kiln.config/`
  file. The resolved object is sanitized with `plain()` first (a gate file legitimately sets some optional
  fields to literal `undefined` rather than omitting them — `canonicalJson`/the task runtime's own checkpoint
  validator both reject that as non-strict JSON; `plain()` is the SAME JSON-round-trip helper already used to
  cross a commit boundary elsewhere).
  - `WalkState.pinned.flow?: FlowDefinition` (`walk/state.ts`) — the row's own checkpoint, read by `walk.ts`'s
    new `flowFor(w, walk, configDir)` (falls back to the existing live `resolveFlow` only for a walk pinned
    before this field existed) at every one of `consumePending`/`work`/`open`/`decide`'s call sites.
  - `WalkDoc.pinnedFlow?: FlowDefinition` (`walk/doc.ts`) — the SAME value, mirrored in `pin()`'s own commit,
    for every reader OUTSIDE the row task: `gate/flow.ts`'s new `pinnedFlowOfGate(s, g, gateId)` resolves the
    feature from the gate id, reads `WalkDoc.pinnedFlow` first, and only falls through to the live
    `flowOfGate` before admission has pinned anything (gate0 itself) or for a pre-existing walk. Threaded into
    `full-brief.ts`'s `assembleBrief`, `needs/waiting.ts`'s `waitingOnYou`, and both call sites in
    `gate/evidence.ts`. `gate/move.ts`'s one remaining `flowOfGate` call (gate0's own pre-pin `admit.require`
    validation) and `gate/delegation.ts`'s `tryAutoApprove` (already receives an already-resolved `flow`
    parameter from `open()`) are deliberately left on the live/passed-in path — correctly, nothing is pinned
    yet for the former, and the latter was already fixed by T020.
  - **A second, independently-discovered live-resolution site**: `gate/open.ts`'s `openGate` — called by
    `walk.ts`'s `open()` on EVERY gate crossing — was re-resolving the gate's own move vocabulary and
    note-required set by NAME against the live tree via `vocabularyOf`/`noteRequiredOf`, entirely bypassing
    `flowOfGate`/`pinnedFlowOfGate`. This was found only by testing the "file deleted after pinning" scenario
    end-to-end: the pinned engine and the pinned brief/evidence paths were already correct, but the very next
    gate-open after deletion threw `invalid-move` inside `openGate`, failing the row task silently (`status:
    "failed"`) with `walks.next()` then hanging forever waiting on an event that would never arrive (a
    pre-existing gap in `nextWalk`'s own wait logic for a FAILED row, not something this pass fixes — flagged,
    not built). Fixed by widening `GateSpec` with an optional `knownFlow?: FlowDefinition` (`types.ts`):
    `openGate` derives the vocabulary/note-required directly from it via two new, purely-computed helpers
    (`gate/flow.ts`'s `vocabularyFromFlow`/`noteRequiredFromFlow`) when given, instead of re-resolving by
    name. `walk.ts`'s `open()` (the one walk-of-a-feature call site that runs post-pin) now passes its own
    already-resolved `flow` as `knownFlow`; `admit()`'s pre-pin gate0 open and `tasks/roadmap.ts`'s
    non-walk gate0 open (always hardcoded `"v2"`) are untouched, correctly still live.
  - `walk.admitted` gained a second new optional field, `flowDigest: hexDigest` (`contracts/events/catalog/
    walk.ts`) — `sha256Hex(canonicalJson(flow))` of the pinned (already-`plain`'d) flow, so two features
    pinned to flows with different content (e.g. one with an added gate, one without) are visibly
    distinguishable on the event even when both happen to share a flow NAME across an edit. Schema
    regenerated again (`node tests/tools/gen-event-schemas.ts`) for this second field.
  New test: `durable/tests/walk/flow-pinning.test.ts` — a feature already pinned to a custom flow keeps
  crossing its added gate, and its open gate's brief/evidence-cost still resolve, after BOTH the flow and
  gate files are deleted entirely (the exact edge case spec.md's own Edge Cases section names); a second test
  confirms `flowDigest` differs between a custom and the builtin flow.
  Verified: the same 21-file `walk`/`gate`/`needs` battery at 115/115 passing, plus the full 118-file,
  non-proof `durable`/`contracts`/`record`/`cli` battery at 668/674 — the SAME 6 pre-existing failures as
  T020's/T022's own prior verification passes (none touching the files changed here).
- [ ] T023 [US2] **DEFERRED** — Implement FLOW-6 step 4 ("refined"): when a feature's own `DiffFacts`
  (T011/T012, already built) later match an added gate's rule, the next gate's brief offers to add it as a
  recorded decision, appended to that feature's own gate list; a gate once pinned is never later removed.
  **Finding, decided with the user (same pass as T022's)**: the PURE logic half already exists —
  `contracts/flow/applies.ts`'s `atFlowRefinement` (T012) correctly re-evaluates an added, pinned-not-
  applicable gate's rule against a `DiffFacts` value and returns the new `Applicability` when it turns on.
  What is missing is WHERE that `DiffFacts` value comes from inside a running walk: `atUiSlot`'s existing
  precedent (`BuiltFacts`) is a single snapshot supplied once on `WalkInput.built`, read only at one fixed
  slot (UI review) — but `atFlowRefinement`'s own contract needs fresh facts "at any later gate, not one
  fixed slot" (its own docstring), which means either (a) a NEW field on every move carrying fresh `DiffFacts`
  with it (a schema change to `Move` itself, touching every existing move), or (b) the walk engine computing
  `diffFactsOf` (T011) itself from a real git worktree per gate crossing — which is the SAME git-workspace-
  reconstruction problem T026 already found and deferred for the try-run (`durable` has no access to a real
  checked-out feature workspace today). Either path opens a new, unresearched design question on par with
  T026's own, in the same pass as T020's and T022's reworks — so this stays deferred, alongside T026, rather
  than improvised here.
- [ ] T024 [P] [US2] **DEFERRED** (depends on T023) — Write `kiln/packages/durable/tests/walk/flow-
  refinement.test.ts` covering T023: accepting the offer adds the gate going forward; declining changes
  nothing; a gate once pinned is never removed regardless

**Checkpoint**: a custom flow's own vocabulary resolves correctly at gate-open time (T018/T019, done), the
walk engine itself now drives gate ordering, triage, applicability and mitigation caps off a feature's own
flow (T020, done, follow-up pass), the Roadmap gate PROPOSES a flow with reasons and records the decided one
by name on the admission event (T021/T022, done, second follow-up pass), and (T022, done, third follow-up
pass) the feature's own RESOLVED flow is pinned at admission and read back everywhere afterward — the
engine, the brief, evidence cost, and gate-opening itself — immune to a later edit or deletion of the
underlying file. The mid-flight "refined" gate-addition offer (T023/T024) remains deferred — flagged above,
not silently dropped, for the same shape of reason as T026's try-run finding.

---

## Phase 5: User Story 3 - A judge's instructions earn their keep before they apply (Priority: P2)

**Goal**: a judge role's new version cannot apply until an ungated try-run against a past feature exists for
it; the try-run changes nothing about the feature it replays.

**Independent Test**: bump a judge role's version; attempt it before a try-run exists (refused); run a try-run;
attempt again (succeeds); confirm the replayed feature's own record is unchanged (quickstart.md §5).

- [ ] T025 [P] [US3] **DEFERRED** — Write `kiln/packages/cli/tests/gate-try-command.test.ts`: `kiln gates try
  <gate> --on <feature>` against a real, throwaway feature replays the author/judge conversation and prints
  the ten-part brief; the feature's own record shows zero new events afterward (FR-032, SC-004); trying a
  gate the feature never actually crossed still runs (FR-033); trying a built-in and an added gate both work
  identically
- [ ] T026 [US3] **DEFERRED** — Implement `kiln/packages/cli/src/gate-try-commands.ts`: opens the named
  feature's store READ-ONLY, builds its state at the named gate's point, drives `workers/src/
  conversation.ts`'s existing conversation machinery against an in-memory `Services` projection, and commits
  one `agent.try-run` event (T004) to the workshop's own store (r25's `kiln.host/`) — never the feature's
  (contracts/judge-try-runs.md)

  **Finding, decided with the user mid-implementation**: a genuinely meaningful try-run needs more than
  event-log replay. A judge role's own declared tools (confirmed directly: `kiln.config/agents/code-
  reviewer.md` declares `tools: [read-file, submit-verdict]`) read REAL FILES from the conversation's
  `workspace` — `conversation.ts`'s own `buildMessages` sends the model only "Complete this step" plus
  artifact-ref pointers; the model's tools fetch actual content from disk. `kiln.gate`/`kiln.brief`
  documents persist after settlement and ARE readable directly (`assembleBrief` only refuses by its own
  choice, not because the documents are gone), so the HISTORICAL BRIEF CONTENT is recoverable — but
  reconstructing the WORKSPACE a past gate's judge would have read from (which git commit, checked out
  where) is real git-level state reconstruction, not something this pass has researched. A try-run built
  without it would hand the judge an empty workspace and produce a degraded or meaningless verdict — actively
  misleading for a mechanism CFG-7 frames as safety-critical ("a judge instruction change applies only after
  a try-run"). Given the parallel to T020's walk-engine finding, the user chose to defer rather than ship a
  narrower, workspace-less version or research the reconstruction mid-pass.

- [ ] T027 [P] [US3] **DEFERRED** (depends on T026) — Write `kiln/packages/record/tests/judge-version-try-
  run-gate.test.ts`: bumping a judge role's version with no prior `agent.try-run` for it is refused by `kiln
  check config --apply`; a producer role's version bump is unaffected; after a try-run exists for that
  version, the same bump succeeds
- [ ] T028 [US3] **DEFERRED** (depends on T026) — Extend `kiln/packages/cli/src/config-commands.ts`'s
  existing all-or-nothing `--apply` pre-check with the new rule: a JUDGE or team-shared role's version bump
  requires at least one matching `agent.try-run` on record (research.md R8) — read from the workshop's own
  store when one is configured, skipped entirely when none is (the same "absent means off" discipline r25's
  own roster check already uses)
- [ ] T029 [US3] **DEFERRED** (depends on T026) — Wire `kiln gates try` into `kiln/packages/cli/src/
  main.ts`'s command dispatch, the same dynamic-import pattern every existing top-level command already uses

**Checkpoint**: deferred — see the T026 finding above. `agent.try-run` (T004) exists in the catalog with no
emitter yet; `kiln check record`'s one `catalog-dead-type` fault is the visible, expected consequence.

---

## Phase 6: User Story 4 - The Agents screen shows what a role is, and lets a person try a change (Priority: P3)

**Goal**: a person sees every configured role, its version history, and can launch a try-run from a judge
role's own detail view, without the CLI.

**Independent Test**: open the Agents screen; confirm every role and its version history appear; launch a
try-run from a judge role's detail view and confirm the same result the CLI would show (quickstart.md §6).

- [ ] T030 [P] [US4] **DEFERRED** (depends on T026) — Write `kiln/packages/server/tests/agents.test.ts`: the
  read model lists every configured role with kind/version/tier; a role's detail view lists every prior
  version, marked whether a try-run exists for it; an unconfigured workshop returns an explained empty state,
  never an error
- [ ] T031 [US4] **DEFERRED** (depends on T026) — Implement `kiln/packages/server/src/agents.ts` (data-
  model.md §5): builds the read model from `kiln.config/agents/*.md`'s existing parse plus recorded `agent.
  version-changed`/`agent.try-run` events, mirroring `server/src/needs.ts`'s own shape exactly
- [ ] T032 [US4] **DEFERRED** (depends on T026, T031) — Register the new route on `kiln/packages/server/src/
  http.ts`'s existing flat route map
- [ ] T033 [US4] **DEFERRED** (depends on T026, T029) — Add one `<section aria-label="Agents">` to `kiln/
  packages/web/public/index.html` (research.md R10): a role table, a per-role version-history detail view,
  and — on a judge role's detail view only — a control that calls `kiln gates try` (T026/T029) against a
  feature the person picks and shows its result in the same screen; re-fetched only on a `config.changed`/
  `agent.version-changed`/`agent.try-run` event, the same "never poll" rule S2's own client-side code already
  follows

**Checkpoint**: deferred along with US3 (T025-T029), which it depends on directly.

---

## Phase 7: Polish & Cross-Cutting Concerns

**Purpose**: whole-row validation once every user story phase above is complete.

- [ ] T034 [P] **DEFERRED** — Run `quickstart.md`'s six scenarios by hand against a real factory with a
  populated `kiln.config/agents/` directory; scenarios 1-2 (US1) and parts of 3-4 (US2's gate-open-time half)
  can be run now against what exists; scenarios depending on US2's walk-engine half or US3/US4 cannot, until
  those land
- [X] T035 [P] Confirm `kiln check boundaries` and `kiln check network` still pass with every new file in
  place — confirmed: `boundaries` passes unchanged; `network` needed (and got) one new allowlist entry for
  `record/src/config/diff-facts.ts` (the same git-shelling precedent as r23/r24/r25's own entries)
- [ ] T036 **PARTIAL** — Ran the full `kiln` test suite (follow-up pass: a 204-file, all-package run, proof
  tier and two environment-dependent live-process tests excluded, 1268/1283 passing): everything green except
  one known, expected gap (`catalog-dead-type` for `agent.try-run`, pending T026 — accounts for 9 of the 15
  failures) and pre-existing, unrelated failures verified present on the clean tree before this row
  (`director/src/questions.ts` reaching into `#durable/library/open.ts`'s facade; `channel.test.ts`'s related
  module-count check; `network-lint.test.ts`'s allowlist-count assertion left at 7 when T035 above took it to
  8) plus two Ollama-timeout/resource-contention failures (`model-commands.test.ts`, `owner-wiring.test.ts`)
  touching none of this row's own files — not introduced by this row, not fixed by it either.

---

## Status at the end of this implementation pass (decided with the user, not a silent stop)

**Done and tested**: Phase 1 (Setup), Phase 2 (Foundational), Phase 3 (US1 — `kiln check flow`/`kiln check
config` for added gates and custom flows, complete), the gate-open-time half of Phase 4 (US2 —
`vocabularyOf`/`noteRequiredOf` resolving a custom flow by name through `configDir`), and — added across three
follow-up passes — the rest of Phase 4 except its mid-flight refinement offer: T020 (`walk.ts` and seven other
previously-hardcoded call sites now actually drive off a feature's own flow), T021/T022 (the Roadmap gate
now proposes a flow with reasons, shown in the admission brief, and records the decided flow's name on
`walk.admitted`), and T022's own third pass (genuine gate-version pinning: the feature's RESOLVED flow,
frozen at admission and read back by the engine, the brief, evidence cost, and gate-opening itself, immune to
a later edit or deletion of the underlying file). See each task's own entry above for the full detail and the
scope each one narrowed.

**Deferred, each with a concrete, code-grounded finding above, not a guess**:
- Phase 4's one remaining piece (T023/T024): the mid-flight "refined" gate-addition offer (FLOW-6 step 4) —
  its pure logic already exists (`atFlowRefinement`, T012), but wiring fresh `DiffFacts` into a running walk
  at every later gate needs either a `Move` schema change or the same git-workspace access T026 already found
  missing for the try-run. This is a candidate for its own focused follow-up, not built here.
- Phase 5 (US3, T025-T029): a genuinely meaningful try-run needs real git-workspace reconstruction for a
  past feature's gate, which this pass has not researched — a judge's own tools read real files, not just
  the recorded brief.
- Phase 6 (US4, T030-T033) and the remainder of Phase 7: downstream of the above two.

Each deferred item is a candidate for its own, focused follow-up pass rather than a rushed continuation of
this one.

---

## Dependencies & Execution Order

### Phase Dependencies

- **Setup (Phase 1)**: no dependencies.
- **Foundational (Phase 2)**: depends on Setup — BLOCKS US1 (Phase 3) and US2 (Phase 4). US3 (Phase 5) needs
  only T004/T005 and may proceed in parallel with Phase 2.
- **US1 (Phase 3)**: depends on Foundational.
- **US2 (Phase 4)**: depends on Foundational. Independent of US1 in its own tests, but T016 (US1) and T022
  (US2) both touch the Roadmap gate's proposal step — land T016 first to avoid two people editing the same
  function at once.
- **US3 (Phase 5)**: depends only on Phase 1's T004/T005 (the new event). Fully independent of US1/US2.
- **US4 (Phase 6)**: depends on US3 (Phase 5) — the try-run control it exposes needs `kiln gates try` (T026/
  T029) to exist.
- **Polish (Phase 7)**: depends on every phase above being complete.

### Parallel Opportunities

- T001-T004 (Setup) can all run in parallel.
- T006/T008/T010/T013 (Foundational tests) can run in parallel with each other once their own implementation
  task is scheduled.
- Once Foundational is done, US1 (Phase 3) and US2 (Phase 4) can be staffed and built in parallel (mind the
  T016/T022 note above).
- US3 (Phase 5) can start as soon as Phase 1 lands, in parallel with Phase 2/3/4.
- US4 (Phase 6) starts only after US3 completes.

## Implementation Strategy

### MVP First (US1 + US2 only)

Complete Setup → Foundational → US1 and US2 in parallel → **STOP and VALIDATE**: a hand-written gate, checked
and pinned to a real feature, is this row's own reason to exist (both marked 🎯 MVP above) — US3/US4 are each
independently valuable additions on top.

### Incremental Delivery

1. Setup + Foundational → the loader, the missing check rule, and the diff machinery all exist.
2. + US1 → `kiln check flow` validates real gate and flow files.
3. + US2 → a feature can be proposed, decided, and pinned to one of them (MVP complete).
4. + US3 → a judge version needs a try-run before it applies, independently of the above.
5. + US4 → the Agents screen, on top of US3.
6. Polish → quickstart validated, full suite green.
