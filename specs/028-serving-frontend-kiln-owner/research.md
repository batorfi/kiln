# Research: Serving the 20-screen frontend through kiln owner

## R1 — The route table is built once, at startup, from the files that actually exist

`packages/server/src/http.ts`'s `startWebServer` keeps routes in a `Map<string, Route["handle"]>` keyed by
`"METHOD path"`, matched by exact `url.pathname` string equality (`routes.get(routeKey(method, url.pathname))`)
— confirmed by reading the file directly; there is no wildcard, prefix, or pattern matching anywhere in it.
`packages/cli/src/gate-commands.ts`'s `webRoutes` function today registers exactly one file this way:
`INDEX_HTML_PATH` (resolved via `fileURLToPath(new URL("../../web/public/index.html", import.meta.url))`,
read once with `readFileSync`, served at the single hardcoded path `"/"`).

**Decision:** extend `webRoutes` to also walk `kiln/packages/web/public/` once, at the same startup moment, and
register one additional `Route` per eligible file (R2's allowlist), each at its own path (`/<relative path from
public/>`, e.g. `kiln/packages/web/public/s5-feature-record.html` → `GET /s5-feature-record.html`;
`kiln/packages/web/public/data/shared.js` → `GET /data/shared.js`). Every request still resolves through the
exact same `Map` lookup `startWebServer` already does for `/` today — no change to `http.ts`'s own routing
contract, no new matching primitive.

**Rationale:** a request-time resolver (read `url.pathname`, join it against the public directory, serve
whatever exists) would need its own path-traversal defense — normalize, reject `..`, confirm the resolved path
stays under the public root — checked on every single request. Enumerating the directory once at startup and
registering a fixed set of ordinary routes needs none of that: a request for anything not in the fixed set is
already a plain 404 through the existing exact-match lookup, the same way an unknown path is refused today.
Path traversal is closed as a class (no filesystem read is ever driven by a request's own path), not merely
checked for on each request. The precedent for walking a directory once and filtering by extension already
exists in this codebase — `packages/server/src/health/bundle.ts` and `rebuild-check.ts` both use
`readdirSync(...).filter((f) => f.endsWith(...))` for an analogous "list what's actually there, once" need.

**Alternatives considered:** (a) a generic request-time static-file route, rejected above; (b) teaching
`http.ts`'s `Route`/`startWebServer` a new prefix-matching mode, rejected as unnecessary complexity in a file
this codebase keeps deliberately small (its own header comment: "no routing framework") for a need this row can
satisfy with the existing primitive, repeated.

**Accepted limitation:** a file added under `public/` after `kiln owner` has already started is not reachable
until it restarts (the route table is built once, not re-scanned). Frontend files change at implementation
time, not during a live operator session, so this is a named, accepted cost, not a defect this row works around
with new file-watching infrastructure.

## R2 — Confirmed: exactly `.html`, `.css`, and `.js` files exist under `public/`, nothing else

`find kiln/packages/web/public -type f` (run directly against this branch) returns only three extensions —
`.css`, `.html`, `.js` — across exactly two directories (`public/`, `public/data/`). Every screen's own `<head>`
and closing `<script>` block (read directly across all 20 files) references only `shared.css` and files under
`data/*.js`, confirming nothing else is ever loaded by relative URL.

**Decision:** the extension allowlist is exactly `.html`, `.js`, `.css` — no broader list, no dotfile, no
directory listing. A request for anything else under `public/` (or for a directory rather than a file) is a
plain 404, the same refusal an unknown path already gets.

## R3 — `index.html` and `s1-workshop-overview.html` cannot both be "the" live S1

Confirmed by reading both files directly: `index.html` is one page, `<style>` inline (not `shared.css`), folding
several already-real, already-live regions — Workshop overview, Needs you, Factory live/steer, Roadmap, Feature
record lookup, notifications, delegation, risky-action approvals (r19–r21/r55) — from one SSE-fed client read
model, no real per-screen page navigation. `s1-workshop-overview.html` is a free-standing static page
(`shared.css`/`shared.js`, real `<a href="s2-needs-you.html">`-style links to the other 19 screens' own URLs, a
fixture-backed render per r57). They are genuinely different implementations of the same screen, not a single
implementation under two names.

**Decision:** `s1-workshop-overview.html`'s own route redirects (`302`) to `/`, which keeps serving `index.html`
exactly as it does today. This is the narrower of the two real options: the alternative — retiring `/` in favor
of a rebuilt `s1-workshop-overview.html` that reproduces every one of `index.html`'s own already-live regions
against the newer static/fixture architecture — is a materially bigger undertaking than this row's own "make it
reachable" scope, and not something r57's own FR-014 (never rebuild an already-approved screen) licenses doing
to `index.html` either, since `index.html` is itself an earlier row's own already-approved, already-live
artifact built across three separate, already-closed rows (r19, r20, r21/r55).

**Rationale for a redirect over, say, serving `index.html`'s own content at the `s1-workshop-overview.html`
path too:** a redirect leaves exactly one URL a person or a later row's own link ever lands on as "live,"
visible in the browser's own address bar — no silent content duplication to keep in sync, no ambiguity about
which of two identical-looking responses is canonical.

**Scope boundary, confirmed:** this decision changes no file on disk. `s1-workshop-overview.html` continues to
render its own full, real mock content exactly as r57 left it whenever it is reached any other way — opened
directly as a file, or served by a plain static server with no `kiln owner` involved (r57's own FR-020 manual
walkthrough, explicitly unaffected).

## R4 — Grounding check: no existing static-file-serving mechanism anywhere in this codebase

Grepped `packages/server/src` and `packages/cli/src` for `readdirSync`/`readdir(` directly: the only existing
uses are `health/bundle.ts` (listing `kiln.config/*.yaml` files for a diagnostic bundle) and
`health/rebuild-check.ts` (listing a factory's own `.jsonl` log chunks) — both read-and-filter-by-extension over
a config/log directory, neither serves a file back over HTTP. Confirms this row is not duplicating an existing
capability; the `webRoutes` extension (R1) is new, built from the same directory-walk idiom this codebase
already uses elsewhere for an analogous purpose.

## R5 — Not planned for: a browser's own declarative asset requests carry no secret (found during manual verification, after implementation)

R1-R4 above, and this row's own `plan.md`, assumed the existing session check (secret on every request,
`packages/server/src/session.ts`) would cover the new routes with zero new code, since every route — old and
new — resolves through the identical `checkRequest` call before any handler runs. That is true for a
hand-crafted request, which is all this row's own automated tests and manual `curl` walkthrough ever used
(matching every other row's own test style in this codebase, since nothing reachable through `kiln owner` had
ever been loaded in a real browser before this row). It is not true for a browser's own `<link
href="shared.css">`/`<script src="data/*.js">` requests: the browser issues those itself, from the markup, with
no secret appended — there is no call site in the page's own code to add one to, unlike the page's own
`fetch`/`EventSource` calls (which already read the secret out of `location.search` and append it themselves,
e.g. `index.html`'s `/events?secret=...`).

Found only by actually opening a screen (`s2-needs-you.html`) in a real browser through a real `kiln owner`:
the page rendered unstyled, with `shared.css`/`data/shared.js`/`data/s2-needs-you.js` all refused `403`.

**Decision:** `startWebServer` now sets a session cookie (`kiln_secret=<secret>`) on every request that passes
the session check, reusing cookie-reading logic (`extractSecret`) r19/r20 already built and never connected to
anything that set the cookie. A browser's own subsequent same-origin requests — including the declarative ones
above — now carry it automatically.

**Rationale:** this is the one case a cookie is the right tool, not a loophole: `checkRequest`'s own existing
rule already refuses a cookie-only secret for a state-changing request (r20, FR-029/030), so the cookie can only
ever make a *read* succeed that the query-string secret would already have authorized moments earlier on the
same page load. `SameSite=Strict` keeps it off any cross-site request, including a top-level navigation from
another origin.

**Alternatives considered:** (a) rewrite each served HTML file's own `<link>`/`<script src>` tags at serve time
to append `?secret=...` — rejected, since it would mean this row's "serve this file's own bytes, read once"
promise (data-model.md §1/§3) becomes "serve a per-request-mutated copy," breaking the byte-identical guarantee
this row's own tests check, for a problem the existing cookie machinery already solves more simply. (b) require
every screen's own markup to add inline JS that reads `location.search` and rewrites its own asset URLs before
the browser requests them — rejected as exactly the kind of screen-markup change r57's own FR-014 and this
row's own FR-005/FR-020 forbid.

**Scope note:** this crosses `plan.md`'s own stated constraint ("no new routing primitive in `http.ts`"). It is
not a new routing primitive — no new dispatch path, no new route-matching rule — but it is a change to
`packages/server/src/http.ts`, which the plan had scoped as untouched. Flagged plainly rather than made
quietly; see data-model.md §4 and the implementation report §4a for the full writeup.
