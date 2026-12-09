# Tasks: The design system wired into the web front door

**Input**: Design documents from `/specs/021-design-system-web-front-door/`
**Prerequisites**: plan.md, spec.md, research.md, data-model.md, contracts/, quickstart.md

**Tests**: requested by plan.md's own Technical Context (a new `kiln/packages/web/tests/design-system.test.ts`, static text-scan assertions, no new dependency). Included below, written before the implementation task each covers.

**Organization**: by user story. Every task touches one of two files — `kiln/packages/web/public/index.html` or the new test file — so most are sequential within a phase; `[P]` marks a task whose file does not collide with the task immediately before it.

## Phase 1: Setup

- [ ] T001 Create `kiln/packages/web/tests/` directory and a minimal `kiln/packages/web/tests/design-system.test.ts` with one passing placeholder test (`node --test`-shaped, imports `node:fs`/`node:assert`, reads `../public/index.html`) — this package's first test file.

**Checkpoint**: `node --experimental-strip-types --test packages/web/tests/design-system.test.ts` runs and passes (one trivial assertion).

---

## Phase 2: Foundational (blocking prerequisites)

**Purpose**: the light-mode CSS custom properties every story's rules will reference. No user story's CSS can use `var(--color-...)` before these exist.

- [ ] T002 In `kiln/packages/web/public/index.html`'s `<style>` block, add a `:root { }` rule defining every light-mode custom property from contracts/token-mapping.md's light table (color), plus the non-color block (`--font-display`, `--font-sans`, `--font-mono`, `--space-1` … `--space-12`, `--radius-sm/md/lg/pill`, `--duration-fast/base`) — values exactly as listed, no dark override yet (US4's own task).
- [ ] T003 [P] In `kiln/packages/web/tests/design-system.test.ts`, add a test asserting `:root {` exists in the stylesheet and contains every custom property name contracts/token-mapping.md's light table lists (regex per name, not full-value match — the value is re-verified by eye per quickstart.md).

**Checkpoint**: the custom properties exist and resolve; nothing in the page visibly changes yet (no selector references them).

---

## Phase 3: User Story 1 - The approved palette, type and spacing replace the ad-hoc placeholder (Priority: P1) 🎯 MVP

**Goal**: every raw hex/alpha color, the system-font stack, and every ad-hoc spacing value in the current stylesheet is replaced by a `var(--...)` reference from Phase 2.

**Independent Test**: open the page; confirm no raw hex, alpha-suffixed color, or `system-ui`/`sans-serif` literal remains in the `<style>` block outside the `:root` rule; every heading uses the display font, every other text the interface font; every gap/padding/margin is a `--space-*` value.

### Tests for User Story 1

- [ ] T004 [P] [US1] In `kiln/packages/web/tests/design-system.test.ts`, add a test that extracts the `<style>` block's text with the `:root`/dark-mode blocks stripped out, and asserts it contains no 3/6/8-digit hex color literal and no occurrence of `system-ui` or the bare word `sans-serif` outside a `var()`/`--font-*` definition.

### Implementation for User Story 1

- [ ] T005 [US1] In `kiln/packages/web/public/index.html`'s `<style>` block: `body` → `font-family: var(--font-sans)`; `h1` → `font-family: var(--font-display)`; `h2` → keep `font-family: var(--font-sans)` (research.md R1: a section label, not the page's display heading); every `border-bottom`/`border` hex (`h2`, `.gate-rail li`, `.needs-list li`, `td, th`) → `var(--color-border-default)`; `.brief-part pre` background → `var(--color-surface-sunken)`.
- [ ] T006 [US1] Same block: replace `.status-line`, `.up-next`, `.empty`, `.unavailable-list`'s `opacity: 0.6-0.8` rules with `color: var(--color-text-muted)` (no opacity — research.md R1 notes opacity would also dim a status-pill's glyph).
- [ ] T007 [US1] Same block: replace every `margin`/`padding`/`gap` literal px/rem value (`body` padding, `h1`/`h2` margins, `.gate-rail li`/`.needs-list li` padding, `td, th` padding, `.brief-part` margin, `.move-form` gap, `input, button` padding) with the nearest `--space-*` step.

**Checkpoint**: User Story 1 independently testable and done — page renders in the approved palette/type/spacing, light mode only, no status-pill or component markup changes yet.

---

## Phase 4: User Story 2 - Status is never color alone (Priority: P1)

**Goal**: every `.badge` and every notification becomes a status-pill or inline-message, pairing a word with an `aria-hidden` glyph.

**Independent Test**: find every status indicator in the six named regions (gate state, delegation armed/disarmed, notification kind, risky-action pending/allowed/refused); confirm each pairs a word and a glyph inside a status-pill, and that a grayscale read-through still distinguishes every state.

### Tests for User Story 2

