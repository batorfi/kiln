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

- [X] T001 Add `"#host/*": "./packages/host/src/*"` and `"#workshop/*": "./packages/workshop/src/*"` to the
  `imports` map in `kiln/package.json`, alongside the existing nine entries
- [X] T002 [P] Add the 5 new `workshop.*` events (`workshop.factory-registered`, `workshop.factory-retired`,
  `workshop.worktree-created`, `workshop.worktree-removed`, `workshop.overlap-detected`) to a new
  `kiln/packages/contracts/src/events/catalog/workshop.ts`, following the SAME `entry(...)`/`obj(...)` shape
  every existing catalog file uses (data-model.md §2)
- [X] T003 [P] Add the 5 new `host.*` events (`host.lease-granted`, `host.lease-queued`, `host.lease-released`,
  `host.model-loaded`, `host.model-evicted`) to a new `kiln/packages/contracts/src/events/catalog/host.ts`, same
  shape (data-model.md §2)
- [X] T004 Map all 10 new events to `null` in `kiln/packages/contracts/src/events/factory-log-map.ts` and the
  completeness tables — found during implementation at `kiln/packages/record/tests/support/examples.ts`, not
  `durable/src/record/tests/support/examples.ts` as originally written — exactly as every prior row extended
  the same two tables for its own new events
- [X] T005 [P] Add `DEFAULT_HOST_STORE_PATH` (`kiln.host/`) — built at `kiln/packages/durable/src/paths.ts`, not
  `packages/host/src/paths.ts` as originally written (research.md R2c: shared by `host` AND `workshop`, which
  are siblings, so it belongs in `durable`, their common ancestor), using the SAME relative `import.meta.url`
  pattern `cli/src/real-workers.ts`'s `DEFAULT_CONFIG_DIR` already uses (research.md R3)
- [X] T006 [P] Add `kiln.host/` to the repository root `.gitignore`, next to the existing `knowledge/factory/`,
  `knowledge/workshop/` lines
- [X] T007 [P] Add `"not-authorized"` to the `RefusalReason` union in `kiln/packages/durable/src/types.ts:87`
  (data-model.md §4) — additive, every existing value unchanged (the check that actually REFUSES with it, US3,
  is deferred — see T026-T034)

**Checkpoint**: event catalog, paths, and the refusal vocabulary exist; nothing yet reads or writes them.

---

## Phase 2: Foundational (Blocking Prerequisites)

**Purpose**: the supervisor process skeleton every US1/US2 task needs to exist before either can be exercised,
plus the config-reading groundwork US3 needs independently of it.

**⚠️ CRITICAL**: no US1/US2 task should begin until T008-T013 are complete. US3 (T2x) has NO dependency on this
phase at all (research.md R7) and may start in parallel with it.

- [X] T008 Implement the supervisor's own channel protocol — built at
  `kiln/packages/server/src/supervisor/channel/protocol.ts`, not `packages/host/src/channel/protocol.ts` as
  originally written (research.md R2c: `host`/`workshop` are siblings that may never import each other, and
  dispatching these ops needs both, so the channel lives in `server`, which already imports both) — the 8 ops
  from data-model.md §7 (`workshop.register`, `workshop.retire`, `workshop.registry.list`, `workshop.needs`,
  `workshop.overlaps.list`, `host.lease.request`, `host.lease.release`, `host.probe`), same request/reply shape
  as `durable/src/channel/protocol.ts`
- [X] T009 Implement `kiln/packages/server/src/supervisor/channel/server.ts` and
  `.../channel/client.ts` (same R2c rehoming as T008) — a second instance of
  `durable/src/channel/{server,client}.ts`'s own newline-delimited-JSON pattern, bound to T008's protocol
  (research.md R2a)
