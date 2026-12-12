---

description: "Task list for r25: one workshop, several factories"
---

# Tasks: One workshop, several factories

**Input**: Design documents from `/specs/024-one-workshop-several-factories/`

**Prerequisites**: plan.md, spec.md, research.md, data-model.md, contracts/, quickstart.md — all present.

**Tests**: included. This codebase's own established style (r16's crash-resume proofs, r23/r24's own package
tests) tests each genuinely new mechanism directly; test tasks below cover the new pieces (shared-lease
arbitration, admission queueing, the role check, cross-factory aggregation, worktree/overlap) rather than every
existing, unmodified helper.

**Organization**: tasks are grouped by the spec's five user stories (P1: US1, US2 · P2: US3, US4 · P3: US5).

## Format: `[ID] [P?] [Story] Description`

- **[P]**: can run in parallel (different files, no dependency on an incomplete task)
- **[Story]**: which user story this task belongs to
- Every task names its exact file path(s)

## Path Conventions

All paths are relative to the repository root (`/Users/batorfi/repos/software-factory-template`); `kiln/` is the
monorepo holding every TypeScript package. `kiln/packages/*` auto-discovers a new package directory for both
`npm test` and `npm run check` (confirmed: `tests/run.ts` and `checks/boundaries.ts` both `readdirSync(packages)`)
— creating `packages/host/` and `packages/workshop/` needs no separate registration beyond the root
`package.json` `imports` map (T001) and the ALREADY-PRESENT `checks/boundaries.json` entries (research.md R1,
pre-existing, untouched by this row).

---

## Phase 1: Setup

**Purpose**: the shared, single-file groundwork every later phase reads or writes alongside its own work.

- [ ] T001 Add `"#host/*": "./packages/host/src/*"` and `"#workshop/*": "./packages/workshop/src/*"` to the
  `imports` map in `kiln/package.json`, alongside the existing nine entries
- [ ] T002 [P] Add the 5 new `workshop.*` events (`workshop.factory-registered`, `workshop.factory-retired`,
  `workshop.worktree-created`, `workshop.worktree-removed`, `workshop.overlap-detected`) to a new
  `kiln/packages/contracts/src/events/catalog/workshop.ts`, following the SAME `entry(...)`/`obj(...)` shape
  every existing catalog file uses (data-model.md §2)
- [ ] T003 [P] Add the 5 new `host.*` events (`host.lease-granted`, `host.lease-queued`, `host.lease-released`,
  `host.model-loaded`, `host.model-evicted`) to a new `kiln/packages/contracts/src/events/catalog/host.ts`, same
  shape (data-model.md §2)
- [ ] T004 Map all 10 new events to `null` in `kiln/packages/contracts/src/events/factory-log-map.ts` and the
  completeness tables in `kiln/packages/durable/src/record/tests/support/examples.ts`, exactly as every prior
  row extended the same two tables for its own new events
- [ ] T005 [P] Add `DEFAULT_HOST_STORE_PATH` (`kiln.host/`) to a new `kiln/packages/host/src/paths.ts`, using the
  SAME relative `import.meta.url` pattern `cli/src/real-workers.ts`'s `DEFAULT_CONFIG_DIR` already uses
  (research.md R3)
- [ ] T006 [P] Add `kiln.host/` to the repository root `.gitignore`, next to the existing `knowledge/factory/`,
  `knowledge/workshop/` lines
- [ ] T007 [P] Add `"not-authorized"` to the `RefusalReason` union in `kiln/packages/durable/src/types.ts:87`
  (data-model.md §4) — additive, every existing value unchanged

**Checkpoint**: event catalog, paths, and the refusal vocabulary exist; nothing yet reads or writes them.

---

## Phase 2: Foundational (Blocking Prerequisites)

**Purpose**: the supervisor process skeleton every US1/US2 task needs to exist before either can be exercised,
plus the config-reading groundwork US3 needs independently of it.

