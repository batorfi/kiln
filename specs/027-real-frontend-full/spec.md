# Feature Specification: The real frontend for the full 20-screen UX

**Feature Branch**: `027-real-frontend-full`

**Created**: 2026-12-16

**Status**: Draft

**Input**: User description: "r57 — The real frontend for the full 19-screen UX, not a disposable prototype (kiln-v1 program, row r57). Every screen the experience charter names, built as genuine production markup/CSS directly in kiln/packages/web, following r55's own hand-authored, no-build-step convention, with the data layer alone behind a swappable mock interface (static fixtures now, no live backend); navigable end to end so the whole UX concept can be reviewed and signed off on now, independent of when each screen's own real, backend-wired row ships. This row's own markup/CSS IS each real screen's own first commit, not a reference to copy from. Scope: PRD EXP-6 and WEB-3. New requirement: a detailed, spec-accurate UI design image in .png format for every one of the 19 screens, in a subfolder, signed off by a person screen by screen before planning begins. A person manually runs the finished frontend themselves as the acceptance step before this row is done."

## Clarifications

### Session 2026-12-16

- Q: `kiln/packages/web` today is one 860-line hand-authored `public/index.html` covering roughly 4-5 regions (r19/r20/r21/r55 combined), with no framework, bundler, or router. Scaling that exact one-file-many-regions pattern to 19 screens is possible but was left open. Should this row continue growing that one file, or give each screen its own real, navigable page? → A: **One real HTML page per screen.** The charter's own nav-rail component and this row's own "navigable end to end" requirement both need a real URL per screen a person can land on, bookmark, and link between — not a region toggled inside one ever-growing file. Each screen gets its own file under `kiln/packages/web/public/`, named after its own wireframe/sample (`s1-workshop-overview.html`, `s12-agents.html`, …), sharing the same hand-authored CSS and small JS helpers `index.html` already established (no build step, no framework). `index.html` itself becomes `s1-workshop-overview.html`'s real home, with the existing regions it already renders kept as that one screen's content.
- Q: "The data layer alone behind a swappable mock interface" needs a concrete shape. What does "swappable" mean mechanically? → A: **A small client-side data-source module, one function per screen's data need, returning the exact JSON shape the server's own channel endpoints already return** (the same shape `index.html`'s existing `fetch(withSecret(path))` calls already consume — `workshop`, `needs`, `factory`, roadmap regions, etc.) — backed by static fixture objects for now. Each screen's own script calls this module instead of `fetch()`. A later row that wires a screen to its real backend swaps the module's own import for the real `fetch(withSecret(path))` call already used elsewhere in this package, changing no rendering code and no markup.
- Q: This row's own new requirement is a detailed, spec-accurate PNG per screen. The charter already has 12 low-fidelity wireframes and samples (`.specify/memory/experience-charter/`). Do this row's 19 PNGs replace those, or sit alongside them? → A: **Sit alongside, and become the new reference once approved.** The charter's own greyscale wireframes stay the structural source of truth `kiln check charter` compares against (region ids, not look). This row's 19 PNGs are a new, higher-fidelity, implementation-accurate set — screenshots of this row's own real markup, filled with representative mock content — covering all 19 screens including the 7 (S12–S18) the charter never drew a sample for. Once a screen's design is approved, its PNG is the look-and-feel reference a later row's own implementation follows; the charter's original 12 samples are left as the historical record of the first concept pass, not updated.
- Q: The PNG-per-screen requirement and the sign-off-before-planning requirement together imply the PNGs must exist before any interactive, data-wired implementation does. What produces them, and when? → A: **A dedicated design-drafting step, between this spec and `/speckit-plan`, builds each screen's static HTML/CSS first** (real markup against the design system, filled with representative mock content per this spec — no interactivity, no data-source module yet), screenshots it to that screen's own PNG, and presents it to a person for explicit approval, one screen at a time, with revisions applied and re-presented until approved. Only once every one of the 19 screens is approved does planning begin. The same approved markup is not rebuilt during implementation — the data-source module and interactivity (FR-030/FR-031) are added on top of it.

### Session 2026-12-16 (batch review)

- Q: While reviewing the batch of 19 screens, human@batorfi pointed out that every nav-rail destination except Record already contained its own list (Needs you, Feed, Factories, Team space, Knowledge, Bench, Insights, Models & policy all do; Record went straight to one hardcoded feature's detail). Is this a real gap, and if so what closes it? → A: **Yes — add S20 Records, a new charter screen** (experience charter amended to version 0.3.0, same day, at human@batorfi's own request). S20 is a list of every finished or in-review feature across every factory (name, factory, outcome, merge date, deciders); "Open" on a row leads to the existing S5, which stays exactly as built — one feature's full gate-by-gate account. The charter now names 20 screens; this spec's screen count, FRs, and success criteria are updated throughout to match. FR-032's boundary against altering the charter is superseded for this one, explicitly authorized addition — it still holds against undirected changes.

### Session 2026-12-16 (clarify)

- Q: Should the 20 screens this row builds implement the design system's responsive breakpoints (compact/regular/wide — the nav rail becomes a top bar and the gate brief collapses to one column below 1200px), or is this row scoped to the wide desktop layout only? → A: **Wide desktop only.** This row's screens target the design system's "wide" breakpoint (≥ 1200px); the compact top-bar nav-rail transform and the regular/compact single-column gate-brief collapse are explicitly out of this row's own scope, deferred to a later, named row (FR-033). This matches what the batch already built — fixed desktop-width layouts, no breakpoint media queries — rather than retrofitting three layout variants across 20 screens unplanned, and keeps the gap recorded rather than silently dropped.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Every screen is real, and the whole UX can be walked end to end (Priority: P1)

A person can open the frontend with no backend process running at all and reach every one of the experience charter's 20 screens, each rendering real content from static mock data, each a real page sharing the same design system, navigable to and from every other screen the charter's own journeys connect. Nothing is a static image or a dead link standing in for a screen — every screen is the genuine markup and CSS a later row's own backend-wired implementation will start from.

**Why this priority**: this is the row's own reason to exist — the whole point is signing off the UX concept now, independent of when each screen's own backend wiring ships, and that only means something if every screen is real and reachable, not a subset.

**Independent Test**: start the frontend's static files with no server process running, land on the home screen, and navigate to all 19 other screens and back using only the real links the design provides, confirming each renders real (mock) content rather than a placeholder.

**Acceptance Scenarios**:

1. **Given** the frontend's static files with no backend process running, **When** a person opens the home screen, **Then** every region of that screen renders real content drawn from static mock data, not a loading spinner that never resolves or a "coming soon" placeholder.
2. **Given** any one of the 20 screens, **When** a person follows a link the experience charter's own journeys or the shared frame provides, **Then** they land on the correct destination screen, rendering its own real mock content.
3. **Given** all 20 screens, **When** each is inspected, **Then** each uses the approved design system's own tokens, components, and patterns — no screen improvises a one-off style.
4. **Given** the finished frontend, **When** a person manually starts it (no backend required) and clicks through all 20 screens themselves, **Then** every screen matches its own approved design (Clarifications) and every navigation link works — this manual walkthrough is the acceptance step that marks this row done; it is not replaced by an automated test suite alone.

---

### User Story 2 - Each real screen's own row starts from here, not from scratch (Priority: P1)

When a later row builds one screen's real, backend-wired version, it starts from this row's own commit for that screen's markup and CSS, and changes only how that screen gets its data — swapping the mock data-source module's call for a real one. The markup, the CSS, and the page itself are never rebuilt or thrown away.

**Why this priority**: named directly in the row's own decision ("this row's own markup/CSS IS each real screen's own first commit") — without this, the row is a disposable prototype after all, which is explicitly what it must not be.

**Independent Test**: for one screen, replace its mock data-source call with a real one against a running backend, confirm the screen now shows live data, and confirm no markup or CSS in that screen's own file needed to change to do it.

**Acceptance Scenarios**:

1. **Given** this row's own commit for one screen, **When** a later row builds that screen's real, backend-wired version, **Then** it begins from this row's own file for that screen, unchanged in markup and CSS.
2. **Given** a screen wired to real data, **When** it is compared to its own mock-data version, **Then** the only code that changed is the data-source call — the rendering, markup, and CSS are identical.
3. **Given** a screen not yet claimed by any later row, **When** a person views it in this row's own build, **Then** it is already a complete, navigable, real page — not a stub waiting to be written.

---

### User Story 3 - Every screen's design is signed off by a person before it is built interactive (Priority: P2)

Before any interactivity or data wiring exists, each of the 20 screens is first drafted as a static, spec-accurate design build and rendered to one detailed image. A person reviews each screen's image in turn, approves it or asks for changes, and the image is revised and re-shown until approved. Planning for the interactive build does not begin until every screen is approved.

**Why this priority**: named directly as a new requirement, and it gates everything after it — nothing in this row's own plan or implementation should start until the person has actually seen and agreed to every screen's look, not just its written requirements.

**Independent Test**: produce one screen's static design build and its PNG, present it for approval, demonstrate a revision (a requested change, a re-render, a re-presentation), and confirm the approved image is recorded before the next screen's review begins.

**Acceptance Scenarios**:

1. **Given** a screen's written requirements in this spec, **When** its static design build is produced, **Then** a detailed PNG image of it is placed in this feature's own `ui-designs/` subfolder (Clarifications).
2. **Given** a screen's PNG, **When** it is presented to a person, **Then** they can approve it as-is or request specific changes.
3. **Given** a requested change, **When** it is applied, **Then** the screen's static build and its PNG are both updated and re-presented for approval, repeating until approved.
4. **Given** fewer than all 20 screens approved, **When** planning for the interactive build would otherwise begin, **Then** it does not begin until the remaining screens are also approved.
5. **Given** all 20 screens approved, **When** the interactive build begins, **Then** it extends each screen's own already-approved static markup with its data-source module and interactivity, never redrawing the screen from a blank page.

---

### User Story 4 - Design images match the written spec, not a separate illustration (Priority: P3)

Every screen's PNG is a screenshot of that screen's own real markup, built from this spec's own written content for that screen, not a hand-drawn or separately-illustrated mockup that could quietly drift from what gets built.

**Why this priority**: the smallest, most infrastructural piece of the new PNG requirement — it needs no interface of its own, but every other story's "spec-accurate" claim depends on it being true.

**Independent Test**: for one screen, compare its PNG against this spec's own written content for that screen region by region, confirming every labelled piece of content in the spec appears in the image, and that the image is a direct screenshot of real markup rather than a drawing.

**Acceptance Scenarios**:

1. **Given** a screen's written requirements in this spec, **When** its PNG is produced, **Then** every region and piece of representative content named for that screen appears in the image.
2. **Given** a screen's PNG, **When** its origin is inspected, **Then** it is a screenshot of that screen's own real HTML/CSS build, never a separately drawn illustration.
3. **Given** a screen's requirements change after its PNG was approved, **When** the change is material to what is shown, **Then** the screen returns to the sign-off step (User Story 3) rather than the stale image standing uncorrected.

### Edge Cases

- What happens when a screen's design is rejected more than once? It is revised and re-rendered as many times as needed; there is no fixed limit on revision rounds.
- What happens if the frontend is opened before its mock data-source module has loaded or is missing? The screen shows a plain, honest empty/error state naming what is missing (design system pattern P6), never a blank page or a silent failure.
- What happens when a later row's real backend data turns out not to match this row's mock fixture shape for that screen? Reconciling the mismatch is that later row's own job; this row's fixtures are a best-effort match to the server's existing channel endpoints (Clarifications), not a frozen contract that binds a later row's own real shape.
- What happens when a screen named by the charter has no journey linking to it yet? It still gets a real page and is reachable from the shared frame's own navigation (every screen's region list includes a way back to Workshop overview), even if no charter journey names a path to it directly.
- What happens when two screens show overlapping information (e.g., Needs you and Workshop overview)? Each renders its own real mock data independently; this row does not invent a shared cache or state layer beyond the one swappable data-source module.
- What happens when the frontend is viewed in a browser window narrower than the design system's wide breakpoint (1200px)? The screen keeps its wide-breakpoint layout and may require horizontal scrolling — this row does not implement the compact or regular responsive layouts (FR-033); that gap is a later, named row's own deliverable, not a defect in this one.

