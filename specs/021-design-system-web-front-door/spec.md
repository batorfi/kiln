# Feature Specification: The design system wired into the web front door

**Feature Branch**: `021-design-system-web-front-door`

**Created**: 2026-12-09

**Status**: Draft

**Input**: User description: "r55 — The design system wired into the web front door (kiln-v1.x program, row r55). KILN's own approved teal-and-sand tokens, typography and status colours (docs/concepts/design-system.md) actually used by packages/web/public/index.html's already-built screens and regions (workshop overview, factory live view, gate brief, delegation, notifications, risky-action approvals), replacing the ad-hoc placeholder CSS r19, r20 and r21 shipped with; no new screens, regions or design-system content — only the already-approved system applied to what is already built. Scope: PRD EXP-6 (Must)."

## Clarifications

### Session 2026-12-09

- Q: The design system's own concept doc (§4.4) mentions a token→CSS build step "where a factory's stack has one." KILN's own manifest CHANGELOG says no product code exists against these tokens yet. Should this row introduce a build step that turns the DTCG token JSON into CSS at build time, or hand-transcribe the (small, finite, already-frozen) token values directly into CSS custom properties in the page itself? → A: **Hand-transcribe, no build step.** A build tool is a new runtime dependency under the constitution's own Dependencies rule (pinned, a recorded decision, reached through one seam) — disproportionate for turning a few dozen frozen token values into CSS variables in a ~750-line static page. The concept doc frames a build step as optional, for a stack that already has one; KILN's web front door has none. CSS custom properties, named after the semantic tokens, hand-transcribed once from the DTCG source and kept in sync by eye (there is no token churn to track — the tokens are frozen at 0.2.1), are this row's whole delivery mechanism. A future row may add a build step if the token set starts changing often enough to justify one.
- Q: The design system's layout foundation specifies a fixed 200px nav rail as part of KILN's own interface structure. The current page has no rail at all — it is a single scrolling column of stacked sections. Does this row introduce the rail now, or restyle the existing single-column structure in place? → A: **Restyle in place; no rail.** The row's own text is explicit and already decided this: "no new screens, regions or design-system content — only the already-approved system applied to what is already built." A persistent navigation rail is new structural chrome, not a token or a color — introducing one is exactly the kind of change the row's own words exclude. The layout foundation's rail is the target for whichever later, structural row reorganizes the page into the experience charter's full screen map (S1–S7); this row re-skins the page that exists today, in its current single-column shape.
- Q: The manifest commits KILN's design system to both a light and a dark mode. Does this row add a visible light/dark toggle control to the page, or rely only on the operating system's own preference? → A: **OS preference only, no toggle control.** A toggle is new interactive chrome the row's own text does not call for, and the page needs no state to remember which mode a person chose — reading `prefers-color-scheme` and switching the CSS custom properties' values accordingly is the whole mechanism. Should a later row decide a manual override earns its keep, it can add one without this row's own work needing to change.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - The approved palette, type and spacing replace the ad-hoc placeholder (Priority: P1)

Today every screen in the web front door is styled with raw hex colors (some with hand-picked alpha suffixes), the system font, and spacing values picked per element. After this row, every one of those values is gone, replaced by KILN's own approved sand/teal/ink palette, the Charter/Inter type pair, and the 4px spacing scale — the same tokens `.specify/memory/design-system/tokens/` already defines and a person already approved.

**Why this priority**: this is the row's own acceptance line, the bulk of EXP-6, and the precondition for every other story below — a status pill or a button built from the right component spec still looks ad-hoc if the color under it is not one of the approved tokens.

**Independent Test**: open the workshop overview, factory live view, gate brief, delegation, notifications and risky-action-approval regions; confirm no raw hex color, alpha-suffixed color, or system-ui font reference remains in the page's stylesheet outside the token definitions themselves, and that every color, type size, and spacing value traces to a named token.

**Acceptance Scenarios**:

