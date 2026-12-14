# Implementation Plan: One workshop, several factories

**Branch**: `024-one-workshop-several-factories` | **Date**: 2026-12-12 | **Spec**: [spec.md](./spec.md)

**Input**: Feature specification from `/specs/024-one-workshop-several-factories/spec.md`

## Summary

r25 gives a host its own, genuinely new top-level layer — the workshop supervisor — without touching a single
factory's own existing guarantees. `checks/boundaries.json` already pre-declared exactly the two packages this
row needs (`workshop`, `host`, research.md R1), so the split is not invented here, only filled in. The supervisor
is a SEPARATE process, EXPLICITLY started (`kiln workshop start`) rather than auto-started by a factory — the
single most important decision this plan makes, because it is what keeps a one-factory host's own code path
LITERALLY unchanged (research.md R2): `real-workers.ts:88-89`'s two existing lines run exactly as before unless a
supervisor actually answers at a well-known socket. Reaching that socket needs no new transport at all —
`channel/path.ts`'s `channelSocketPath` and `channel/client.ts`'s `connect` are reused completely unmodified
(research.md R2a/R6), simply pointed at a new, fixed store path (`kiln.host/`, research.md R3) instead of a
factory's own. The model pool centralizes `lane/src/residency.ts`'s existing `Residency` interface into ONE real
instance inside the supervisor (research.md R4); every factory's lane gets a same-shaped channel-client adapter
instead — the interface does not change, only who implements it. Admission queueing and cross-factory Needs You
each reuse an existing idiom rather than invent one: `gate/slots.ts`'s register-wait-deliver pattern for leases
(research.md R5), and `needs/order.ts`'s already-exported `orderNeeds` for the combined inbox (research.md R6).
People and roles (PPL-1) turns out to be the one genuinely INDEPENDENT half of this row: factory-local
configuration (`kiln.config/people.yaml`, research.md R7) read by each factory on its own, with no dependency on
the supervisor existing at all — a small, additive refusal inside `gate/move.ts`'s existing `submitMove` and the
delegation/wiki-Curator entry points (research.md R8), reusing the existing `RefusalReason` union. Workspace
isolation (WORK-6) makes the long-caller-supplied `workspace` field finally self-sufficient: optional now, filled
in by a new worktree module when absent (research.md R10), with the whole-factory worktree owned by the registry
and the per-feature branch owned by the factory's own existing admission/merge code, exactly split along who
already has the filesystem access each half needs.

**Two corrections found during implementation** (research.md R2b-correction/R2c — both resolved before the rest
of tasks.md continued, never left half-applied): (1) the supervisor's own store is plain `node:sqlite` tables
plus an append-only event log (`durable/src/simple-sqlite.ts`, `durable/src/record/simple-log.ts`), not a second
Pi Durable store — `openFactory` is not the generic store-opener this plan originally assumed; "no new lock
code" (`owner-lock.ts`, reused unmodified) still holds. (2) the unified supervisor channel and its composition
root live in `packages/server/src/supervisor/`, not `packages/host/src/channel/` — `host` and `workshop` are
sibling packages that may never import each other, and dispatching these ops needs both.

## Technical Context

**Language/Version**: TypeScript on Node.js (ESM, subpath `imports`) — two new top-level entries to
`kiln/package.json`'s `imports` map (`#workshop/*`, `#host/*`), exactly as every prior new package already added
its own entry; every other change is inside existing packages' own entries.

**Primary Dependencies**: none new. The supervisor's own channel is a second instance of the exact
`node:net` Unix-socket pattern `durable/src/channel/{client,server,path}.ts` already is (research.md R2a) — a
second call site, never a new module or a new npm dependency, now living in `packages/server/src/supervisor/
channel/` (research.md R2c). The supervisor's own store reuses `owner-lock.ts`'s exact one-owner-per-store
mechanism unmodified (research.md R2b/R3); its DATA is plain `node:sqlite` tables, not a second Pi Durable store
(research.md R2b-correction, found during implementation — `openFactory` is not the generic store-opener
originally assumed).

**Storage**: `kiln.host/` (research.md R3) holds plain SQLite tables for the factory registry, worktree
records, and overlap signals (data-model.md §1, `workshop/src/store.ts`'s `WorkshopStore`), plus an append-only
JSONL log for the new `workshop.*`/`host.*` events (data-model.md §2, `durable/src/record/simple-log.ts`) —
alongside the UNCHANGED, existing single Pi Durable store every factory already has. Lease state itself is
memory-only inside the supervisor process, rebuilt from Ollama's own live state on restart (data-model.md §1.4,
research.md R4/R5) — never persisted, matching `residency.ts`'s own existing, never-persisted bookkeeping.
A new, optional `kiln.config/people.yaml` (data-model.md §3) is a THIRD kind of state — plain config, read
independently by each factory, no store at all.