## Requirements *(mandatory)*

### Functional Requirements

**The real frontend, built once, reused by every later row (EXP-6, WEB-3)**

- **FR-001**: The system MUST provide one real, navigable HTML page per screen the experience charter names (20 screens; Clarifications), built directly in `kiln/packages/web`, following the hand-authored, no-build-step convention the existing front door already uses.
- **FR-002**: Every screen's markup and CSS MUST be built against the approved design system's own tokens, components, and patterns (`.specify/memory/design-system/`) — no screen may introduce a one-off style the design system does not already define.
- **FR-003**: Every screen MUST be reachable from every other screen the experience charter's own journeys or shared frame connect, using real links — no screen may be an orphaned page.
- **FR-004**: This row's own markup and CSS for a given screen MUST be the literal starting commit for that screen's own later, backend-wired row (r27, r28, r33, r35, r36, r37, r39, r53, r56, or any later row touching an already-built screen) — that row MUST NOT rebuild the screen's markup or CSS from scratch.
- **FR-005**: The data a screen renders MUST come from a single, swappable data-source module per screen (Clarifications) rather than being hardcoded inline in the page's own markup, so a later row can swap in real data by changing only that module's own call.
- **FR-006**: Each data-source module MUST return the same shape the server's own existing channel endpoints already return, so swapping it for a real call changes no rendering code.
- **FR-007**: No screen built by this row MUST call a live backend, a real server process, or make any network request beyond loading its own static files — all data MUST come from static fixtures.

