# Implementation Plan: Web front door, read-only (row r19)

**Branch**: `017-web-front-door-read-only` | **Date**: 2026-12-04 | **Spec**: [spec.md](./spec.md)

**Input**: Feature specification from `/specs/017-web-front-door-read-only/spec.md`

## Summary

The web server runs **inside** the existing `kiln owner` process, not as a second one: there is exactly one running `Factory`/`Backbone` per store (confirmed: every other CLI command is a separate process that only ever gets a request/reply over the Unix-socket channel, which has no event-subscription op), and a consumer can be registered on `Factory.backbone` *after* the factory is already running — a tested, supported path (`durable/tests/record/backbone.test.ts`'s own "late consumer" test), not new mechanism. `ownerCommand` (`cli/src/gate-commands.ts`) gains one more thing it starts alongside the existing Unix channel: a plain `node:http` server (no new dependency — confirmed only 4 are pinned today, none http/websocket-related) serving three screens' worth of static assets plus one Server-Sent-Events endpoint. SSE, not WebSockets, because this row is read-only (nothing ever flows browser→server) and the browser's own `EventSource` sends `Last-Event-ID` automatically on reconnect — exactly WEB-4's "resume from last seq" requirement, for free, no custom client protocol. A new, **effect**-mode consumer folds committed events into an in-memory read model and forwards the same batches to every open SSE connection, tagged by `seq`; a reconnect replays missed events via the backbone's own existing `readRecord`. The per-store secret lives in one new, durable document (`kiln.web-session`, the same "create from seed if absent" pattern r17/r18 already used for `kiln.config-blob`/`kiln.draft`) — surviving a clean restart of the *same* store by construction, never surviving a different one, exactly matching the row's own clarified decision.

## Technical Context

**Language/Version**: TypeScript, Node `^22.19.0 || >=24.1.0` (unchanged)

**Primary Dependencies**: none new. `node:http` (built-in) serves everything; no WebSocket library, no routing framework (WEB-1's own words).

**Storage**: one new document family, `kiln.web-session` (the secret, data-model.md §1); the read model itself (data-model.md §2) is in-memory only, never persisted — rebuilt from `seq` 1 on every process start, the same guarantee the backbone already gives any consumer.

**Testing**: `node tests/run.ts`; new tests in `kiln/packages/server/tests/` (the session check, the SSE resume/no-poll guarantees, the read-model fold) and a CLI-level test (`cli/tests/`) driving a real `kiln owner` with its new HTTP server, the same `startKilnOwner`/`kiln()` harness r18's own CLI tests already use.

**Target Platform**: macOS (as the rest of the codebase), loopback-only — this row adds no network surface beyond what's already loopback-bound.

**Project Type**: single Node package tree; `kiln/packages/server/` and `kiln/packages/web/` get their first real content (both pre-declared stubs, per their own `kiln.json`).

**Performance Goals**: not latency-bound in any new way; an SSE frame is written in the same process tick the backbone already delivers a batch in — no new polling interval to tune, because there is none.

**Constraints**: no new network port beyond loopback (constitution VIII); every request (including the SSE connection's own opening request) passes the secret+Host/Origin check before anything factory-related is served (constitution IX's own "a non-loopback listener without authentication is refused," applied here to loopback-with-secret); the read model is a cache, never a second source of truth (FR-013); this row adds no state-changing request of any kind (SC-005).

**Scale/Scope**: one workshop, one factory (no `workshop`/`host` package exists yet — confirmed, neither directory exists under `kiln/packages/`); three screens (S1, S4 read-only regions, S5) plus basic metrics; CLI-unchanged.

**Grounding notes (confirmed by reading the real code during this planning session, not assumed):**
- `durable/src/factory.ts`'s `Factory` interface exposes `readonly backbone: Backbone` as a public field (line 60); `openFactory` sets `services.backbone = backbone` and returns it directly — not internal-only to `services`.
- `durable/tests/record/backbone.test.ts` (line 75: `f.backbone.register(late);`) proves a consumer registered well after `f.ready` starts fresh from event 1 and catches up — the exact shape this row's own new consumer needs, registered from `ownerCommand` after `startOwner` resolves, not only via `FactoryOptions.consumers` at open time.
- `durable/src/channel/client.ts`'s `ChannelClient` interface (the complete list: `open, submit, state, admit, featureState, featureNext, featureMove, decideProposal, ping, ready, close`) confirms no existing op subscribes to the event stream — grounding research R1's "do not build a second channel protocol" decision.
- `kiln/DEPENDENCIES.md` confirms exactly 4 pinned dependencies (`pi-durable`, `pi-ai`, `chord`, `yaml`); `checks/boundaries.json`'s `externals` has no entry for `server`/`web` — grounding research R2's "no new dependency" decision.
- `durable/src/owner-lock.ts`'s lock row (`owner.lock`, one `socket TEXT` column) is deleted on a clean `release()` and recreated fresh on the next `acquireLock` — confirmed unsuitable for a secret that must survive a clean restart (research R3); a durable *document* in the store itself is the mechanism that actually does.
- `durable/src/store.ts`'s `DocName` union is closed; `kiln.web-session` joins it the same one-line way `kiln.draft`/`kiln.draft-target` (r18) and `kiln.config-blob` (r17) already did — `library/docs.ts` derives every doc family from `DOC_NAMES` with zero further change.
- `contracts/src/events/grammar.ts`'s `correlationOf(subject)` (confirmed, unchanged) already turns a gate-id subject into `"run:<feature>"` — exactly what a feature-grouped read model needs, reusing `Event.correlation` directly rather than re-deriving it.
- `durable/src/record/read.ts`'s `readRecord(src, { from, to })` (confirmed, unchanged — the same function the backbone itself uses to build a batch) is the exact function a reconnecting SSE connection's own "replay since `seq`" path needs.

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

| Rule | On the hook? | How the design satisfies it |
|---|---|---|
| **I** Author/judge separation | No change | Not touched — this row reads state, it never produces or judges an artifact. |
| **II** Judges on the strongest model | No change | Not touched — no role, no model, is involved anywhere in this row. |
| **III** One lane, sequential | No change | Not touched — the lane is unaffected by a read-only HTTP server sharing the owner process. |
| **IV** Model affinity | No change | Not touched. |
| **V** A missing person never approves | No change | Not touched — this row settles nothing; there is no move to approve. |
| **VI** Roadmap gate human-only | No change | Not touched — no move of any kind reaches the factory from this row's own surface (SC-005). |
| **VII** Everything recorded | **Yes — by construction** | The only new committed fact this row introduces is `kiln.web-session`'s own secret document; the read model and every SSE frame are renderings of already-recorded events, never a new kind of record entry of their own. |
| **VIII** Local by default | **Yes — the row's own central guarantee** | Loopback bind only, no configuration option to widen it (FR-001); every request checked for `Host`/`Origin` and the per-store secret before anything is served (FR-002/003). |
| **IX** One committed state, no polling | **Yes — the row's own other central guarantee** | The server is never a source of truth (FR-013); the SSE connection is purely event-driven, confirmed with no new polling interval anywhere in the design (research R2, R4). |
| **X** Knowledge is context, never authority | N/A | No knowledge-base interaction in this row. |
| **XI** Factory is portable | No change | Not touched — `kiln.web-session`'s document moves with the store exactly like every other document already does. |
| **XII** Workshops are sovereign | N/A | Single-workshop scope (spec Assumptions), unchanged from r17/r18. |

**Gate result: PASS.** No violation needs justification in Complexity Tracking. Rules VII, VIII and IX are the row's own stated acceptance lines and are exactly where the design's structural guarantees (one new document, zero polling, zero write surface) do the real work.

*Re-checked after Phase 1 design below (post-design gate).*

## Project Structure

### Documentation (this feature)

```text
specs/017-web-front-door-read-only/
├── plan.md                    # this file
├── research.md                # Phase 0 output
├── data-model.md              # Phase 1 output
├── quickstart.md              # Phase 1 output
├── contracts/                 # Phase 1 output
│   ├── web-session.md
│   ├── web-live-push.md
│   └── web-screens.md
└── tasks.md                   # Phase 2 (/speckit-tasks — not produced here)
```

### Source Code (repository root)

```text
kiln/packages/
├── server/src/                        # NEW — the package's first source files (kiln.json already existed)
│   ├── session.ts                      # the secret document (kiln.web-session), the Host/Origin + secret check
│   ├── read-model.ts                   # the new effect Consumer: folds events into the in-memory ReadModel
│   ├── sse.ts                          # the SSE endpoint: new connection, Last-Event-ID replay, live tail
│   ├── http.ts                         # the plain node:http server: routes, static-asset serving
│   └── metrics.ts                      # FR-030/031: counts/timestamps per real event type, folded alongside read-model.ts
├── web/
│   └── public/                         # NEW — the prebuilt assets for S1/S4/S5 (built by a plan-level, not spec-level, step; "dist" avoided — kiln/.gitignore's blanket "dist/" rule would silently drop committed assets)
├── durable/src/
│   └── store.ts                        # EDITED — DocName/DOC_NAMES gains "kiln.web-session"
└── cli/src/
    └── gate-commands.ts               # EDITED — ownerCommand starts the new HTTP server alongside the existing channel

kiln/checks/boundaries.json             # EDITED — "server" layer's real imports confirmed (contracts, record, durable already covers this row; no externals entry needed, node:http is a builtin)
```

**Structure Decision**: all new logic lands in `kiln/packages/server/`, the package already reserved by name for this row (`kiln.json`'s own "arrives with r19"). `packages/web/` holds only built assets, matching its own stub's description ("the prebuilt front door assets"). The one change to an *existing* file with real behavioral weight is `cli/src/gate-commands.ts`'s `ownerCommand` (starting the new HTTP server) and `durable/src/store.ts`'s `DocName` addition — everywhere else, existing mechanisms (the backbone/consumer interface, the "create from seed if absent" document pattern, `readRecord`, `correlationOf`) are reused with zero modification, exactly as this row's own Provenance section requires.

## Complexity Tracking

*No Constitution Check violations to justify — table omitted.*

---

## Post-design Constitution Check (after Phase 1)

Re-evaluated against the finished `data-model.md` and `contracts/`:

- **VIII**: `contracts/web-session.md`'s own check order (Host/Origin, then secret, identical refusal either way) makes "local by default" a property of every single request this row serves, not just the page load — including the SSE connection's own opening request, closing the one gap a less careful design could have left.
- **IX**: `contracts/web-live-push.md`'s three reconnect cases (no header, valid `seq`, stale `seq`) cover every state a browser can arrive in without ever needing a poll — the full-snapshot fallback is what keeps a corrupted/cleared client state from ever becoming an error instead of a graceful resync.
- **VII**: `data-model.md §1`'s `kiln.web-session` document is the only new committed fact this row adds; `data-model.md §2`'s read model is explicitly never persisted, so there is no second record to keep consistent with the first.
- **No new violation surfaced during design.** Gate result: **PASS**, unchanged from the pre-design check.