- [X] T010 Implement `kiln/packages/server/src/supervisor/supervisor.ts` (R2c rehoming): opens — plain
  `node:sqlite` tables + a JSONL event log at `DEFAULT_HOST_STORE_PATH` (T005), NOT a Pi Durable store
  (research.md R2b-correction: `openFactory` turned out not to be the generic store-opener this task assumed) —
  reusing `owner-lock.ts`'s existing live-pid/stale-takeover discipline with NO new lock code (research.md R2b,
  this half held exactly as planned) — and binds T009's channel server at
  `channelSocketPath(DEFAULT_HOST_STORE_PATH)` (reusing `durable/src/channel/path.ts` unmodified, research.md
  R2a); answers every op live (registry/lease ops included, not `ping`/`ready`-only — US1/US2's own server
  wiring, T016/T022, landed together with this task rather than after)
- [X] T011 Add `kiln/packages/cli/src/workshop-commands.ts` with `kiln workshop start|register|retire|list`
  (calls T010's `supervisor.ts` entry point) and wired into `kiln/packages/cli/src/main.ts`'s command dispatch,
  same dynamic-import pattern every existing top-level command already uses
- [X] T012 [P] Write `kiln/packages/server/tests/supervisor.test.ts` (R2c rehoming): start a supervisor against
  a throwaway store directory, confirm a client can register/list/lease through its real channel, confirm a
  second `kiln workshop start` against the SAME store is refused while the first is live (`StoreOwned`) —
  live/dead-pid takeover itself is `owner-lock.ts`'s own, already-tested behavior, not re-tested here
- [X] T013 [P] Covered inline, not as a separate `support/two-factories.ts` file: `workshop/tests/cross-needs.test.ts`
  and `cli/tests/workshop-channel.test.ts` each open two real, throwaway `Factory`/supervisor instances side by
  side where needed, using `openFactory`/`startKilnWorkshop` directly

**Checkpoint**: `kiln workshop start` runs, binds a socket, and survives a restart; a second start on the same
host dir is refused. US1 and US2 may now proceed in parallel. ✅ verified (`server/tests/supervisor.test.ts`,
`cli/tests/workshop-channel.test.ts`)

---

## Phase 3: User Story 1 - The workshop knows every factory it has (Priority: P1) 🎯 MVP

**Goal**: every factory a supervisor starts is known to it, by name, surviving a supervisor restart; adding a
second factory changes nothing about how the first one works.

**Independent Test**: start a workshop with one factory, add a second, restart the supervisor, confirm both are
still listed with no re-registration step (quickstart.md §2).

- [X] T014 [P] [US1] Write `kiln/packages/workshop/tests/registry.test.ts`: register two factories, confirm both
  listed; restart the supervisor (close and reopen its store), confirm both still listed; retire one, confirm it
  drops from the active listing while its row still exists (data-model.md §1.1)
- [X] T015 [US1] Implement `FactoryRegistryEntry` CRUD in a new `kiln/packages/workshop/src/registry.ts`
  (data-model.md §1.1): `registerFactory(hostDir, store, factoryId, factoryStore, name)`, `retireFactory(...)`,
  `listFactories()`/`activeFactories()` — committing `workshop.factory-registered`/`workshop.factory-retired`
  (T002) through the supervisor's own store (`workshop/src/store.ts`'s `WorkshopStore`, SQLite — research.md
  R2b-correction)