**Design sign-off, one screen at a time, before planning (new requirement)**

- **FR-010**: Before planning this row's own interactive build, the system MUST produce one static design build per screen — real markup and CSS, no interactivity, filled with representative mock content drawn from this spec — and render it to one detailed PNG image.
- **FR-011**: Every screen's PNG MUST be placed in this feature's own `ui-designs/` subfolder (Clarifications) and MUST be presented to a person for explicit approval before that screen's design is considered settled.
- **FR-012**: A person MUST be able to request changes to a screen's design; the system MUST apply the change, re-render the screen's static build and PNG, and re-present it, repeating until the person approves it.
- **FR-013**: Planning for this row's own interactive build MUST NOT begin until all 20 screens' designs are approved.
- **FR-014**: Once a screen's design is approved, its static build's own markup and CSS MUST become the base the interactive build extends — the interactive build MUST NOT discard or redraw an already-approved screen from a blank page.

**Manual acceptance before this row is done**

- **FR-020**: This row MUST NOT be considered done on the strength of automated tests alone; a person MUST be able to manually start the finished frontend, with no backend process required, and navigate all 20 screens themselves as the row's own final acceptance step.
- **FR-021**: The manual walkthrough in FR-020 MUST be able to confirm, for every screen, that it matches its own approved design (User Story 3) and that every navigation link reaches its correct destination.