1. **Given** the page as shipped by r19, r20, r21 and r22, **When** this row's styling is applied, **Then** every background, text, and border color in every region is one of the approved semantic tokens (`surface.*`, `text.*`, `action.*`, `status.*`) — never a literal hex value outside the token definitions.
2. **Given** a heading or label anywhere in the page, **When** this row's styling is applied, **Then** it uses Charter (headings only) or Inter (interface text) per the typography foundation, never the system font stack the page ships with today.
3. **Given** any gap, padding, or margin anywhere in the page, **When** this row's styling is applied, **Then** its value is one of the foundation's spacing scale steps (4/8/12/16/20/24/32/40/48px), not an arbitrary value chosen per element.
4. **Given** the page's existing JavaScript that adds or removes a status/state class (e.g. toggling `.badge.open`) to reflect live data, **When** this row's styling is applied, **Then** that JavaScript keeps working unchanged — only what CSS backs each class name changes, never the class names or the script that sets them.

---

### User Story 2 - Status is never color alone (Priority: P1)

Every place the page currently shows state by color alone — a gate's open/waiting/settled badge, a delegation's armed/disarmed indicator, a notification's kind, a risky action's pending/allowed/refused state — gets a word and a glyph alongside the color, using the approved status-pill component. Nothing in the front door can be read correctly by color alone anymore.

**Why this priority**: `foundations/color.md` makes this a hard rule of the approved system, not a style preference, and it is the clearest accessibility gap in the page as it exists today — every other visual change is a refinement, this one is a correctness gap being closed.

**Independent Test**: find every status indicator in the six named regions; confirm each pairs a status word with a glyph inside a status-pill container, and that covering the page in grayscale (removing color entirely) leaves every status still distinguishable by its word and glyph alone.

**Acceptance Scenarios**:

1. **Given** a gate's state (open, waiting, settled) anywhere it is shown, **When** this row's styling is applied, **Then** it is rendered as a status-pill with a status word and a glyph, using the `status.{wait,ok,delegated,info,danger}` tokens' color pairing — never a colored badge with no accompanying word.
2. **Given** the delegation region's armed/disarmed state, **When** this row's styling is applied, **Then** it uses the same status-pill treatment as every other status in the page — one consistent component, not a second, bespoke indicator.
3. **Given** a notification's kind (info, ok, waiting, danger) in the notifications region, **When** this row's styling is applied, **Then** it is rendered through the `inline-message` component, carrying the correct `role="status"` or `role="alert"` per its own spec.
4. **Given** a risky action awaiting a decision (allow/refuse), **When** this row's styling is applied, **Then** its pending/allowed/refused state is shown as a status-pill, matching every other status indicator in the page.

---

### User Story 3 - Buttons and list items match their approved component spec (Priority: P2)

Every button, move choice, and list-style item in the six named regions — the move-bar's choices, a needs-you-item, a gate-card or gate-rail's dots, a card, a chip, an empty-state message — is rebuilt to the approved component spec's own anatomy, states, and focus treatment, replacing today's ad-hoc markup and styling for the same controls.

**Why this priority**: this is the largest remaining visual surface after tokens (User Story 1) and status (User Story 2) are in place, and it is what makes the page's controls behave and look consistent with each other rather than each screen inventing its own button or list-item style.

**Independent Test**: for each component the approved system specifies that the page actually uses (button, card, chip, gate-card, gate-rail, move-bar, needs-you-item, inline-message, empty-state), compare the rendered markup and its default/hover/focus/disabled states against that component's own spec file; confirm every native `<button>` shows a visible 2px focus ring on keyboard focus.

**Acceptance Scenarios**:

1. **Given** any clickable action in the page (a move, an arm/disarm, an allow/refuse decision), **When** this row's styling is applied, **Then** it is a native `<button>` styled per the `button` component spec (verb-first label, primary/secondary/danger/quiet variant matching its own consequence), not a styled `<a>`, `<div>`, or other non-button element.
2. **Given** the gate brief's move-bar, **When** this row's styling is applied, **Then** no move choice is ever pre-selected, matching the `move-bar` component's own rule.
3. **Given** a list of open gates or needs-you items, **When** this row's styling is applied, **Then** each item matches the `gate-card`/`gate-rail` or `needs-you-item` component's own anatomy (including a gate-rail's one dot per gate, shaped and worded by state).
4. **Given** a region with nothing to show (e.g. no open gates, no notifications), **When** this row's styling is applied, **Then** it uses the `empty-state` component rather than an empty, unstyled gap or a raw placeholder string.
5. **Given** any interactive element in the page, **When** it receives keyboard focus, **Then** a visible focus ring matching the approved system's own spec is shown — never removed or left to the browser's inconsistent default.

---

### User Story 4 - Dark mode works automatically (Priority: P2)

The page honors the operating system's light/dark preference without any visible toggle control: every token-driven color switches correctly between `modes/light.tokens.json` and `modes/dark.tokens.json`'s values, and the page remains fully readable, with correct contrast, in both.

**Why this priority**: the design system's own manifest names both modes as supported, not optional (`modes: [light, dark]`), so shipping only one mode would leave the system half-wired — but it is still secondary to getting the tokens, status treatment, and components right in at least one mode first.

**Independent Test**: set the operating system to light, then to dark, reloading the page each time with no other change; confirm every surface, text, and status color switches to the matching mode's token value, with no manual control anywhere on the page, and that status-pill text remains readable against its container in both modes.

**Acceptance Scenarios**:

1. **Given** the operating system is set to light mode, **When** the page loads, **Then** every token-driven color uses `modes/light.tokens.json`'s values.
2. **Given** the operating system is set to dark mode, **When** the page loads, **Then** every token-driven color uses `modes/dark.tokens.json`'s values, with no separate dark-mode markup — only the token values resolved differently.
3. **Given** the page is open and the operating system's preference changes live, **When** the change happens, **Then** the page's colors follow without a reload, since nothing but the resolved CSS custom property values differs between modes.
4. **Given** either mode, **When** a status-pill, button, or any text is rendered, **Then** its foreground/background pairing is one of the approved system's own pairings for that mode — never a color combination the approved tokens do not define.

---

### User Story 5 - The design system's own record reflects its first real use (Priority: P3)

The design-system manifest's `implementation.tokens_build` and `implementation.components` fields, still placeholders today ("to be set when the web front door is built"), are filled in to name the web front door's actual files, and the manifest's CHANGELOG gets an entry recording that the front door now implements version 0.2.1 of the system.

**Why this priority**: it is bookkeeping, not visible to anyone using the page, and depends on every other story already being done before there is anything true to record — but leaving the manifest's placeholders unfilled after real code exists against it would make the system of record quietly wrong the moment this row ships.

**Independent Test**: after the page is restyled, read the manifest; confirm `implementation.tokens_build` and `implementation.components` name real, current paths under `packages/web/public/`, and that the CHANGELOG's newest entry names this row and what changed.

**Acceptance Scenarios**:

1. **Given** the web front door now implements the approved tokens and components, **When** the manifest is read, **Then** `implementation.tokens_build` and `implementation.components` no longer say "to be set" — each names the actual file(s) implementing it.
2. **Given** the manifest is updated, **When** its CHANGELOG is read, **Then** the newest entry names this row and describes the change as the front door's first real implementation against the system — not a silent, unrecorded edit.
3. **Given** this is a pure consumption of an already-approved system (Assumptions), **When** the manifest is updated, **Then** no token, component, pattern, or foundation file is renamed, removed, or changed in meaning — only the `implementation.*` pointers and the CHANGELOG move.

---

### Edge Cases

- A region's markup uses a raw hex color or ad-hoc class name this row's own pass misses: the independent test for User Story 1 is a full-page sweep, not a per-region sample, so completeness is checked by scanning every region's rendered styles, not by trusting the list of named regions to be exhaustive.
- A status pairing (foreground on background) a person reads as hard to tell apart: the approved contrast registry (`tokens/contrast.json`) is this row's own yardstick for anything it actually uses; no automated `kiln check design-system` exists yet (explicitly out of scope, see Assumptions) to catch a pairing outside it, so a visual read-through against the registry is this row's own verification step.
- A future row adds a new screen or region after this one ships: it inherits the same tokens and components as a matter of course — this row is what makes that the default going forward, not a one-time exception.
- The operating system is set to a forced-colors or high-contrast mode beyond plain light/dark: this row's own scope is the two modes the manifest names (light, dark); a forced-colors mode is not a documented mode of the approved system today and is out of scope here.
- The manifest's `implementation.*` fields are edited by a person at the same time as this row's own work: it is a single, person-approved file like the charter or any `kiln.config/` file — a plain sequential edit, not a concurrent-write path with its own exactly-once mechanism, so the normal "last edit wins, nothing silently discarded" rule for a hand-edited repository file applies, not a durable-store command's.

## Requirements *(mandatory)*

### Functional Requirements

**Tokens, type and spacing (EXP-6)**

- **FR-001**: Every background, text, border, and status color in `packages/web/public/index.html`'s six named regions (workshop overview, factory live view, gate brief, delegation, notifications, risky-action approvals) MUST be expressed through CSS custom properties named after, and valued from, the approved semantic tokens (`.specify/memory/design-system/tokens/semantic.tokens.json`) — never a literal hex value, and never an alpha-suffixed color, outside the token definitions themselves.
- **FR-002**: Every heading and body of interface text in the page MUST use the approved typography foundation's type pair — Charter for headings only, Inter for interface text, monospace for ids/paths/hashes — replacing the page's current system-font stack.
- **FR-003**: Every gap, padding, and margin in the page MUST be one of the spacing foundation's named scale steps (4/8/12/16/20/24/32/40/48px), never an arbitrary per-element value.
- **FR-004**: This row MUST introduce no build tooling to produce the CSS custom properties (Clarifications) — the token values are hand-transcribed once from the DTCG source files into the page's own stylesheet.
- **FR-005**: Existing JavaScript that sets or removes a status/state class to reflect live data MUST continue to work unchanged after this row — only the CSS backing each class name changes, never the class names or the code that sets them.

**Status is never color alone (EXP-6, `foundations/color.md`)**

- **FR-010**: Every status indicator in the six named regions (a gate's state, a delegation's armed/disarmed state, a notification's kind, a risky action's pending/allowed/refused state) MUST be rendered as a status-pill — a word and a glyph inside a container — using the approved `status.{wait,ok,delegated,info,danger}` token pairing; a status shown by color with no accompanying word MUST NOT remain anywhere in the page.
- **FR-011**: A notification's kind MUST be rendered through the approved `inline-message` component, carrying the `role="status"` or `role="alert"` attribute its own spec names for that kind.

**Components match their approved spec (EXP-6)**

- **FR-020**: Every clickable action in the page MUST be a native `<button>` element styled per the approved `button` component's variants (primary/secondary/danger/quiet), chosen by the action's own consequence — never a styled non-button element standing in for one.
- **FR-021**: The gate brief's move choices MUST follow the approved `move-bar` component's own rule that no choice is ever pre-selected.
- **FR-022**: A list of open gates or needs-you items MUST follow the approved `gate-card`/`gate-rail` or `needs-you-item` component's own anatomy, including a gate-rail's one dot per gate shaped and worded by that gate's state.
- **FR-023**: A region with nothing to show MUST use the approved `empty-state` component rather than an unstyled gap or a raw placeholder string.
- **FR-024**: Every interactive element MUST show a visible focus ring matching the approved system's own focus-ring spec on keyboard focus, never relying on an inconsistent browser default and never removing focus styling.

**Dark mode (EXP-6, the manifest's own `modes: [light, dark]`)**

- **FR-030**: The page MUST resolve every token-driven color from `modes/light.tokens.json` when the operating system is set to light, and from `modes/dark.tokens.json` when set to dark, using the OS's own preference signal (`prefers-color-scheme`) — with no manual toggle control added to the page (Clarifications).
- **FR-031**: A live change in the operating system's light/dark preference, while the page is open, MUST be reflected without a page reload, since only the resolved value of each CSS custom property differs between modes, never separate markup per mode.
- **FR-032**: Every status-pill, button, and text foreground/background pairing MUST remain one of the approved system's own pairings for the active mode in both light and dark.

**The manifest's own record (housekeeping, not visible in the UI)**

- **FR-040**: The design-system manifest's `implementation.tokens_build` and `implementation.components` fields MUST be updated from their current placeholder values to name the actual file(s), under `packages/web/public/`, implementing the tokens and components respectively.
- **FR-041**: The manifest's CHANGELOG MUST gain a new entry naming this row and recording that the web front door now implements version 0.2.1 of the design system.
- **FR-042**: This row MUST NOT rename, remove, or change the meaning of any existing token, component, pattern, or foundation file — only the manifest's `implementation.*` pointers and its CHANGELOG move.

### Key Entities

- **Design-system manifest**: the already-approved, versioned record (`.specify/memory/design-system/design-system.md`, version 0.2.1) naming the system's owner, its modes, and where its implementation lives — this row is the first to give its `implementation.*` fields a real value.
- **Token**: an already-approved, frozen named value (primitive, semantic, or component tier) this row consumes as-is, never redefines; every color, type, and spacing decision in the page traces to one.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: **0** raw hex colors, alpha-suffixed colors, or system-font references remain anywhere in the page's stylesheet outside the token definitions themselves, across all six named regions.
- **SC-002**: **100%** of status indicators across the six named regions pair a word with a glyph — **0** status signals readable by color alone, confirmed by a grayscale read-through of every region.
- **SC-003**: **100%** of buttons, move choices, and list-style items in the six named regions match their approved component's anatomy and states (default, hover, focus, disabled where applicable), spot-checked against each component's own spec file.
- **SC-004**: **100%** of foreground/background pairings shown by the page, in both the operating system's light and dark preference, are pairings listed in the approved contrast registry (`tokens/contrast.json`) — **0** pairings outside it, and **0** manual controls added to switch between the two preferences.
- **SC-005**: The design-system manifest's `implementation.*` fields and CHANGELOG are updated in the same change that wires the tokens — **0** drift between what the manifest claims and what the code actually does, checked the moment this row ships.
- **SC-006**: **0** new tokens, components, patterns, foundations, screens, or regions are introduced by this row — confirmed by a diff showing no file under `.specify/memory/design-system/` changed except the manifest and its CHANGELOG, and no file under `packages/web/public/` adding a region beyond the six already named.

## Assumptions

- **The design system is already approved for KILN's own use (confirmed, not assumed)**: the manifest's `status: approved` (2026-12-04, DSN-12 resolved) means this row applies an existing, final system — it does not seek approval for any token, component, or pattern, and introduces none of its own (constitution: additions only at Experience design, renames/removals/meaning changes only at the Roadmap gate — this row does neither).
- **No build step is introduced (decided, see Clarifications)** — the token values are hand-transcribed into CSS custom properties; a future row may add a build step if token churn ever makes one worth its own dependency, pinning, and seam.
- **No navigation rail is introduced (decided, see Clarifications)** — the layout foundation's fixed rail is a later, structural row's work; this row restyles the existing single-column page in place.
- **No manual light/dark toggle is introduced (decided, see Clarifications)** — the page follows the operating system's own preference only.
- **Building `kiln check design-system` (PRD EXP-2) is out of scope.** It does not exist anywhere in the codebase today, this row depends only on r21 (not on any checker-building row), and building a DTCG-parsing, contrast-verifying checker is substantial, unrelated work. A pairing this row uses is checked by eye against the approved contrast registry, not by an automated gate.
- **This row touches no data, no gate, no event, and no CLI command.** It is a pure presentational change to `packages/web/public/index.html` (and the design-system manifest's own bookkeeping fields); nothing in `durable`, `director`, `record`, or `contracts` changes, and CLI/browser parity (constitution IX) is unaffected since no new capability is added on either surface.
- **The six named regions already exist in the markup (confirmed, not assumed)** — workshop overview, factory live view, gate brief, and notifications are top-level sections; delegation is nested inside the gate-brief section; risky-action approvals is a dynamically rendered form inside factory live view. This row restyles what is there; it adds no region and promotes none to a new top-level section.