**⚠️ CRITICAL**: no US1/US2 task should begin until T008-T013 are complete. US3 (T2x) has NO dependency on this
phase at all (research.md R7) and may start in parallel with it.

- [ ] T008 Implement the supervisor's own channel protocol in a new
  `kiln/packages/host/src/channel/protocol.ts` — the 8 ops from data-model.md §7
  (`workshop.register`, `workshop.retire`, `workshop.registry.list`, `workshop.needs`, `workshop.overlaps.list`,
  `host.lease.request`, `host.lease.release`, `host.probe`), same request/reply shape as
  `durable/src/channel/protocol.ts`
- [ ] T009 Implement `kiln/packages/host/src/channel/server.ts` and `kiln/packages/host/src/channel/client.ts` —
  a second instance of `durable/src/channel/{server,client}.ts`'s own newline-delimited-JSON pattern, bound to
  T008's protocol (research.md R2a)
- [ ] T010 Implement `kiln/packages/host/src/supervisor.ts`: opens (or takes over a dead) Pi Durable store at
  `DEFAULT_HOST_STORE_PATH` (T005) — reusing `Factory`'s existing open path and `owner-lock.ts`'s existing
  live-pid/stale-takeover discipline with NO new lock code (research.md R2b) — and binds T009's channel server at
  `channelSocketPath(DEFAULT_HOST_STORE_PATH)` (reusing `durable/src/channel/path.ts` unmodified, research.md
  R2a); answers `ping`/`ready` only, for now
- [ ] T011 Add `kiln/packages/cli/src/workshop-commands.ts` with `kiln workshop start` (calls T010's
  `supervisor.ts` entry point) and wire it into `kiln/packages/cli/src/main.ts`'s command dispatch, same
  dynamic-import pattern every existing top-level command already uses
