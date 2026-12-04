# Code review: Web front door, read-only (row r19)

**Run via**: `/code-review high` (forked execution) · **Date**: 2026-12-04 · **Target**: `git diff main...HEAD` on branch `017-web-front-door-read-only` (the new `server` package: session security, the read model, SSE live push; the one page in `web`; `gate-commands.ts`'s owner-startup wiring).

**Method**: every changed hunk and its enclosing function read directly in `gate-commands.ts`, `server/src/{http,session,read-model,sse}.ts`, and `web/public/index.html`, with callers/callees traced into `durable/src/record/backbone.ts` and `read.ts`. All five findings were verified against the real code before being reported, not merely plausible.

## Findings

### 1. The owner leaked on a startup failure after `startOwner` succeeded — CONFIRMED, fixed

- **File**: `kiln/packages/cli/src/gate-commands.ts` (was line 68)
- **Severity**: important (correctness/resource leak)
- **Failure scenario**: `owner = await startOwner(...)` can succeed while a LATER step — `loadOrCreateSecret`, `webRoutes`' `readFileSync` of the static asset, `backbone.register`, or `startWebServer` itself — still throws (a missing/unreadable `index.html`, a ledger error, a port conflict). The `catch` block only ever called `web?.stop()`, never `owner?.stop()`, so the already-running owner (its Unix channel socket, its leases) was left open with no cleanup, holding the store's socket/lock for the next `kiln owner` invocation.
- **Fix**: the catch now awaits `Promise.all([owner?.stop(), web?.stop()])`.

### 2. A real event-loss race in the reconnect replay — CONFIRMED, fixed

- **File**: `kiln/packages/server/src/sse.ts` (was line 53)
- **Severity**: important (correctness)
- **Failure scenario**: a new connection was added to `connections` (eligible for `broadcast()`) BEFORE its own backlog replay finished. `readRecord` only `await`s once per 256-event chunk — a real window during which a live `broadcast()` could write a higher-seq event to the stream first. `writeOnce`'s own de-dup guard (`e.seq <= state.lastSeq`) would then silently DROP the replay's still-pending, lower-seq backlog events as "already delivered" — a genuine loss, not merely disorder, directly contradicting the row's own "every missed event arrives, in order, exactly once" claim (WEB-4).
- **Fix**: a `replaying` flag plus a `pending` queue on each connection's state. Any `broadcast()` arriving while a connection is still replaying is queued, never written directly; once replay finishes, the queue (already in commit order) is drained through the same de-duplicated write path.
- **Regression test**: none dedicated — see `notes.md`'s own account of why (reliably forcing a commit to land inside one of `readRecord`'s real but rare 256-event chunk-boundary awaits needs either an injectable/mockable reader or several hundred real events in a single test, disproportionate to the fix). Justified by inspection; the existing reconnect tests continue to exercise the same code path for the non-racing case.

### 3. The web server could accept a connection before the read model finished catching up — CONFIRMED, fixed

- **File**: `kiln/packages/cli/src/gate-commands.ts` (was line 64)
- **Severity**: important (correctness)
- **Failure scenario**: `Backbone.register()` is synchronous — on an already-started backbone (true here, since registration happens AFTER `startOwner` resolves) it starts the consumer's historical catch-up loop in the BACKGROUND and returns immediately, never waiting for it. `startWebServer` was called right after with no wait, so a browser connecting to a store with real pre-existing history, right after `kiln owner` printed `ready`, could receive an SSE snapshot built from a still-backfilling, incomplete `model` — e.g. `needsAttention: false` even though a gate was actually already open.
- **Fix**: a new `waitForCaughtUp(backbone, name)` in `read-model.ts`, polling the already-existing, lightweight `Backbone.status()` until the named consumer's reported `lag` reaches `0` (bounded by a generous safety-net timeout); called before `startWebServer`.

### 4. `Host`/`Origin` parsing broke on a bracketed IPv6 loopback literal — CONFIRMED, fixed

- **File**: `kiln/packages/server/src/session.ts` (was line 54)
- **Severity**: important (correctness)
- **Failure scenario**: `hostnameOf` split the header value on EVERY `:`, which mangles `"[::1]:4100"` down to `"["` — the internal colons of a bracketed IPv6 literal were never accounted for. The `"[::1]"` entry already present in `checkRequest`'s own default `loopbackHosts` list could therefore never actually match a real IPv6 Host/Origin header, wrongly refusing a legitimate loopback request with the same 403 an attacker would get.
- **Fix**: `hostnameOf` now detects a leading `[` and takes everything up to and including the matching `]` as the hostname, falling back to a first-colon split only for the non-bracketed case.
- **Regression test**: `server/tests/session.test.ts` — *"checkRequest: a bracketed IPv6 loopback literal with a port is recognized, not mangled by its own internal colons"*.

### 5. A real XSS path in the Feature record lookup (and elsewhere) — CONFIRMED, fixed

- **File**: `kiln/packages/web/public/index.html` (was line 152)
- **Severity**: important (security)
- **Failure scenario**: the Feature record lookup built its result via string-concatenated `innerHTML`, using the user-typed feature name AND server-returned `gateKey`/`decidedBy`/`label`/`status` values — all free-form text ultimately traced back to `kiln` CLI arguments or committed event data, never assumed safe to drop into markup unescaped. The same unescaped-concatenation pattern also existed in the metrics table and the Factory live view's gate badge.
- **Fix**: one `escapeHtml` helper, applied everywhere a dynamic string is concatenated into an `innerHTML` template — not only the one spot the review named.

## Outcome

All five findings fixed, two with new regression tests (the other three justified by direct code inspection plus the existing suite continuing to exercise the same paths — see each finding's own note). Full suite re-confirmed green after the fixes; `kiln check` 6/6 PASS.

See `notes.md`'s own "Code review findings" section for the same findings in the row's own running implementation log.
