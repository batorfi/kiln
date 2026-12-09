# Quickstart: validating the design system on the web front door

## Prerequisites

- `kiln owner --store <path> --config-dir fixtures/kiln.config-valid` running (same start used by `kiln/packages/cli/tests/web-front-door.test.ts`'s own `startKilnOwner`), or any already-running factory.
- A browser with an OS-level light/dark appearance setting you can toggle (macOS: System Settings → Appearance; Chrome DevTools: Rendering panel → "Emulate CSS media feature prefers-color-scheme" — no toggle is ever added to the page itself, per Clarifications).

## Automated check

```sh
cd kiln
node --experimental-strip-types --test packages/web/tests/design-system.test.ts
```

Expected: all assertions pass — no raw hex outside the token blocks, every status indicator pairs a glyph and a word, every action is a native `<button>`, both a `:root` and a `prefers-color-scheme: dark` block exist and define the same set of custom properties (contracts/token-mapping.md).

## Manual validation (SC-001 through SC-006)

1. **SC-001/SC-002 (tokens, type, spacing)** — open the page in a browser. Every surface, text, and border color traces to a row in `contracts/token-mapping.md`'s light table; headings render in the display font stack (Charter or its fallback), body text in the interface font stack (Inter or its fallback) — compare against `tokens/primitive.tokens.json`'s `font.family.*`.
2. **SC-003 (status is never color alone)** — for each of a waiting gate, an idle factory, a delegated decision, a notify-worthy gate, and a risky action awaiting approval: confirm the status-pill shows both a glyph and a legible word (contracts/component-markup.md's role table), and that removing color (e.g. a browser's own grayscale filter) still leaves the state distinguishable by word and glyph shape.
3. **SC-004 (contrast registry, both modes, 0 outside pairings)** — for light mode and then dark mode (toggle via the OS/DevTools setting above, reload): for every foreground/background pairing visible on the page, confirm it is listed in `tokens/contrast.json` with `"pass": true`. No manual light/dark control exists anywhere on the page.
4. **SC-005 (components match their spec)** — every move, arm/disarm, allow/refuse, and save control is a native `<button>`; the move-bar shows one button per available move with none pre-selected or pre-focused; exactly one `button--primary` per form.
5. **SC-006 (manifest reflects first real use)** — `.specify/memory/design-system/design-system.md`'s `implementation.tokens_build` and `implementation.components` no longer read `<to be set...>`; `CHANGELOG.md` has a new entry naming this row.

## Out of scope — do not expect these to exist

- `kiln check design-system` — not built by this row (research.md R6).
- A visible light/dark toggle — switching is OS-preference-only (spec.md Clarifications).
- Any new region, screen, or token/component file.
