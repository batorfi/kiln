---

description: "Task list for r27: health and broken guarantees"
---

# Tasks: Health and broken guarantees

**Input**: Design documents from `/specs/026-health-and-broken-guarantees/`

**Prerequisites**: plan.md, spec.md, research.md, data-model.md, contracts/, quickstart.md — all present.

**Tests**: included. This codebase's own established style tests each genuinely new mechanism directly (the new
SQLite tables, the baseline statistic, the watcher tick, each broken-guarantee surfacing, the CLI, the bundle,
the pause-only rule) rather than every existing, unmodified helper this row only calls (`lane-task.ts`'s
strongest-tier throw, `streams.ts`'s `checkStream`, `owner-lock.ts`'s refusal, `replay.ts`'s comparison idiom,
`worktree.ts`'s `orphanedWorktrees` — all left untouched per research.md R5/R10).

**Organization**: tasks are grouped by the spec's four user stories (P1: US1, US2 · P2: US3 · P3: US4).

## Format: `[ID] [P?] [Story] Description`

- **[P]**: can run in parallel (different files, no dependency on an incomplete task)
- **[Story]**: which user story this task belongs to
- Every task names its exact file path(s)

## Path Conventions

All paths are relative to the repository root (`/Users/batorfi/repos/software-factory-template`); `kiln/` is the
monorepo holding every TypeScript package. No new package is created this row — every task lands inside an
existing package (`contracts`, `record`, `durable`, `lane`, `workshop`, `cli`, `server`), plus one new directory
(`server/src/health/`) inside an existing package (plan.md's Project Structure).

---

## Phase 1: Setup

**Purpose**: the new types, fields, tables, and event names every later phase reads or writes.

- [ ] T001 [P] Add a new `kiln/packages/contracts/src/events/catalog/health.ts` with `health.signal_raised`,
  `health.signal_updated`, `health.signal_resolved`, `health.signal_acknowledged`, `health.signal_snoozed`,
  `health.watcher_heartbeat`, and `health.broken_guarantee` (data-model.md §4, research.md R3)
- [ ] T002 Register `healthEntries` in `kiln/packages/contracts/src/events/catalog/index.ts`, beside
  `hostEntries` (research.md R3) — depends on T001
- [ ] T003 [P] Add `health?: HealthConfigFile` to `ParsedConfig` in `kiln/packages/record/src/config/read.ts`,
  and its validation (including the REFUSAL of a broken-guarantee severity override, FR-011) in
  `kiln/packages/record/src/config/schema.ts` (research.md R8, data-model.md §6)
- [ ] T004 [P] Add the optional `health?: HealthApi` port to the `Services` interface in
  `kiln/packages/durable/src/services.ts`, documented the same way `lane?`/`workers?`/`needs?`/`policy?` already
  are ("injected by whoever composes the factory; absent degrades to never holds") (research.md R4)
- [ ] T005 [P] Add `health_signal`, `health_baseline`, `health_heartbeat` table definitions to
  `kiln/packages/workshop/src/store.ts`, following `overlap_signal`'s own `CREATE TABLE IF NOT EXISTS` precedent
  (data-model.md §1-§3)

**Checkpoint**: the new types, field, tables, and event names exist; nothing yet reads or writes them.

---

## Phase 2: Foundational (Blocking Prerequisites)

**Purpose**: the generic signal/baseline/heartbeat store API and the watcher tick every user-story phase below
builds on.

**⚠️ CRITICAL**: no user-story phase can start before this phase completes.

- [ ] T006 [P] Write `kiln/packages/workshop/tests/store-health.test.ts`: raising a signal, updating it with new
  evidence of the SAME `conditionKey` (never a duplicate row), resolving it, acknowledging it, snoozing it
  (refused when `brokenGuarantee: true`), upserting and reading a baseline, writing and listing heartbeats
  (data-model.md §1-§3) — write first, confirm it fails against T005's bare tables
- [ ] T007 Implement the corresponding methods on `WorkshopStore`
  (`raiseSignal`/`updateSignal`/`resolveSignal`/`acknowledgeSignal`/`snoozeSignal`/`listSignals`,
  `upsertBaseline`/`getBaseline`, `writeHeartbeat`/`listHeartbeats`) in `kiln/packages/workshop/src/store.ts` —
  depends on T005/T006
- [ ] T008 [P] Write `kiln/packages/server/tests/health/baseline.test.ts`: a running mean/stddev (Welford)
  updates correctly sample by sample; "still learning" is reported below research.md R6's sample threshold (20);
  a value beyond 3 standard deviations is reported as far-outside once learned (research.md R6, data-model.md §2)
- [ ] T009 Implement `kiln/packages/server/src/health/baseline.ts` (Welford running mean/stddev, research.md R6)
  — depends on T008
- [ ] T010 [P] Write `kiln/packages/server/tests/health/watcher.test.ts`: one tick writes a heartbeat for
  `"watcher"`; two ticks observing the SAME condition update one signal row, never create a second; a tick after
  the clearing condition holds resolves it automatically (FR-006) — against an injected fake clock (research.md
  R11), never real sleep
- [ ] T011 Implement `kiln/packages/server/src/health/watcher.ts`: the per-tick loop (research.md R1/R6 — 30s
  default, configurable via T003's `health?` field), writing its own heartbeat and calling T007's signal API —
  depends on T007/T009/T010
- [ ] T012 Wire `watcher.ts`'s tick into `kiln/packages/server/src/supervisor/supervisor.ts`'s `startSupervisor`/
  `close`, the SAME "best-effort tick; never blocks startup" discipline `detectOverlaps` already uses (research.md
  R1) — depends on T011

**Checkpoint**: a real `kiln workshop start` process now runs a watcher tick that writes heartbeats and can
raise/update/resolve a generic signal. US1, US2, and US3 may now proceed in parallel.

---

## Phase 3: User Story 1 - Health says plainly what looks wrong, and why it matters (Priority: P1) 🎯 MVP

**Goal**: a person sees a self-explaining signal (full anatomy, FR-002) for a real watched domain, auto-resolving
and baseline-relative, and can acknowledge or snooze a warning.

**Independent Test**: configure a lower-than-usual threshold for one domain, trigger it, confirm a signal with
every anatomy part, confirm auto-resolve, confirm acknowledge/snooze behavior (quickstart.md §1).

- [ ] T013 [P] [US1] Write `kiln/packages/cli/tests/health-commands.test.ts`: `kiln health` renders a raised
  signal's full anatomy (contracts/health-signals.md); a condition with no baseline yet reports "still learning"
  rather than firing (FR-005); `ack`/`snooze` change `state` correctly for an ORDINARY signal
- [ ] T014 [P] [US1] Write `kiln/packages/server/tests/health/worktree-domain.test.ts`: the watcher's own
  bench/worktree tick calls `orphanedWorktrees` (`kiln/packages/workshop/src/worktree.ts`, UNCHANGED) and raises
  exactly one signal per orphan it returns (research.md R10)
- [ ] T015 [US1] Implement `kiln/packages/cli/src/health-commands.ts`: `kiln health` (offline `WorkshopStore`
  read, live channel query when reachable — research.md R7, contracts/kiln-health-cli.md) — depends on T007
- [ ] T016 [US1] Wire `kiln/packages/cli/src/main.ts`'s dispatch for `"health"` to dynamically import
  `health-commands.ts`, the same pattern as `"workshop"`/`"owner"`/`"gate"` (research.md R7) — depends on T015
- [ ] T017 [US1] Implement `kiln health ack <id>` / `kiln health snooze <id> --for <duration>` in
  `health-commands.ts` (FR-007), refusing `snooze` when the signal's own `brokenGuarantee` field is true (shared
  foundation for US2's T029) — depends on T015
- [ ] T018 [US1] Wire `watcher.ts`'s bench/worktree domain tick to call `orphanedWorktrees` and raise/resolve
  signals through T007's API (research.md R10) — depends on T011/T014
- [ ] T019 [US1] Wire `watcher.ts`'s models domain tick to read `host.model-loaded`/`host.model-evicted` events
  already committed by `kiln/packages/host/src/scheduler.ts` (UNCHANGED) and feed each load duration through
  T009's baseline, raising/resolving a signal per FR-004/FR-005 — depends on T009/T011
- [ ] T020 [US1] Confirm spec.md's User Story 1 acceptance scenarios 1-8 pass end to end against a real
  `kiln workshop start` process (quickstart.md §1) — depends on T016-T019

**Checkpoint**: `kiln health` shows a real, self-explaining, auto-resolving, baseline-relative signal for at
least two domains (worktrees, models); acknowledge/snooze work for ordinary signals.

---

## Phase 4: User Story 2 - A broken guarantee is never quiet (Priority: P1) 🎯 MVP

**Goal**: each of the five named conditions raises a critical, permanent, unsnoozable signal, and the affected
factory is held at its next step boundary.

**Independent Test**: force a two-store-owners condition; confirm a critical, permanent, unsnoozable signal and
that the second process is refused exactly as before this row (quickstart.md §2).

- [ ] T021 [P] [US2] Write `kiln/packages/server/tests/health/broken-guarantee.test.ts`: each of the five
  conditions (data-model.md §4) raises a signal with `severity: "critical"`, `brokenGuarantee: true`, and a
  committed `health.broken_guarantee` event that survives T043's own pruning pass untouched
  (contracts/broken-guarantee-events.md)
- [ ] T022 [P] [US2] Write `kiln/packages/durable/tests/services-health-hook.test.ts`: `tasks/row.ts` calls
  `health.shouldHold(feature)` before dispatching the next phase when the port is present; with the port absent,
  it never holds (research.md R4)
- [ ] T023 [US2] Implement `kiln/packages/server/src/health/rebuild-check.ts`: rebuilds a factory's own
  materialized consumer state (`durable/src/record/consumers/factory-log.ts`, UNCHANGED) fresh from its committed
  log and byte-compares against the live materialization, modeled on `record/src/replay.ts`'s own comparison
  (research.md R5 condition 4, data-model.md §4) — depends on T007
- [ ] T024 [US2] Wire `watcher.ts` to call `record/src/streams.ts`'s existing `checkStream` (UNCHANGED) live
  against each supervised factory's committed events, surfacing a `stream-silent-approval` fault as a
  broken-guarantee signal + event (research.md R5 condition 1) — depends on T007/T011
- [ ] T025 [US2] Catch `lane/src/lane-task.ts`'s existing strongest-tier throw (UNCHANGED) at its call site and
  surface it as a broken-guarantee signal + event (research.md R5 condition 2) — depends on T007
- [ ] T026 [US2] Catch `durable/src/owner-lock.ts`'s existing `StoreOwned` refusal (UNCHANGED) at both its call
  sites (`durable/src/factory.ts`, `server/src/supervisor/supervisor.ts`) and surface it as a broken-guarantee
  signal + event (research.md R5 condition 5) — depends on T007
- [ ] T027 [US2] Wire the disallowed-egress condition to the existing `policy` `Services` port (BRIEF-6/HITL-3,
  UNCHANGED) — dormant until a future row makes it reachable (research.md R5 condition 3) — depends on T004/T007
- [ ] T028 [US2] Implement the `health.shouldHold` call inside `kiln/packages/durable/src/tasks/row.ts`'s own
  step dispatcher, consulting currently-raised broken-guarantee and pause-rule signals for the feature's own host
  (research.md R4, contracts/broken-guarantee-events.md) — depends on T004/T022
- [ ] T029 [US2] Extend T017's snooze refusal and acknowledge-only path to cover every `brokenGuarantee: true`
  signal raised by T023-T027 (FR-012) — depends on T017/T023-T027
- [ ] T030 [US2] Confirm spec.md's User Story 2 acceptance scenarios 1-6 pass end to end, including a real
  two-process `kiln workshop start` collision (quickstart.md §2) — depends on T023-T029

**Checkpoint**: all five broken-guarantee conditions raise permanent critical signals; a real factory holds at
its next step boundary when one occurs, attributed to the director's own rule.

---

## Phase 5: User Story 3 - Watching the watcher, and asking it directly (Priority: P2)

**Goal**: a stale watcher reports "unknown since", a crash reports a recovery, `kiln health` and a diagnostic
bundle work from the terminal, and an Operator's pause-only rule enforces correctly.

**Independent Test**: stop a host's watcher process, confirm "unknown since" rather than healthy; request a
bundle and confirm it is shown before export (quickstart.md §3-5).

- [ ] T031 [P] [US3] Write `kiln/packages/cli/tests/health-bundle.test.ts`: `kiln health bundle` prints its
  manifest before writing the file; the written file's `formatVersion` is `1`; its contents contain no prompts,
  code, transcripts, or secrets (contracts/kiln-health-cli.md, data-model.md §5)
- [ ] T032 [P] [US3] Write `kiln/packages/server/tests/health/unknown-since.test.ts`: a heartbeat older than
  three ticks (research.md R6: 90s) is reported as `"unknown since <time>"`, never `"healthy"` (FR-021)
- [ ] T033 [P] [US3] Write `kiln/packages/server/tests/health/pause-rule.test.ts`: a configured rule
  (data-model.md §6) pauses or holds ONLY — an attempt to write a rule with any other `action` is refused at
  config-read time (FR-027)
- [ ] T034 [US3] Implement "unknown since" computation in `health-commands.ts`/`watcher.ts` (FR-021) — depends on
  T011/T032
- [ ] T035 [US3] Implement crash-recovery reporting: comparing `health_heartbeat.lastSeenAt` against the owner
  lock's own prior `startedAt` on supervisor startup (contracts/kiln-health-cli.md, FR-022) — depends on T012
- [ ] T036 [US3] Implement `kiln/packages/server/src/health/bundle.ts` (data-model.md §5) and the
  `kiln health bundle` subcommand in `health-commands.ts` (FR-024/FR-025) — depends on T007/T015/T031
- [ ] T037 [US3] Implement the once-a-day digest re-surface for a persisting acknowledged warning
  (`lastDigestAt`, FR-026) inside `watcher.ts`'s own tick — depends on T011
- [ ] T038 [US3] Implement pause-only rule parsing (T003's `health.yaml` `rules:` list) and its enforcement path
  through T028's `shouldHold` (FR-027, data-model.md §6) — depends on T003/T028/T033
- [ ] T039 [US3] Confirm spec.md's User Story 3 acceptance scenarios 1-8 pass end to end (quickstart.md §3-5) —
  depends on T034-T038

**Checkpoint**: `kiln health` never shows a false healthy reading, reports crash recovery, exports a safe local
bundle, and a pause-only rule enforces exactly its own narrow action.

---

## Phase 6: User Story 4 - The numbers behind every signal come from the record itself (Priority: P3)

**Goal**: every baseline is provably derived purely and reproducibly from the committed event stream, per host.

**Independent Test**: generate a known sequence of events for one measured condition, confirm the derived metric
matches, confirm two hosts' baselines never cross (quickstart.md; data-model.md §2).

- [ ] T040 [P] [US4] Write `kiln/packages/server/tests/health/baseline-reproducibility.test.ts`: a baseline
  recomputed from a known, fixed sequence of events matches T009's own stored `mean`/`lastValue` exactly
  (FR-030/FR-032); two separate `WorkshopStore` instances (two hosts) produce independent baselines for the SAME
  `conditionKey` fed different histories (FR-031)
- [ ] T041 [US4] Close any gap T040 finds in `baseline.ts`/`store.ts` — depends on T009/T040 (expected to be a
  confirmation pass, not new design: T009's Welford implementation and T005/T007's per-host table scoping already
  establish both properties by construction)
- [ ] T042 [US4] Confirm spec.md's User Story 4 acceptance scenarios 1-3 pass end to end — depends on T040/T041

**Checkpoint**: a signal's cited baseline evidence is, provably, never a separately-maintained number that could
drift from the record.

---

## Phase 7: Polish & Cross-Cutting Concerns

**Purpose**: whole-row validation once every user story phase above is complete.

- [ ] T043 [P] Implement research.md R9's retention: a `pruneOlderThan(90 days)` query against `health_signal`
  and `health_heartbeat` (never `health_baseline`, never the permanent `health.broken_guarantee` event log), run
  once per watcher tick, the same "best-effort, never blocks" discipline as `detectOverlaps`
- [ ] T044 [P] Confirm `kiln check boundaries` still passes unchanged (no new cross-layer import this row's own
  Project Structure did not already name) and `kiln check network` passes with any new allowlist entry this row's
  file-reading code needs
- [ ] T045 Run `quickstart.md`'s six scenarios by hand against a real workshop end to end
- [ ] T046 Run the full `kiln` test suite; confirm no new failures beyond this branch's own established
  pre-existing baseline

---

## Dependencies & Execution Order

### Phase Dependencies

- **Setup (Phase 1)**: no dependencies.
- **Foundational (Phase 2)**: depends on Setup — BLOCKS every user-story phase.
- **US1 (Phase 3)**: depends on Foundational.
- **US2 (Phase 4)**: depends on Foundational. Independent of US1 in its own tests, but T017 (US1) and T029 (US2)
  both touch `health-commands.ts`'s snooze path — land T017 first.
- **US3 (Phase 5)**: depends on Foundational, and on T028 (US2) for the pause-only rule's own enforcement path
  (T038) — its other tasks (bundle, unknown-since, recovery, digest) are independent of US2 and may proceed in
  parallel with it.
- **US4 (Phase 6)**: depends only on Foundational's T009 — independent of US1/US2/US3, may proceed in parallel
  with any of them.
- **Polish (Phase 7)**: depends on every phase above being complete.

### Parallel Opportunities

- T001/T003/T004/T005 (Setup) can all run in parallel.
- T006/T008/T010 (Foundational tests) can run in parallel with each other once their own implementation task is
  scheduled.
- Once Foundational is done, US1, US2, US4 can be staffed and built in parallel; US3's pause-rule task (T038)
  alone waits on US2's T028.
- Within US2, T023-T027 (the five conditions) can all run in parallel — each touches a different existing file.

## Implementation Strategy

### MVP First (US1 + US2 only)

Complete Setup → Foundational → US1 and US2 in parallel → **STOP and VALIDATE**: a self-explaining signal and a
never-quiet broken guarantee are this row's own two P1 stories (both marked 🎯 MVP above) — US3/US4 are each
independently valuable additions on top.

### Incremental Delivery

1. Setup + Foundational → the watcher tick exists, writing heartbeats and raising/resolving generic signals.
2. + US1 → `kiln health` shows a real, self-explaining, baseline-relative signal.
3. + US2 → every broken guarantee is permanent, critical, and holds the affected factory (MVP complete).
4. + US3 → unknown-since, crash recovery, the diagnostic bundle, and pause-only rules.
5. + US4 → baseline reproducibility is independently proven, on top of US1's own baseline work.
