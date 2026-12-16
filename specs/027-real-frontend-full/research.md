# Research: The real frontend for the full 20-screen UX

## R1 — S1's own pre-existing real implementation, and what this row does with it

`kiln/packages/web/public/index.html` (860 lines, r19–r55) is still the real, live, backend-wired Workshop
overview — it already renders real data via `fetch(withSecret(path))` against a running `kiln owner`. The new
`s1-workshop-overview.html` this row built during the design-draft phase (Clarifications, Session 2026-12-16) is
a SEPARATE, newly-authored static mockup — not `index.html` renamed or merged — because the design-draft phase's
own constraint (FR-010: "no interactivity, no data-source module yet") meant every one of the 20 screens,
including S1, was drafted as pure literal markup first, matching the other 19's own build style rather than
reusing index.html's existing regions in place.

This surfaces a factual gap in FR-031 as originally written: its parenthetical ("there are none yet, since no
screen-owning row has shipped before this one") is wrong — S1 demonstrably already shipped with real data, by
r19–r55, before this row. The FR's own RULE is still right (a screen already shipped with real data is not this
row's to rebuild or re-approve); only which screen it covers was mis-stated. **Decision, this row's own call:**
`index.html` stays completely untouched. `s1-workshop-overview.html` is this row's own design-approved artifact
for the per-screen architecture (Clarifications Q1) and gets the same data-source-module wiring as the other 19
(R2 below) — but it is NOT wired to replace the running `index.html`, and reconciling the two live front doors is
explicitly left to a future, not-yet-named row. FR-031 is corrected in spec.md to name this fact rather than deny
it exists.

## R2 — The data-source module cannot be an ES module, or `file://` breaks FR-020

Spec Clarifications already fixed the module's *shape* ("one function per screen's data need, returning the
exact JSON shape the server's own channel endpoints already return... backed by static fixtures"). What was
still open is *how a screen's own script loads it*. `index.html`'s existing script (line 264) is a single classic
`<script>` IIFE — no `type="module"`, no `import`/`export`. That is load-bearing, not incidental: Chromium and
Firefox both refuse `import` of any module (and `fetch()` of a local file) from a `file://` origin under their
default CORS policy. FR-020 requires a person to "manually start the finished frontend, with no backend process
required" — read plainly, that means double-click-and-open, `file://`, zero server of any kind. An ES-module
data-source file would silently break exactly that walkthrough in the two most common browsers, while looking
correct under `kiln/packages/web`'s own dev workflow (which nobody has yet needed to open as a bare file).

**Decision:** every data-source file is a classic (non-module) script, following `index.html`'s own convention
exactly: `<script src="data/s5-feature-record.js"></script>` assigns onto one global namespace
(`window.KILN_FIXTURES["s5-feature-record"] = {...}`) rather than `export`ing anything; each screen's own small
inline `<script>` (also classic) reads that global and calls a render function that fills in the DOM. Loading a
`<script src>` from `file://` has no CORS restriction (only `fetch`/`import` do) — confirmed by `index.html`
itself already working this way today over r19–r55's own manual-acceptance history. A later row's own real
wiring swaps the `<script src="data/*.js">` tag (and the one call site that reads `window.KILN_FIXTURES[...]`)
for a real `fetch(withSecret(path)).then(r => r.json())`, reusing the exact same render function untouched — the
swap FR-005/FR-014 already promise.

## R3 — The shared frame's own data is a second, smaller contract

Every nav rail across the 20 screens carries live-looking content beyond any one screen's own main area — the
"Needs you"/"Feed" badge counts, the factory list with its state dot and label, and the host's own memory meter.
Today these are literal numbers baked into all 20 files identically (e.g. `memory 41 of 64 GB in use`,
`orders-api · working`). Per FR-005 ("a screen's data... rather than hardcoded inline in the page's own markup")
this frame content is itself data a later row would wire live — treating it as "chrome" and leaving it literal
would quietly re-introduce 20 copies of the exact hardcoded-inline problem FR-005 exists to prevent, just in the
rail instead of the main content. **Decision:** one additional, shared data file, `data/shared.js`, defines
`window.KILN_FIXTURES["_frame"]`, loaded by all 20 pages alongside each one's own screen-specific file; one
shared `renderFrame(data)` function (co-located in `data/shared.js` since it has no other caller) fills the
rail's dynamic spans. This is the one piece of this row's own data layer that is NOT one-function-per-screen —
named explicitly here because the Clarifications' "one function per screen's data need" wording could otherwise
be read as forbidding it.

## R4 — `kiln check charter`, confirmed still unbuilt

Grounding check, same discipline as 021's own R6: no file anywhere under `kiln/packages/` implements a `charter`
subcommand or any charter/wireframe-vs-shipped-screen comparison. The experience charter's own text ("the text
outline here and the drawing agree (`kiln check charter` compares them)") is a forward reference to a command
that does not exist yet. This row's own acceptance (FR-020/FR-021, SC-002) is manual and link-based, not charter-
diff-based; building `kiln check charter` is out of scope here, same as `kiln check design-system` was out of
scope for 021.

## R5 — Dead-link checking is mechanical and worth automating now

A manual grep across all 20 files' `href="s\d+-...\.html"` targets against the files actually present in
`public/` (performed by hand during the batch-review session) found zero dead links today. That check has no
judgement call in it — every target is a literal filename — so it is cheap to keep as an automated regression
test (SC-002) rather than re-done by hand after every future edit to any of the 20 files' nav rails.
