# Data Model: The real frontend for the full 20-screen UX

This row adds no store document, no event, no CLI command — it has no backend surface at all (plan.md's own
Constitution Check). Its only "data" is the fixture layer behind the 20 already-approved static pages.

## 1. Screen build (spec.md's own Key Entity, now file-concrete)

One file per screen under `kiln/packages/web/public/` (`s1-workshop-overview.html` … `s20-records.html`),
already built and design-approved (Clarifications). This row's own work is per screen, not a new file:

| Before (design-draft, done) | After (this row's own plan) |
|---|---|
| Literal mock content baked into the page's own markup; zero `<script>` tag | DOM nodes the page's content lives in get stable `id`/`data-*` hooks; one classic `<script>` block at the end of `<body>` calls a render function against `window.KILN_FIXTURES[...]` (research.md R2) |
| No data-source file | `data/<screen-id>.js` — one classic script per screen, assigning its fixture object onto `window.KILN_FIXTURES["<screen-id>"]` |

**S1 is the one exception to "no pre-existing real implementation":** `index.html` already ships S1 for real
(r19–r55). This row's `s1-workshop-overview.html` gets the exact same wiring as the other 19 regardless —
research.md R1's own decision is that reconciling the two is out of scope, not that S1 is skipped here.

## 2. Data-source module (spec.md's own Key Entity, now shape-concrete)

- **Per-screen fixture file**: `kiln/packages/web/public/data/<screen-id>.js`, classic script (research.md R2),
  one call: `window.KILN_FIXTURES["<screen-id>"] = { /* same shape the real channel endpoint for this screen
  already returns, or will return once that endpoint exists */ };`. Twenty of these, one per screen build.
- **Shared frame fixture file**: `kiln/packages/web/public/data/shared.js` (research.md R3) —
  `window.KILN_FIXTURES["_frame"] = { needsYouCount, feedCount, factories: [{name, state}], host: {memoryUsedGb,
  memoryTotalGb} }`, plus the one `renderFrame(data)` function every page calls to fill its nav rail.
- **Render functions**: one `render<ScreenId>(data)` function per screen, inline in that screen's own second
  `<script>` block (not a separate file — there is exactly one caller, matching `index.html`'s own
  `renderWorkshop`/`renderFactory` precedent of keeping render functions beside their one call site). Reuses
  `escapeHtml` and `statusPill` verbatim from `index.html`'s own existing helpers (copied, not imported — no
  shared JS file is loaded cross-origin or cross-page beyond `data/shared.js`, consistent with research.md R2's
  "no `import`" constraint; a future row may factor these into one shared classic script once more than one
  page needs to stay byte-identical to `index.html`'s copy, but that factoring is not required for this row's
  own FRs).

**Swap contract (FR-014, the whole point of this row):** a later row changes exactly one line per screen — the
`<script src="data/<screen-id>.js">` tag and its one call site reading `window.KILN_FIXTURES[...]` — for a real
`fetch(withSecret(path)).then(r => r.json())`. The render function, the `id`/`data-*` hooks, and every other line
of markup are untouched by that swap.

## 3. Design image (already built, unchanged by this row)

Twenty PNGs in `specs/027-real-frontend-full/ui-designs/`, one per screen, already produced and (per the user's
own "go to planning" instruction) approved. This row's own data-module wiring MUST NOT change any screen's
rendered output from what its approved PNG shows (SC-003) — the fixture objects this row writes are transcribed
from each screen's own already-approved literal content, not newly invented.

## 4. Sign-off record (already resolved, not tracked as a file)

Spec.md's own Key Entity ("pending, revised, or approved... tracked until all 20 are approved") has no dedicated
file — there is no `ui-designs/approvals.json` or similar. Tracking was conversational (per-screen approval for
S1–S3, then a batch instruction, then the user's own "go to planning" as the batch's final approval,
Clarifications). This row introduces no new tracking artifact for it; nothing here depends on one existing.

## Out of scope — confirmed, not merely omitted

No new `kiln.config/` entry, store table, event type, or CLI command. No change to `index.html` (research.md R1).
No ES module, bundler, or build step anywhere in `kiln/packages/web/public/` (research.md R2). No change to the
approved design system or experience charter beyond the already-recorded S20 amendment (FR-032).
