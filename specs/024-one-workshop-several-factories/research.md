# Research: One workshop, several factories (r25)

Each decision cites the existing code it reuses verbatim, so the Constitution Check and Project Structure can name
real files rather than placeholders — the same discipline `specs/023-implementation-knowledge-and-the-workshop-
wiki/research.md` already established for r24.

## R1 — `checks/boundaries.json` already pre-declares TWO sibling packages, `workshop` and `host` — not one

Confirmed by direct read: `"workshop": { "imports": ["contracts", "record", "durable", "lane", "workers",
"director"] }` and `"host": { "imports": ["contracts", "record", "durable", "lane", "workers", "director"] }` are
two SEPARATE entries with IDENTICAL import lists, and `"server": { "imports": [..., "workshop", "host"] }` already
names both. Neither `packages/workshop/` nor `packages/host/` exists yet (confirmed: `ls packages/` lists exactly
`cli, contracts, director, durable, knowledge, lane, record, server, web, workers` — no `workshop`, no `host`).
**Decision**: build BOTH as two new top-level packages this row, split along exactly this pre-declared boundary —
`packages/host/` owns the model pool and the host scheduler (LANE-4: `createResidency` arbitration, admission,
concurrency caps, fair share); `packages/workshop/` owns the factory registry (HOST-1), the worktree lifecycle
(WORK-6), and cross-factory Needs You aggregation (DIR-6's own cross-factory half). Neither imports `knowledge` or
`team` — consistent with this row's own scope boundary (no coupling to r24's wiki or the later team-space rows).

## R2 — ONE new background process, explicitly started, never auto-started by a factory — the single-factory case stays the LITERALLY unchanged code path

