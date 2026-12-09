# Data Model: The design system wired into the web front door

This row introduces no new entity, document, or event. It gives two already-existing entities their first real referent.

## 1. Token (existing, `.specify/memory/design-system/tokens/`)

A frozen, named value at one of three tiers — primitive (raw: `color.teal.600`), semantic (a role: `action.primary`), or component (an alias: `button.primary.bg`). This row consumes every semantic and component token it needs exactly as published, in CSS custom-property form, under a name that is the token's own dotted path with `.` replaced by `-` and a `--` prefix (e.g. `color.surface.page` → `--color-surface-page`), so the mapping from a token id to its CSS variable is mechanical and never ambiguous. Two value sets exist for every semantic color token — light (the published default) and dark (`modes/dark.tokens.json`'s override) — selected by `prefers-color-scheme`, never by a third value or a per-component exception.

## 2. Design-system manifest (existing, `.specify/memory/design-system/design-system.md`)

The already-approved (`status: approved`, version 0.2.1) record naming the system's owner, its modes, and — until this row — a placeholder for where its implementation lives. This row sets two fields that have never had a real value before:

| Field | Before | After |
|---|---|---|
| `implementation.tokens_build` | `<to be set when the web front door is built — a build step turns tokens/*.json into CSS variables>` | `none — hand-transcribed CSS custom properties in kiln/packages/web/public/index.html's own <style> block (research.md R4: no build step)` |
| `implementation.components` | `<to be set — the front door's component library path>` | `kiln/packages/web/public/index.html (no separate component library — one static page's own markup and CSS, per this row's own scope)` |

No other field of the manifest changes. Its CHANGELOG gains one new entry (format matching every existing entry: What / Why / Decided by / Breaking) naming this row and recording "no product code exists yet" (0.2.0's own words) as no longer true.

## Out of scope — confirmed, not merely omitted

No new token, component, pattern, or foundation file. No new `kiln.config/` entry, store document, event type, or CLI command — this row has no backend surface at all (plan.md's own Constitution Check and Project Structure).