- [ ] T012 [P] Write `kiln/packages/host/tests/supervisor.test.ts`: start a supervisor against a throwaway
  store directory, confirm its socket answers `ping`/`ready`, confirm a second `kiln workshop start` against the
  SAME store takes over cleanly if the first is dead and refuses if it is live (mirroring
  `durable/tests/owner-lock.test.ts`'s own existing live/dead-pid test shape)
- [ ] T013 [P] Add a two-factory test harness to `kiln/packages/workshop/tests/support/two-factories.ts`: starts
  two real, throwaway `Factory` instances at distinct store paths side by side (the SAME `Factory`-fixture helper
  every `durable` test already uses, instantiated twice, research.md's own Testing section) — used by every US1/
  US2/US4/US5 test below

**Checkpoint**: `kiln workshop start` runs, binds a socket, and survives a restart. US1 and US2 may now proceed
in parallel.

---

## Phase 3: User Story 1 - The workshop knows every factory it has (Priority: P1) 🎯 MVP

**Goal**: every factory a supervisor starts is known to it, by name, surviving a supervisor restart; adding a
second factory changes nothing about how the first one works.

**Independent Test**: start a workshop with one factory, add a second, restart the supervisor, confirm both are
still listed with no re-registration step (quickstart.md §2).

- [ ] T014 [P] [US1] Write `kiln/packages/workshop/tests/registry.test.ts`: register two factories, confirm both
  listed; restart the supervisor (close and reopen its store), confirm both still listed; retire one, confirm it
  drops from the active listing while its row still exists (data-model.md §1.1)
- [ ] T015 [US1] Implement `FactoryRegistryEntry` CRUD in a new `kiln/packages/workshop/src/registry.ts`
  (data-model.md §1.1): `register(store, name)`, `retire(factoryId)`, `list()` — committing
  `workshop.factory-registered`/`workshop.factory-retired` (T002) through the supervisor's own store
- [ ] T016 [US1] Wire `workshop.register`/`workshop.retire`/`workshop.registry.list` (T008's protocol) in
  `kiln/packages/host/src/channel/server.ts`'s dispatch to T015's `registry.ts` functions
- [ ] T017 [US1] Extend `kiln/packages/cli/src/workshop-commands.ts` with `kiln workshop registry list` and
  `kiln workshop retire <factoryId>`, each a thin client of T016's ops (same shape every existing `kiln <noun>
  <verb>` command already is)
- [ ] T018 [US1] Extend `kiln/packages/cli/src/gate-commands.ts`'s `ownerCommand` startup (the SAME call site
  that already registers the digest/learning/reference consumers, r24 precedent) to probe
  `answers(channelSocketPath(DEFAULT_HOST_STORE_PATH))` (research.md R2) once and, if it answers, send
  `workshop.register { store: f.store, name }` — auto-registration, no separate step by a person (FR-002)
- [ ] T019 [P] [US1] Write `kiln/packages/host/tests/cli-workshop.test.ts` (integration): start a supervisor,
  start two real factory owners against it using T013's harness, confirm BOTH appear in `kiln workshop registry
  list`'s own output with no manual registration command run

**Checkpoint**: `kiln workshop registry list` shows every factory started against a running supervisor; a
factory started with no supervisor reachable is completely unaffected (US1's own FR-017/051 check, verified by
T019 also covering the "no supervisor" branch returning instantly with no error).

---

## Phase 4: User Story 2 - A model loaded once serves every factory that needs it (Priority: P1) 🎯 MVP

**Goal**: two factories needing the same model share one loaded copy; a lease that would exceed the budget
queues rather than fails; a running generation is never preempted.

**Independent Test**: two factories configured to the same tier both request a generation near-simultaneously;
confirm the model loads once and both complete (quickstart.md §3/§4).

- [ ] T020 [P] [US2] Write `kiln/packages/host/tests/scheduler.test.ts` against a fake Ollama HTTP double
  (mirroring `lane/tests/residency.test.ts`'s own existing fake-server pattern, now driven by TWO concurrent
  callers): two factories request the same model → one real load, two grants, the second marked `shared: true`;
  two factories request DIFFERENT models that together exceed a small configured budget → the second stays
  queued (never refused) until the first releases; a release re-evaluates every waiting request, not only the
  head of the queue (no starvation, FR-014)
- [ ] T021 [US2] Implement the in-memory `LeaseState` (data-model.md §1.4) and admission logic in a new
  `kiln/packages/host/src/scheduler.ts`: `requestLease(factoryId, model, pin?)`, `releaseLease(factoryId,
  model)` — reusing `gate/slots.ts`'s existing register-wait-deliver idiom for the wait queue (research.md R5),
  constructing exactly ONE real `createResidency()` (from `lane/src/residency.ts`, UNCHANGED) internally and
  calling its `load`/`unload`/`reconcile` only from here
- [ ] T022 [US2] Wire `host.lease.request`/`host.lease.release`/`host.probe` (T008's protocol) in
  `kiln/packages/host/src/channel/server.ts`'s dispatch to T021's `scheduler.ts`, committing
  `host.lease-granted`/`host.lease-queued`/`host.lease-released`/`host.model-loaded`/`host.model-evicted` (T003)
  as each transition happens
- [ ] T023 [US2] Implement `kiln/packages/host/src/residency-client.ts`: a `Residency`-shaped adapter (same
  `load`/`unload`/`probe` signatures as `lane/src/residency.ts`'s own interface, `reconcile` a no-op — research.md
  R4) whose methods send T008's lease ops to the supervisor instead of calling Ollama directly
- [ ] T024 [US2] Extend `kiln/packages/cli/src/real-workers.ts`'s one call site (today's lines 88-89): probe for
  a reachable supervisor (research.md R2, the SAME probe T018 added) and construct T023's `residency-client.ts`
  when one answers, falling through to today's own `createResidency()` unchanged when none does
- [ ] T025 [P] [US2] Write `kiln/packages/host/tests/real-workers-wiring.test.ts`: with no supervisor reachable,
  confirm `real-workers.ts` constructs the original, private `createResidency()` (behavioral parity check,
  FR-017); with one reachable, confirm it constructs T023's adapter instead

**Checkpoint**: two factories sharing a model tier, run against a real (or faked) Ollama, load it once; a
budget-exceeding request queues; a mid-generation model is never asked to unload for a sibling's lease.

---

## Phase 5: User Story 3 - A move finally names who is really allowed to make it (Priority: P2)

**Goal**: a single-user roster names which of the five roles a person holds; a role-gated action is refused when
its actor is not named for the role it requires; this works with NO dependency on a supervisor existing.

**Independent Test**: configure a roster naming one person Decider only; a move under their name succeeds, a
move under an unrecognised name is refused by name (quickstart.md §5). May be implemented and tested entirely
independently of Phases 2-4.

- [ ] T026 [P] [US3] Write `kiln/packages/record/tests/config-people.test.ts`: a `kiln.config/people.yaml`
  mapping an actor to several of the five role names parses into `ParsedConfig.people`; an unknown role name is
  rejected by schema validation; a missing file yields `people: undefined` (not an empty map — FR-025's own
  "skipped entirely" default, data-model.md §3)
- [ ] T027 [US3] Implement `readPeople(dir)` in `kiln/packages/record/src/config/read.ts`, added to
  `ParsedConfig` as `people: Map<string, string[]> | undefined`, parsed the same way `readTiers` already is
  (research.md R7)
- [ ] T028 [US3] Extend `kiln/packages/record/src/config/schema.ts` to validate every `people.yaml` role name is
  one of `decider | operator | curator | observer | auditor` (data-model.md §3)
- [ ] T029 [P] [US3] Write `kiln/packages/durable/tests/gate/move-authorization.test.ts`: with `Services.people`
  unset, every move succeeds exactly as before this row (regression guard, FR-025); with it set, a move by an
  actor not listed as Decider is `refused("not-authorized", ...)`; a move by an actor listed as Decider succeeds
- [ ] T030 [US3] Add the optional `people: Map<string, string[]>` field to `Services` in
  `kiln/packages/durable/src/services.ts`, the SAME "plain path, not a port" shape `configDir` already is
  (research.md R8)
- [ ] T031 [US3] Extend `submitMove` in `kiln/packages/durable/src/gate/move.ts`: when `s.people` is set, refuse
  with `"not-authorized"` (T007) unless `move.by` is listed holding `"decider"`
- [ ] T032 [P] [US3] Extend `armDelegation`/`disarmDelegation` in `kiln/packages/durable/src/gate/delegation.ts`
  with the SAME check, requiring `"operator"`
- [ ] T033 [P] [US3] Extend r23's existing Curator-only wiki handlers (`wikiRevert`, finding-resolution — the
  handlers already reserved to a Curator by convention, now checked for real) with the SAME check, requiring
  `"curator"`
- [ ] T034 [P] [US3] Write `kiln/packages/durable/tests/gate/delegation-authorization.test.ts` and extend r23's
  own wiki-command tests with the Curator-check cases, covering T032/T033 the same way T029 covers T031

**Checkpoint**: role-checking works end to end on a single, standalone factory with no supervisor involved at
all — US3 is fully independent of US1/US2/US4/US5.

---

## Phase 6: User Story 4 - One inbox, every factory (Priority: P2)

**Goal**: a person's Needs You inbox shows every registered factory's own waiting items together, correctly
labelled and ordered, with each item still decided entirely under its own factory's rules.

**Independent Test**: two factories each holding one waiting gate; read the combined inbox, confirm both appear
labelled by factory and correctly ordered together (quickstart.md §6). Depends on US1 (the registry) existing.

- [ ] T035 [P] [US4] Write `kiln/packages/workshop/tests/cross-needs.test.ts` using T013's two-factory harness:
  each factory holds one waiting item; the combined result includes both, each tagged with the right
  `factoryId`; a factory stopped mid-poll is simply omitted from that one poll (no error); ordering matches
  `orderNeeds` applied to the concatenated list, not two independently-ordered sub-lists
- [ ] T036 [US4] Implement `assembleCrossFactoryNeeds(registry, order)` in a new
  `kiln/packages/workshop/src/cross-needs.ts`: for every active `FactoryRegistryEntry` (T015), call the
  UNCHANGED `connect(channelSocketPath(entry.store)).needs(order)` (research.md R6), tag each item with
  `factoryId` (data-model.md §6), concatenate, and re-sort with `durable/src/needs/order.ts`'s existing,
  unmodified `orderNeeds`
- [ ] T037 [US4] Wire `workshop.needs` (T008's protocol) in `kiln/packages/host/src/channel/server.ts`'s
  dispatch to T036
- [ ] T038 [US4] Extend `kiln/packages/cli/src/needs-commands.ts`'s `needsCommand` to probe for a reachable
  supervisor and route to `workshop.needs` instead of one factory's own `person.needs` when one answers, falling
  through unchanged otherwise (same probe-and-branch shape as T024)
- [ ] T039 [US4] Extend `kiln/packages/server/src/needs.ts`'s `makeNeedsApi` and
  `kiln/packages/server/src/read-model.ts`'s `workshopStatusOf` so the browser's existing S1/S2 routes read from
  T036/T015 when a supervisor is configured — no new route, no new screen (contract:
  cross-factory-needs-and-worktrees.md)

**Checkpoint**: `kiln needs` and the browser's existing Needs You screen both show every registered factory's
own items together, correctly attributed and ordered.

---

## Phase 7: User Story 5 - Two factories never trip over each other's files (Priority: P3)

**Goal**: each factory gets its own KILN-managed worktree and a branch per feature; two factories touching the
same files get a visible, never-auto-resolved overlap signal.

**Independent Test**: two factories, each admitting a feature touching overlapping files, confirm each works in
its own worktree/branch and an overlap signal appears (quickstart.md §7). Depends on US1 (the registry owns
whole-factory worktree create/remove).

- [ ] T040 [P] [US5] Write `kiln/packages/workshop/tests/worktree.test.ts` against a throwaway git repository:
  registering a factory creates its own persistent worktree directory (`WorktreeRecord`, data-model.md §1.2);
  admitting a feature with no `real.workspace` supplied cuts `kiln/<factory>/<row>` inside it and fills in
  `real.workspace`; a caller that still supplies `real.workspace` explicitly is honored unchanged (regression
  guard for every existing test fixture, research.md R10); merging removes the branch, abandoning tags it;
  retiring the factory removes the whole worktree
- [ ] T041 [US5] Make `WalkInput.real.workspace` optional in `kiln/packages/durable/src/walk/input.ts`
  (data-model.md §5) — relax the validator at `input.ts:82` to accept its absence
- [ ] T042 [US5] Implement worktree + branch lifecycle in a new `kiln/packages/workshop/src/worktree.ts`:
  `createFactoryWorktree(factoryId)`/`removeFactoryWorktree(factoryId)` (registry-owned, committing
  `workshop.worktree-created`/`-removed`, T002), and `cutFeatureBranch(path, factory, row, base)`/
  `removeFeatureBranch(...)`/`tagAbandonedBranch(...)` (factory-admission-owned, called from the factory's own
  existing admission/merge code, no supervisor round-trip — research.md R10)
- [ ] T043 [US5] Wire T042's `cutFeatureBranch` into the feature-admission path so an omitted `real.workspace`
  (T041) is filled in automatically before the admission commits; wire `removeFeatureBranch`/
  `tagAbandonedBranch` into the existing merge/abandon steps
- [ ] T044 [P] [US5] Write `kiln/packages/workshop/tests/overlap.test.ts`: two features from different factories
  whose branches touch an overlapping file produce exactly one `OverlapSignal` (data-model.md §1.3) naming both
  features and the shared files; a third, non-overlapping feature produces none; the signal is never cleared
  automatically by any later gate move
- [ ] T045 [US5] Implement overlap detection in a new `kiln/packages/workshop/src/overlap.ts`: after T042 cuts a
  branch, compute `git diff --name-only <base>...<branch>` once, intersect against every other currently-open
  feature's own recorded set (across every registered factory), and commit `workshop.overlap-detected` (T002) on
  a non-empty intersection (research.md R11)
- [ ] T046 [US5] Wire `workshop.overlaps.list` (T008's protocol) in
  `kiln/packages/host/src/channel/server.ts`'s dispatch to T045's stored signals, and add `kiln workshop
  worktree list` / `kiln workshop overlaps list` to `kiln/packages/cli/src/workshop-commands.ts`

**Checkpoint**: every registered factory has its own worktree; every admitted feature gets its own branch with
no caller needing to supply a path; an overlap between two factories' features is visible and never silently
resolved.

---

## Phase 8: Polish & Cross-Cutting Concerns

**Purpose**: whole-row validation once every user story phase above is complete.

- [ ] T047 [P] Run `quickstart.md`'s all nine scenarios by hand against a real two-factory, real-Ollama setup;
  fix anything that does not match the contract files' own description
- [ ] T048 [P] Confirm `kiln check boundaries` passes with `packages/host/` and `packages/workshop/` now
  populated against their own PRE-EXISTING `checks/boundaries.json` entries (research.md R1) — no edit to that
  file should be needed
- [ ] T049 Run `cd kiln && npm run check && npm test` — the full suite, including the new
  `packages/host/tests/` and `packages/workshop/tests/`
- [ ] T050 Update `kiln.config/people.yaml`'s absence as the shipped default (no file committed) — confirm a
  fresh checkout with no `people.yaml` behaves identically to every pre-r25 checkout (FR-025, final regression
  pass)

---

## Dependencies & Execution Order

### Phase Dependencies

- **Setup (Phase 1)**: no dependencies.
- **Foundational (Phase 2)**: depends on Setup — BLOCKS US1 (Phase 3) and US2 (Phase 4) only. US3 (Phase 5) has
  no dependency on Phase 2 at all (research.md R7) and may proceed in parallel with it.
- **US1 (Phase 3)**: depends on Foundational.
- **US2 (Phase 4)**: depends on Foundational. Independent of US1 (registry and scheduler share the supervisor
  process but not each other's own document kinds) — may run in parallel with Phase 3.
- **US3 (Phase 5)**: depends on nothing but Setup's T007. Fully independent of Phases 2-4.
- **US4 (Phase 6)**: depends on US1 (Phase 3) — needs the registry to know which factories to poll.
- **US5 (Phase 7)**: depends on US1 (Phase 3) — the registry owns whole-factory worktree create/remove.
- **Polish (Phase 8)**: depends on every phase above being complete.

### Parallel Opportunities

- T002-T007 (Setup) can all run in parallel.
- T012/T013 (Foundational tests/fixtures) can run in parallel with each other once T008-T011 land.
- Once Foundational is done, US1 (Phase 3) and US2 (Phase 4) can be staffed and built in parallel.
- US3 (Phase 5) can be built at any time, in parallel with everything else.
- US4 (Phase 6) and US5 (Phase 7) can be built in parallel once US1 is done.

## Implementation Strategy

### MVP First (US1 + US2 only)

Complete Setup → Foundational → US1 and US2 in parallel → **STOP and VALIDATE**: two factories registered,
sharing one model pool, is the row's own reason to exist (both are marked 🎯 MVP above) — US3/US4/US5 are each
independently valuable additions on top, deliverable in any order after that.

### Incremental Delivery

1. Setup + Foundational → a supervisor process exists and answers ping.
2. + US1 → factories register and are listed.
3. + US2 → a model loads once for two factories (MVP complete).
4. + US3 → real role-checking, independently of the above (can ship even earlier, in parallel).
5. + US4 → one inbox across every registered factory.
6. + US5 → isolated worktrees, overlap signals.
7. Polish → quickstart validated, full suite green.
