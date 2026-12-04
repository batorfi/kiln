# Overview: Web front door, read-only (row r19)

Matches r17/r18's own `overview.md` house style — a short map of what landed, for anyone who wasn't in the implementation session.

## What this row delivers

- **A loopback-only HTTP server, running inside `kiln owner`** (`kiln/packages/server/src/http.ts`): plain `node:http`, no routing framework, binds `127.0.0.1` only, hardcoded, with no configuration option to widen it. Starts and stops on the exact same lifecycle the Unix-socket channel already uses — the SAME `Factory`, never a second process or a second view of state (research R1).
- **Session security, uniform across every request** (`src/session.ts`): a per-store secret, seeded once into a new durable document (`kiln.web-session`, "create from seed if absent" — survives a restart of the SAME store, a different store gets its own); `checkRequest` requires the `Host` header always, the `Origin` header only when the browser sends one, and the correct secret (query param or cookie) — a failing check is refused identically regardless of which part failed, before any route handler runs.
- **A live read model with no second source of truth** (`src/read-model.ts`): a new, in-memory-only, effect-mode `Consumer`, registered the same way r15's own factory-log projector already is — just later, after the owner is already running (the tested "late consumer" path). Folds every committed event into `workshop`/`factory`/`features`/`metrics` slices; rebuilt from `seq` 1 on every process start, by design, since the backbone already guarantees it costs nothing.
- **Live push with no polling, and resume by `seq`** (`src/sse.ts`): Server-Sent Events over the same bare server — zero new dependency. A fresh connection gets a full snapshot, then every live batch the read model folds, one SSE frame per event. A reconnect carrying `Last-Event-ID` replays everything since it (`readRecord`, unchanged) before switching to the live tail; a `seq` the record never reached (stale/corrupted client state) falls back to the same full-snapshot path, never an error. Proven to survive a full owner-process restart, not only a dropped connection.
- **One page, three screens as regions, no client-side router** (`kiln/packages/web/public/index.html`): Workshop overview (S1), Factory live view (S4, minus every step-in region — no steer/pause/abort/end-delegation), and a Feature record lookup (S5), all folding the SAME SSE stream into the SAME client-side state — structurally unable to disagree with each other.
- **Basic metrics (OBS-1's own "basic" half)**: a small, NAMED set of real event types (`TRACKED_METRIC_TYPES` in `read-model.ts`) — a direct count and last-seen timestamp per type, pre-seeded at `0` so a type with zero matching events still reads as zero, never blank or omitted (FR-031). Nothing synthesized, no derived rate, no metric this row's own catalog can't directly support.

## What this row deliberately does not build

See `spec.md`'s own Clarifications/Assumptions: S3 "Coming back" and every charter screen beyond S1/S4(read-only)/S5; any move, command, or state-changing request of any kind (that's r20's); TLS or a team identity provider (r37's, "Factories anywhere"); the full OBS-1 metrics taxonomy (human-loop timing, cost, throughput, model behaviour) that an older, pre-implementation design doc describes.

## Where things live

| Concern | Package | File(s) |
|---|---|---|
| The secret document + session check | `server` | `src/session.ts` |
| The bare HTTP server, loopback-only | `server` | `src/http.ts` |
| The read model (new consumer) | `server` | `src/read-model.ts` |
| Live push + reconnect/resume | `server` | `src/sse.ts` |
| A new durable document family | `durable` | `src/store.ts` (`DocName` gains `"kiln.web-session"`) |
| Starting/stopping the server + registering the consumer | `cli` | `src/gate-commands.ts` (`ownerCommand`) |
| The one page (all three screens as regions) | `web` | `public/index.html` |
| The network-lint allowlist extension (a file that imports `node:http` to SERVE, not call out) | `checks` | `network-lint.ts`, `network-allowlist.json` |
| A real r13 invariant, deliberately and narrowly updated | `cli` | `tests/no-network.test.ts` (one loopback TCP listener, now expected and checked) |

## Test coverage added

`server/tests/{session,http,read-model,sse}.test.ts`, `cli/tests/web-front-door.test.ts` (the real `kiln owner` subprocess + the real `kiln gate`/`kiln feature`/`kiln record` CLI, end to end), plus extensions to `checks/tests/network-lint.test.ts`, `cli/tests/{check-network,no-network}.test.ts`. See `notes.md` for every correction found along the way — most notably the real, previously-passing r13 invariant ("the owner has no network socket at all") that this row deliberately, knowingly narrows to "no network socket beyond its own loopback-only web front door."