**Testing**: `node --test`, the same per-package `tests/` layout as every existing package — new
`packages/workshop/tests/` and `packages/host/tests/`. New fixtures: a fake Ollama HTTP server exercised by TWO
concurrent `Residency`-shaped callers (for the shared-lease and budget-queueing tests, research.md R4/R5,
mirroring `residency.ts`'s own existing test doubles for a real HTTP round trip); two real, throwaway factory
stores running side by side (for the registry/cross-needs tests, research.md R6, the SAME `Factory`-fixture
helper every `durable` test already uses, instantiated twice); a throwaway git repository with two branches (for
the worktree/overlap tests, research.md R10/R11).

**Target Platform**: unchanged from r19-r24 — a single workstation; the workshop supervisor is a SECOND local
process on the SAME machine, never a second machine (spec Assumptions: this row stays inside
`web-front-door.md` §12's "many kilns, one machine," never `factories-anywhere.md`'s physical-multi-host scope).

**Project Type**: existing TypeScript monorepo (`kiln/packages/*`) — TWO new top-level packages filling
boundaries this repository already pre-declared (`packages/host/`, `packages/workshop/`, research.md R1), plus
small, targeted extensions to `record` (config reading), `durable` (the `Services.people` field, `RefusalReason`,
`WalkInput.real.workspace`'s optionality), `lane` (nothing — `Residency`'s own interface is untouched, only who
constructs it changes, in `cli`), `cli` (two new top-level commands, `workshop` and the existing `owner`'s own
startup probe), `contracts` (two new event-catalog files), and `server` (S1/S2's existing routes reading from the
supervisor when one is configured).

**Performance Goals**: none numeric, same as every prior row. The one measured quantity this row's own spec
calls for (SC-002/SC-007: a shared model loads once, a running generation is never preempted) is a correctness
property, verified by the quickstart's own real-Ollama scenarios (quickstart.md §3/§4), not a latency target.

**Constraints**: `durable/src/hooks.ts`'s kill points stay test-only, unchanged (research.md's own recurring
constraint, carried forward from r23/r24). The supervisor MUST NOT become a second source of truth for anything a
factory's own record already owns (constitution IX) — it only ever reads a factory's record through its
EXISTING, unmodified channel (research.md R6) and writes ONLY to its own, separate `kiln.host/` store. A factory
MUST remain fully functional with no supervisor reachable (FR-017/051) — every new code path in `cli`/`lane` is
behind the existing-socket probe (research.md R2), never a hard dependency.