**Scope boundaries (this row's own text; other rows' territory)**

- **FR-030**: This row MUST NOT wire any screen to a real backend, a live model, or real factory/workshop data — every screen's data stays static mock content until its own later, backend-wired row claims it.
- **FR-031**: This row MUST NOT change, rebuild, or re-approve a screen already shipped with real data by an earlier row — concretely, S1 Workshop overview, already live and real via `index.html` since r19–r55 (corrected during planning, plan.md's own research.md R1: the original text's "there are none yet" was wrong). `index.html` stays untouched; `s1-workshop-overview.html` is this row's own separate, newly-authored artifact, not a replacement for it — reconciling the two is a future amendment's job, not this row's.
- **FR-032**: This row MUST NOT alter the approved design system itself (`.specify/memory/design-system/`) or the experience charter's own wireframes beyond an explicit, human-directed amendment recorded in Clarifications (as happened once already, adding S20 Records); absent such direction, it builds against them as they stand.
- **FR-033**: This row's 20 screens MUST target the design system's "wide" breakpoint (≥ 1200px) only (Clarifications); the "compact" top-bar nav-rail transform and the "regular"/"compact" single-column gate-brief collapse the design system also names are explicitly out of scope and MUST NOT be expected of this row's own acceptance — a later, named row's own deliverable.

