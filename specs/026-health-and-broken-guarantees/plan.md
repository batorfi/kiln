# Implementation Plan: Health and broken guarantees

**Branch**: `026-health-and-broken-guarantees` | **Date**: 2026-12-15 | **Spec**: [spec.md](./spec.md)

**Input**: Feature specification from `/specs/026-health-and-broken-guarantees/spec.md`

## Summary

This row's own watcher logic lives in a new `packages/server/src/health/`, composed from `startSupervisor`
exactly the way r25's `detectOverlaps` already is (research.md R1) — `server` is the one layer `checks/
boundaries.json` lets import every domain `health.md` §4 names (`workshop`, `host`, `director`, `lane`,
`knowledge`), the same reason the supervisor itself lives there. Ordinary signals, baselines and heartbeats are
new SQLite tables inside the already-per-host `WorkshopStore` (research.md R2), following `overlap_signal`'s own
precedent exactly; broken-guarantee events ride the EXISTING append-only `appendEvent` log, which has no
deletion path at all and is therefore permanent (FR-013) with zero new code. Three of the five broken-guarantee
conditions already have a live detector this row surfaces rather than reinvents: `record/src/streams.ts`'s
`stream-silent-approval` fault (a gate settled without a move), `lane/src/lane-task.ts`'s existing strongest-tier
throw (a judge off the strongest model), and `durable/src/owner-lock.ts`'s existing `StoreOwned` refusal (two
store owners) — research.md R5. The fourth, a non-identical projection rebuild, reuses `record/src/replay.ts`'s
own byte-identical comparison idiom, live instead of offline — the only genuinely new detector this row writes.
The fifth, disallowed egress, wires to the existing `policy` port even though `durable/src/gate/evidence.ts`
itself confirms no path reaches it yet — honestly dormant, not fabricated. The fail-closed stop and the
pause-only rule both hook in through one new, optional `health?: HealthApi` field on `durable`'s own `Services`
interface — the SAME "injected port, absent degrades to never-holds" shape `lane?`/`workers?`/`needs?`/`policy?`
already use there, so `durable` never needs to import `workshop` to read a signal.

**Three calls resolved by this author, not the user, flagged in spec.md's own Clarifications and repeated here**:
(1) No web screen this row — S15 "Health" stays unclaimed, this row ships `kiln health` and its diagnostic
bundle only. (2) The two-store-owners broken-guarantee signal is worded, and built, as prevention-plus-telemetry
— `owner-lock.ts` already refuses the race; this row surfaces that refusal, never re-detects it. (3) Team-space
health sharing is out of scope; Health stays workshop-local until r38/r39 build team space.

## Technical Context

**Language/Version**: TypeScript on Node.js (ESM, subpath `imports`) — no new top-level package. Every change
lands inside an EXISTING package's own entry (`contracts`, `record`, `durable`, `lane`, `workshop`, `cli`,
`server`), plus one new directory (`server/src/health/`) inside an existing package.

**Primary Dependencies**: none new. `node:sqlite` (already a direct dependency of `owner-lock.ts` and
`workshop/src/store.ts`) for the two new prunable tables; the existing `yaml` dependency (`record`'s own,
boundary-fenced to that package) for `kiln.config/health.yaml`.

**Storage**: two new SQLite tables inside the existing per-host `WorkshopStore` (`health_signal`,
`health_baseline`, `health_heartbeat` — data-model.md §1-§3); one new permanent event type
(`health.broken_guarantee`) through the existing append-only log (`durable/src/record/simple-log.ts`, no new
store, no database). No change to any factory's own store.

**Testing**: `node --test`, the same per-package `tests/` layout every package already has. New fixtures: a
`WorkshopStore` test helper pre-seeded with the new tables; an injectable clock (the same `now: () => number`
seam `owner-lock.ts`/`Services` already use); a throwaway factory store carrying one deliberately silent-approved
gate event and one deliberately non-identical rebuilt projection (research.md R11).

**Target Platform**: unchanged — a single workstation, one supervisor process per host (already running since
r25 for any workshop that uses `kiln workshop start`); this row adds a periodic tick INSIDE that process, no new
process of its own.

**Project Type**: existing TypeScript monorepo (`kiln/packages/*`) — no new package. Targeted extensions to
`contracts` (one new catalog file, `health.ts`), `record` (one new optional `ParsedConfig` field, `health.yaml`'s
own reader and schema), `workshop` (three new tables on an existing store), `durable` (one new optional
`Services` field, one new check inside the existing step dispatcher), `cli` (one new command, `health`), `server`
(one new `health/` directory, composed from the existing supervisor).

**Performance Goals**: none numeric, same as every prior row. The watcher's own tick (research.md R6: 30s
default, configurable) runs no model call and touches no factory's own store — its cost is bounded by reading a
few small SQLite tables and comparing a few in-memory numbers, not by anything this row's own domains measure.

**Constraints**: Health MUST NEVER itself abort, pause, restart, settle, skip, or reopen anything (FR-008) — every
mutating action in this row's own code is either a person's explicit command (`ack`/`snooze`/`bundle`) or the
SEPARATE, narrowly-scoped `shouldHold` check inside `durable`'s existing step dispatcher, attributed to the
director's own rule, never to Health. A workshop with no `health.yaml` and no triggered condition MUST see zero
behavioural difference anywhere outside the new `kiln health` command (FR-043) — every new table, check, and
catalog entry is reached only when the watcher's own tick runs or a condition actually fires.

**Scale/Scope**: one host's own workshop; any number of factories it supervises. No limit this row enforces
beyond what the existing per-host `WorkshopStore` already bounds (one SQLite file per host).

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-checked after Phase 1 design — no violation found either pass.*

| Principle | How this row keeps it |
|---|---|
| **I** — author/judge separation | Not implicated: this row adds no new role or conversation shape; it only surfaces an EXISTING separation check's own failure (research.md R5, `stream-silent-approval` is not an author/judge check) as a signal. |
| **II** — every judge runs on the strongest model | Reinforced, surfaced rather than re-enforced: `lane-task.ts`'s existing `judgeUnitsBoundStrongest` throw already stops a weak-judge configuration; this row's only addition is turning that existing throw into a critical signal and a permanent event (research.md R5), never a second, independent tier check that could itself drift from the first. |
| **III** — one lane per factory, sequential inside it | Not implicated: the watcher's own tick never requests a lease or touches the lane; `shouldHold` (research.md R4) is consulted at a step BOUNDARY, after a step has already released the lane, never mid-step. |
| **IV** — model affinity is the cost lever | Not implicated: no new affinity rule; the watcher only OBSERVES model load/evict events the scheduler already commits (`host.model-loaded`/`host.model-evicted`), it introduces no new swap behaviour. |
| **V** — a missing person never approves | Reinforced: a gate settled without a committed move (OBS-5 condition 1) is exactly a violation of this principle, already caught by `checkStream`'s `stream-silent-approval` (research.md R5) — this row makes that violation visible and permanent (FR-013) rather than only discoverable by someone later running `kiln check record` by hand. |
| **VI** — the Roadmap gate is human-only, always | Not implicated: no change to roadmap planning, flows, or gates; a pause-only rule (FR-027) can never settle, skip, or reopen a gate — enforced structurally (data-model.md §6's own closed `action` enum accepts only `pause`/`hold`). |
| **VII** — everything is recorded | Central to this row: every signal transition and every broken-guarantee occurrence is an event (data-model.md §1/§4); broken-guarantee events specifically join the permanent record by riding a log that has no deletion path (research.md R2), which is this principle applied structurally rather than by policy. |
| **VIII** — local by default | Not implicated: the diagnostic bundle is local-only and shown before any export (FR-024/FR-025); no new egress of any kind — the disallowed-egress signal (research.md R5) WATCHES for a violation of this principle, it never itself reaches further than any existing call already does. |
| **IX** — one committed state; surfaces driven by events | Central to this row's own fourth broken-guarantee condition: a non-identical projection rebuild is this principle's violation, by name — this row's one genuinely new detector (research.md R5) exists specifically to catch it. The watcher's own signals and baselines are themselves read-only surfaces over `WorkshopStore`'s events, never a second source of truth about a FACTORY's own state (that store is untouched by this row). |
| **X** — knowledge is context, never authority | Not implicated: no wiki page, no knowledge citation; the "knowledge" domain in `health.md` §4's table is watched the same observational way as every other domain — a signal is evidence a person reads, never something that settles anything. |
| **XI** — a factory is portable | Not implicated: no change to how a factory's own state or record works; this row's tables and events all live in the HOST's own `WorkshopStore`, not a factory's — portability of a factory (r37, out of scope regardless) is untouched. |
| **XII** — workshops are sovereign | Reinforced by this row's own scoping (Clarifications): baselines, signals, and `kiln health` are per-host and per-workshop by construction (research.md R2) — no act from outside the owning workshop can read or require anything this row builds, and team-space sharing stays entirely unbuilt until r38/r39. |

No violation requires an entry in Complexity Tracking: every new field and file this row adds either reuses an
existing detector (research.md R5) or extends an existing, already-documented extension seam (`Services`'
optional-port pattern; `ParsedConfig`'s optional-field pattern; `WorkshopStore`'s own table-per-signal-kind
pattern) — none of them a new abstraction invented for this row alone.

## Project Structure

### Documentation (this feature)

```text
specs/026-health-and-broken-guarantees/
├── plan.md                              # this file
├── research.md                          # Phase 0 output
├── data-model.md                        # Phase 1 output
├── contracts/                           # Phase 1 output
│   ├── health-signals.md
│   ├── broken-guarantee-events.md
│   └── kiln-health-cli.md
├── quickstart.md                        # Phase 1 output
├── checklists/requirements.md           # from /speckit-specify
└── tasks.md                             # Phase 2 output (/speckit-tasks — not produced by this command)
```

### Source Code (repository root: `kiln/`)

```text
kiln.config/
└── health.yaml                          # NEW, optional: thresholds, reminder intervals, pause-only rules (data-model.md §6)

kiln/packages/
├── contracts/src/
│   └── events/catalog/
│       └── health.ts                    # NEW: signal_raised/_updated/_resolved/_acknowledged/_snoozed, watcher_heartbeat, broken_guarantee (research.md R3)
├── record/src/config/
│   ├── read.ts                          # EXTENDED: ParsedConfig gains health?: HealthConfigFile (research.md R8)
│   └── schema.ts                        # EXTENDED: validates health.yaml; refuses a broken-guarantee severity override (FR-011)
├── workshop/src/
│   └── store.ts                         # EXTENDED: health_signal, health_baseline, health_heartbeat tables (data-model.md §1-§3)
├── durable/src/
│   ├── services.ts                      # EXTENDED: health?: HealthApi, the same optional-port shape as lane/workers/needs/policy (research.md R4)
│   └── tasks/
│       └── row.ts                       # EXTENDED: calls health.shouldHold(feature) before dispatching the next phase (research.md R4, contracts/broken-guarantee-events.md)
├── lane/src/
│   └── lane-task.ts                     # UNCHANGED: its existing strongest-tier throw is caught by server/health, not altered (research.md R5)
├── record/src/
│   ├── streams.ts                       # UNCHANGED: its existing checkStream/stream-silent-approval is called live, not modified (research.md R5)
│   └── replay.ts                        # UNCHANGED: its byte-identical comparison idiom is the model for the NEW live rebuild-diff check, not itself touched
├── server/src/
│   ├── health/
│   │   ├── watcher.ts                   # NEW: the per-tick observation loop, composed from supervisor.ts (research.md R1)
│   │   ├── baseline.ts                  # NEW: Welford running mean/stddev (research.md R6, data-model.md §2)
│   │   ├── rebuild-check.ts             # NEW: live projection-rebuild-identity check (research.md R5, data-model.md §4 condition 4)
│   │   └── bundle.ts                    # NEW: diagnostic bundle builder (data-model.md §5)
│   └── supervisor/
│       └── supervisor.ts                # EXTENDED: starts/stops the health watcher tick, same composition root
├── cli/src/
│   ├── main.ts                          # EXTENDED: one new dynamic-import dispatch line for "health" (research.md R7)
│   └── health-commands.ts               # NEW: `kiln health`, `kiln health ack|snooze`, `kiln health bundle` (contracts/kiln-health-cli.md)
└── workshop/src/
    └── worktree.ts                      # UNCHANGED: orphanedWorktrees gains its first caller (research.md R10), not modified itself
```

**Structure Decision**: no new package. `server/src/health/` is the one genuinely new directory, placed there
because `server` is the only layer `checks/boundaries.json` lets import every domain this row watches
(`workshop`, `host`, `director`, `lane`, `knowledge`) — the identical reasoning r25 already used to place the
supervisor itself in `server` rather than in `workshop` or `host` alone. Every other file either extends an
existing module along a seam already documented for exactly this kind of addition (`Services`' optional-port
convention, `ParsedConfig`'s optional-field convention) or is left entirely unchanged and merely called from the
new code (`lane-task.ts`, `streams.ts`, `replay.ts`'s idiom, `owner-lock.ts`, `worktree.ts`).

## Complexity Tracking

> No entries: the Constitution Check above found no violation requiring justification — every extension point
> this row uses (the `Services` optional-port pattern, the `ParsedConfig` optional-field pattern, the
> `WorkshopStore` table-per-signal pattern, three of five broken-guarantee detectors already existing) was
> already established by a prior row for exactly this kind of addition.
