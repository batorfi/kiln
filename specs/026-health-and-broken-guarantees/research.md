# Research: Health and broken guarantees

Each item resolves one unknown left open by `spec.md`'s own level of abstraction (which, following
`docs/concepts/health.md`, deliberately never names an algorithm, a package, or a file). Every decision below is
grounded in a concrete, already-existing seam this codebase provides — none invents a mechanism this row could
instead reuse.

## R1 — Where the watcher's own logic lives

**Decision**: a new `packages/server/src/health/` directory, composed from `startSupervisor`
(`server/src/supervisor/supervisor.ts`) exactly the way `detectOverlaps` already is ("a best-effort first pass;
never blocks startup"). The watcher becomes a periodic tick started alongside the channel, stopped in `close()`.

**Rationale**: `health.md` §4's domain table spans steps/lane, models, hosts, the record and its views, gates,
policy/security, knowledge, configuration, teams, and the bench — i.e. `lane`, `workers`, `director`, `workshop`,
`host`, and `knowledge`. Per `checks/boundaries.json`, no package below `server` may import more than one of
these siblings (`workshop` and `host` each import `director`/`lane`/`workers` but not each other; neither may
import `knowledge` or `bench`). `server` is already the ONE layer allowed to import all of them, and is already
where r25 put the supervisor for the identical reason ("dispatching needs BOTH `workshop` and `host`, and
neither may import the other"). The watcher is a second composition-root concern of the same shape, not a new
package layer.

**Alternatives considered**: a standalone `health` package mirroring `server`'s own import list — rejected, since
it would duplicate `server`'s role for no added isolation (nothing outside `server` needs to import health logic
without also reaching the supervisor it runs inside).

## R2 — Where signals, baselines, and heartbeats are stored

**Decision**: new SQLite tables inside `WorkshopStore` (`packages/workshop/src/store.ts`) — `health_signal`,
`health_baseline`, `health_heartbeat` — using the SAME `node:sqlite` primitive and per-host-directory scoping
every existing table there already uses (`factory_registry`, `worktree`, `overlap_signal`). Broken-guarantee
events are NOT stored here: they are committed through the existing `appendEvent`/`readEvents` log
(`durable/src/record/simple-log.ts`) the supervisor and scheduler already write `host.*`/`workshop.*` events
through.

**Rationale**: `overlap_signal` is the exact precedent for "a signal-shaped row scoped to this host's own
store" — no new persistence technology. `appendEvent`'s own log format has NO deletion API at all (append-only,
`appendFileSync`, no `DELETE`/truncate path anywhere in the file) — it is permanent **by construction**, which is
exactly FR-013's requirement, satisfied with zero new code rather than a new "never expire" flag to maintain.

**Alternatives considered**: putting ordinary signals in the same append-only log — rejected, because FR-003/
`health.md` §7's 90-day telemetry retention needs a prunable store, and the append-only log has no way to prune.

## R3 — The events catalog

