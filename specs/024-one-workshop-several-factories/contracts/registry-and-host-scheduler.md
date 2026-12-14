# Contract: the factory registry and the host scheduler (HOST-1, LANE-4, FR-001-017)

## The supervisor exists only when explicitly started (research.md R2)

`kiln workshop start` opens (or takes over a dead) Pi Durable store at `kiln.host/` (research.md R3), binds its
own channel socket at `channelSocketPath(DEFAULT_HOST_STORE_PATH)` (research.md R2a), and constructs the ONE real
`createResidency()` for this host (research.md R4). Nothing else in this codebase changes: a factory started with
no supervisor reachable runs `real-workers.ts:88-89`'s own two existing lines exactly as before r25 shipped
(FR-017, FR-051).

## Registration (FR-001-002)

1. A factory's own startup (the SAME call site `gate-commands.ts` already uses for consumer registration)
   probes `answers(channelSocketPath(DEFAULT_HOST_STORE_PATH))` (existing function, research.md R2a) once.
2. If it answers: send `workshop.register { store: <this factory's own store path>, name: <configured name> }`
   over the supervisor's channel (data-model.md §7). The supervisor commits `workshop.factory-registered`
   (data-model.md §2) and adds a `FactoryRegistryEntry` (data-model.md §1.1) — no separate step by a person
   (FR-002).
3. If it does not answer: the factory runs standalone, exactly as today — no retry loop, no error surfaced (a
   missing supervisor is not a fault; starting one is the person's own later choice).
4. From this point, the factory's own lane is wired with the channel-client `Residency` adapter
   (research.md R4) instead of a direct, private `createResidency()` — a factory already running when the
   supervisor starts later picks this up only on its OWN next restart (R2's documented ordering).

## Retirement (FR-003-004)

`kiln workshop retire <factoryId>` sets `FactoryRegistryEntry.status = "retired"` (never deletes the row),
commits `workshop.factory-retired`, and triggers the worktree removal (contract:
cross-factory-needs-and-worktrees.md). A retired factory is refused by a role-gated action targeting it (an
already-shut-down factory has no decider acting inside it) but its own historical record is untouched — the SAME
"never delete, only mark" discipline every other closing action in this codebase already uses.

## The model pool (FR-010-017, research.md R4/R5)

1. A factory's lane calls `load(model)` on its own `Residency`-shaped adapter → sends `host.lease.request
   { factoryId, model }` to the supervisor.
2. The supervisor checks its own in-memory `LeaseState.resident` (data-model.md §1.4): already resident? Add
   `factoryId` to that model's `heldBy` set (now shared — FR-011), commit `host.lease-granted
   { shared: true }`, answer `{ loaded: false }` (reusing the existing `Residency` interface's own "already
   resident, not a real transition" meaning, research.md R4) if the calling factory itself already held it, or
   `{ loaded: true }` if this is its first hold.
3. Not resident, and `currentTotal + sizeBytes <= budgetBytes`: call the real `Residency.load` (exactly
   `residency.ts`'s own existing logic, now running only inside the supervisor), commit `host.model-loaded` then
   `host.lease-granted`, answer `{ loaded: true }`.
4. Not resident, and it would exceed the budget: register a wait slot (research.md R5) instead of failing — the
   REQUEST never returns a refusal; it stays pending until a slot opens (FR-012). The supervisor's own existing
   admission preference (FR-013) favors a waiting request whose model is ALREADY resident over evicting a
   different one to admit a request whose model is not — never a swap when a same-model admission is possible.
5. A model mid-generation is never asked to unload to satisfy another factory's waiting lease (FR-016) — the
   SAME pinning discipline `residency.ts`'s own `pin` field already protects (research.md R4), now also covering
   "another factory wants my slot," not only "my own factory still needs this model."
6. Each registered factory carries a configured `priority` (a new, optional field on `FactoryRegistryEntry`,
   `kiln workshop register --priority <n>`, default equal priority); when more than one waiting request can be
   admitted into the SAME newly-freed budget, the highest-priority one is delivered first (FR-014) — but a
   lower-priority request is never left waiting forever once its OWN admission would fit (no starvation: the
   budget check in step 4 re-runs on every release, so every waiting request is re-evaluated every time, not
   only the head of its own queue).

## On a one-factory host, this reads exactly as today (FR-017)

With no supervisor running, every step above is simply never reached — the factory's own `Residency` instance is
the SAME private, in-process object r16 originally built, doing the SAME direct Ollama calls it always has.
