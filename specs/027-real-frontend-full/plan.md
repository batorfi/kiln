# Implementation Plan: The real frontend for the full 20-screen UX

**Branch**: `027-real-frontend-full` | **Date**: 2026-12-16 | **Spec**: [spec.md](./spec.md)

**Input**: Feature specification from `/specs/027-real-frontend-full/spec.md`

## Summary

All 20 screens (`kiln/packages/web/public/s1-workshop-overview.html` … `s20-records.html`) already exist as
real, design-approved, static markup against the approved design system — the design-draft phase (spec.md
FR-010, done) and the user's own batch approval ("go to planning") close that half of this row. What remains is
FR-005/006/014's own promise: a swappable data-source module per screen, so each screen renders from fixture
data rather than literal inline text, and a later row swaps exactly one `<script src>` line for a real
`fetch(withSecret(path))` call without touching markup or render logic. Every data file is a classic
(non-module) script — `index.html`'s own r19-r55 convention, kept because an ES module or a `fetch()` of a local
file both break under `file://`, and FR-020 requires this frontend to open with zero server (research.md R2).
`index.html` itself — S1's own already-live, already-real implementation — is untouched; the new
`s1-workshop-overview.html` gets the same fixture wiring as the other 19 regardless, and reconciling the two is
explicitly a later row's job (research.md R1, correcting FR-031's own stale parenthetical).

**One call resolved by this author, not the user, flagged here and in spec.md's own Clarifications**: the nav
rail's badge counts, factory list, and memory meter, identical across all 20 pages today, are their own shared
fixture (`data/shared.js`, `window.KILN_FIXTURES["_frame"]`) rather than 20 copies of the same literal numbers —
otherwise this row would quietly reintroduce the exact hardcoded-inline problem FR-005 exists to prevent, just
in the rail instead of the main content (research.md R3).

## Technical Context

**Language/Version**: HTML/CSS/vanilla JavaScript — the same convention `index.html` (r19-r55) and the 20
already-built screens use. No new language or runtime, no TypeScript (this package has none today; its one
existing test file uses TS only for `node --experimental-strip-types`'s own type-stripping, not compilation).

**Primary Dependencies**: none new. No bundler, no framework, no npm package added to `kiln/packages/web` — the
data-source files are plain classic scripts (research.md R2), not an ES module system that would need one.

**Storage**: N/A. Twenty new `data/<screen-id>.js` files plus `data/shared.js`, each a plain JS file in the
repository, not a database, not a `kiln.config/` entry, not a store table (data-model.md).

**Testing**: `node --test`, in a new `kiln/packages/web/tests/frontend-pages.test.ts` (quickstart.md) —
static-text scans over all 20 HTML files and their `data/*.js` fixtures, the same discipline 021's own
`design-system.test.ts` already established for this package: dead-link checking across every screen's own nav
rail and content links (SC-002), a forbidden-pattern scan for `fetch(`/`XMLHttpRequest`/`import(`/
`type="module"` (FR-007/FR-030), and confirming every screen's own `<script src="data/...">` references a file
that exists. Pixel-level screen-vs-approved-PNG comparison is manual (quickstart.md step 4) — no
visual-regression tooling exists in this repo, same conclusion 021 already reached.

**Target Platform**: a browser opening `kiln/packages/web/public/*.html` directly from disk (`file://`), or
served by any static file server — explicitly NOT `kiln owner`'s own loopback server (FR-007/FR-030). `file://`
compatibility specifically is why research.md R2 rules out ES modules.

**Project Type**: existing TypeScript monorepo (`kiln/packages/*`); no new package. `packages/web/public/data/`
is the one new directory, plus a new test file in `packages/web/tests/` (which 021 already created).

**Performance Goals**: none numeric — twenty small static pages and their fixture files, no model call, no
network request of any kind once loaded (FR-007/FR-030).

**Constraints**: no new runtime dependency, no build step, no ES module, no `fetch()`/`XMLHttpRequest` anywhere
under `kiln/packages/web/public/` (FR-007/FR-030, research.md R2 — enforced by the new test). No screen's
already-approved markup is redrawn from scratch (FR-014) — the 20 HTML files gain `id`/`data-*` hooks and one
closing `<script>` block each; their existing structure, classes, and visible content stay as approved. No
change to `index.html` (research.md R1). No change to the approved design system or experience charter beyond
the already-recorded S20 amendment (FR-032).

**Scale/Scope**: 20 screen files, 20 per-screen fixture files plus one shared frame fixture file (21 new `.js`
files total), one new test file. No screen added or removed by this plan — the charter's own 20-screen scope
(spec.md Clarifications) is fixed before this plan begins.

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-checked after Phase 1 design — no violation found either pass.*

| Principle | How this row keeps it |
|---|---|
| **I** — author/judge separation | Not implicated: no new role, no artifact a model both authors and judges. This row's own "judge" is the person doing the manual walkthrough (quickstart.md), same as every design-draft approval already was. **N/A.** |
| **II** — every judge runs on the strongest model | Not implicated: no judge role, no model call anywhere in this row's own scope (FR-007/FR-030). **N/A.** |
| **III** — one lane per factory, sequential inside it | Not implicated: this row touches no factory, no lane, no scheduler. **N/A.** |
| **IV** — model affinity | Not implicated: no model loaded or swapped. **N/A.** |
| **V** — a missing person never approves | Not implicated: no gate, no settlement; the sign-off this row's own design-draft phase already used (spec.md FR-012/FR-013) was a person's explicit "go to planning," not an inferred one. **N/A.** |
| **VI** — the Roadmap gate is human-only | Not implicated: no gate, no flow, no move. **N/A.** |
| **VII** — everything is recorded | Not implicated in the constitution's own sense (domain events): this row produces no event. The commit history (one commit per batch, per the user's own "push changes always" instruction) is this row's own audit trail, same kind every prior design-draft commit already used. **N/A.** |
| **VIII** — local by default | **Reinforced.** FR-007/FR-030 (no live backend, no network request beyond static files) are this principle applied to a row that has no "remote" to even consider — local is the only option here, by construction. **PASS.** |
| **IX** — one committed state; surfaces driven by events | **Deliberately deferred, not violated.** This row's fixture data is not "state" in the constitution's sense (no committed event stream backs it) — it is a swappable stand-in a later row replaces with a real, event-driven read (FR-005/006/014). The constitution's own guarantee applies once that swap happens, not to this row's mockup layer. **N/A by design**, same reasoning spec.md's own FR-030 already gives. |
| **X** — knowledge is context, never authority | Not implicated: no knowledge page, no citation. **N/A.** |
| **XI** — a factory is portable | Not implicated: no factory. **N/A.** |
| **XII** — workshops are sovereign | Not implicated: no workshop, no gate decision. **N/A.** |