- [ ] T008 [P] [US2] In `kiln/packages/web/tests/design-system.test.ts`, add a test asserting the stylesheet defines `.status-pill`, `.status-pill--wait`, `.status-pill--ok`, `.status-pill--delegated`, `.status-pill--info` rules (contracts/component-markup.md's role table), each pairing a `-bg`/`-fg` custom property pair from Phase 2.
- [ ] T009 [P] [US2] Same file, a second test asserting the JavaScript source contains `status-pill__glyph` and `status-pill__word` as sibling template fragments, and that every `status-pill__glyph` occurrence is immediately followed by `aria-hidden="true"` in the same tag.

### Implementation for User Story 2

- [ ] T010 [US2] In `kiln/packages/web/public/index.html`'s `<style>` block: replace the five `.badge*` rules with `.status-pill` (base: inline-flex, gap `--space-1`, `border-radius: var(--radius-pill)`, padding `--space-1 --space-3`) and `.status-pill--wait/--ok/--delegated/--info` (background/color pairs per contracts/component-markup.md, replacing `.badge.open`/`.badge.risky` → `--wait`, `.badge.idle` → `--ok`, `.badge.delegated` → `--delegated`, `.badge.notify` → `--info`).
- [ ] T011 [US2] Same file, `renderFactory`'s template strings: change the `gate-region` open/idle markup and the risky-approval badge markup to the status-pill shape (contracts/component-markup.md), each wrapping its glyph in `<span class="status-pill__glyph" aria-hidden="true">` and its word in `<span class="status-pill__word">`.
- [ ] T012 [US2] Same file, `delegatedBadge(decidedBy)`: rewrite its returned markup to the same status-pill shape, moving the 🤖 glyph into its own `aria-hidden` span instead of a bare text prefix.
- [ ] T013 [US2] Same file: wrap the Notifications section's informational `<p class="empty">` line in an `inline-message` (`role="status"`, `--info` treatment per `components/inline-message.md`) instead of a bare paragraph — the one `inline-message` instance the page has (FR-011).

**Checkpoint**: User Stories 1 and 2 both independently testable — tokens applied, status never color-alone.

---

## Phase 5: User Story 3 - Buttons and list items match their approved component spec (Priority: P2)

**Goal**: every button gets a primary/secondary role, the move-bar becomes one button per move, list items become cards, the Feature record's gate list becomes a gate-rail, empty regions use the empty-state treatment, focus is always visible.

**Independent Test**: every clickable action is a native `<button>` with a primary/secondary class and a visible focus ring; the move-bar shows one button per available move, none pre-selected; the Feature record's gate list shows one dot per gate; an empty region shows the empty-state treatment.

### Tests for User Story 3

- [ ] T014 [P] [US3] In `kiln/packages/web/tests/design-system.test.ts`, add a test asserting the stylesheet defines `.button--primary`/`.button--secondary` and a site-wide `:focus-visible { outline: 2px solid var(--color-focus-ring);` rule.
- [ ] T015 [P] [US3] Same file, a test asserting the JavaScript source no longer contains `<select name="kind">` (the move-bar's old dropdown) and instead contains a `class="move-bar"` block built from `brief.options.available`.

### Implementation for User Story 3

- [ ] T016 [US3] In `kiln/packages/web/public/index.html`'s `<style>` block: add `.button--primary`/`.button--secondary` (contracts/component-markup.md's button section, `--button-primary-*`/`--button-secondary-*` aliases from Phase 2) and a global `button, input, select, textarea, a:focus-visible { outline: 2px solid var(--color-focus-ring); outline-offset: 2px; }`; add `.card` (`--card-bg`, `--card-border`, `--radius-lg`).
- [ ] T017 [US3] Same file: apply `button--primary`/`button--secondary` classes to every existing `<button>` in both the static markup (`#feature-form`, `#roadmap-*-form`, `#notify-form`) and every JS-built form (`risky-form`, `steer-form`, `move-form`, `evidence-form`, `opinion-form`, `arm-form`/`arm-dismiss`, `disarm-form`), one `--primary` per form per contracts/component-markup.md.
- [ ] T018 [US3] Same file, `renderGateBrief`'s move-form: replace the `<select name="kind">` with one `<button type="submit" name="kind" value="...">` per `brief.options.available` entry (contracts/component-markup.md's move-bar section), and change the submit handler to read `ev.submitter.value` instead of `form.kind.value`.
- [ ] T019 [US3] Same file: add `class="card"` to `.needs-list li` and `.up-next li` (replacing their `border-bottom` rule, already pointed at `var(--color-border-default)` from T005, with the `.card` treatment from T016).
- [ ] T020 [US3] Same file, the Feature record's `data.gates.forEach` rendering (in the `#feature-form` submit handler): rebuild its `<li>` list as a `gate-rail`-shaped row of dots (one `<span class="status-pill status-pill--<role>">` per gate, role derived from `g.decision`/`g.decidedBy` the same way `renderFactory`'s gate badge already is) instead of a plain text `<li>`.
- [ ] T021 [US3] Same file: for every region's existing `<p class="empty">` fallback (`.empty` already restyled to `--color-text-muted` in T006), add a shared `.empty-state` style (`components/empty-state.md`: centered, muted, no change to the existing markup/class — a styling-only pass, since every empty-state fallback already exists structurally).
- [ ] T022 [US3] Same file: add `transition: background-color var(--duration-fast), color var(--duration-fast)` to `.button--primary`, `.button--secondary`, and `.status-pill`, plus `@media (prefers-reduced-motion: reduce) { *, *::before, *::after { transition-duration: 0ms !important; } }` (`foundations/motion.md`).

