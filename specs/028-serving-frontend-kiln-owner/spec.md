# Feature Specification: Serving the 20-screen frontend through kiln owner

**Feature Branch**: `028-serving-frontend-kiln-owner`

**Created**: 2026-12-16

**Status**: Draft

**Input**: User description: "r58 — Serving the 20-screen frontend through kiln owner (kiln-v1 program, row r58). The mechanism r57's own research.md R1 explicitly left for a future row: kiln owner's own web server gains a route for every one of r57's 20 per-screen static files, not index.html alone, since a screen's own real fetch(withSecret(path)) wiring cannot run under file:// at all once it lands; and index.html's own already-real S1 implementation is reconciled with r57's separately-authored, parallel s1-workshop-overview.html, so the frontend has exactly one live front door for S1, not two. Touches no screen's own data wiring — that stays each screen-owning row's own job. Scope: PRD WEB-3 and EXP-6."

## Clarifications

### Session 2026-12-16

- Q: `kiln owner`'s own web server (`packages/server/src/http.ts`) matches requests by exact string equality against a fixed `Map` of pre-registered routes, with no wildcard or prefix matching. Should this row add that capability so one generic route can resolve any requested path against the filesystem, or register the 20 screens (and their shared assets) as ordinary, individually-known routes some other way? → A: **Enumerate `kiln/packages/web/public/` once, at `kiln owner`'s own startup, and register one ordinary route per eligible file** — the exact same moment and pattern `INDEX_HTML_PATH` already uses for `index.html`, just repeated for every `.html`, `.js`, and `.css` file found there. A request for any path not in that fixed set is a plain 404 through the existing exact-match lookup, identical to any other unknown route today. This closes path traversal as a class rather than merely checking for it: no request ever triggers a filesystem read of an attacker-influenced path, because every servable path was already decided, from a trusted list, before any request arrived. The one accepted cost: a file added under `public/` after `kiln owner` has started is not reachable until it restarts — frontend files change at implementation time, not during a live session, so this is a minor, explicitly accepted limitation, not a gap this row works around with new polling infrastructure.
- Q: `index.html` (the real, live S1 implementation since r19–r55) and `s1-workshop-overview.html` (r57's separately-authored static mock of the same screen) both exist. Once both are reachable as real URLs, which one is the actual S1 a person lands on? → A: **`s1-workshop-overview.html`'s own route redirects to `/`, which keeps serving `index.html`'s own real, live content exactly as it does today.** `index.html`'s regions (Workshop overview, Needs you, Factory live/steer, Roadmap, Feature record lookup, notifications, delegation, risky-action approvals) are each already real and live since r19–r21/r55 — far more than just S1's own content — so retiring `/` in favor of the newer static page would mean rebuilding every one of those already-shipped regions against the per-screen architecture, a materially bigger undertaking than this row's own "make it reachable" scope. The redirect is a routing decision inside `kiln owner`'s own server only: it changes no file on disk, so `s1-workshop-overview.html` still renders its own full, real mock content exactly as r57 left it whenever it is opened any other way (directly as a file, or through a plain static server, per r57's own FR-020 manual-walkthrough step) — only a request reaching it *through `kiln owner`* is redirected.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Every screen is a real URL inside a running kiln owner, not just a bare file (Priority: P1)

A person running a real `kiln owner` process can reach any of the 20 screens r57 built — and the shared stylesheet and per-screen fixture files each of them loads — at a real URL on `kiln owner`'s own port, authenticated by the same secret-token session the existing front door already requires. Nothing about this depends on opening the file directly or running a separate, generic static server.

