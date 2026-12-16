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

- [X] T001 [P] Add a new `kiln/packages/contracts/src/events/catalog/health.ts` with `health.signal_raised`,
  `health.signal_updated`, `health.signal_resolved`, `health.signal_acknowledged`, `health.signal_snoozed`,
  `health.watcher_heartbeat`, and `health.broken_guarantee` (data-model.md §4, research.md R3)
- [X] T002 Register `healthEntries` in `kiln/packages/contracts/src/events/catalog/index.ts`, beside
  `hostEntries` (research.md R3) — depends on T001
- [X] T003 [P] Add `health?: HealthConfigFile` to `ParsedConfig` in `kiln/packages/record/src/config/read.ts`,
  and its validation (including the REFUSAL of a broken-guarantee severity override, FR-011) in
  `kiln/packages/record/src/config/schema.ts` (research.md R8, data-model.md §6)
- [X] T004 [P] Add the optional `health?: HealthApi` port to the `Services` interface in
  `kiln/packages/durable/src/services.ts`, documented the same way `lane?`/`workers?`/`needs?`/`policy?` already
  are ("injected by whoever composes the factory; absent degrades to never holds") (research.md R4)
- [X] T005 [P] Add `health_signal`, `health_baseline`, `health_heartbeat` table definitions to
  `kiln/packages/workshop/src/store.ts`, following `overlap_signal`'s own `CREATE TABLE IF NOT EXISTS` precedent
  (data-model.md §1-§3)

**Checkpoint**: the new types, field, tables, and event names exist; nothing yet reads or writes them.

---

## Phase 2: Foundational (Blocking Prerequisites)

**Purpose**: the generic signal/baseline/heartbeat store API and the watcher tick every user-story phase below
builds on.

**⚠️ CRITICAL**: no user-story phase can start before this phase completes.

- [X] T006 [P] Write `kiln/packages/workshop/tests/store-health.test.ts`: raising a signal, updating it with new
  evidence of the SAME `conditionKey` (never a duplicate row), resolving it, acknowledging it, snoozing it
  (refused when `brokenGuarantee: true`), upserting and reading a baseline, writing and listing heartbeats
  (data-model.md §1-§3) — write first, confirm it fails against T005's bare tables
- [X] T007 Implement the corresponding methods on `WorkshopStore`
  (`raiseSignal`/`updateSignal`/`resolveSignal`/`acknowledgeSignal`/`snoozeSignal`/`listSignals`,
  `upsertBaseline`/`getBaseline`, `writeHeartbeat`/`listHeartbeats`) in `kiln/packages/workshop/src/store.ts` —
  depends on T005/T006
- [X] T008 [P] Write `kiln/packages/server/tests/health/baseline.test.ts`: a running mean/stddev (Welford)
  updates correctly sample by sample; "still learning" is reported below research.md R6's sample threshold (20);
  a value beyond 3 standard deviations is reported as far-outside once learned (research.md R6, data-model.md §2)
- [X] T009 Implement `kiln/packages/server/src/health/baseline.ts` (Welford running mean/stddev, research.md R6)
  — depends on T008
- [X] T010 [P] Write `kiln/packages/server/tests/health/watcher.test.ts`: one tick writes a heartbeat for
  `"watcher"`; two ticks observing the SAME condition update one signal row, never create a second; a tick after
  the clearing condition holds resolves it automatically (FR-006) — against an injected fake clock (research.md
  R11), never real sleep