### Key Entities

- **Screen build**: one screen's real HTML/CSS page, built in `kiln/packages/web/public/`, rendering mock content via its own data-source module; the literal starting point of that screen's own later, backend-wired row.
- **Data-source module**: a small per-screen client-side module returning the same JSON shape the server's own real channel endpoints return, backed by static fixtures; swapped for a real call by a later row without touching rendering code.
- **Design image**: a detailed PNG screenshot of one screen's static design build, placed in `ui-designs/`, the artifact a person reviews and approves before that screen is considered settled.
- **Sign-off record**: the approval state of one screen's design — pending, revised, or approved — tracked until all 20 are approved and planning may begin.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: All **20** of the experience charter's screens have an approved design image before planning begins — **0** unresolved when implementation planning starts.
- **SC-002**: A person can reach every one of the 20 screens from the home screen using only real navigation links, with no backend process running — **100%** of screens reachable, **0** dead links.
- **SC-003**: Every screen renders real, representative mock content — **0** screens showing a placeholder, a permanent loading state, or lorem-ipsum text where this spec names real example content.
- **SC-004**: A person manually running the finished frontend can walk through all 20 screens themselves and confirm each matches its own approved design — this manual walkthrough is a required acceptance step for this row to be marked done, distinct from and not satisfied by the automated test suite alone.
- **SC-005**: At least one later, backend-wired screen row reaches its own working implementation by changing only its screen's data-source module — **0** required rewrites of that screen's already-approved markup or CSS, confirmed when that row ships.

## Assumptions

- **Architecture: one real HTML page per screen, not a single growing file (this author's own call — see Clarifications).** `kiln/packages/web` today is one 860-line `index.html` covering a handful of regions across r19/r20/r21/r55; scaling that same pattern to 19 screens would make navigation and review harder, not easier, and the charter's own nav-rail component expects a real destination per screen. This row gives each screen its own file, named after its own existing wireframe/sample where one exists.
- **The swappable mock-data interface is a small per-screen client-side module returning the server's own existing JSON shapes, backed by static fixtures (this author's own call — see Clarifications).** This reuses the exact `fetch(withSecret(path))` convention `index.html` already established, rather than inventing a second data-access pattern; a later row swaps the module's own call, not the shape it returns.
- **This row's PNGs (19, now 20 with S20 Records added mid-review) sit alongside, and become the new reference over, the experience charter's existing 12 low-fidelity samples (this author's own call — see Clarifications).** The charter's own greyscale wireframes remain the structural source of truth `kiln check charter` checks against; this row's own PNGs are the implementation-accurate look-and-feel reference once approved, covering all 20 screens including the 8 (the original 7, plus S20) the charter never sampled.
- **Design sign-off happens in a dedicated step between this spec and `/speckit-plan`, not folded into implementation (this author's own call — see Clarifications).** Because the sign-off must happen before planning, the static per-screen design builds and their PNGs must exist first; the interactive, data-wired build that `/speckit-plan` and `/speckit-tasks` cover extends that same already-approved markup rather than rebuilding it.
- **No existing row claims any part of this row's own deliverable.** Confirmed by grepping every row's own short text: r27/r28/r33/r35/r36/r37/r39/r53/r56 each own their own screen's eventual real, backend-wired implementation, but none owns building the other screens' markup, and none owns a detailed-PNG-per-screen deliverable or its sign-off process.
- **This row neither blocks nor is blocked by r27/r28/r33/r35/r36/r37/r39/r53/r56 — only by r55, already done.** Per the roadmap row's own text; those rows may proceed in any order relative to this one, but each one's own screen work starts from this row's commit once this row ships that screen.
- **EXP-6 ("the charter and design system are approved before the web front door's screens") is already satisfied, not something this row builds.** Both the experience charter (version 0.3.0, amended mid-review to add S20 Records) and the design system (version 0.2.0) are already approved; this row is the first to build real screens against them at full, 20-screen scope.
