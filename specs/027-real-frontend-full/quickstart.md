# Quickstart: validating the real 20-screen frontend

## Prerequisites

- None. No `kiln owner` process, no store, no config directory (FR-007, FR-030) — that is the whole point of
  this row (User Story 1).

## Manual walkthrough (FR-020/FR-021, SC-002, SC-004) — the row's own acceptance step

1. In a file browser or terminal, open `kiln/packages/web/public/s1-workshop-overview.html` directly — a plain
   double-click, or a browser's own `file://` open, with no server of any kind running (research.md R2 is what
   makes this work: every script is classic, not a module).
2. Confirm the nav rail renders real-looking content (badge counts, factory list, memory meter) — not blank,
   not a loading state (SC-003).
3. Click every link the nav rail and the page's own content offer. Confirm each lands on the correct one of the
   other 19 screens, rendering its own real mock content, and that every screen is reachable this way from the
   home screen (SC-002) — a full walkthrough of all 20, not a sample.
4. For each screen, compare what renders against its own approved PNG in `ui-designs/` — confirm they match
   (SC-004). Any mismatch is a defect in this row's own fixture transcription (data-model.md §3), never a reason
   to change the approved PNG.

## Automated check

```sh
cd kiln
node --experimental-strip-types --test packages/web/tests/frontend-pages.test.ts
```

Expected: every one of the following holds across all 20 screen files and their `data/*.js` fixtures —

- every `href="s\d+-...\.html"` found in any screen resolves to a file that actually exists under `public/`
  (SC-002's dead-link half, automated per research.md R5);
- no screen file or `data/*.js` file contains `fetch(`, `XMLHttpRequest`, `import(`, or `type="module"`
  (FR-007/FR-030, research.md R2);
- every screen that loads a `data/<screen-id>.js` file via `<script src>` has that exact file present under
  `public/data/`, and every screen also loads `data/shared.js` (data-model.md §1-2);
- `shared.css` defines no raw hex color outside its own token-consuming rules (same discipline as 021's
  `design-system.test.ts`, scoped to this package's one shared stylesheet instead of one page's inline style).

## Out of scope — do not expect these to exist

- `kiln check charter` — not built by this row (research.md R4).
- Any change to `index.html` or its own live data (research.md R1) — `s1-workshop-overview.html` is a separate
  file; opening `index.html` itself still requires a running `kiln owner`, unchanged.
- Responsive/compact layouts below the design system's wide breakpoint (FR-033) — resize the window and expect
  horizontal scrolling, not a top-bar nav or a single-column gate brief.
- A visual-regression tool — screen-vs-PNG comparison in step 4 above is done by eye, same as 021's own contrast
  check.