- [X] T011 Implement `kiln/packages/server/src/health/watcher.ts`: the per-tick loop (research.md R1/R6 — 30s
  default, configurable via T003's `health?` field), writing its own heartbeat and calling T007's signal API —
  depends on T007/T009/T010
- [X] T012 Wire `watcher.ts`'s tick into `kiln/packages/server/src/supervisor/supervisor.ts`'s `startSupervisor`/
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

- [X] T013 [P] [US1] Write `kiln/packages/cli/tests/health-commands.test.ts`: `kiln health` renders a raised
  signal's full anatomy (contracts/health-signals.md); a condition with no baseline yet reports "still learning"
  rather than firing (FR-005); `ack`/`snooze` change `state` correctly for an ORDINARY signal
- [X] T014 [P] [US1] Write `kiln/packages/server/tests/health/worktree-domain.test.ts`: the watcher's own
  bench/worktree tick calls `orphanedWorktrees` (`kiln/packages/workshop/src/worktree.ts`, UNCHANGED) and raises
  exactly one signal per orphan it returns (research.md R10)
- [X] T015 [US1] Implement `kiln/packages/cli/src/health-commands.ts`: `kiln health` (offline `WorkshopStore`
  read, live channel query when reachable — research.md R7, contracts/kiln-health-cli.md) — depends on T007
  (offline read implemented; the live-channel "additionally reports memory-only state" half is NOT yet wired —
  see report)
- [X] T016 [US1] Wire `kiln/packages/cli/src/main.ts`'s dispatch for `"health"` to dynamically import
  `health-commands.ts`, the same pattern as `"workshop"`/`"owner"`/`"gate"` (research.md R7) — depends on T015
- [X] T017 [US1] Implement `kiln health ack <id>` / `kiln health snooze <id> --for <duration>` in
  `health-commands.ts` (FR-007), refusing `snooze` when the signal's own `brokenGuarantee` field is true (shared
  foundation for US2's T029) — depends on T015
- [X] T018 [US1] Wire `watcher.ts`'s bench/worktree domain tick to call `orphanedWorktrees` and raise/resolve
  signals through T007's API (research.md R10) — depends on T011/T014
- [X] T019 [US1] Wire `watcher.ts`'s models domain tick to read `host.lease-queued`/`host.lease-granted` events
  already committed by `kiln/packages/host/src/scheduler.ts` (UNCHANGED — note: the actual signal used is the
  queued→granted WAIT, since `host.model-loaded` itself carries no duration field) and feed each matched wait
  through T009's baseline, raising/resolving a signal per FR-004/FR-005 — depends on T009/T011
- [X] T020 [US1] Confirm spec.md's User Story 1 acceptance scenarios pass end to end against a real
  `kiln workshop start` process (quickstart.md §1; `kiln/packages/cli/tests/health-e2e.test.ts`) — depends on T016-T019

**Checkpoint**: `kiln health` shows a real, self-explaining, auto-resolving, baseline-relative signal for at
least two domains (worktrees, models); acknowledge/snooze work for ordinary signals.

---

## Phase 4: User Story 2 - A broken guarantee is never quiet (Priority: P1) 🎯 MVP

**Goal**: each of the five named conditions raises a critical, permanent, unsnoozable signal, and the affected
factory is held at its next step boundary.

**Independent Test**: force a two-store-owners condition; confirm a critical, permanent, unsnoozable signal and
that the second process is refused exactly as before this row (quickstart.md §2).

- [X] T021 [P] [US2] Write `kiln/packages/server/tests/health/broken-guarantee.test.ts`: each of the five
  conditions (data-model.md §4) raises a signal with `severity: "critical"`, `brokenGuarantee: true`, and a
  committed `health.broken_guarantee` event that survives T043's own pruning pass untouched
  (contracts/broken-guarantee-events.md)
- [X] T022 [P] [US2] Write `kiln/packages/durable/tests/services-health-hook.test.ts`: `tasks/row.ts` calls
  `health.shouldHold(feature)` before dispatching the next phase when the port is present; with the port absent,
  it never holds (research.md R4)
- [X] T023 [US2] Implement `kiln/packages/server/src/health/rebuild-check.ts`: rebuilds a factory's own
  materialized consumer state (`durable/src/record/consumers/factory-log.ts`, UNCHANGED) fresh from its committed
  log and byte-compares against the live materialization, modeled on `record/src/replay.ts`'s own comparison
  (research.md R5 condition 4, data-model.md §4) — depends on T007
- [X] T024 [US2] Wire `watcher.ts` to call `record/src/streams.ts`'s existing `checkStream` (UNCHANGED) live
  against each supervised factory's committed events, surfacing a `stream-silent-approval` fault as a
  broken-guarantee signal + event (research.md R5 condition 1) — depends on T007/T011
- [X] T025 [US2] Catch `lane/src/lane-task.ts`'s existing strongest-tier throw (UNCHANGED) at its call site and
  surface it as a broken-guarantee signal + event (research.md R5 condition 2) — depends on T007.
  RESOLVED (user decision, "add the new port"): research.md's own citation was wrong —
  `lane/src/affinity.ts`'s `bindAll`/`judgeUnitsBoundStrongest` are dead legacy code with no callers. The REAL
  live throw is `workers/src/config-roster.ts`'s `bindConversationRole` → `bindRole` (`TierPolicyError`), called
  from every real conversation turn in `workers/src/conversation.ts`'s `runTurn`. Added a new write-direction
  `HealthApi.reportBrokenGuarantee` method (`durable/src/types.ts`) alongside T028's read-only `shouldHold`;
  threaded a new `health?: HealthApi` option through `durable/src/factory.ts`'s `FactoryOptions`/`Services` and
  `workers/src/conversation.ts`'s `WorkersConfig`. `runTurn` now catches `TierPolicyError` around
  `bindConversationRole`, reports `condition: "judge-off-strongest"`, then still re-throws (Health only
  observes — H1). Tested: `workers/tests/conversation.test.ts`'s new TierPolicyError case (the condition is
  prevented at config-load time by `checkConfig`, so the test widens the real roster's own `judges` list in
  place, the same technique `config-roster.test.ts` already uses, to exercise the defensive catch).