**Decision**: a new `packages/contracts/src/events/catalog/health.ts`, registered in `index.ts` exactly like
`host.ts`/`workshop.ts` — `health.signal_raised`, `health.signal_updated`, `health.signal_resolved`,
`health.signal_acknowledged`, `health.signal_snoozed`, `health.watcher_heartbeat` (ordinary, 90-day), and
`health.broken_guarantee` (the one permanent type, committed through R2's `appendEvent` path, never pruned).

**Rationale**: `simple-log.ts`'s own header states every event appended through it must be registered in the
catalog "for `kiln check record`'s own catalog-dead-type scanner to recognize as committed" — the same rule
`host.*`/`workshop.*` already follow.

## R4 — The fail-closed stop and the pause-only rule's own hook point

**Decision**: a new, OPTIONAL port on `durable`'s own `Services` interface (`durable/src/services.ts`):
`health?: HealthApi`, with one method the walk's own step driver (`durable/src/tasks/row.ts`, the only caller of
`walk.ts`'s phase functions) calls before dispatching the next phase: `shouldHold(feature): "pause" | "hold" |
null`. Composed by `server` (the same layer that will already construct `lane`/`workers`/`needs`/`policy`),
backed by R2's own signal table and R9's own rule configuration.

**Rationale**: this is the SAME seam every cross-layer capability `durable` already needs has used since r20/r21/
r22 — `lane?`, `workers?`, `needs?`, `policy?` are each documented, in `services.ts`, as "injected by whoever
composes the factory (durable cannot import X)". `health` is one more capability `durable` cannot reach
directly (it cannot import `workshop`, where the signal state actually lives), so it gets the identical
treatment: absent degrades to "never holds," never a throw — the same "worth knowing degrades to empty" discipline
`needs` already documents for itself.

**Alternatives considered**: checking health state directly inside `walk.ts` via a new import — rejected outright;
`boundaries.json` forbids `durable` from importing `workshop`, and the `Services`-port pattern exists precisely to
avoid ever needing to.

## R5 — Reusing existing detection for the five broken-guarantee conditions, not inventing new detectors

Three of the five conditions already have a live, existing check whose finding this row surfaces as a signal and
a permanent event — it does not re-implement detection:

- **A gate settled without a committed move.** `record/src/streams.ts`'s `checkStream` already has a
  `stream-silent-approval` fault for exactly this ("decided by `no one`: not a human@… and no delegation names the
  gate"), already reused by both `replay.ts` and `durable/src/record/tools.ts`. The watcher calls the SAME pure
  function against a live factory's own committed events.
- **A judge step off the strongest model.** `lane/src/lane-task.ts`'s `bindAll`/`judgeUnitsBoundStrongest`
  already throws synchronously the moment a judge unit is bound below `strongest` (P-II/G2/L1) — the watcher's
  signal is raised from that existing throw, not a second, independent tier check.
- **Two owners of one durable store.** `durable/src/owner-lock.ts`'s `acquireLock` already refuses a second live
  owner outright (`StoreOwned`), thrown at both existing call sites (`factory.ts`, `server/supervisor.ts`). The
  signal surfaces the refusal itself.

Two need new, narrowly-scoped work:

- **A non-identical projection rebuild.** No live equivalent exists yet — `record/src/replay.ts`'s own
  byte-identical comparison (`JSON.stringify(fresh) !== JSON.stringify(events)`) is today only run offline,
  against legacy fixtures. This row adds the SAME comparison, live, against a running factory's own materialized
  consumer state (`durable/src/record/consumers/factory-log.ts`) versus a fresh rebuild from its own committed
  log — reusing the comparison idiom, not inventing a new one.
- **A disallowed-egress request reached.** `durable/src/gate/evidence.ts`'s own comment confirms this path is
  "structurally UNREACHABLE today" — no provider in this codebase can yet reach far enough to need egress. The
  signal wires to the existing `policy` `Services` port (the same one BRIEF-6/HITL-3 already defined) so that
  WHEN a future row makes egress reachable, the signal fires with no further Health-side work — this row does not
  fabricate a reachable path that does not exist, and does not skip the condition either (FR-010 still lists it;
  the hook exists now, dormant, honestly).

## R6 — Baseline statistic and watcher cadence (implementation defaults, not spec requirements)

**Decision**: a rolling mean and standard deviation per (host, domain, condition), updated on each observation
(Welford's online algorithm — O(1) per sample, no stored history needed beyond the running moments); "far outside
its baseline" (FR-004) means beyond 3 standard deviations once at least 20 samples exist, otherwise "baseline
still learning" (FR-005). Watcher observation tick: 30 seconds. Heartbeat: written every tick; "unknown since"
fires after 3 consecutive missed ticks (90 seconds). All four numbers are implementation defaults, overridable in
`kiln.config/health.yaml` (FR-003), not requirements `spec.md` itself pins — confirmed during `/speckit-clarify`
that `health.md` §7 deliberately leaves the exact statistic unspecified.

**Alternatives considered**: a percentile/IQR-based outlier rule — rejected for the FIRST cut as needing stored
history per condition rather than O(1) running moments; left as a documented, swappable implementation detail
(data-model.md §2), not a requirement.

## R7 — `kiln health` and the diagnostic bundle

**Decision**: `packages/cli/src/health-commands.ts`, dynamically imported from `main.ts` exactly like `workshop`/
`owner`/`gate`. Dual-path, the SAME convention `workshop-commands.ts` already uses for `list`: read the current
signal/heartbeat state directly from `WorkshopStore` (works whether or not the supervisor is running — essential
for "unknown since" to be shown even when nothing is listening), and additionally query the live supervisor
channel when reachable for anything only memory-resident there (e.g. in-flight lease state, mirroring
`scheduler.ts`'s own "lease state is memory-only"). The diagnostic bundle is a new, versioned tar under
`cli/src/health-commands.ts`'s own `bundle` subcommand — manifest `{ formatVersion: 1, ... }` (data-model.md §5).

**Rationale**: matches `gate-commands.ts`'s/`workshop-commands.ts`'s existing "connect-or-report" shape; the
offline-read half is what makes FR-021 ("unknown since", never a false healthy) possible even with the
supervisor down, which a channel-only design could not do.

## R8 — `kiln.config/health.yaml`

**Decision**: extends `record/src/config/read.ts`'s `ParsedConfig` with one new, optional field (`health:
HealthConfigFile | undefined`) and `schema.ts` with its validation — the SAME "new optional file, new optional
field, absent means defaults" shape `tiers.yaml`/`models.yaml` already have. Holds thresholds, reminder
intervals, which warnings notify, quiet hours (FR-003), and the pause-only rules list (FR-027) — never a field
for broken-guarantee severity (FR-011; `schema.ts`'s own validation refuses one if a hand-edited file adds it,
per the Edge Cases entry on this).

## R9 — Retention

**Decision**: a `pruneOlderThan(days)` query on the two NEW SQLite tables that hold ordinary (non-broken-guarantee)
history, run opportunistically once per watcher tick (R1) — the same "no separate cron, no second process"
discipline `detectOverlaps`'s own "best-effort first pass" already sets. This is the FIRST retention/pruning code
in this codebase (confirmed by grep: no `retention`/`ttl`/`expire` logic exists anywhere today) — `health.md`'s
"telemetry kept 90 days" (`first-run.md` §7.2) has so far been a stated policy with nothing behind it; this row is
its first real implementation, scoped ONLY to the tables it itself introduces.

## R10 — Health flags orphans; this watcher is `orphanedWorktrees`'s first caller

**Decision**: the watcher's own "bench"/worktree domain tick calls `packages/workshop/src/worktree.ts`'s
`orphanedWorktrees(store)` directly, each tick, and raises a signal per entry returned. No change to that
function — it already returns exactly the shape a signal's `subject`/`evidence` need.

## R11 — Testing

**Decision**: `node --test`, the same per-package `tests/` layout every package already has
(`packages/*/tests/*.test.ts`, run via `tests/run.ts`). New fixtures: a `WorkshopStore` test helper pre-seeded
with the new tables (mirroring the existing store's own setup in `workshop/tests/registry.test.ts`); an injectable
clock (`now: () => number`, the same seam `owner-lock.ts`'s own `LockOptions.now` and `Services.now` already use)
so baseline/heartbeat/retention tests never sleep in real time; a throwaway factory store with one deliberately
silent-approved gate event (for the `checkStream`-reuse test, mirroring `checks/tests/flow-negative.ts`'s "one
deliberately invalid case per rule" idiom) and one deliberately non-identical rebuilt projection (for R5's second
new check).