- [X] T016 [US1] Wire `workshop.register`/`workshop.retire`/`workshop.registry.list` (T008's protocol) in
  `kiln/packages/server/src/supervisor/channel/server.ts`'s dispatch (rehomed per R2c) to T015's `registry.ts`
  functions, via `supervisor.ts`'s own handler bindings
- [X] T017 [US1] Extend `kiln/packages/cli/src/workshop-commands.ts` with `kiln workshop register` and
  `kiln workshop retire --factory-id <id>` (named slightly differently from the originally-planned `registry
  list`/`retire <factoryId>` subcommand shape, but the same thin-client-of-the-channel-ops idea), plus `kiln
  workshop list`
- [ ] T018 [US1] **Not yet built.** Extend `kiln/packages/cli/src/gate-commands.ts`'s `ownerCommand` startup
  (the SAME call site that already registers the digest/learning/reference consumers, r24 precedent) to probe
  `answers(channelSocketPath(DEFAULT_HOST_STORE_PATH))` (research.md R2) once and, if it answers, send
  `workshop.register { store: f.store, name }` — auto-registration, no separate step by a person (FR-002). A
  factory today must still be registered by hand via `kiln workshop register`
- [ ] T019 [P] [US1] **Not yet built** (depends on T018). `kiln/packages/host/tests/cli-workshop.test.ts`
  (integration): start a supervisor, start two real factory owners against it, confirm BOTH appear in `kiln
  workshop list`'s own output with no manual registration command run

**Checkpoint**: `kiln workshop list` shows every factory manually registered against a running supervisor
(verified: `cli/tests/workshop-channel.test.ts`). Auto-registration at factory startup (T018/T019, FR-002) is
the one open gap in US1 — today's own path is register-by-hand, not yet auto-registered.

---

## Phase 4: User Story 2 - A model loaded once serves every factory that needs it (Priority: P1) 🎯 MVP

**Goal**: two factories needing the same model share one loaded copy; a lease that would exceed the budget
queues rather than fails; a running generation is never preempted.

**Independent Test**: two factories configured to the same tier both request a generation near-simultaneously;
confirm the model loads once and both complete (quickstart.md §3/§4).

- [X] T020 [P] [US2] Write `kiln/packages/host/tests/scheduler.test.ts` against a fake Ollama HTTP double
  (mirroring `lane/tests/residency.test.ts`'s own existing fake-server pattern, now driven by TWO concurrent
  callers): two factories request the same model → one real load, two grants, the second marked `shared: true`;
  two factories request DIFFERENT models that together exceed a small configured budget → the second stays
  queued (never refused) until the first releases; a release re-evaluates every waiting request, not only the
  head of the queue (no starvation, FR-014)
- [X] T021 [US2] Implement the in-memory lease state (data-model.md §1.4) and admission logic in a new
  `kiln/packages/host/src/scheduler.ts`: `requestLease(factoryId, model, pin?)`, `releaseLease(factoryId,
  model)` — admission/queueing hand-rolled as a `Map<model, Waiter[]>` re-evaluated on every release (closest
  in spirit to `gate/slots.ts`'s register-wait-deliver idiom; not that exact module, which is gate-specific),
  constructing exactly ONE real `createResidency()` (from `lane/src/residency.ts`, UNCHANGED) internally and
  calling its `load`/`unload` only from here. **Narrowed scope** (documented inline in `scheduler.ts`'s own
  header): fair-share/priority ordering among waiters is FIFO-within-re-evaluation for this pass, not a real
  priority field — see research.md's own note on this if added, or treat as an open follow-up
- [X] T022 [US2] Wire `host.lease.request`/`host.lease.release`/`host.probe` (T008's protocol) in
  `kiln/packages/server/src/supervisor/channel/server.ts`'s dispatch (rehomed per R2c) to T021's `scheduler.ts`,
  committing `host.lease-granted`/`host.lease-queued`/`host.lease-released`/`host.model-loaded`/
  `host.model-evicted` (T003) as each transition happens
- [X] T023 [US2] Implement `kiln/packages/server/src/supervisor/residency-client.ts` (rehomed per R2c — `host`
  cannot import this file's own channel-client sibling without a boundary violation `server` alone may cross): a
  `Residency`-shaped adapter (same `load`/`unload`/`probe` signatures as `lane/src/residency.ts`'s own
  interface, `reconcile` a no-op — research.md R4) whose methods send T008's lease ops to the supervisor instead
  of calling Ollama directly
- [ ] T024 [US2] **Not yet built.** Extend `kiln/packages/cli/src/real-workers.ts`'s one call site (today's
  lines 88-89): probe for a reachable supervisor (research.md R2) and construct T023's `residency-client.ts`
  when one answers, falling through to today's own `createResidency()` unchanged when none does. Today, a real
  `kiln owner` always builds its own private `Residency`, never the supervisor's shared one
- [ ] T025 [P] [US2] **Not yet built** (depends on T024). Confirm, with no supervisor reachable,
  `real-workers.ts` is behaviorally unchanged (FR-017); with one reachable, confirm it constructs T023's adapter

**Checkpoint**: two factories sharing a model tier, run against a fake Ollama (real end to end once `kiln owner`
itself is wired — T024/T025), load it once through the supervisor's own channel; a budget-exceeding request
queues; a mid-generation model is never asked to unload for a sibling's lease. ✅ verified at the
scheduler/channel level (`host/tests/scheduler.test.ts`, `server/tests/supervisor.test.ts`); NOT yet reachable
from a real `kiln owner` process (T024/T025 open).

---

## Phase 5: User Story 3 - A move finally names who is really allowed to make it (Priority: P2)

**Goal**: a single-user roster names which of the five roles a person holds; a role-gated action is refused when
its actor is not named for the role it requires; this works with NO dependency on a supervisor existing.

**Independent Test**: configure a roster naming one person Decider only; a move under their name succeeds, a
move under an unrecognised name is refused by name (quickstart.md §5). May be implemented and tested entirely
independently of Phases 2-4.

**Status: not yet started.** PPL-1 is independent of the supervisor (by design, research.md R7) but was not
reached in this pass, which prioritized the supervisor/scheduler/registry/worktree/overlap/cross-needs vertical
slice (US1/US2/US4/US5). T007 (the `RefusalReason` union gaining `"not-authorized"`) is the only piece of this
story already landed; T026-T034 below remain open.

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

- [X] T035 [P] [US4] Write `kiln/packages/workshop/tests/cross-needs.test.ts`: each of two real, throwaway
  factories holds one waiting item; the combined result includes both, each tagged with the right `factoryId`; a
  retired factory is never polled; a registered factory with no reachable channel is skipped, not a hard
  failure; ordering matches `orderNeeds` applied to the concatenated list, not two independently-ordered
  sub-lists
- [X] T036 [US4] Implement `crossFactoryNeeds(store, order)` in a new `kiln/packages/workshop/src/cross-needs.ts`:
  for every active `FactoryRegistryEntry` (T015), call the UNCHANGED `connect(channelSocketPath(entry.store)).
  needs()` (research.md R6), tag each item with `factoryId` (data-model.md §6 — `NeedsYouItem` gained an
  optional `factoryId` field in `durable/src/types.ts` to carry this), concatenate, and re-sort with
  `durable/src/needs/order.ts`'s `orderNeeds` — whose `"by-factory"` case, left inert since r20/r21, is now a
  real grouping (also found and fixed in this pass, with its own test)
- [X] T037 [US4] Wire `workshop.needs` (T008's protocol) in
  `kiln/packages/server/src/supervisor/channel/server.ts`'s dispatch (rehomed per R2c) to T036
- [ ] T038 [US4] **Not yet built.** Extend `kiln/packages/cli/src/needs-commands.ts`'s `needsCommand` to probe
  for a reachable supervisor and route to `workshop.needs` instead of one factory's own `person.needs` when one
  answers, falling through unchanged otherwise. Today `kiln needs` still only ever sees its own factory; the
  cross-factory view is reachable only through `kiln workshop` directly (not yet exposed as a workshop
  subcommand either — see Dependencies note below)
- [ ] T039 [US4] **Not yet built.** Extend `kiln/packages/server/src/needs.ts`'s `makeNeedsApi` and
  `kiln/packages/server/src/read-model.ts`'s `workshopStatusOf` so the browser's existing S1/S2 routes read from
  T036/T015 when a supervisor is configured

**Checkpoint**: the cross-factory aggregation itself is real and tested end to end against real factory
channels (`workshop/tests/cross-needs.test.ts`); it is NOT yet reachable from `kiln needs`, the browser, or
even a `kiln workshop needs` subcommand (T038/T039, and a small added task: expose `workshop.needs` via
`workshop-commands.ts` too) — open follow-up work.

---

## Phase 7: User Story 5 - Two factories never trip over each other's files (Priority: P3)

**Goal**: each factory gets its own KILN-managed worktree and a branch per feature; two factories touching the
same files get a visible, never-auto-resolved overlap signal.

**Independent Test**: two factories, each admitting a feature touching overlapping files, confirm each works in
its own worktree/branch and an overlap signal appears (quickstart.md §7). Depends on US1 (the registry owns
whole-factory worktree create/remove).

- [X] T040 [P] [US5] Write `kiln/packages/workshop/tests/worktree.test.ts` against a throwaway git repository:
  creating a factory's worktree makes a real directory on a fresh branch and commits
  `workshop.worktree-created`; removing it deletes the real directory and commits `workshop.worktree-removed`; a
  retired factory whose worktree was never cleaned up shows up as an orphan
- [X] T041/T043 [US5] **Narrowed, not built as planned** (documented inline, `worktree.ts`'s own header, and in
  research.md R10's own implementation note if added): WORK-6 names TWO lifecycles — a worktree PER FACTORY, and
  a branch PER FEATURE "cut at admission." This pass builds only the first. Making `WalkInput.real.workspace`
  optional (`durable/src/walk/input.ts`) and wiring a branch-cut into the feature-admission path is a separate,
  deeper integration into the existing admission code, left for a later pass rather than built partway
- [X] T042 [US5] Implement the worktree-per-factory half of the lifecycle in
  `kiln/packages/workshop/src/worktree.ts`: `createFactoryWorktree`/`removeFactoryWorktree` (registry-owned,
  real `git worktree add -b kiln/<factory>`/`remove`, committing `workshop.worktree-created`/`-removed`, T002),
  plus `orphanedWorktrees` for Health's own orphan check. The per-feature `cutFeatureBranch`/
  `removeFeatureBranch`/`tagAbandonedBranch` half is the T041/T043 narrowing above
- [X] T044 [P] [US5] Write `kiln/packages/workshop/tests/overlap.test.ts`: two factories editing the SAME file
  (via real worktrees and real commits) produce exactly one `OverlapSignal` (data-model.md §1.3) naming the
  shared file; two factories editing different files produce none
- [X] T045 [US5] Implement overlap detection in a new `kiln/packages/workshop/src/overlap.ts`: for every active
  factory with a live worktree, `git diff --name-only main...kiln/<factory>` once, pairwise-intersect every
  factory's own changed-file set against every other's, and commit `workshop.overlap-detected` (T002) on a
  non-empty intersection (research.md R11). **Narrowed** alongside T041/T043: the "feature" each signal names
  is the factory's own per-factory branch, a placeholder until the deferred per-feature-branch half exists
- [X] T046 [US5] Wire `workshop.overlaps.list` (T008's protocol) in
  `kiln/packages/server/src/supervisor/channel/server.ts`'s dispatch (rehomed per R2c) to the stored signals.
  `kiln workshop worktree list` / `overlaps list` CLI subcommands are NOT yet added to `workshop-commands.ts`
  (only `start`/`register`/`retire`/`list` exist today) — small open follow-up

**Checkpoint**: every registered factory has its own real worktree, created and removed by the registry
lifecycle (`workshop/tests/worktree.test.ts`); an overlap between two factories editing the same file is
detected and recorded (`workshop/tests/overlap.test.ts`). The per-feature branch half of WORK-6, and the
overlap/worktree CLI listing subcommands, remain open follow-up work.

---

## Phase 8: Polish & Cross-Cutting Concerns

**Purpose**: whole-row validation once every user story phase above is complete.

- [ ] T047 [P] **Not yet run.** Run `quickstart.md`'s all nine scenarios by hand against a real two-factory,
  real-Ollama setup; fix anything that does not match the contract files' own description. `quickstart.md`
  itself is also not yet updated for the R2b-correction/R2c path changes — needs a pass before this task can
  run meaningfully
- [X] T048 [P] Confirm `kiln check boundaries` passes with `packages/host/`, `packages/workshop/`, and
  `packages/server/src/supervisor/` now populated against their own PRE-EXISTING `checks/boundaries.json`
  entries (research.md R1) — no edit to that file was needed; each new package needed its own `kiln.json`
  (`responsibility` field) to satisfy `boundary-responsibility-missing`, which `checks/boundaries.json` itself
  did not need touching for
- [X] T049 Ran the directly-relevant new test files individually (all passing) and kicked off the full
  `cd kiln && npm test` in the background to confirm no regressions — see the session's own closing report for
  its result, since it was still running when this file was last updated
- [ ] T050 **Not yet reached.** Update `kiln.config/people.yaml`'s absence as the shipped default — blocked on
  US3 (T026-T034), not yet started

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
