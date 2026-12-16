# Data Model: Serving the 20-screen frontend through kiln owner

This row adds no store document, no event, no CLI command, and no new store table — it is a server-startup
routing addition only (plan.md's own Constitution Check, principle IX: N/A by design). Its only "data" is the
route table itself, built once from files already on disk.

## 1. Static route table (spec.md's own Key Entity, now shape-concrete)

Built inside `webRoutes` (`packages/cli/src/gate-commands.ts`), immediately after the existing `indexHtml`
read, before `startWebServer` is called:

| Step | What happens |
|---|---|
| Walk | `readdirSync` over `kiln/packages/web/public/` and `kiln/packages/web/public/data/` (two directories total, research.md R1/R2 — no recursive walk needed, confirmed flat) |
| Filter | keep only files whose extension is `.html`, `.js`, or `.css` (research.md R2) |
| Read | `readFileSync` each kept file once, same as `INDEX_HTML_PATH` already does for `index.html` |
| Register | one `Route` per file, `{ path: "/" + <relative path from public/>, handle: (serves that file's own bytes with the correct content-type) }`, added to the same `routes` array `webRoutes` already returns |
| Content-type | `.html` → `text/html; charset=utf-8` (matching the existing `/` route's own header); `.js` → `text/javascript; charset=utf-8`; `.css` → `text/css; charset=utf-8` |

**Exclusions, by construction, not by a runtime check:** `public/index.html` itself is never re-registered at
`/index.html` (it is already served at `/` by the existing route; registering it a second time would create the
exact "two URLs, one screen" problem this row closes for S1 — research.md R3). `public/s1-workshop-overview.html`
is registered, but its handler is the redirect rule (§2 below), never its own file content.

**Fixed at startup, not reactive (research.md R1):** the walk happens once, when `kiln owner` starts. A file
added afterward is not in the table until the next restart — an accepted, named limitation.

## 2. S1 redirect rule (spec.md's own Key Entity, now shape-concrete)

One route, `GET /s1-workshop-overview.html`, registered with a handler that always responds `302 Found` with
`Location: /` — never reading `s1-workshop-overview.html`'s own file content. This is the one route in the
whole table whose handler is not "serve this file's bytes."

**What is unaffected:** `s1-workshop-overview.html`'s own file on disk is untouched; every other screen's own
`<a href="s1-workshop-overview.html">` link (the shared nav-rail's "Factories" item) needs no change — it is
the exact same relative URL, now resolved through this redirect the instant it is followed inside a running
`kiln owner` rather than a bare file.

## 3. Served file (spec.md's own Key Entity, now shape-concrete)

Every other entry in the route table (19 screens besides S1, `shared.css`, every file under `data/`) is an
ordinary `Route` whose handler writes that file's own bytes, read once at startup, with the content-type above.
Each such request still passes through `startWebServer`'s own existing session check (Host/Origin, then
secret) before the handler ever runs — no new code path around it; this row adds `Route` entries to the same
array the existing `/` route is already built from, not a second dispatch mechanism.

## Out of scope — confirmed, not merely omitted

No change to any of the 20 screens' own markup, CSS, or `data/*.js` fixture content (FR-005/FR-020). No change
to `index.html`'s own regions, routes, or behavior (FR-013/FR-021). No change to the approved design system or
experience charter (FR-022). No new `kiln.config/` entry, event type, or CLI command.
