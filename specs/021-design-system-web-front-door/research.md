# Research: The design system wired into the web front door

## R1 — The current stylesheet's ad-hoc values, inventoried exactly

`kiln/packages/web/public/index.html`'s one `<style>` block (lines 7-36 as it stands before this row) is the entire surface to replace. Every color reference in it today:

| Selector | Current value | Replacement (semantic token) |
|---|---|---|
| `h2` border-bottom | `#8884` | `border.default` |
| `.badge.open` | `background: #c99a0022; color: #8a6400` | `status.wait.bg` / `status.wait.fg` |
| `.badge.idle` | `background: #22882222; color: #1a6b1a` | `status.ok.bg` / `status.ok.fg` |
| `.badge.delegated` | `background: #4444aa22; color: #3a3a9a` | `status.delegated.bg` / `status.delegated.fg` |
| `.badge.notify` | `background: #c9004422; color: #c90044` | `status.info.bg` / `status.info.fg` |
| `.badge.risky` | `background: #8a004422; color: #8a0044` | `status.wait.bg` / `status.wait.fg` (an action awaiting approval is a "waiting on you" state, the same role `open` already has — not `danger`, which is reserved for a refusal or a failure, not a pending decision) |
| `.gate-rail li`, `.needs-list li` border | `#8882` | `border.default` |
| `td, th` border | `#8882` | `border.default` |
| `.brief-part pre` background | `#8881` | `surface.sunken` |
| `body` font | `system-ui, sans-serif` | `font.family.sans` (interface) |
| `h1`, `h2` | no explicit font | `h1` → `font.family.display` (a page heading); `h2` stays `font.family.sans` (these are section labels, not the page's own one display heading — the typography foundation reserves Charter for headings, and `h2` here reads as a secondary interface label in every region, not a second display heading) |
| `.status-line`, `.up-next`, `.empty`, `.unavailable-list` | `opacity: 0.6-0.8` | `text.muted` (a real token color, not an opacity filter — opacity also dims the glyph in a status-pill, which the component spec forbids) |

No other color, font, or spacing value appears anywhere else in the page (confirmed by a full-file read, not a sample). `:root { color-scheme: light dark; }` already exists and already signals both modes to the browser — this row adds the actual custom-property values that make the signal real rather than cosmetic.

## R2 — Status markup today has no glyph, confirmed per instance

Every `.badge` span in the rendered output (`renderFactory`, `delegatedBadge`) is a single `<span class="badge X">text</span>` — one exception: `.badge.delegated` and `.badge.notify` already prepend an emoji (🤖, 🔔) to their text inside the same span, so they are closer to the status-pill shape than `.badge.open`/`.badge.idle`/`.badge.risky`, which carry no glyph at all. The approved `status-pill` component's own anatomy is "shape glyph · word · container," with the glyph `aria-hidden`; the existing emoji-prefixed badges need their emoji marked `aria-hidden="true"` (today it is read aloud by a screen reader as part of the text node) and wrapped so the glyph and word are distinguishable DOM nodes, not one run of text — the other three need a glyph added outright. A plain, high-contrast glyph set (●/✓/▲, or similar shape-coded marks already implied by the component's own "shape glyph" wording) is chosen per status role, not per literal badge name, so the SAME glyph always means the SAME status everywhere it appears (gate state, risky-approval state, and any later addition alike).

## R3 — Every action site in the page is already a `<button>` except one

A full read of the script confirms: every move, arm/disarm, allow/refuse, steer-send, save, and lookup control is already a native `<button type="submit">` or `<button type="button">` inside a `<form>` — `button.md`'s own rule (FR-020) is already met structurally everywhere in the page today. The one exception worth naming for the component-markup contract: the move-bar's `<select name="kind">` (the move choice) is a native `<select>`, not a set of individual buttons — the `move-bar` component spec's own anatomy describes a row of move buttons, not a dropdown. Converting it to one button per available move (`brief.options.available`) is in scope (FR-021/FR-022) since the component's own anatomy, not just its "no pre-selection" rule, applies; the `<select>`'s existing "no option is forced" behavior already satisfies no-pre-selection today; the conversion keeps that guarantee rather than introducing it.

## R4 — The font-delivery choice (resolved at plan time, not specify time)

The design-system manifest's own "Open" note — "whether Charter ships as a bundled web font or stays a system font (licence and weight check)" — is a technical delivery decision, not a scope or user-experience question, so it belongs to this plan rather than reopening the spec's Clarifications (which were about scope and visible behavior). Decision: stays a system font. The primitive token's own `font.family.display` value is already a fallback chain (`Charter, Bitstream Charter, Iowan Old Style, Georgia, serif`) built to degrade gracefully; bundling a font file would be this row's first new static asset and would reopen exactly the "new dependency, now with an unresolved licence" question the three specify-time Clarifications already decided against. A later row may bundle a font once the manifest's own open note is resolved by its owner; this row ships the fallback chain as-is.

## R5 — Where dark mode's values actually come from

`modes/dark.tokens.json` is a flat override of every semantic color token's value (no primitive-tier changes) — every key present in `semantic.tokens.json`'s `color` object has a same-named override here. This means the implementation is exactly two blocks of the same custom-property names: a `:root` block with the light values (the semantic tokens as published) and a `@media (prefers-color-scheme: dark) { :root { ... } }` block with the dark override values — no third mode, no per-component dark variant, and no JavaScript involved in the switch at all (confirmed: `prefers-color-scheme` is a pure CSS media feature; the existing `color-scheme: light dark` declaration already tells the browser both are supported, consistent with what r19 already shipped without knowing it would matter here).

## R6 — `kiln check design-system` and the contrast registry, confirmed absent

A repeat of the grounding check performed before writing the spec: no file anywhere under `kiln/packages/` implements a `design-system` check. `tokens/contrast.json` itself says it is "checked by `kiln check design-system`" — a forward reference to a command that does not exist. This row's own new test (`kiln/packages/web/tests/design-system.test.ts`) is deliberately narrower and different in kind: a static-text scan for literal forbidden patterns (raw hex, missing glyph markup, non-button actions), not a DTCG-aware token resolver or an automated contrast calculator. Verifying an actual color pairing against `tokens/contrast.json`'s own listed ratios is done by eye, once, against the registry's own table — the registry already lists every pairing this row uses (confirmed: every `status.*.fg`/`status.*.bg`, `text.*`/`surface.*`, and `action.primary`/`text.on-accent` pairing this row's token-mapping contract names appears in `tokens/contrast.json` with `"pass": true`).