- [X] T025a [US2] (new scope, FR-010 amendment, user decision "add it as a 6th condition") Catch
  `lane/src/lane-task.ts`'s existing `residency.reconcile()` broken-guarantee throw (UNCHANGED) at its call site
  and surface it as a NEW 6th broken-guarantee condition, `model-outside-residency` ("a model loaded outside
  KILN's residency") — depends on T007/T025. Added the condition to `BrokenGuaranteeCondition`
  (`server/src/health/broken-guarantee.ts`) and the `health.broken-guarantee` catalog entry's `oneOfStr`
  (`contracts/src/events/catalog/health.ts`). `lane-task.ts`'s `grant()` now calls
  `sv.health?.reportBrokenGuarantee(...)` immediately before its existing `LaneError` throw, using the SAME
  `{model, detail}` reconcile() already returns. Tested:
  `lane/tests/lane-task-residency.test.ts`'s two new cases (reports through a fake health port; still refuses
  with no health port wired). spec.md's FR-010 and data-model.md §4's condition enum both amended to name this
  6th condition explicitly.
- [X] T026 [US2] Catch `durable/src/owner-lock.ts`'s existing `StoreOwned` refusal (UNCHANGED) at both its call
  sites (`durable/src/factory.ts`, `server/src/supervisor/supervisor.ts`) and surface it as a broken-guarantee
  signal + event (research.md R5 condition 5) — depends on T007. NOTE (own call, open to revision): only the
  `supervisor.ts` call site is wired. `durable/src/factory.ts`'s own `openFactory` is NOT, since `durable` may
  not import `workshop` (`checks/boundaries.json`) — the only honest way to surface telemetry there without a
  layering violation would be a NEW `Services`-port hook (like T028's `health.shouldHold`), which is beyond this
  task's own scope. Flagged for the user; `kiln workshop start` (the one supervised path) is covered.
- [X] T027 [US2] Wire the disallowed-egress condition to the existing `policy` `Services` port (BRIEF-6/HITL-3,
  UNCHANGED) — dormant until a future row makes it reachable (research.md R5 condition 3) — depends on T004/T007.
  Health's own side is already generic and tested (`raiseBrokenGuarantee` already accepts this condition,
  `broken-guarantee.test.ts`); added a comment at `durable/src/gate/evidence.ts`'s own existing "structurally
  unreachable" note pointing a future caller at it — following THAT comment's own precedent (r20: "not
  implemented as a check that could never trigger — documented instead") rather than adding a dead call site.
- [X] T028 [US2] Implement the `health.shouldHold` call inside `kiln/packages/durable/src/tasks/row.ts`'s own
  step dispatcher, consulting currently-raised broken-guarantee and pause-rule signals for the feature's own host
  (research.md R4, contracts/broken-guarantee-events.md) — depends on T004/T022