**Scale/Scope**: one workshop, one host, now `N` factories (`N >= 1`, unchanged "single person, no permissions
system beyond `people.yaml`" assumption, r17/R7) — the degenerate `N = 1` case with no supervisor started is
IDENTICAL to today; everything this row adds only begins to matter once a person deliberately runs `kiln
workshop start` and registers a second factory.

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

| Principle | How this row keeps it |
|---|---|
| **I** — author/judge separation | Untouched: the supervisor authors and judges nothing — it arbitrates resources and aggregates reads. No new producer or judge role is introduced anywhere in this row. |
| **II** — every judge runs on the strongest model | Not implicated: this row adds no judge, no flow-bound verdict, and changes no model-tier resolution. |
| **III** — one lane per factory, sequential inside it | This row is the principle's own already-named end state made real: "how many factories may hold how many resident models at once is a per-host memory budget enforced by the host's model pool" (constitution III) is exactly the host scheduler (research.md R4/R5, contract: registry-and-host-scheduler.md) — within each factory, the director's own existing one-lane exclusivity is completely untouched; only CROSS-factory admission is new. "On a one-factory host this reads exactly as one lane, one resident model" (constitution III, verbatim) is FR-017/FR-051, verified by research.md R2's own no-supervisor code path. |
| **IV** — model affinity is the cost lever | "Affinity applies host-wide, across the factories sharing a model pool" (constitution IV, verbatim) is FR-011/FR-013: two factories on the same tier share one resident model rather than each forcing their own swap. Affinity's own ordering logic inside a single factory's lane (`director`) is untouched; only the shared RESIDENCY underneath it is centralized (research.md R4). |
| **V** — nothing inferred from absence | A lease that cannot be granted immediately queues, visibly, rather than silently failing or being inferred granted (FR-012); an overlap signal stays open until a person acknowledges it, never auto-resolved (FR-044, data-model.md §1.3); a supervisor that is unreachable is treated as "not configured," never as "everyone is implicitly authorized" — role-checking (PPL-1) is independent of the supervisor existing at all (research.md R7), so a missing supervisor can never be mistaken for a missing check. |
| **VI** — the Roadmap gate is human-only, always | Untouched and reinforced: PPL-1's own new Decider check (research.md R8) makes "starting a factory is a recorded human command" (constitution VI) and "no delegation names the Roadmap gate" stricter, not weaker — a Roadmap-gate move now additionally requires the acting person to be a roster-named Decider, when a roster is configured. "Delegation never crosses factories" (constitution VI, verbatim) is unchanged: the supervisor never arms, disarms, or relays a delegation between factories (contract: registry-and-host-scheduler.md names the supervisor as read/arbitration-only). |
| **VII** — everything is recorded | Every registry change, lease decision, and role-check refusal commits at least one event (data-model.md §2, research.md R12) — to the supervisor's own store for host-level facts, to the refusing factory's own EXISTING record for a refused move (a `RefusalReason`, not a new event kind, research.md R8) — through the SAME `appendEvent`/`store.ts` plumbing (or its `kiln.host`-scoped twin) every other event already commits through. |
| **VIII** — local by default | No new egress: the supervisor's own channel is a second local Unix socket (research.md R2a), never a network listener; Ollama is still reached over loopback only, now from one process instead of several, which if anything narrows the existing loopback surface rather than widening it. |
| **IX** — one committed state; the front door is never a source of truth | The supervisor is explicitly NOT a second source of truth for anything a factory's record already owns (Constraints, above) — it only ever reads a factory's state through its own existing, unmodified channel, and S1/S2's browser routes update on the SAME existing event-driven discipline, now optionally fed by a second source of events (the supervisor's own store) alongside the factory's. |
| **X** — knowledge is context, never authority | Not implicated: this row touches no wiki page, no knowledge citation, and no gate brief's knowledge section. A registry listing, a lease state, or a roster entry is explicitly required (FR-053) to never itself settle, skip, or reopen a gate — the same "context, never authority" discipline constitution X already states for knowledge, extended by this row's own text to its new facts. |
| **XI** — a factory is portable | Not implicated THIS row: nothing here moves a factory between hosts, sleeps a host, or changes what a factory's own portability means — that is r37's `factories-anywhere.md` scope, explicitly out of bounds (spec Assumptions). A factory registered with a supervisor still owns its own state independent of that supervisor (R2's own documented restart-reconnect discipline is the SAME "resumes in the same state" guarantee this principle already requires, just now also true of the supervisor-registration relationship, not only of the factory's own internal state). |
| **XII** — workshops are sovereign | Not implicated: no team space, no second workshop, and no cross-workshop act exists anywhere in this row's own scope — "several factories" stays entirely inside ONE workshop's own sovereignty, exactly as the row's own name says. |

No violation requires an entry in Complexity Tracking: both new packages fill boundaries this repository already
pre-declared for exactly this purpose (research.md R1), not an unplanned addition.

## Project Structure

### Documentation (this feature)

```text
specs/024-one-workshop-several-factories/
├── plan.md                              # this file
├── research.md                          # Phase 0 output
├── data-model.md                        # Phase 1 output
├── contracts/                           # Phase 1 output
│   ├── registry-and-host-scheduler.md
│   ├── people-and-roles.md
│   └── cross-factory-needs-and-worktrees.md
├── quickstart.md                        # Phase 1 output
├── checklists/requirements.md           # from /speckit-specify
└── tasks.md                             # Phase 2 output (/speckit-tasks — not produced by this command)
```

### Source Code (repository root: `kiln/`, plus two new repo-root entries)

**Corrected against the real implementation** (research.md R2b-correction/R2c): `kiln.host/` holds plain SQLite
+ a JSONL log, not a Pi Durable store; the unified channel, its composition root, and the residency-client
adapter live in `packages/server/src/supervisor/`, not `packages/host/src/channel/` — `host` and `workshop` are
siblings that may never import each other, and dispatching needs both.

