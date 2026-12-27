# Changelog

## 0.4.0 — 2026-12-26 — motion for work, and three parts for reading and answering
- **What.** Motion may say that KILN works: a moving line, and a turning ring for a judge. New components: *track*, *comment*, *question*.
- **Why.** r63 makes a feature really go through its gates. Steps take minutes, so a person has to see whose turn it is; and documents are read and answered piece by piece.
- **Decided by.** human@batorfi, 2026-12-26, with the designs of r63 (`specs/048-the-factory-flow/design/`).
- **Breaking.** None. *gate-rail* stays for the record.

## 0.3.0 — 2026-12-26 — two colours for charts
- **What.** `color.chart.1` (teal, KILN's work), `color.chart.2` (amber, waiting for a person) and `color.chart.rest` (a neutral for what is left over), light and dark, with their contrast pairs. The same colour means the same thing in every chart.
- **Why.** r36 shows where the time of a feature went, and no token was meant for an area in a chart. The pairs were tried for light, dark and colour blindness.
- **Decided by.** human@batorfi, 2026-12-26, with the designs of r36 (`specs/047-observability/design/`).
- **Breaking.** None.

## r55 — 2026-12-09 — the front door's first real implementation
- **What.** `packages/web/public/index.html` restyled against version 0.2.1's own tokens: every raw hex/alpha color and the system-font stack replaced by CSS custom properties named after the semantic tokens (hand-transcribed, no build step); every status indicator (gate state, delegation, notification, risky-action approval) rebuilt as a status-pill, pairing a word with an `aria-hidden` glyph; every action a native `<button>` in a primary/secondary role; the move-bar is one button per move, none pre-selected; the Feature record's gate list is a gate-rail of status-pills; dark mode resolves automatically from `prefers-color-scheme`, no toggle. `implementation.tokens_build`/`implementation.components` filled in (manifest front matter).
- **Why.** "No product code exists yet" (0.2.0, below) stopped being true the moment a page implements these tokens; leaving the manifest's own placeholders unfilled after that would make the system of record quietly wrong.
- **Decided by.** This is a pure consumption of the already-approved system (no token, component, pattern, or foundation changes) — no re-approval needed at the Roadmap or Experience design gate.
- **Breaking.** None — no token, component, pattern, or foundation file renamed, removed, or changed in meaning.

## 0.2.1 — 2026-10-25 — the logo joins the system
- **What.** New logo, the *nested gates*: three arches narrowing to one, with one dot — the person — in the last; flat teal from the tokens (three tints deepening inward), Charter Bold wordmark. The ember arch is retired and archived. Brand rule 3 and the colour and imagery foundations updated: there is no separate brand colour.
- **Why.** The old mark's ember was the only place the warm palette survived; the new mark makes the logo and the interface one system, and the single dot inside the last gate says the person decides.
- **Decided by.** human@batorfi, 2026-10-25.
- **Breaking.** None for tokens. Logo files renamed or replaced under `docs/brand/`.

## 0.2.0 — 2026-10-25 — teal and sand, three faces, the first real files
- **What.** Palette changes from warm neutrals with an ember accent to *teal and sand* (accent `#0F766E`, page `#F4F1EA`, ink `#14201F`, deep-teal rail). Type changes from one system sans to three faces: Charter (display), Inter (interface), monospace. Status colours retuned for contrast; `danger` added. Dark mode defined. Tokens, contrast registry, 12 components, 5 patterns and foundations written as files.
- **Why.** Teal is calm and does not compete with amber *waiting*, the one colour a person must notice without alarm; the ember stays the brand mark's colour. Charter gives each screen's one sentence a human voice.
- **Decided by.** human@batorfi, 2026-10-25 (theme direction approved in conversation).
- **Breaking.** Every colour value changes; token ids that named the ember (`color.ember.*`) are replaced by `color.teal.*`. No product code exists yet.

## 0.1.0 — 2026-10-24 — seed (concept only)
- The implicit palette of the mockups and infographics made explicit in `docs/concepts/design-system.md` §12: warm neutrals, ember accent, one system sans. Not yet files.