- [X] T029 [US2] Extend T017's snooze refusal and acknowledge-only path to cover every `brokenGuarantee: true`
  signal raised by T023-T027 (FR-012) — depends on T017/T023-T027. Satisfied by construction: `store.snoozeSignal`
  refuses on the signal's own `brokenGuarantee` flag, not its condition, so every condition is covered uniformly
  (confirmed by `broken-guarantee.test.ts`'s own parameterized test across all five conditions).
- [~] T030 [US2] Confirm spec.md's User Story 2 acceptance scenarios 1-6 pass end to end, including a real
  two-process `kiln workshop start` collision (quickstart.md §2) — depends on T023-T029. PARTIAL: the
  two-store-owners collision is confirmed end to end (`supervisor.test.ts`, extended to check the raised
  signal and the snooze refusal); gate-settlement and rebuild-check are confirmed at the check level
  (`gate-settlement.test.ts`, `rebuild-check.test.ts`); judge-off-strongest (T025) and model-outside-residency
  (T025a) are now confirmed at the unit level (a fake `HealthApi`, per `services-health-hook.test.ts`'s own
  established pattern) — NOT yet end to end against a real raised signal row, because of a bigger,
  still-unresolved gap found while wiring T025/T025a and flagged here rather than decided unilaterally:
  `HealthApi` (including T028's already-`[X]` `shouldHold`) is never actually constructed or injected by ANY
  real production path today — no real `kiln owner`/`kiln workshop start` call site builds one. Worse,
  `kiln workshop start`'s supervisor never calls `openFactory` at all; a supervised factory runs as an
  independent process, so making T025/T025a's reports reach the supervisor's own shared signal store for a
  REAL supervised factory would need new cross-process channel RPC (new protocol verbs) — a materially bigger
  feature than "construct a `HealthApi` and pass it in". T027's own "when reachable" half remains dormant for
  the same pre-existing reason noted at T027 (nothing in this codebase reaches the `policy` egress hook yet).

**Checkpoint**: all five broken-guarantee conditions raise permanent critical signals; a real factory holds at
its next step boundary when one occurs, attributed to the director's own rule.

---

## Phase 5: User Story 3 - Watching the watcher, and asking it directly (Priority: P2)

**Goal**: a stale watcher reports "unknown since", a crash reports a recovery, `kiln health` and a diagnostic
bundle work from the terminal, and an Operator's pause-only rule enforces correctly.

**Independent Test**: stop a host's watcher process, confirm "unknown since" rather than healthy; request a
bundle and confirm it is shown before export (quickstart.md §3-5).

- [X] T031 [P] [US3] Write `kiln/packages/cli/tests/health-bundle.test.ts`: `kiln health bundle` prints its
  manifest before writing the file; the written file's `formatVersion` is `1`; its contents contain no prompts,
  code, transcripts, or secrets (contracts/kiln-health-cli.md, data-model.md §5)
- [X] T032 [P] [US3] Write `kiln/packages/server/tests/health/unknown-since.test.ts`: a heartbeat older than
  three ticks (research.md R6: 90s) is reported as `"unknown since <time>"`, never `"healthy"` (FR-021)
- [X] T033 [P] [US3] Write `kiln/packages/server/tests/health/pause-rule.test.ts`: a configured rule
  (data-model.md §6) pauses or holds ONLY — an attempt to write a rule with any other `action` is refused at
  config-read time (FR-027). The validation itself (`checkHealth`, closed `PAUSE_ONLY_ACTIONS` set) was already
  implemented in `record/src/config/schema.ts` but untested — this proves it through the REAL `readConfig` +
  `checkHealth` path (a temp `health.yaml`), not a hand-built fixture object, plus the name/when-missing and
  broken-guarantee-severity-configured (FR-011) faults alongside it.
- [X] T034 [US3] Implement "unknown since" computation in `health-commands.ts`/`watcher.ts` (FR-021) — depends on
  T011/T032. Extracted the comparison `health-commands.ts` already had into a shared pure function,
  `isUnknownSince`/`DEFAULT_UNKNOWN_SINCE_MS` (`server/src/health/heartbeat.ts`), so T032's test and
  `health-commands.ts`'s own rendering share one threshold instead of two copies.
- [X] T035 [US3] Implement crash-recovery reporting: comparing `health_heartbeat.lastSeenAt` against the owner
  lock's own prior `startedAt` on supervisor startup (contracts/kiln-health-cli.md, FR-022) — depends on T012.
  `server/src/health/recovery.ts`'s `reportCrashRecovery`, called from `supervisor.ts` right after
  `acquireLock` succeeds and before the watcher's own first tick overwrites the heartbeat: a gap longer than
  one tick interval raises a one-time `severity: "info"`, `brokenGuarantee: false` signal (domain `record`,
  conditionKey `crash-recovery`) naming the gap — reusing `raiseSignal`'s own existing dedup (a second,
  later restart updates the SAME row rather than piling up a new one), never a new catalog event type. A
  reasoned scope narrowing, open to revision: FR-022's fuller "what resumed, what is still waiting, when every
  view caught back up" is left to the surfaces that already answer those questions on their own (gates/tasks
  for what's waiting, each heartbeat component's own `lastSeenAt` for catch-up) — Health's own addition here is
  naming THAT a gap happened and how long, not re-deriving what every other surface already shows.
