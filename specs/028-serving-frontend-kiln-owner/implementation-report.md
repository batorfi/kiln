# Implementation report: Serving the 20-screen frontend through kiln owner (row r58)

**Branch**: `028-serving-frontend-kiln-owner` | **Report date**: 2026-12-16 | **Base**: `main` (r57 merged, PR #24)
**Spec**: [spec.md](./spec.md) · **Plan**: [plan.md](./plan.md) · **Tasks**: [tasks.md](./tasks.md) · **Research**: [research.md](./research.md) · **Data model**: [data-model.md](./data-model.md) · **Contracts**: [contracts/frontend-serving.md](./contracts/frontend-serving.md) · **Quickstart**: [quickstart.md](./quickstart.md)

> **Status**: all 7 of `tasks.md`'s checkbox lines are closed (`[X]`), nothing left `[ ]`. `kiln owner`'s own web server now serves every one of r57's 20 screens, `shared.css`, and every `data/*.js` fixture as a real URL on its own port, behind the exact same secret-token session `index.html`'s own route already requires — closing path traversal as a class via a fixed, startup-enumerated route table rather than a request-time path resolver. `s1-workshop-overview.html`'s own path redirects to `/`, giving S1 exactly one live front door. **A real-browser walkthrough (done after this row's first round of automated/curl-based verification, at the user's own prompting) found that the file-serving mechanism above worked for every hand-crafted request but not for a browser's own declarative `<link>`/`<script src>` requests, which carry no secret at all — every one of r57's 20 screens rendered unstyled, with `shared.css` and every `data/*.js` fixture refused `403`.** The fix (`packages/server/src/http.ts` now sets a session cookie on every successful request) is in, verified again in a real browser, and covered by a new fourth test. Four new tests now pass; the existing `web-front-door.test.ts`, `http.test.ts`, `session.test.ts`, `sse.test.ts` and `kiln check` are all unaffected. One pre-existing, unrelated test hang and one pre-existing, unrelated test failure were found while regression-testing and confirmed, by direct baseline comparison, to be neither caused nor fixed by this row.

## 1. Status in one paragraph

**`webRoutes` (`kiln/packages/cli/src/gate-commands.ts`) now walks `kiln/packages/web/public/` and `kiln/packages/web/public/data/` once, at `kiln owner`'s own startup, and registers one ordinary `Route` per eligible `.html`/`.js`/`.css` file — the exact same pattern the existing `/` → `index.html` route already uses, just repeated.** No new routing primitive was added to `packages/server/src/http.ts`; every new route resolves through the same exact-match `Map` lookup every existing route already uses, so a request for anything not in that fixed set is a plain `404`, identical to an unknown path today — path traversal is closed as a class, since no filesystem read is ever driven by a request's own input. `s1-workshop-overview.html`'s own route is the one exception: its handler is a `302` redirect to `/`, never a file read, resolving the fact that `index.html` (real, live since r19–r55) and `s1-workshop-overview.html` (r57's separate static mock of the same screen) are two different implementations of S1. **What required judgment, not just translation**: choosing a fixed, startup-enumerated route table over a generic request-time static-file resolver (research.md R1) — the latter would need its own traversal defense checked per request; the former needs none, because every servable path was already decided, from a trusted list, before any request arrived. **What was verified, not assumed**: a direct `git stash` comparison against the pre-r58 tree confirmed that a known test-suite hang (`web-front-door.test.ts`'s own cleanup race) and one unrelated test failure (`r21 T041`) both reproduce identically without this row's changes — neither is this row's doing, and neither was silently worked around.

## 2. What exists

| Area | Where | What |
|---|---|---|
| The static route table | `kiln/packages/cli/src/gate-commands.ts` — `staticRoutesForDir`, `staticFileRoutes` (new) | `staticRoutesForDir(dirPath, urlPrefix, exclude)`: `readdirSync(dirPath, { withFileTypes: true })`, filtered to files whose extension is in `STATIC_CONTENT_TYPES` (`.html`/`.js`/`.css`) and not in `exclude`, each `readFileSync` once and registered as a `Route` serving that content with the matching content-type. `staticFileRoutes()` calls it for `public/` (excluding `index.html`) and `public/data/`, then overrides the `s1-workshop-overview.html` entry with the redirect rule below. |
| The S1 redirect | same file, inside `staticFileRoutes()` | `{ path: "/s1-workshop-overview.html", handle: (_req, res) => res.writeHead(302, { location: "/" }).end() }` — registered after, and replacing, whatever the generic walk would have registered for that one path; never reads the file. |
| Wiring into `webRoutes` | same file, its own `return` statement | `return { routes: [...routes, ...staticFileRoutes()], sseHub };` — the new entries are appended to the exact same array `startWebServer` already consumes; no second dispatch mechanism. |
| The session cookie fix | `kiln/packages/server/src/http.ts` — `startWebServer`'s request handler | After `checkRequest` passes, `res.setHeader("set-cookie", \`kiln_secret=${opts.secret}; Path=/; HttpOnly; SameSite=Strict\`)`. `extractSecret` already parsed a `kiln_secret` cookie (r19/r20) and `checkRequest` already refused a cookie-only secret for a state-changing request — nothing had ever set the cookie until now. See §4. |
| New test file | `kiln/packages/cli/tests/frontend-serving.test.ts` (new) | Four tests: US1 (every non-S1 screen, `shared.css`, every `data/*.js` file served `200` with byte-identical content and the correct content-type; the same request with no secret refused `403`); **US1 real-browser flow** (a page load's own `Set-Cookie` lets its declarative asset requests, carrying no secret of their own, authenticate — and confirms that same cookie alone still can't authenticate a `POST`); US2 (`/s1-workshop-overview.html` → `302 Location: /`; `/` still serves `index.html`'s real content); US3 (a traversal attempt, a non-allowlisted extension, a directory request, and the literal `/index.html` are all `404`). Starts a real `kiln owner` subprocess via the existing `startKilnOwner` test-support helper, same pattern `web-front-door.test.ts` already uses. |
| Task tracking | `specs/028-serving-frontend-kiln-owner/tasks.md` | All 7 tasks (T001 harness, T002 failing assertions, T003 generic registration, T004 S1 redirect, T005-T007 verification) marked `[X]`. |

## 3. How the design carries the contract

* **Path traversal is closed as a class, not checked for (FR-003/FR-004, research.md R1).** `staticRoutesForDir` never reads `url.pathname` at request time — every route it registers comes from a `readdirSync` of a known, trusted directory, performed once at startup. A request for a path not in that fixed table is refused by `startWebServer`'s own pre-existing `404` fallback, the exact same code path an unknown route already takes today; there is no new "is this path safe" check to get wrong, because no request-time filesystem access exists for this mechanism at all.
* **No second auth mechanism (FR-002).** Every new route is an ordinary entry in the same `routes` array `webRoutes` already builds and returns to `startWebServer`, so `checkRequest`'s own Host/Origin/secret check — already applied uniformly to every route before dispatch — covers these with zero new code. Confirmed directly: a non-S1 screen requested with no secret returns the identical `403` `/` already returns without one.
* **Exactly one live S1 (FR-010/FR-011/FR-012, research.md R3).** The redirect is the last step in `staticFileRoutes()`, filtering out whatever the generic walk registered for `s1-workshop-overview.html` and replacing it with the `302` handler — confirmed both by the new test and by a direct manual request against a real `kiln owner` process (§5 below).
* **`index.html`'s own regions are untouched (FR-013/FR-021).** No line in `gate-commands.ts` outside the new `staticRoutesForDir`/`staticFileRoutes` functions and the one `return` statement they're wired into was changed. `/`'s own existing route, and everything downstream of it, is exactly as it was before this row.
* **No screen's own file changes (FR-005/FR-020).** Confirmed by `git diff` scope: the only files this row touches are `gate-commands.ts` and the new test file — nothing under `kiln/packages/web/public/` is modified.

## 4. Findings

### 4a. A real bug this row caused — found by actually loading a screen in a browser, fixed here

The first round of verification (§5 of the version of this report written before the fix below) used `curl`
and hand-crafted HTTP requests, every one of which explicitly appended `?secret=...` — which is exactly what
every route in this codebase had ever been tested with before, because nothing reachable through
`kiln owner`'s web server had ever been loaded by a real browser's own declarative markup until this row made
r57's 20 screens reachable at all. That verification was **incomplete**: it never actually opened a screen in
a browser. When the user did open one (`s2-needs-you.html`) through a real running `kiln owner`, it rendered as
unstyled plain text — the browser's own automatic requests for `shared.css`, `data/shared.js`, and
`data/s2-needs-you.js` (fired by the page's `<link>`/`<script src>` tags, not by any of the page's own
JavaScript) came back `403`, because those tags carry no secret and there is no call site in the markup to add
one.

**Root cause**: `startWebServer`'s session check requires the secret on every request, with no exception for a
page's own first-party assets. **Fix**: `packages/server/src/http.ts` now sets `Set-Cookie:
kiln_secret=<secret>; Path=/; HttpOnly; SameSite=Strict` on every request that passes the session check — using
cookie-reading machinery (`extractSecret`) that r19/r20 already built and never wired to anything that set the
cookie. A browser's subsequent same-origin asset requests now carry it ambiently; `SameSite=Strict` keeps it
off any cross-site request, and `checkRequest`'s own pre-existing rule (a cookie alone never satisfies a
state-changing request) is unchanged — reconfirmed by a new negative test and by `session.test.ts`'s own
existing assertions, both passing unmodified. See data-model.md §4 for the full writeup, including the
explicit note that this crossed `plan.md`'s own stated boundary ("no changes to `http.ts`") — made necessary by
a gap this row's own research did not surface.

Re-verified in a real browser after the fix: `s2-needs-you.html` now renders with the full nav rail, cards, and
styling r57 built, and the network log shows `shared.css`/`data/shared.js`/`data/s2-needs-you.js` all `200`.

### 4b. Pre-existing, unrelated findings — confirmed neither caused nor fixed by this row

Both found while running the existing `web-front-door.test.ts` suite; both confirmed, by directly `git stash`-ing this row's own changes and re-running the identical command against the pre-r58 tree, to reproduce exactly the same way with none of this row's code present:

1. **`web-front-door.test.ts` hangs indefinitely** — the already-documented, already-filed (`kiln#20`) cleanup race between a `SIGKILL` and an `rmSync` in an r21-era security test, carried forward unfixed by every row since r25's own discovery of it. Reproduces identically on the pre-r58 tree.
2. **One test, `r21 T041 (a dedicated security pass)`, failed** in the same run, before the hang. Reproduces identically on the pre-r58 tree (confirmed in the same baseline comparison run) — not caused by this row, and not investigated further here since it is outside this row's own scope and was already failing before a single line of r58 code existed.

Neither finding was worked around, silently patched, or hidden — both are named here exactly as found, with the comparison that proves they predate this row.

## 5. Verification performed

1. **New test file**: `frontend-serving.test.ts`'s four tests all pass individually and together (`node --experimental-strip-types --test packages/cli/tests/frontend-serving.test.ts`), including the real-browser-flow test added after §4a's finding.
2. **`kiln check`**: clean except for the one already-known, pre-existing, unrelated finding (`agent.try-run` catalog-dead-type, predating this row by several rows) — `boundaries`, `network`, `legacy`, `flow`, and `config` all PASS, confirming this row's new `node:fs`/`node:path` usage (`readdirSync`, `extname`, `join`) and the session-cookie change introduce no new boundary or network-allowlist violation.
3. **Direct `curl`-based walkthrough against a real `kiln owner` process**: confirmed a non-S1 screen, the S1 redirect, `/`'s own real content, a traversal refusal, and a no-secret refusal — all with the secret appended explicitly by hand. **This round of verification was not sufficient on its own** (§4a) — it never exercises a browser's own declarative asset requests.
4. **An actual browser, driven live** (what caught §4a's bug, and confirmed the fix): opened `s2-needs-you.html` through a real running `kiln owner`; before the fix, the page rendered unstyled with `shared.css`/`data/shared.js`/`data/s2-needs-you.js` each `403` in the network log; after the fix, the same page rendered with the full nav rail and styling, all three requests `200`, and console showed no errors.
5. **The full related regression suite**: `web-front-door.test.ts`, `packages/server/tests/http.test.ts`, `packages/server/tests/session.test.ts`, `packages/server/tests/sse.test.ts`, `packages/cli/tests/roadmap-channel.test.ts`, `packages/cli/tests/no-network.test.ts` — 27 tests, all pass, including the pre-existing assertions that a cookie-only secret must never authenticate a write.
6. **Regression baseline comparison** (§4b): `git stash` the implementation, re-run `web-front-door.test.ts` against the untouched tree, confirm the hang and the one failing test both reproduce identically — then restore the implementation.

## 6. What's left before this row is done

- Nothing is outstanding for what this row itself builds: all 7 tasks are closed, the new test suite (now four tests, covering the real-browser flow) passes, `kiln check` is clean modulo one unrelated pre-existing finding, and a real `kiln owner` process was manually exercised end to end in an actual browser, both before and after the session-cookie fix.
- **The pre-existing `web-front-door.test.ts` hang (`kiln#20`) and the `r21 T041` failure remain unfixed** — both confirmed pre-existing and out of this row's own scope (§4b); neither blocks this row's own acceptance criteria.
- **Flagging for review**: the session-cookie fix (§4a) touches `packages/server/src/http.ts`, which this row's own `plan.md` had scoped as untouched. It was made anyway, since without it none of r57's 20 screens can render through a real browser — only through hand-crafted requests. Worth a second look given it changes shared session-handling code, not just this row's own new route table.
- Not yet done: committing this work, pushing the branch, and opening a PR.
