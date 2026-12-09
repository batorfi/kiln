# Implementation Plan: The design system wired into the web front door

**Branch**: `021-design-system-web-front-door` | **Date**: 2026-12-09 | **Spec**: [spec.md](./spec.md)

**Input**: Feature specification from `/specs/021-design-system-web-front-door/spec.md`

## Summary

`packages/web/public/index.html` is restyled with KILN's own already-approved teal-and-sand design system — hand-transcribed CSS custom properties (no build step), the status-pill component replacing every color-only badge, native `<button>`s and the approved component markup for every interactive element, and automatic light/dark switching via `prefers-color-scheme`. No region, screen, or design-system content is added; the design-system manifest's own `implementation.*` placeholders are filled in to point at the files this row actually changes.

## Technical Context

**Language/Version**: HTML/CSS/vanilla JavaScript — the same single static file, no framework, r19-r22 already ship. No new language or runtime.

**Primary Dependencies**: none new (Clarifications: no build tool). The font stack stays exactly as the primitive tokens already define it (`Charter, Bitstream Charter, Iowan Old Style, Georgia, serif` for display; `Inter, system-ui, ...` for interface) — relying on whatever the operating system already has, falling back gracefully to Georgia/serif and system-ui/sans-serif. The manifest's own still-open note ("whether Charter ships as a bundled web font or stays a system font — licence and weight check") is resolved here as: stays a system font, no bundled font file added. Bundling a font asset is a new, unresolved-licence dependency this row's own Clarifications (no new tooling) already argue against; a future row can add one if the fallback chain's visual result is judged not worth the gap.

**Storage**: N/A. This row touches no document, no event, no gate, no CLI command. It changes exactly two files: `kiln/packages/web/public/index.html` (markup and CSS) and `.specify/memory/design-system/design-system.md` + its sibling `CHANGELOG.md` (the manifest's own bookkeeping, a plain repository file, not a store document).

**Testing**: `node --test`, in a new `kiln/packages/web/tests/design-system.test.ts` — the first test file this package has ever had, now that it has real, checkable content. It reads `public/index.html` as plain text (the same static-analysis style `kiln check legacy/network/boundaries` already use) and asserts: no raw hex color or alpha-suffixed color remains outside the `:root`/dark-mode custom-property declarations; every status indicator's markup pairs a text word with a glyph; every action is a native `<button>`; both a `:root` block and a `prefers-color-scheme: dark` block define the full set of semantic custom properties. Pixel-level rendering (actual contrast, spacing, focus-ring visibility) is verified manually against the approved component specs and `tokens/contrast.json`, per the spec's own Independent Test sections — no visual-regression tooling exists in this repo and building one is out of scope.

**Target Platform**: the existing loopback web server inside `kiln owner` (r19-r21), unchanged — a browser rendering the same static page at the same route.

**Project Type**: existing TypeScript monorepo (`kiln/packages/*`); no new package. `packages/web` gains its first `tests/` directory.

**Performance Goals**: none numeric — a static re-skin of an already-small page; the PRD names no latency target for this row.

**Constraints**: no new runtime dependency or build step (Clarifications). No change to any existing element `id` or class name that the page's own JavaScript selects on (`#gate-brief-region`, `.badge`, `.move-form`, etc.) unless a component's own approved spec requires a different DOM shape at that exact spot (e.g. a status-pill needs a glyph element the current `.badge` span does not have) — where markup must change, the JavaScript that builds that markup changes with it in the same edit, never left pointing at a shape that no longer exists. `kiln check` (network, boundaries, legacy, flow, record, config) MUST continue to pass unchanged, since this row touches no backend code.

**Scale/Scope**: one 744-line static HTML file, one 30-line `<style>` block growing to hold the full token set in both modes, six already-existing regions (none added), two color modes (no new ones), one manifest file plus its CHANGELOG.

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

- **The design system is a yardstick, approved and amended only by a person** (constitution, "The design system" ¶): this row makes no addition, rename, removal, or meaning change to any token, component, pattern, or foundation — confirmed by FR-042 and SC-006. The only edit to `.specify/memory/design-system/` is filling in the manifest's own `implementation.*` placeholders and a CHANGELOG entry, which is neither an addition nor a change of meaning to the system itself. **PASS, no exception needed.**
- **Principle I (the planner drafts, a person decides) / Principle II (judges on the strongest model)**: not engaged — this row involves no planner, no draft, no judge, no model call of any kind. **N/A.**
- **Principle VI (the Roadmap gate is human-only)**: not engaged — this row changes no gate, no flow, no move. **N/A.**
- **Constitution IX (CLI/browser parity)**: not engaged in the sense of adding a new capability on one surface and not the other — this row adds no new information or action to the browser that the CLI does not already have; it only changes how the browser's existing information is *rendered*. **PASS, no exception needed.**
- **Dependencies (constitution, "Dependencies" ¶): a runtime dependency must carry its weight, be pinned, and reached through one seam.** This row deliberately adds none (Clarifications) — the gate this principle would apply to is simply not crossed. **PASS, no exception needed.**

No violations. **Complexity Tracking is empty.**

## Project Structure

### Documentation (this feature)

```text
specs/021-design-system-web-front-door/
├── plan.md              # This file
├── research.md          # Phase 0 output
├── data-model.md         # Phase 1 output
├── quickstart.md         # Phase 1 output
├── contracts/            # Phase 1 output
│   ├── token-mapping.md
│   └── component-markup.md
└── tasks.md              # Phase 2 output (/speckit-tasks, not this command)
```

### Source Code (repository root: `kiln/`)

```text
kiln/packages/web/
├── public/
│   └── index.html        # MODIFIED: <style> block rewritten against the approved tokens (light + dark);
│                          #           markup for status, buttons, cards, lists brought to the approved
│                          #           component shape; JavaScript updated only where markup it builds changes.
└── tests/                # NEW directory — this package's first tests
    └── design-system.test.ts   # NEW: static-text checks against public/index.html (no raw hex outside
                                 #      tokens, status pairs word+glyph, native <button> for every action,
                                 #      both light and dark custom-property blocks present and complete)

.specify/memory/design-system/
├── design-system.md       # MODIFIED: implementation.tokens_build / implementation.components filled in
└── CHANGELOG.md           # MODIFIED: one new entry recording the front door's first real implementation
```

**Structure Decision**: no new package, no new backend module, no change anywhere under `durable`, `director`, `record`, `contracts`, `cli`, or `server`. The entire change is contained in one existing static file plus two bookkeeping files in the design-system's own directory, with one new `tests/` directory for the `web` package — the first time that package has had anything of its own worth testing.

## Complexity Tracking

*No violations — table intentionally empty.*