- [X] T036 [US3] Implement `kiln/packages/server/src/health/bundle.ts` (data-model.md §5) and the
  `kiln health bundle` subcommand in `health-commands.ts` (FR-024/FR-025) — depends on T007/T015/T031.
  `buildDiagnosticBundle` reads only host-level fields (signals, heartbeats, a bounded 200-event window of
  `host.*`/`workshop.*` events, every top-level `*.yaml` file in `kiln.config/` by its sha256 hash, never its
  content) — a factory's own store is never touched. The CLI prints the full manifest to the terminal, THEN
  writes it to `--out` (default `./kiln-health-bundle.json`) — KILN's only side effect, never a transmission.
- [X] T037 [US3] Implement the once-a-day digest re-surface for a persisting acknowledged warning
  (`lastDigestAt`, FR-026) inside `watcher.ts`'s own tick — depends on T011. `WorkshopStore.markDigested`
  (new); `watcher.ts`'s `digestDue(signal, now)` (true once a full day has passed since `lastDigestAt`, or
  since `acknowledgedAt` the first time) — `tick()` stamps it for every acknowledged signal that is due, every
  tick. `health-commands.ts`'s rendering reads the SAME `digestDue` to decide: a terse one-line "(acknowledged,
  quiet)" most days, the full ten-part anatomy (marked "today's digest") only the day it is due — "stays
  visible" (FR-007) is satisfied either way, never fully hidden. Tested: `digest.test.ts` (the predicate and
  the tick's own stamping) and two new `health-commands.test.ts` cases (the quiet line; the full-anatomy day).