```text
kiln.host/                               # NEW: the supervisor's own store — plain SQLite + an event log (research.md R3/R2b-correction)
.gitignore                               # EXTENDED: kiln.host/ added, next to knowledge/factory/, knowledge/workshop/
kiln.config/
└── people.yaml                          # NEW, optional: the single-user role roster (data-model.md §3) — PENDING, not yet built

kiln/packages/
├── contracts/src/
│   └── events/catalog/
│       ├── workshop.ts                  # NEW: 5 workshop.* events (data-model.md §2)
│       └── host.ts                      # NEW: 5 host.* events (data-model.md §2)
├── record/src/
│   └── config/
│       ├── read.ts                      # PENDING: readPeople(dir) (research.md R7) — PPL-1 not yet built
│       └── schema.ts                    # PENDING: validates the 5 role names
├── durable/src/
│   ├── types.ts                         # EXTENDED: RefusalReason gains "not-authorized" (data-model.md §4, PPL-1 use PENDING); NeedsYouItem gains optional factoryId (research.md R2c's own cross-needs half)
│   ├── paths.ts                         # NEW: DEFAULT_HOST_STORE_PATH, shared by host and workshop (research.md R2c)
│   ├── simple-sqlite.ts                 # NEW: openGuardedSqlite, the shared node:sqlite busy-timeout guard (research.md R2b-correction)
│   ├── record/
│   │   └── simple-log.ts                # NEW: appendEvent/readEvents, the supervisor's own JSONL log (research.md R2b-correction)
│   ├── needs/
│   │   └── order.ts                     # EXTENDED: "by-factory" is now real, not inert (research.md R6)
│   ├── services.ts                      # PENDING: optional `people: Map<string, string[]>` field (research.md R8)
│   ├── gate/
│   │   ├── move.ts                      # PENDING: submitMove checks Decider when `people` is set
│   │   └── delegation.ts                # PENDING: arm/disarm check Operator
│   ├── walk/
│   │   └── input.ts                     # PENDING: real.workspace becomes optional (data-model.md §5)
│   └── channel/
│       ├── path.ts                      # UNCHANGED: reused as-is by server/supervisor (research.md R2a/R2c)
│       └── client.ts                    # UNCHANGED: reused as-is by workshop/cross-needs.ts (research.md R6)
├── lane/src/
│   └── residency.ts                     # UNCHANGED: its own interface is reused verbatim (research.md R4)
├── host/                                # NEW package (research.md R1)
│   ├── src/
│   │   └── scheduler.ts                 # the model pool + admission queue (research.md R4/R5, data-model.md §1.4)
│   └── tests/
├── workshop/                            # NEW package (research.md R1)
│   ├── src/
│   │   ├── store.ts                     # WorkshopStore: the 3 SQLite tables (data-model.md §1.1-§1.3, research.md R2b-correction)
│   │   ├── registry.ts                  # FactoryRegistryEntry CRUD (data-model.md §1.1)
│   │   ├── worktree.ts                  # worktree-PER-FACTORY lifecycle (research.md R10 — per-feature branch half deferred, see worktree.ts's own header)
│   │   ├── overlap.ts                   # file-intersection check (research.md R11, data-model.md §1.3)
│   │   └── cross-needs.ts               # cross-factory Needs You aggregation (research.md R6, data-model.md §6)
│   └── tests/
├── server/src/
│   └── supervisor/                      # NEW (research.md R2c — moved here from packages/host during implementation)
│       ├── supervisor.ts                # the owning process: opens kiln.host/, binds the scheduler + workshop store to one channel
│       ├── residency-client.ts          # the SAME-shaped Residency adapter a factory's lane uses instead (research.md R4) — not yet wired into real-workers.ts (see below)
│       └── channel/
│           ├── protocol.ts              # NEW ops (data-model.md §7) — second instance of durable's own shape
│           ├── server.ts
│           └── client.ts
├── cli/src/
│   ├── workshop-commands.ts             # NEW: `kiln workshop start|register|retire|list`
│   ├── gate-commands.ts                 # PENDING: ownerCommand's startup probing for a supervisor (research.md R2) is not yet wired
│   └── real-workers.ts                  # PENDING: the one call site (line 88-89) choosing createResidency() vs. the host's residency-client is not yet wired
└── server/src/
    ├── needs.ts                         # EXTENDED: makeNeedsApi optionally fed by workshop.needs (contract: cross-factory-needs-and-worktrees.md)
    └── read-model.ts                    # EXTENDED: workshopStatusOf reads the registry when a supervisor is configured
```

**Structure Decision**: the two new packages fill exactly the boundary this repository's own `checks/
boundaries.json` already pre-declared (research.md R1) — nothing here invents a new layer the codebase did not
already anticipate. Every change inside an EXISTING package (`contracts`, `record`, `durable`, `cli`, `server`)
is additive and optional-gated: a factory with no supervisor configured runs through none of this row's new code
at all (research.md R2), which is also why `lane/src/residency.ts` itself needs no change — only which
implementation of its own, untouched interface gets constructed, one level up in `cli`.

## Complexity Tracking

> No entries: the Constitution Check above found no violation requiring justification — both new packages were
> already pre-declared in `checks/boundaries.json` before this row began (research.md R1).
