# Contract: the per-screen data-source module

## File and naming

`kiln/packages/web/public/data/<screen-id>.js`, where `<screen-id>` is the screen's own HTML filename without
`.html` (e.g. `s5-feature-record.js` for `s5-feature-record.html`). Twenty files, one per screen build
(data-model.md §1). `kiln/packages/web/public/data/shared.js` is the one exception — it has no screen-id,
because it backs every screen's own nav rail (data-model.md §2), not one screen's main content.

## Shape

A classic (non-module) script — no `export`, no `import` (research.md R2: both break under `file://`). Each
screen's own file contains exactly one top-level statement:

```js
window.KILN_FIXTURES = window.KILN_FIXTURES || {};
window.KILN_FIXTURES["s5-feature-record"] = {
  // the exact JSON shape the real /record?feature=... endpoint already returns, or will return —
  // never a shape invented for the mockup alone (spec.md Clarifications)
};
```

`shared.js` follows the same pattern under the key `"_frame"`:

```js
window.KILN_FIXTURES = window.KILN_FIXTURES || {};
window.KILN_FIXTURES["_frame"] = {
  needsYouCount: 3,
  feedCount: 4,
  factories: [
    { name: "orders-api", state: "working" },
    { name: "billing", state: "waiting" },
    { name: "mobile", state: "new" }
  ],
  host: { memoryUsedGb: 41, memoryTotalGb: 64 }
};

function renderFrame(data) {
  // fills the nav rail's badge counts, factory list, and memory meter from `data`
}
```

## Load order (every screen's own `<body>`, just before `</body>`)

```html
<script src="data/shared.js"></script>
<script src="data/s5-feature-record.js"></script>
<script>
  renderFrame(window.KILN_FIXTURES["_frame"]);
  renderScreen(window.KILN_FIXTURES["s5-feature-record"]);
</script>
```

`renderScreen` (named per screen in practice, e.g. `renderFeatureRecord`) is defined inline in that same closing
`<script>` block (data-model.md §2) — not in the `data/*.js` file, which holds fixture data only, never rendering
code, so a later row's real-data swap touches only the `<script src>` line and the one `window.KILN_FIXTURES[...]`
read, never the function that builds the DOM.

## The swap a later row makes (FR-014)

```diff
- <script src="data/s5-feature-record.js"></script>
  <script>
-   renderScreen(window.KILN_FIXTURES["s5-feature-record"]);
+   fetch(withSecret("/record?feature=" + encodeURIComponent(featureId)))
+     .then(function (r) { return r.json(); })
+     .then(renderScreen);
  </script>
```

`renderScreen` itself, every `id`/`data-*` hook it reads, and every other line of the page are unchanged.

## What this contract forbids

- No `fetch(`, `XMLHttpRequest`, `import(`, or `<script type="module">` anywhere under
  `kiln/packages/web/public/` (FR-007, FR-030; enforced by this row's own test, quickstart.md).
- No fixture file whose top-level shape a later row's real endpoint cannot already produce or will not be built
  to produce (FR-006) — a fixture may be a subset (fewer rows) but never a different shape.