`packages/cli/src/real-workers.ts:88-89` is the one call site that constructs a factory's own residency and lane
today: `const residency = createResidency({ port, budgetBytes }); const lane = createLane({ residency,
budgetBytes });` — confirmed by direct read, no branching, no host awareness anywhere. Rather than make every
factory start depend on a second process existing (a change to default behavior for every current single-factory
deployment), **Decision**: the workshop supervisor is a new, EXPLICITLY started process (`kiln workshop start`,
a new top-level CLI command, R2a below) — a factory's own startup (the SAME call site `gate-commands.ts` already
uses to register consumers, R2b below) probes the supervisor's well-known socket once; if nothing answers, it
falls through to EXACTLY today's two lines, untouched. This keeps FR-051 ("a workshop with exactly one factory
behaves identically to today") true in the strongest possible sense — not merely observably identical, but the
same code path, since nothing about this row's own code runs at all unless a supervisor is actually running.
Starting the supervisor before any factory that should join it is a documented operational order, not a gap (a
factory that starts first and later wants to join a supervisor restarts once to pick it up — the same restart
discipline r16's own lane already requires for a config change).

### R2a — the supervisor's own socket reuses `channel/path.ts`'s existing, unmodified `channelSocketPath`

`channelSocketPath(store)` (confirmed, `durable/src/channel/path.ts:11-15`) already derives a deterministic,
per-user, safe-directory socket path from any store path string — nothing in it is specific to a FACTORY's store.
**Decision**: the supervisor's own socket is simply `channelSocketPath(HOST_STORE_PATH)` for its own fixed store
path (R3) — the exact same function, the exact same `ensureSafeChannelDir`/`secureSocketFile` safety checks
(`path.ts:30-59`), zero new path-safety code. A factory probing for the supervisor computes the SAME path from the
SAME fixed constant and calls the existing `answers(socketPath)` helper (`channel/client.ts:301-313`, confirmed) —
one more caller of a function that already exists for exactly this "is anyone listening" question.

### R2b — the supervisor's own store needs no new lock mechanism; Pi Durable's existing one-owner-per-store guarantee already gives "one supervisor at a time" for free

`owner-lock.ts`'s header (confirmed, `durable/src/owner-lock.ts:1-6`) already states the general rule: "one owner
per store... a tiny separate lock database beside the store," atomically deciding and claiming, refusing a live
pid, taking over a dead one. The supervisor's own Pi Durable store (R3) already carries this exact mechanism by
construction — the same `Factory` open-path every factory process already goes through. **Decision**: no new lock
code; `kiln workshop start` is simply `Factory`'s own open path pointed at a new, fixed store directory, inheriting
the live-pid / stale-takeover discipline that already exists, same as every other store in this codebase.

#### R2b-correction (found during implementation) — `openFactory` is not a generic store-opener; the supervisor's own data is plain SQLite + a lightweight event log, never a second Pi Durable store; "no new lock code" still holds

Directly reading `durable/src/factory.ts`'s first ~60 lines (not done before writing the plan) found the claim
above wrong in its SPECIFIC mechanism, though right in its general shape: `openFactory` is not a reusable,
domain-free store-opener. It is deeply wired to this codebase's own gate/walk/roadmap/wiki machinery —
`gateKinds`, `shellKinds`, `makeWalkApi`, the full `RoadmapApi`, the wiki methods, `DEFAULT_VAULT_PATH`,
`archiveKind`/`ensureArchives` — none of which the supervisor's registry/worktree/overlap/lease data needs or
wants. The genuinely generic primitive underneath it, `durable/src/library/open.ts`'s `openStore`, requires
hand-composing new document/command "kinds" against Pi Durable's own low-level `TaskKind`/`DocName`/`Tx` API
(`store.ts`/`commands.ts`) — real, unfamiliar surface this row had not budgeted time to get right.

**Corrected decision**: the supervisor's own data is plain `node:sqlite` tables (`DatabaseSync`, the exact
primitive `owner-lock.ts` already uses directly — pulled out into a small shared, guarded opener,
`durable/src/simple-sqlite.ts`'s `openGuardedSqlite`, so the one Node-busy-timeout footgun `owner-lock.ts`
already guards against is not copied a second time) for the registry/worktree/overlap tables
(`workshop/src/store.ts`'s `WorkshopStore`), plus an append-only JSONL audit log for the `workshop.*`/`host.*`
events (`durable/src/record/simple-log.ts`'s `appendEvent`/`readEvents` — the SAME event envelope shape
[`type`, `subject`, `actor`, `cause`, `data`] and the SAME `uuid7(time, seq)` id scheme every other committed
event already carries, `seq` being this log's own line count). Lighter than a full Pi Durable store, but real
and tested (`durable/tests/record/simple-log.test.ts`, `workshop/tests/registry.test.ts`).

"No new lock code" still holds exactly as decided: `owner-lock.ts`'s `acquireLock`/`releaseLock` are reused
completely unmodified against `kiln.host/` (R3), proven by a real test (`server/tests/supervisor.test.ts`'s "a
second supervisor on the SAME host dir is refused") — only the DATA underneath needed correcting, never the
LOCK.

#### R2c (found during implementation) — the unified supervisor channel lives in `server`, not `host`; `host` and `workshop` are siblings that may never import each other

`plan.md`'s own Project Structure and `data-model.md §7` originally put the unified channel
(`protocol.ts`/`server.ts`/`client.ts`, dispatching BOTH workshop-domain ops — registry/worktree/overlap/needs —
and host-domain ops — lease request/release/probe) inside `packages/host/src/channel/`. `checks/boundaries.json`
(confirmed directly) already pre-declares `host` and `workshop` as SIBLING packages with IDENTICAL import
lists — neither names the other — so a channel inside `host` that also needs `workshop`'s own registry logic
cannot exist there without a boundary violation. `server` already imports both (and `cli` already imports
`server`), so it is the one package legitimately allowed to wire the two together.

**Corrected decision**: the unified channel (`packages/server/src/supervisor/channel/{protocol,server,client}.ts`)
and the supervisor's own composition root (`packages/server/src/supervisor/supervisor.ts`) live in `server`.
`host/src/scheduler.ts` and `workshop/src/{registry,worktree,overlap,cross-needs}.ts` stay pure domain logic,
unaware of the channel or of each other; `server`'s own `supervisor.ts` is the only thing that imports both and
binds them to the channel's handlers. `cli/src/workshop-commands.ts` (`kiln workshop start|register|retire|list`)
imports `server` exactly the way `real-workers.ts` already does for the factory side — no new boundary edge
`checks/boundaries.json` did not already allow.

## R3 — the supervisor's own durable store lives at a new repo-root directory, `kiln.host/`, sibling to `kiln.config/`

Every existing default path in this codebase is repo-relative via `import.meta.url` (confirmed:
`cli/src/real-workers.ts:23`'s `DEFAULT_CONFIG_DIR = new URL("../../../../kiln.config/", import.meta.url)
.pathname`; `knowledge/src/paths.ts`'s `DEFAULT_WORKSHOP_VAULT_PATH`, r24 research.md R2). The repo root today holds
`docs, kiln, kiln.config, knowledge, legacy, specs, spikes` (confirmed via direct `ls`) — no `kiln.host` or
`workshop` collision. **Decision**: add `DEFAULT_HOST_STORE_PATH` (`kiln.host/`, the identical `new
URL("../../../../kiln.host/", import.meta.url).pathname` pattern) and add `kiln.host/` to `.gitignore` next to
`knowledge/factory/`, `knowledge/workshop/` — a Pi Durable store, not a git vault, so no sibling git-vault entry is
needed. This is deliberately NOT `knowledge/workshop/` (r24's own, unrelated, already-existing path for the
CONTENT wiki) — a different kind of thing at a different path, never reusing r24's name for a new purpose.

## R4 — residency becomes the supervisor's own, singular `Residency` instance; each factory's lane gets a same-shaped channel-client adapter instead

`lane/src/residency.ts`'s `createResidency()` (confirmed, full read) already exposes exactly the shape needed —
`load`/`unload`/`probe`/`reconcile` — as a plain interface, with its own private, in-process `own` bookkeeping
Map. Two independent `createResidency()` instances (one per factory process) would each only know about the
models THEY loaded — `reconcile`'s own existing logic (`residency.ts:150-164`, confirmed) would misreport a
sibling factory's legitimately resident model as a "broken guarantee" (it is not `own`-tracked and not
`=== expected`). **Decision**: when a supervisor is present, it constructs the ONE real `createResidency()`
instance for the whole host; each factory's own lane is wired instead with a new, same-shaped adapter
(`packages/host/src/residency-client.ts`) whose `load`/`unload`/`probe` methods send new channel ops to the
supervisor rather than calling Ollama directly, and whose `reconcile` is a no-op (reconciliation is now
exclusively the supervisor's own job, run once in the one process that is the sole real caller of Ollama — the
cross-factory misreport risk above disappears entirely rather than needing a fix, because there is no longer a
second, independent bookkeeper for `reconcile` to contradict). `real-workers.ts:88-89` becomes the ONE place that
chooses which of the two same-shaped implementations to construct, based on R2's own probe.

## R5 — admission queueing reuses `gate/slots.ts`'s existing "register-wait-deliver" memory idiom — no new concurrency primitive

`Slots` (confirmed, `durable/src/gate/slots.ts`, full read) is already exactly the shape LANE-4's own "queue, never
fail" admission needs: a requester registers, waits, and is woken by a later `deliver` call — memory by design,
judged truth living elsewhere. **Decision**: the host package's own lease queue (`packages/host/src/
scheduler.ts`) is a second instance of this SAME idiom (a `Map<model, Slot[]>` of waiting lease requests, each
delivered the moment a model becomes resident or a slot frees up) — not a new library, not a new wait mechanism,
the identical pattern `Slots`/`RiskySlots` (`tasks/risky-slots.ts`) already both independently are.

## R6 — the factory registry and cross-factory Needs You reuse the existing owner channel completely unmodified — the supervisor is just another caller of it

`channel/client.ts`'s `connect(socketPath)` (confirmed, full read) already returns a `ChannelClient` with a
`.needs(order)` method the CLI already calls today (`client.ts:154-159`) — nothing about it is CLI-specific.
`durable/src/needs/assemble.ts`'s `assembleNeeds(s: Services, order)` (confirmed, full read, 16 lines) already
produces one factory's own sorted list via the already-exported `orderNeeds` (`needs/order.ts`). **Decision**: the
workshop package's own cross-factory aggregator (`packages/workshop/src/cross-needs.ts`) calls the SAME, unmodified
`connect(channelSocketPath(factoryStore)).needs(order)` against every registered, reachable factory (exactly the
way the CLI already connects to one), tags each returned item with its own factory id, concatenates every
factory's list, and re-sorts the WHOLE thing with the SAME already-exported `orderNeeds` — never a second ordering
rule, never a new protocol on the factory side. A factory unreachable at the moment of a poll is simply omitted
from that one poll (R-equivalent of a timeout, not a registry change) — the registry itself (R1) is unaffected.

## R7 — people and roles (PPL-1) is factory-local configuration, not a workshop-owned resource

`record/src/config/read.ts`'s `readConfig(dir)` (confirmed, full read) already walks `kiln.config/` for roles,
tiers, providers, and models — one more reader fits the SAME shape. **Decision**: add `readPeople(dir)` for a new
`kiln.config/people.yaml` (a flat YAML mapping of actor name → array of role names, parsed the same way
`tiers.yaml` already is, `read.ts:158-165`), added to `ParsedConfig` as `people: Map<string, string[]>`. Each
factory reads its OWN copy independently — no cross-factory synchronization, no dependency on R1-R6's registry or
supervisor existing at all. This is deliberate: a single, unregistered, standalone factory (today's exact
deployment) still gets real role-checking the moment a person adds `people.yaml` to their own `kiln.config/`,
entirely independent of whether a workshop supervisor is running — PPL-1 and HOST-1/LANE-4 are two genuinely
separate halves of this row, sharing only a name ("one workshop, several factories") and a roadmap row, not a
mechanism.

## R8 — the role check is a small, additive refusal inside the existing move/delegation/wiki-Curator entry points

`gate/move.ts`'s `submitMove(s: Services, gateId, key, move)` (confirmed, signature read directly) is the one place
every gate move already passes through; `services.ts`'s own `configDir: string` field (confirmed,
`durable/src/services.ts`, full read, comment: "`durable` CAN import `record` directly... so this is a plain path,
not a port") is the exact precedent for how a `record`-parsed fact reaches `durable` with no new port. **Decision**:
`Services` gains one more plain field, `people?: Map<string, string[]>` (parsed by `record`'s new `readPeople`,
R7), read the same way `configDir` already is; `submitMove` (Decider), `delegation.arm`/`disarm`
(`gate/delegation.ts`, Operator), and the wiki's existing Curator-only ops (`wikiRevert`, finding-resolution, r23's
own mechanism) each gain one new check: when `people` is set and the move/action's actor is not listed with the
role it requires, refuse with a new `RefusalReason` value. `types.ts:87`'s existing union (`"lost-race" | "stale" |
"key-conflict" | "invalid-move" | "unknown-gate" | "not-ready" | "store-error"`, confirmed by direct read) gains
`"not-authorized"` — an additive change, exactly the same shape as every prior row's own new refusal case. When
`people` is undefined (no `people.yaml` configured, R7's own explicit default), every one of these checks is
skipped — bit-for-bit today's unconditional attribution-only behavior, unchanged.

## R9 — the actor grammar's unused `role:<name>@<token>` shape is NOT repurposed for this row

`contracts/src/events/grammar.ts:3`'s `ACTOR_PATTERN` already allows a `role:[a-z-]+@\S+` shape, but a grep across
every non-test `.ts` file in `durable` and `contracts` finds zero product code anywhere constructing one — it
exists only in the grammar's own test fixtures (`event-grammar.test.ts`, `record/tests/support/examples.ts`) as
one of several shapes exercised, confirmed by direct search. **Decision**: a person's own roster entry (R7) is
keyed by their ORDINARY actor string (`human@batorfi`, the same shape every move/event already uses) — never a new
actor shape, so no existing recorded event or move needs any migration, and this unused grammar branch is left
exactly as it is, for whatever later row eventually wants it.

## R10 — WORK-6's branch-per-feature is a small extension of the existing, caller-supplied `workspace` field; the whole-factory worktree is the registry's own job

`durable/src/types.ts:222-223`'s `workspace: string` field (confirmed, full read: "the conversation's tools'
working directory... a KILN-managed worktree, assumed already provided — this row only uses it, never builds its
lifecycle") is set exactly once, by whatever caller admits a feature, with zero KILN-side creation logic anywhere
— confirmed again by `walk/input.ts:82`, which only validates it as "a non-empty string," never derives one.
**Decision**: `WalkInput.real.workspace` becomes OPTIONAL; when a caller omits it, a new module
(`packages/workshop/src/worktree.ts`) runs `git worktree add -b kiln/<factory>/<row> <path> <base>` inside the
factory's own persistent worktree directory and fills in `real.workspace` before the admission commits — a caller
that still supplies it explicitly (every existing test fixture, or a deliberate manual override) is honored
unchanged, so nothing already written against this field breaks. The FACTORY's own single, persistent worktree
(distinct from a feature's own branch inside it) is created once, when the factory is set up, and removed only on
retirement — naturally the WORKSHOP registry's own job (R1), since "retire a factory" is already a registry-level
action (spec FR-003/FR-043); branch-per-feature cut (at admission) and removal (after merge, or tagged if
abandoned) stays entirely inside the factory's own existing admission/merge code, no supervisor round-trip needed
for either.

## R11 — overlap detection needs one new, small fact recorded at admission; nothing in the codebase tracks "which files a feature touches" today

Confirmed by search: no existing code anywhere computes or stores a feature's own touched-file set. **Decision**:
immediately after R10 cuts a feature's own branch, compute its diff against its own base (`git diff --name-only
<base>...<branch>`, run once at that moment, not watched continuously) and record that file set in the
SUPERVISOR's own store (genuinely cross-factory information, unlike R10's branch-cutting, which stays factory-
local) — the moment a newly admitted feature's own set intersects an already-open feature's set from a DIFFERENT
factory, raise a Health-surfaced signal (constitution V: nothing about this auto-resolves; a person decides how to
proceed) and commit it once. No further automatic re-checking as either branch's own work continues — each
feature's later gates are its own, separate concern, exactly as the spec's own Edge Cases already say.

## R12 — new events land in two new catalog files, mirroring the EXISTING per-domain catalog split

`contracts/src/events/catalog/` already splits by domain (`gate.ts`, `delegation.ts`, `roadmap.ts`, `knowledge.ts`,
...; confirmed by directory listing — no `workshop.ts` or `host.ts` exists yet). **Decision**: add
`catalog/workshop.ts` (`workshop.factory-registered`, `workshop.factory-retired`, `workshop.worktree-created`,
`workshop.worktree-removed`, `workshop.overlap-detected`) and `catalog/host.ts` (`host.lease-granted`,
`host.lease-queued`, `host.lease-released`, `host.model-loaded`, `host.model-evicted`) — committed through the
supervisor's own store via the SAME `appendEvent`/`store.ts` plumbing every other event in this codebase already
uses (R2b). A role-check refusal (R8) commits to the REFUSING factory's own existing record — it is a factory-
local fact, not a workshop one, so it needs no new event type beyond what a refused move already produces.

No violation requires an entry in Complexity Tracking.
