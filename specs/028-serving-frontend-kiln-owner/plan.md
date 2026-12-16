# Implementation Plan: Serving the 20-screen frontend through kiln owner

**Branch**: `028-serving-frontend-kiln-owner` | **Date**: 2026-12-16 | **Spec**: [spec.md](./spec.md)

**Input**: Feature specification from `/specs/028-serving-frontend-kiln-owner/spec.md`

## Summary

r57 built 20 real screens that today only work opened directly as a file, or through a generic static server —
never through `kiln owner`'s own real web server, which has exactly one hardcoded route (`/` → `index.html`).
This row extends `webRoutes` (`packages/cli/src/gate-commands.ts`) to walk `kiln/packages/web/public/` once at
startup and register one ordinary route per eligible file (`.html`/`.js`/`.css`), so every screen, `shared.css`,
and every fixture under `data/` becomes a real URL on `kiln owner`'s own port, behind the exact same
secret-token session every existing route already requires (research.md R1/R2). The one exception is
`s1-workshop-overview.html`'s own path, which redirects to `/` instead of serving its own file — the narrow
fix for the fact that `index.html` and `s1-workshop-overview.html` are two separately-authored implementations
of the same screen, and `index.html`'s own regions are each already real and live for far more than S1 alone
(research.md R3). No screen's own markup, CSS, or fixture content changes; no screen gets wired to real data
(spec.md FR-020) — that stays each screen-owning row's own job, unlocked by this row but not performed by it.

**One call resolved by this author, not the user, flagged here and in spec.md's own Clarifications**: the
route table is built once, at startup, from a directory walk — never a request-time path resolver — so path
traversal is closed as a class rather than merely checked for (research.md R1). The alternative (a generic
request-driven static-file route) would need its own per-request traversal defense; enumerating the fixed set
of real files once needs none, because no filesystem read is ever driven by a request's own input.

## Technical Context

**Language/Version**: TypeScript, the same `packages/server`/`packages/cli` convention this codebase already
uses (`node:fs`'s `readdirSync`/`readFileSync`, `node:http`-adjacent types already re-exported by `http.ts`). No
new language or runtime.

**Primary Dependencies**: none new. No npm package added — `readdirSync`/`readFileSync` are the same `node:fs`
calls `gate-commands.ts` already uses for `INDEX_HTML_PATH`, and `health/bundle.ts`/`rebuild-check.ts` already
use for an analogous directory walk (research.md R4).

**Storage**: N/A. No store table, no document, no event (data-model.md's own header note).

**Testing**: `node --test`, in a new `kiln/packages/cli/tests/frontend-serving.test.ts` (quickstart.md) —
starts a real web server via `startWebServer`/`webRoutes` against a test store and confirms, over real HTTP
requests, every route's status/content-type/body, the `302` redirect, the `403` refusal for a missing secret,
and `404` for a traversal attempt, a dotfile, and a non-allowlisted extension. The existing
`packages/cli/tests/web-front-door.test.ts` is re-run unmodified to confirm no existing route's behavior
changed (SC-004).

**Target Platform**: `kiln owner`'s own loopback-only (`127.0.0.1`) HTTP server, the same process and port
`index.html`'s route already runs on — explicitly not a second server, not a public-facing one (FR-001).

**Project Type**: existing TypeScript monorepo (`kiln/packages/*`); no new package. The change is contained in
`packages/cli/src/gate-commands.ts` (where `webRoutes` is defined) plus one new test file.

**Performance Goals**: none numeric — a fixed, small (~41-entry) route table built once at startup; serving a
request from it is the same in-memory `Map` lookup every existing route already uses.

**Constraints**: no change to any of the 20 screens' own files, `shared.css`, or any `data/*.js` fixture
(FR-005/FR-020). No change to `index.html`'s own routes or regions (FR-013/FR-021). No change to the approved
design system or experience charter (FR-022). No new routing primitive in `http.ts` — every new route is an
ordinary `Route` entry, built the same way the existing `/` route already is (research.md R1).

**Scale/Scope**: roughly 41 new route entries (19 screens besides S1, `shared.css`, 21 files under `data/`) plus
the one S1 redirect route, all registered inside the same `webRoutes` function. One new test file.

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-checked after Phase 1 design — no violation found either pass.*

| Principle | How this row keeps it |
|---|---|
| **I** — author/judge separation | Not implicated: no new role, no artifact a model both authors and judges. **N/A.** |
| **II** — every judge runs on the strongest model | Not implicated: no judge role, no model call anywhere in this row's own scope. **N/A.** |
| **III** — one lane per factory, sequential inside it | Not implicated: this row touches no factory, no lane, no scheduler — only `kiln owner`'s own web server startup. **N/A.** |
| **IV** — model affinity | Not implicated: no model loaded or swapped. **N/A.** |
| **V** — a missing person never approves | Not implicated: no gate, no settlement. **N/A.** |
| **VI** — the Roadmap gate is human-only | Not implicated: no gate, no flow, no move. **N/A.** |
| **VII** — everything is recorded | Not implicated in the constitution's own sense (domain events): this row produces no event — serving a static file is not a committed state change. **N/A.** |
| **VIII** — local by default | **Reinforced.** Every new route stays on `kiln owner`'s own existing loopback-only bind (`LOOPBACK_HOST`); no route this row adds widens that. **PASS.** |
| **IX** — one committed state; surfaces driven by events | Not implicated: the route table is a fixed, in-memory mapping from file to bytes, never a read of `kiln.*` state or an event-driven surface. **N/A.** |
| **X** — knowledge is context, never authority | Not implicated: no knowledge page, no citation. **N/A.** |
| **XI** — a factory is portable | Not implicated: no factory. **N/A.** |
| **XII** — workshops are sovereign | Not implicated: no workshop, no gate decision. **N/A.** |

No violation requires an entry in Complexity Tracking: the new routes follow the exact pattern the existing `/`
route already uses, built from a directory-walk idiom (`readdirSync`+filter) this codebase already uses
elsewhere (research.md R4) — nothing here invents a new mechanism.

## Project Structure

### Documentation (this feature)

```text
specs/028-serving-frontend-kiln-owner/
├── plan.md                              # this file
├── research.md                          # Phase 0 output
├── data-model.md                        # Phase 1 output
├── contracts/                           # Phase 1 output
│   └── frontend-serving.md
├── quickstart.md                        # Phase 1 output
├── checklists/requirements.md           # from /speckit-specify
└── tasks.md                             # Phase 2 output (/speckit-tasks — not produced by this command)
```

### Source Code (repository root: `kiln/`)

```text
kiln/packages/cli/
├── src/
│   └── gate-commands.ts                # EXTENDED: webRoutes() walks public/ once at startup, registers
│                                        #   one Route per eligible file + the S1 redirect (data-model.md §1-2)
└── tests/
    ├── web-front-door.test.ts          # UNCHANGED — re-run to confirm no existing route's behavior changed
    └── frontend-serving.test.ts        # NEW: contracts/frontend-serving.md's own checks (quickstart.md)

kiln/packages/web/public/               # UNCHANGED by this row — no screen, shared.css, or data/*.js file edited
```

**Structure Decision**: no new package, no new backend module, no change anywhere under `durable`, `director`,
`record`, `contracts`, `lane`, `workers`, or `knowledge`. The entire change is one function
(`webRoutes`) inside `packages/cli/src/gate-commands.ts` plus one new test file — the same minimal footprint
shape r57 used for its own `frontend-pages.test.ts`, scoped here to the server side instead of the markup side.

## Complexity Tracking

*No violations — table intentionally empty.*
