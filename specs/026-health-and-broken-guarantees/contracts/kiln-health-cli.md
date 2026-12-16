# Contract: `kiln health` (OBS-6)

Dispatched from `cli/src/main.ts` exactly like `workshop`/`owner`/`gate` (research.md R7): `if (command ===
"health") return import("./health-commands.ts").then((m) => m.healthCommand(rest[0], rest.slice(1)));`

## `kiln health [--host-dir <path>] [--json]`

Reads `health_signal` and `health_heartbeat` (data-model.md §1/§3) directly from `WorkshopStore` — works whether
or not `kiln workshop start` is currently running, which is what makes FR-021 ("unknown since", never a false
healthy) possible: a down supervisor is itself an "unknown since" case, not a tool failure. When the supervisor
IS reachable on its channel, additionally reports any memory-only state (e.g. in-flight scheduler leases,
mirroring `scheduler.ts`'s own documented "lease state is memory-only").

Output: every open signal (raised/updated/acknowledged/snoozed) with its full anatomy (contracts/
health-signals.md), and each heartbeat component's own `lastSeenAt`, rendered as "unknown since &lt;time&gt;"
once stale (FR-021) — the exact SAME data a future web screen would read (not built this row), so the two
surfaces can never disagree (Acceptance Scenario US3.4).

## `kiln health ack <signal-id>` / `kiln health snooze <signal-id> --for <duration>`

Mutates `health_signal.state` (data-model.md §1). `snooze` on a `brokenGuarantee: true` row is REFUSED (exit
code 1, message naming the refusal) — never silently converted to an acknowledge (FR-012, Acceptance Scenario
US2.5/US1.6).

## `kiln health bundle [--out <path>]`

Builds data-model.md §5's diagnostic bundle (`formatVersion: 1`), prints its manifest contents to the terminal
for the person to review BEFORE anything is written to `--out` (FR-024's "shown before any export") — KILN never
transmits it; the command's only side effect is writing one local file the person asked for (FR-025).

## Crash recovery reporting (FR-022)

On `kiln workshop start`, after `acquireLock` succeeds (meaning no other owner holds this host — not a restart
racing a still-live process), the watcher's own first tick (research.md R1) compares `health_heartbeat.
lastSeenAt` against the lock's own prior `startedAt`: a gap longer than one tick interval is reported once, as a
recovery line — what resumed, what is still waiting, that the restart itself approved nothing (walks resume from
their own committed checkpoints, exactly as before this row), and when every view caught back up (its own
heartbeat component, §3, next reporting fresh).
