# Data Model: One workshop, several factories (r25)

Two kinds of new state: records inside the supervisor's own store (`kiln.host/`, research.md R3), and one new
factory-local config file read independently by each factory (research.md R7). No existing document, event, or
channel op is removed or renamed — every change here is additive, the same discipline r23/r24 already established.

**Correction found during implementation (research.md R2b-correction)**: the supervisor's own store is plain
`node:sqlite` tables (`workshop/src/store.ts`'s `WorkshopStore`) plus an append-only JSONL event log
(`durable/src/record/simple-log.ts`), never a second Pi Durable store — `openFactory` turned out not to be the
generic store-opener this row originally assumed. §1.1-§1.3 below are SQLite tables, not Durable documents; §1.4
(lease state) is unchanged, still memory-only.

## §1 — The supervisor's own store: three SQLite tables plus a lease ledger kept in memory

```text
kiln.host/                          # NEW store (research.md R3/R2b-correction) — plain SQLite + an event log
├── workshop.sqlite                 # factory_registry, worktree, overlap_signal tables (§1.1-§1.3)
├── events.jsonl                    # the workshop.*/host.* audit trail (durable/src/record/simple-log.ts)
└── owner.lock                      # the SAME `owner-lock.ts` mechanism every factory's own store already uses
```

### §1.1 — `FactoryRegistryEntry` (HOST-1, FR-001-005)

| Field | Type | Notes |
|---|---|---|
| `factoryId` | string | stable, assigned at registration (readable — the given `name`, slugified; a numeric suffix only on collision) |
| `store` | string | the factory's own Pi Durable store path — the SAME string `channelSocketPath` already hashes (research.md R6) |
| `name` | string | display name, person-supplied at registration |
| `registeredAt` | number | |
| `status` | `"active" \| "retired"` | FR-003: retiring sets this, never deletes the row |
| `retiredAt` | number \| null | |

A factory's own `channelSocketPath(entry.store)` is computed on demand, never stored redundantly (research.md R6)
— one source of truth for how to reach it.

### §1.2 — `WorktreeRecord` (WORK-6, FR-040/043)

| Field | Type | Notes |
|---|---|---|
| `factoryId` | string | FK to §1.1 |
| `path` | string | the factory's own persistent worktree directory |
| `createdAt` | number | |
| `removedAt` | number \| null | set only when the factory retires (FR-043) |

### §1.3 — `OverlapSignal` (WORK-6, FR-044, research.md R11)

| Field | Type | Notes |
|---|---|---|
| `detectedAt` | number | |
| `featureA` | `{ factoryId: string; feature: string }` | |
| `featureB` | `{ factoryId: string; feature: string }` | |
| `files` | string[] | the intersection, computed once at `featureB`'s own admission |
| `acknowledgedBy` | string \| null | a person's own actor string; `null` until someone looks — never auto-cleared |

### §1.4 — Lease state is MEMORY, not a Durable document (research.md R5)

```ts
// packages/host/src/scheduler.ts — in-process only, rebuilt from Ollama's own live state on supervisor restart
interface LeaseState {
  resident: Map<string, { sizeBytes: number; pin: boolean; heldBy: Set<string> /* factoryId, >1 = shared */ }>;
  waiting: Map<string, Array<{ factoryId: string; deliver(granted: boolean): void }>>; // Slots idiom, research.md R5
}
```
A lease's TRUTH is always Ollama's own `/api/ps` (reconciled, research.md R4) plus each resident model's own
`heldBy` set — never persisted, exactly as `residency.ts`'s own existing `own` Map already isn't (r16's own
original design, unchanged in spirit). A supervisor restart re-derives `resident` via `reconcile()` with no
`expected` model (every model Ollama reports is legitimately someone's); `waiting` is naturally empty after a
restart — a factory whose request was in flight sees `ChannelError("outcome-unknown")` (the SAME existing contract
every other long-waiting channel op already has, e.g. `featureNext`/`requestEvidence`) and retries.

## §2 — New events (research.md R12)

```ts
// packages/contracts/src/events/catalog/workshop.ts
"workshop.factory-registered"   // { factoryId, store, name }
"workshop.factory-retired"      // { factoryId }
"workshop.worktree-created"     // { factoryId, path }
"workshop.worktree-removed"     // { factoryId, path }
"workshop.overlap-detected"     // { featureA, featureB, files }

// packages/contracts/src/events/catalog/host.ts
"host.lease-granted"            // { factoryId, model, shared: boolean }
"host.lease-queued"             // { factoryId, model }
"host.lease-released"           // { factoryId, model }
"host.model-loaded"             // { model, sizeBytes }
"host.model-evicted"            // { model }
```
All five `workshop.*` events commit to the supervisor's own store (§1); all five `host.*` events commit there too
— one store, two packages' own document/event kinds, exactly as today's single factory store already holds many
unrelated kinds (gates, roadmap rows, moves) side by side (research.md R1).

## §3 — `kiln.config/people.yaml` (PPL-1, research.md R7/R9) — factory-local, read independently by each factory

```yaml
# kiln.config/people.yaml — optional; absent means every role-check in this row is skipped (FR-025)
people:
  - actor: human@batorfi
    roles: [decider, operator, curator]
  - actor: human@teammate
    roles: [observer, auditor]
```
Parsed into `ParsedConfig.people: Map<string, string[]>` (actor → the role names it holds), added to
`record/src/config/read.ts`'s existing `readConfig(dir)` return shape (research.md R7) the same way `tiers` already
is. Schema validation (`record/src/config/schema.ts`, existing file, extended not replaced) restricts `roles`
entries to exactly the five named in the spec: `decider | operator | curator | observer | auditor`.

## §4 — `RefusalReason` gains one value (research.md R8)

```ts
// packages/durable/src/types.ts:87 — additive, every existing value unchanged
export type RefusalReason = "lost-race" | "stale" | "key-conflict" | "invalid-move" | "unknown-gate"
  | "not-ready" | "store-error" | "not-authorized"; // NEW (PPL-1): actor lacks the role this action requires
```
`refused("not-authorized", { detail: "<actor> is not listed as decider for this factory" })` — same `refused()`
helper (`types.ts:93`), same shape every other refusal already has.

## §5 — `WalkInput.real.workspace` becomes optional (research.md R10)

```ts
// packages/durable/src/walk/input.ts — BEFORE (r14-r24): required, caller-supplied, never validated beyond non-empty
real?: { roles: Record<string, { role: string; model: string; roleVersion?: number }>; workspace: string };

// AFTER (r25): optional; absent means workshop/worktree.ts (research.md R10) derives and fills it in before admission commits
real?: { roles: Record<string, { role: string; model: string; roleVersion?: number }>; workspace?: string };
```
Every existing caller that already supplies `workspace` (every current test fixture, any manual override) is
unaffected — this is purely additive to what was already optional-shaped validation (`walk/input.ts:82`).

## §6 — Cross-factory Needs You item (DIR-6, research.md R6)

```ts
// packages/workshop/src/cross-needs.ts — wraps durable's existing NeedsYouItem, adds exactly one field
interface CrossFactoryNeedsItem extends NeedsYouItem {
  factoryId: string; // NEW: which registered factory this item came from (FR-031)
}
```
Produced by concatenating every reachable factory's own, UNCHANGED `connect(socket).needs(order)` result (each
item tagged with that factory's id) and re-sorting the whole list with `durable/src/needs/order.ts`'s existing,
unmodified `orderNeeds` (research.md R6) — never a second ordering rule.

## §7 — New channel ops, on the SUPERVISOR's own NEW channel (never added to a factory's existing one)

**Correction found during implementation (research.md R2c)**: this unified protocol/server/client lives in
`packages/server/src/supervisor/channel/`, not `packages/host/src/channel/` — `host` and `workshop` are sibling
packages that may never import each other (`checks/boundaries.json`), and dispatching these ops needs both
domains; `server` already imports both.

```ts
// packages/server/src/supervisor/channel/protocol.ts (NEW file, same shape as durable/src/channel/protocol.ts, research.md R2a/R2c)
| { id: number; op: "workshop.register"; store: string; name: string }
| { id: number; op: "workshop.retire"; factoryId: string }
| { id: number; op: "workshop.registry.list" }
| { id: number; op: "workshop.needs"; order?: NeedsOrder }          // research.md R6
| { id: number; op: "workshop.overlaps.list" }
| { id: number; op: "host.lease.request"; factoryId: string; model: string; pin?: boolean }
| { id: number; op: "host.lease.release"; factoryId: string; model: string }
| { id: number; op: "host.probe"; model: string }
```
A factory's own EXISTING channel (`durable/src/channel/protocol.ts`) gains NOTHING — the supervisor is a client of
it (research.md R6), never the reverse; these eight ops exist only on the supervisor's own, separate socket
(research.md R2a), reached by `packages/server/src/supervisor/residency-client.ts` (lease ops, wired into a
factory's own lane by `cli/src/real-workers.ts`) and `kiln workshop *` CLI commands
(`cli/src/workshop-commands.ts`, registry/needs/overlap ops) alike.