**Checkpoint**: User Stories 1-3 independently testable — tokens, status, and every component match their approved spec, in light mode.

---

## Phase 6: User Story 4 - Dark mode works automatically (Priority: P2)

**Goal**: the same custom property names resolve to `modes/dark.tokens.json`'s values under `prefers-color-scheme: dark`, with zero markup or JavaScript change.

**Independent Test**: toggle the OS/DevTools light/dark preference, reload each time (and once without reloading, live); every token-driven color switches; a status-pill's text stays readable against its own container in both modes.

### Tests for User Story 4

- [ ] T023 [P] [US4] In `kiln/packages/web/tests/design-system.test.ts`, add a test asserting the stylesheet contains `@media (prefers-color-scheme: dark)` wrapping a `:root { }` block that redefines every custom-property name the light `:root` block (T002) defines — same name set, by regex extraction and set comparison, not value comparison.

### Implementation for User Story 4

- [ ] T024 [US4] In `kiln/packages/web/public/index.html`'s `<style>` block, add `@media (prefers-color-scheme: dark) { :root { ... } }` with every color custom property from contracts/token-mapping.md's dark block, same names as T002's light block. No non-color custom property (font/space/radius/duration) changes between modes, so none is repeated here.

**Checkpoint**: all four P1/P2 user stories independently testable — the page is fully re-skinned in both modes with no markup difference between them.

---

## Phase 7: User Story 5 - The design system's own record reflects its first real use (Priority: P3)

**Goal**: the manifest stops claiming its own implementation is unset.

**Independent Test**: read `.specify/memory/design-system/design-system.md`; `implementation.tokens_build`/`implementation.components` name real paths; `CHANGELOG.md`'s newest entry names this row.

- [ ] T025 [US5] In `.specify/memory/design-system/design-system.md`'s front matter, set `implementation.tokens_build` and `implementation.components` to the values in data-model.md §2's table (both naming `kiln/packages/web/public/index.html`, with `tokens_build` also stating "no build step").
- [ ] T026 [US5] In `.specify/memory/design-system/CHANGELOG.md`, add a new entry above `## 0.2.1` (same What/Why/Decided by/Breaking format as every existing entry) recording that the web front door (r55) is the system's first real implementation, listing what changed (tokens, status-pill, components, dark mode) and that "no product code exists yet" (0.2.0's words) is no longer true.

**Checkpoint**: all five user stories independently testable and done.

---

## Phase 8: Polish & Cross-Cutting Concerns

- [ ] T027 Run `node --experimental-strip-types --test packages/web/tests/design-system.test.ts` from `kiln/`; all tests (T003/T004/T008/T009/T014/T015/T023) pass.
- [ ] T028 Run the full quickstart.md manual validation (SC-001 through SC-006) in a real browser against a running `kiln owner`, in both OS light and dark preference.
- [ ] T029 Run `kiln check` (network, boundaries, legacy, flow, record, config) from `kiln/` and the existing `packages/cli/tests/web-front-door.test.ts` — both MUST still pass unchanged (plan.md's own Constraints: this row touches no backend code).

---

## Dependencies & Execution Order

- **Setup (T001)** → **Foundational (T002-T003)**, which blocks every user story (nothing can reference `var(--color-...)` before T002 exists).
- **US1 (T004-T007)** has no dependency on US2-US5 beyond Foundational — it is the MVP slice.
- **US2 (T008-T013)** depends on Foundational only; independent of US1 in principle, but done second since it reuses the same `<style>` block edits US1 just made (file-level sequencing, not a logical dependency).
- **US3 (T014-T022)** depends on Foundational; T018's move-bar button conversion and T020's gate-rail both read `brief`/`g` shapes already present before this row — no dependency on US1/US2's own edits beyond sharing the same file.
- **US4 (T023-T024)** depends on Foundational (same custom-property names) but is otherwise independent — it could be done immediately after T002 and before US1-3, since it only adds a second value set for names that already exist. Ordered last among the P1/P2 stories here only because verifying "every color switches" is clearer once every selector already uses a `var()` (post-US1-3).
- **US5 (T025-T026)** depends on US1-US4 being done (data-model.md: "nothing true to record" before then) — touches a different file (the manifest), so it is the only phase with zero file overlap with Phases 2-6.
- **Polish (T027-T029)** depends on every prior phase.

## Implementation Strategy

**MVP first**: T001-T007 (Setup, Foundational, US1) ships a page in the approved palette/type/spacing — already the bulk of EXP-6's own acceptance line. Each subsequent phase (US2 → US3 → US4 → US5) is a strict visual/bookkeeping increment on the same file; stop and validate with quickstart.md after any phase.