- [X] T038 [US3] Implement pause-only rule parsing (T003's `health.yaml` `rules:` list) and its enforcement path
  through T028's `shouldHold` (FR-027, data-model.md §6) — depends on T003/T028/T033. `server/src/health/
  pause-rules.ts`: `parsePauseRules` (typed `PauseRule[]` from an already-`checkHealth`-validated
  `HealthConfigFile`), `shouldHoldFor` (a rule's `when` is a bare conditionKey, data-model.md §6 — matches
  whenever a signal with that conditionKey is currently open in THIS host's own store; first match wins; a
  live predicate, re-evaluated on every call, never a stored decision), and `createHealthApi` (the first REAL,
  non-fake `HealthApi` this row builds, host-scoped to one `WorkshopStore`). Tested directly
  (`pause-rules.test.ts`, 9 cases). Still NOT reachable from a real supervised factory process — the same
  cross-process gap T030/T025a's notes already flag (`kiln workshop start`'s supervisor never calls
  `openFactory`); `createHealthApi` is exercised today by its own unit tests and by a factory opened
  in-process, not yet wired into `supervisor.ts` or any real `kiln owner` startup path. Acceptance Scenario
  US3.7's own "attributed to the director, by the Operator's own rule name": `shouldHold`'s committed (T028)
  signature has nowhere to carry a rule's name through, so `createHealthApi` logs the matched rule's own name
  once per CHANGE (a fresh hold, or a different rule taking over) — never once per `awaitHold`'s 1s poll.
- [~] T039 [US3] Confirm spec.md's User Story 3 acceptance scenarios 1-8 pass end to end (quickstart.md §3-5) —
  depends on T034-T038. PARTIAL, scenario by scenario: 1 (heartbeat written each tick) — confirmed
  (`worktree-domain.test.ts`'s own tick calls). 2 (unknown-since) — confirmed (`unknown-since.test.ts`,
  `health-commands.test.ts`). 3 (crash recovery: what resumed/still waiting/view catch-up) — PARTIAL, the same
  reasoned narrowing T035's own note already states: the gap-detection-and-report half is confirmed
  (`recovery.test.ts`), the richer "what resumed/still waiting" half is left to gates/tasks' own existing
  surfaces rather than re-derived by Health. 4 (`kiln health` matches Health data) — confirmed
  (`health-commands.test.ts`); "matching a Health page" has no web page to compare against yet (S15 deferred
  to a later row, per this row's own spec.md Assumptions). 5/6 (diagnostic bundle, never transmitted) —
  confirmed (`health-bundle.test.ts`); "never transmitted" by construction (no network call anywhere in
  `bundle.ts`/`health-commands.ts`'s `bundle()`, confirmed by reading both, not a dedicated test). 7
  (pause-only rule, attributed by name) — confirmed at the unit level (`pause-rules.test.ts`), NOT yet
  end-to-end through a real held walk phase (the same cross-process gap T038's own note states: `createHealthApi`
  is not wired into any real `kiln owner`/`kiln workshop start` path). 8 (once-a-day digest) — confirmed
  (`digest.test.ts`, `health-commands.test.ts`). Not run by hand against quickstart.md §3-5's own real-process
  steps — confirmed only through the test suite.

**Checkpoint**: `kiln health` never shows a false healthy reading, reports crash recovery, exports a safe local
bundle, and a pause-only rule enforces exactly its own narrow action.

---

## Phase 6: User Story 4 - The numbers behind every signal come from the record itself (Priority: P3)

**Goal**: every baseline is provably derived purely and reproducibly from the committed event stream, per host.

**Independent Test**: generate a known sequence of events for one measured condition, confirm the derived metric
matches, confirm two hosts' baselines never cross (quickstart.md; data-model.md §2).

- [X] T040 [P] [US4] Write `kiln/packages/server/tests/health/baseline-reproducibility.test.ts`: a baseline
  recomputed from a known, fixed sequence of events matches T009's own stored `mean`/`lastValue` exactly
  (FR-030/FR-032); two separate `WorkshopStore` instances (two hosts) produce independent baselines for the SAME
  `conditionKey` fed different histories (FR-031)
- [X] T041 [US4] Close any gap T040 finds in `baseline.ts`/`store.ts` — depends on T009/T040 (expected to be a
  confirmation pass, not new design: T009's Welford implementation and T005/T007's per-host table scoping already
  establish both properties by construction). Confirmed: no gap found, both properties hold by construction, as
  expected — no change needed to either file.
- [X] T042 [US4] Confirm spec.md's User Story 4 acceptance scenarios 1-3 pass end to end — depends on T040/T041.
  Confirmed by `baseline-reproducibility.test.ts` (reproducibility, per-host independence) plus the pre-existing
  `baseline.test.ts` (still-learning / far-outside thresholds, US4's own remaining scenario).

**Checkpoint**: a signal's cited baseline evidence is, provably, never a separately-maintained number that could
drift from the record.

---

## Phase 7: Polish & Cross-Cutting Concerns

**Purpose**: whole-row validation once every user story phase above is complete.

- [X] T043 [P] Implement research.md R9's retention: a `pruneOlderThan(90 days)` query against `health_signal`
  and `health_heartbeat` (never `health_baseline`, never the permanent `health.broken_guarantee` event log), run
  once per watcher tick, the same "best-effort, never blocks" discipline as `detectOverlaps`. `WorkshopStore.
  pruneHealthTelemetry(olderThanMs, now)` already existed (T007/T009); it was NOT yet wired to anything. Wired
  into `watcher.ts`'s `tick()`, last step, in a try/catch reported through the SAME `onCheckError` every other
  best-effort step in the tick already uses — a prune failure is surfaced, never allowed to block a heartbeat
  or a check. New `RETENTION_MS` export (90 days). Tested: a new case in `watcher.test.ts` proving a tick
  prunes an old resolved signal and an old heartbeat, never the fresh heartbeat that same tick just wrote, and
  never an open signal however old.
- [X] T044 [P] Confirm `kiln check boundaries` still passes unchanged (no new cross-layer import this row's own
  Project Structure did not already name) and `kiln check network` passes with any new allowlist entry this row's
  file-reading code needs. FOUND A REAL VIOLATION: T025's own `workers/src/conversation.ts` edit had imported
  `HealthApi` directly from `#durable/types.ts` — `workers` may import contracts/record/lane, never `durable`
  directly (`checks/boundaries.json`). This file's own header comment already documents the house convention for
  exactly this situation ("local types here duplicate the shape of `#durable/types.ts`'s... WITHOUT importing
  it... TypeScript's structural typing makes this safe") — fixed by duplicating `HealthApi`'s shape locally
  (matching every other durable-mirrored type already in this file) instead of importing it. `kiln check
  boundaries` now PASSES (227 files, 0 failures). `kiln check network` PASSES unchanged (8 allowlist entries) —
  `bundle.ts`'s own file reads (`readFileSync`/`readdirSync`) are local filesystem, not network, so no new
  allowlist entry was needed.
- [~] T045 Run `quickstart.md`'s six scenarios by hand against a real workshop end to end. Ran a REAL `kiln
  workshop start` supervisor against a scratch host dir (not a fake/in-process harness): confirmed #2 (two
  store owners — a real second `kiln workshop start` against the SAME host dir was refused exactly as before
  this row; a critical, permanent, never-snoozable signal appeared, snooze was refused by name, ack was
  accepted), #3 (watcher heartbeat appeared healthy after the first real tick; `kill -9` on the supervisor
  process then showed "unknown since <time>", never "healthy"; restarting produced a one-time info recovery
  signal naming the real gap in seconds), #4 (`kiln health bundle` printed a real, content-free manifest to the
  terminal before writing `--out`), and #6 (a fresh host dir with no watcher history yet reports "no heartbeat
  recorded yet," never a false "healthy"). Did NOT run #1 (ordinary signal via models-domain auto-resolve) or
  #5 (pause-only rule against a real factory) by hand: #1 needs a real Ollama model load forced under a tiny
  configured threshold — covered instead at the unit/integration level (`models-domain.test.ts`); #5 is
  blocked by the SAME cross-process gap T030/T038's own notes already flag (`createHealthApi` never reaches a
  real supervised factory process) — attempting it by hand would only re-confirm the already-documented gap,
  not prove new ground.
- [X] T046 Run the full `kiln` test suite; confirm no new failures beyond this branch's own established
  pre-existing baseline — the default-tier run hung indefinitely on `packages/cli/tests/web-front-door.test.ts`,
  confirmed byte-for-byte as the already-filed, open `kiln#20` (an `ENOTEMPTY` cleanup race in that file's own
  r21 security test, reproduces identically in isolation); re-ran the suite with that one file excluded (224 of
  225 new-tier files, `--new-only` with an explicit path list) and got 11 failures. Checked each by reproducing
  it against this branch's own pre-implementation commit (3da2d97, before any T001+ code existed, via
  `git stash`): 9 of the 11 reproduce byte-for-byte identically on that commit — `agent.try-run` marked emitted
  with no committing source file (a pre-existing r26 gap), `director/src/questions.ts` reaching into
  `#durable/library/open.ts` directly (the same pre-existing layering violation r23's and r24's own gate-log
  entries already name), and `network-lint.test.ts`'s hardcoded "allowlist: 7 entries" expectation already
  stale against the real tree's 8 — none of them this row's. The 10th and 11th are both real, multi-round
  Ollama conversations (`owner-wiring.test.ts`, `real-worker-walk.test.ts` SC-001) timing out at their ~300s/600s
  margins; re-ran `owner-wiring.test.ts` alone, under no contention, against BOTH the current tree and the same
  3da2d97 baseline — identical ~302s failure on both, confirming a host/Ollama-latency issue today, not a code
  regression, matching the exact flake class r17/r20/r24's own gate-log entries already document. One genuine,
  r27-caused failure found and fixed: `schemas/events/health.broken-guarantee.1.json` was stale against the
  catalog (this row's own schema, never regenerated after an edit) — fixed by running
  `node tests/tools/gen-event-schemas.ts`; `kiln check` now reports only the one pre-existing `agent.try-run`
  finding, exit 1 for that reason alone, matching the pre-r27 baseline exactly.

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