**Why this priority**: this is the row's own reason to exist. A screen's own real `fetch(withSecret(path))` wiring (any later screen-owning row's job) cannot run at all under `file://` — it needs a real HTTP origin to call back to, and today only `index.html` has one inside `kiln owner`. Without this, no later row can ever actually flip a screen live.

**Independent Test**: start a real `kiln owner` process against a test store, request each of the 20 screens' own URLs plus `shared.css` and every file under `data/` over `kiln owner`'s own port with a valid secret, and confirm each responds with its own correct, unmodified content — then repeat one request with no secret and confirm it is refused exactly like any other route.

**Acceptance Scenarios**:

1. **Given** a running `kiln owner` process, **When** a person requests any of the 20 screens' own URLs with a valid secret, **Then** they receive that screen's own file content, byte-identical to what r57 already shipped.
2. **Given** a running `kiln owner` process, **When** a person requests `shared.css` or any file under `data/` with a valid secret, **Then** they receive that file's own content — every screen's `<link>` and `<script src>` resolve successfully once loaded this way.
3. **Given** a running `kiln owner` process, **When** any of these requests arrives with no secret, a wrong secret, or a wrong Host/Origin, **Then** it is refused exactly as any other route already is today — no screen, script, or stylesheet is reachable without the session check every other route already requires.
4. **Given** `kiln owner` has already started, **When** a file is added under `kiln/packages/web/public/` afterward, **Then** it is not reachable until `kiln owner` is restarted — an accepted, named limitation, not a defect.

---

### User Story 2 - S1 has exactly one live front door, not two (Priority: P1)

Following `s1-workshop-overview.html`'s own link — present on every one of the 20 screens' own nav-rail, as the "Factories" destination — through a running `kiln owner` lands a person on the one, real, live Workshop overview experience `index.html` already serves at `/`, never on a second, separate, static-only rendering of the same screen.

**Why this priority**: named directly in the row's own job (research.md R1 of r57): r57 deliberately left two separately-authored implementations of S1 in place, and reconciling them — without silently breaking any of `index.html`'s own other already-live regions — is this row's own, explicit responsibility.

**Independent Test**: from a running `kiln owner`, request `s1-workshop-overview.html`'s own path and confirm the response redirects to `/`; separately, open `s1-workshop-overview.html` directly as a file (no `kiln owner` involved) and confirm it still renders its own full, real mock content unchanged.

**Acceptance Scenarios**:

1. **Given** a running `kiln owner`, **When** a person requests `s1-workshop-overview.html`'s own path, **Then** they are redirected to `/`, which renders `index.html`'s own real, live content.
2. **Given** any of the 20 screens' own nav-rail, **When** a person follows its "Factories" link through a running `kiln owner`, **Then** they land on the one, real, live S1 experience — never a second, separate static rendering.
3. **Given** `s1-workshop-overview.html` opened directly as a file, or served by a plain static server with no `kiln owner` involved, **When** a person views it, **Then** it still renders its own full, real mock content exactly as r57 left it — the redirect in Scenario 1 is a `kiln owner`-only routing decision, not a change to the file itself.
4. **Given** `index.html`'s own already-live regions (Workshop overview, Needs you, Factory live/steer, Roadmap, Feature record lookup, notifications, delegation, risky-action approvals), **When** this row's own change is in place, **Then** every one of them behaves exactly as it did before this row, unchanged.

---

### User Story 3 - The new serving mechanism never serves anything beyond the intended frontend files (Priority: P2)

A request to `kiln owner`'s own web server for any path outside `kiln/packages/web/public/`, or for any file whose extension is not `.html`, `.js`, or `.css`, is refused — never served, never listed, never partially revealed.

**Why this priority**: a request-driven file server is a new kind of surface this row introduces into a codebase whose security discipline is otherwise unusually strict (a real XSS fix, strict Host/Origin parsing, a network allowlist mechanism) — this story exists so the mechanism is provably closed by construction, not merely assumed safe.

**Independent Test**: against a running `kiln owner`, attempt a parent-directory traversal path, a dotfile path, and a path with a non-allowlisted extension (e.g. a `.ts` source file under the same repository), each with a valid secret, and confirm every one receives the same plain 404 an unknown route already gets today.

**Acceptance Scenarios**:

1. **Given** a running `kiln owner`, **When** a request's path attempts to traverse outside `kiln/packages/web/public/` (e.g. a path containing `..`), **Then** it is refused with a plain 404 — never served.
2. **Given** a running `kiln owner`, **When** a request targets a file under `kiln/packages/web/public/` whose extension is not `.html`, `.js`, or `.css`, **Then** it is refused with a plain 404.
3. **Given** a running `kiln owner`, **When** a request targets a directory rather than a file, **Then** it is refused with a plain 404 — no directory listing is ever produced.

### Edge Cases

- What happens when a screen's own markup references an asset that does not actually exist under `public/` (a typo, or a stale reference)? It 404s like any other missing file — this is already structurally prevented upstream by r57's own `frontend-pages.test.ts` dead-link and fixture-existence checks, not a new case this row handles specially.
- What happens to a request for `/index.html` (the literal filename, not `/`)? It is not separately registered — `index.html` is already served at `/` by the existing route, and this row does not create a second URL for identical content, for the same reason it collapses `s1-workshop-overview.html` onto `/` rather than leaving two live URLs for one screen.
- What happens if two different files under `public/` would resolve to the same route path? Cannot occur — each file's route is its own unique relative path under `public/`, and the 20 screens' own filenames are already confirmed unique by r57's own build.

## Requirements *(mandatory)*

### Functional Requirements

**Reachability — every screen a real URL inside kiln owner (WEB-3, EXP-6)**

- **FR-001**: `kiln owner`'s own web server MUST serve every eligible file under `kiln/packages/web/public/` (the 20 screens, `shared.css`, and every file under `data/`) as a real, addressable URL at that file's own relative path, through the same running process and port `index.html`'s own route already uses — never a second server or process.
- **FR-002**: Every file this row makes reachable MUST pass through the exact same session check (Host/Origin, then secret, per `session.ts`'s existing `checkRequest`) every existing route already requires — no screen, script, or stylesheet is reachable without the same secret-token session `index.html`'s own route already needs.
- **FR-003**: The set of reachable files MUST be fixed once, at `kiln owner`'s own startup, from the files that actually exist under `kiln/packages/web/public/` at that time (Clarifications) — never resolved from a request's own path at request time.
- **FR-004**: The serving mechanism MUST only ever serve a file whose extension is `.html`, `.js`, or `.css` — no other file type, directory listing, or dotfile under `kiln/packages/web/public/` is ever reachable through `kiln owner`'s own web server.
- **FR-005**: No screen's own markup, CSS, or data-source module file MAY be modified by this row to make it reachable (r57's own FR-014) — reachability is achieved entirely by what this row adds to `kiln owner`'s own server, never by changing any already-approved screen file.

**One live front door for S1 (resolves r57's own research.md R1)**

- **FR-010**: A request to `kiln owner`'s own web server for `s1-workshop-overview.html`'s own path MUST redirect to `/`, which continues to serve `index.html`'s own real, live content — never serving `s1-workshop-overview.html`'s own static file content through `kiln owner`.
- **FR-011**: Every other screen's own real link to `s1-workshop-overview.html` (the shared nav-rail's "Factories" item, present on all 20 screens) MUST continue to work unchanged — following it through `kiln owner` MUST land a person on the one, real, live S1 experience, never on a second, separate rendering.
- **FR-012**: This redirect MUST be a routing decision inside `kiln owner`'s own web server only — it MUST NOT change `s1-workshop-overview.html`'s own file on disk, which MUST continue to render its own full, real mock content exactly as r57 left it when reached any other way (directly as a file, or through a plain static file server, per r57's own FR-020 manual-walkthrough acceptance step).
- **FR-013**: `index.html`'s own already-real regions (Workshop overview, Needs you, Factory live/steer, Roadmap, Feature record lookup, notifications, delegation, risky-action approvals) MUST be unaffected by this row — none of their behavior, markup, or routes change.

**Scope boundaries (this row's own text; other rows' territory)**

- **FR-020**: This row MUST NOT change any screen's own data-source module or wire any screen to a real `fetch()` call against a live endpoint — that stays each screen-owning row's own job (r27/r28/r33/r35/r36/r37/r39/r53/r56, per r57's own FR-014/FR-030), unlocked by this row but not performed by it.
- **FR-021**: This row MUST NOT change `index.html`'s own markup, regions, or behavior, nor rebuild or retire any of its already-live functionality in favor of the newer, static per-screen architecture.
- **FR-022**: This row MUST NOT alter the approved design system or the experience charter.

### Key Entities

- **Static route table**: the fixed set of exact-path routes `kiln owner`'s web server registers at its own startup, one per eligible file under `kiln/packages/web/public/` (extension-allowlisted), built once and never re-resolved per request.
- **Served file**: one `.html`, `.js`, or `.css` file under `kiln/packages/web/public/`, reachable at its own relative URL once `kiln owner` registers it, subject to the same session/secret check every other route already requires.
- **S1 redirect rule**: the one routing exception that sends a request for `s1-workshop-overview.html`'s own path to the real, live `/` instead of serving that file's own content.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: Every one of the 20 screens, `shared.css`, and every `data/*.js` fixture file is reachable as a real URL through a running `kiln owner` process, authenticated by the same secret-token session the existing front door already requires — **100%** of r57's own files reachable, **0** requiring a second server or a bare `file://` open.
- **SC-002**: Following `s1-workshop-overview.html`'s own link from any of the 20 screens' nav-rail, through `kiln owner`, lands on the one, real, live S1 experience — **0** cases where a person reaches a second, separate, static rendering of S1 through the real running app.
- **SC-003**: A request for any path outside `kiln/packages/web/public/`, or for any file whose extension is not `.html`/`.js`/`.css`, is refused — **0** successful responses for any such request, confirmed by an automated negative test suite covering at least a parent-directory traversal attempt, a dotfile, and a non-allowlisted extension.
- **SC-004**: None of `index.html`'s own already-live regions change behavior — its own existing test suite continues to pass unmodified.
- **SC-005**: At least one screen-owning row (the first of r27/r28/r33/r35/r36/r37/r39/r53/r56 to actually swap a fixture for a real `fetch()` call) succeeds in loading its screen through `kiln owner`'s own web server with no further serving-mechanism change required — confirmed when that row ships.

## Assumptions

- **Serving mechanism: a fixed, startup-enumerated route table, not a request-time path resolver (this author's own call — see Clarifications).** `kiln owner`'s own `startWebServer` (`packages/server/src/http.ts`) matches requests by exact string equality against a `Map` of pre-registered routes, with no wildcard or prefix matching today. Rather than add that capability — a new routing primitive, and a new per-request attack surface resolving an arbitrary path against the filesystem — this row instead walks `kiln/packages/web/public/` once at `kiln owner`'s own startup, the exact same moment and pattern `INDEX_HTML_PATH` already uses for `index.html`, and registers one additional, ordinary route per eligible file. A request for any path not in that fixed set is a plain 404 through the existing exact-match lookup, identical to any other unknown route today.
- **Only `.html`, `.js`, and `.css` files are ever served (this author's own call).** These are the only file kinds the 20 screens' own markup (r57) ever references by relative URL — confirmed by reading every screen's own `<head>`/closing `<script>` block directly. No broader allowlist is needed, and none is added.
- **S1's duplication is resolved by a redirect, not by retiring one file in favor of the other (this author's own call — see Clarifications).** `index.html`'s own regions are each already real and live for far more than just S1's own content; rebuilding them against the newer, static, per-screen architecture is a materially bigger undertaking than this row's own "make it reachable" scope, and not something r57's own FR-014 (never rebuild an already-approved screen) licenses doing to `index.html` either, since `index.html` is itself an earlier row's own already-approved, already-live artifact.
- **No existing row claims this deliverable.** Confirmed in r57's own `research.md` R1 ("reconciling the two live front doors is explicitly left to a future, not-yet-named row") and by grepping every row's own short text: none of r27/r28/r33/r35/r36/r37/r39/r53/r56 claims a serving-mechanism or `index.html`-reconciliation deliverable, only their own screen's live-data wiring.
- **This row depends only on r57 (done) and is itself a ninth direct dependency of r32 (the release row), per the roadmap.** No screen-owning row needs to complete before this one — the mechanism this row builds is generic across all 20 screens, not specific to any one screen's own data.