No violation requires an entry in Complexity Tracking: every new file this row adds follows an already-
established convention (`index.html`'s own classic-script, `withSecret`/`escapeHtml`/`statusPill` idiom; 021's
own static-text-scan testing style) rather than inventing a new one.

## Project Structure

### Documentation (this feature)

```text
specs/027-real-frontend-full/
├── plan.md                              # this file
├── research.md                          # Phase 0 output
├── data-model.md                        # Phase 1 output
├── contracts/                           # Phase 1 output
│   └── data-source-module.md
├── quickstart.md                        # Phase 1 output
├── checklists/requirements.md           # from /speckit-specify
├── ui-designs/                          # already built — 20 approved PNGs, unchanged by this plan
└── tasks.md                             # Phase 2 output (/speckit-tasks — not produced by this command)
```

### Source Code (repository root: `kiln/`)

```text
kiln/packages/web/
├── public/
│   ├── index.html                      # UNCHANGED (research.md R1) — S1's own already-live, already-real build
│   ├── s1-workshop-overview.html       # EXTENDED: id/data-* hooks + closing <script> block (data-model.md §1)
│   ├── s2-needs-you.html               # EXTENDED: same pattern
│   ├── …                               # EXTENDED: same pattern, for every one of s3 through s19
│   ├── s20-records.html                # EXTENDED: same pattern
│   ├── shared.css                      # UNCHANGED by this plan (already covers all 20 screens)
│   └── data/
│       ├── shared.js                   # NEW: window.KILN_FIXTURES["_frame"] + renderFrame() (data-model.md §2)
│       ├── s1-workshop-overview.js     # NEW: window.KILN_FIXTURES["s1-workshop-overview"]
│       ├── s2-needs-you.js             # NEW: same pattern
│       ├── …                           # NEW: same pattern, one file per remaining screen
│       └── s20-records.js              # NEW: same pattern
└── tests/
    ├── design-system.test.ts           # UNCHANGED — 021's own test, still scoped to index.html alone
    └── frontend-pages.test.ts          # NEW: dead-link, forbidden-pattern, and fixture-reference checks (quickstart.md)
```

**Structure Decision**: no new package, no new backend module, no change anywhere under `durable`, `director`,
`record`, `contracts`, `cli`, or `server`. The entire change is contained in `kiln/packages/web/public/` (20
already-existing HTML files extended, one new `data/` directory with 21 files) plus one new test file — the
same footprint shape 021 already used for this package, scaled to 20 screens instead of 1.

## Complexity Tracking

*No violations — table intentionally empty.*
