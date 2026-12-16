---

description: "Task list for the real frontend for the full 20-screen UX (r57)"
---

# Tasks: The real frontend for the full 20-screen UX

**Input**: Design documents from `/specs/027-real-frontend-full/`
**Prerequisites**: plan.md, spec.md, research.md, data-model.md, contracts/data-source-module.md, quickstart.md

All 20 screens (`kiln/packages/web/public/s1-workshop-overview.html` … `s20-records.html`) already exist as
real, design-approved static markup, and the 20 PNGs in `ui-designs/` are already approved (User Stories 1, 3,
and 4 are already satisfied by that prior work — see their own phases below for what, if anything, remains).
What these tasks build is the data-source-module wiring (FR-005/006/014, User Story 2) that lets a later row
swap each screen to live data by changing one line.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: Can run in parallel (different files, no dependencies)
- **[Story]**: Which user story this task belongs to (US1–US4)

## Phase 1: Setup

**Purpose**: the one piece of shared infrastructure every screen's own task depends on.

- [X] T001 Create `kiln/packages/web/public/data/shared.js`: `window.KILN_FIXTURES["_frame"] = {...}` (needsYouCount, feedCount, factories list, host memory — transcribed from the nav rail's already-approved literal content, identical across all 20 pages today) and the one `renderFrame(data)` function that fills the rail from it (data-model.md §2, contracts/data-source-module.md).

**Checkpoint**: every per-screen task below can call `renderFrame`.

---

## Phase 2: Foundational (Blocking Prerequisites)

**Purpose**: the automated check every screen's own task must end up passing.

**⚠️ CRITICAL**: write this first so it fails until the screen tasks below pass it one by one (TDD discipline, matching 021's own `design-system.test.ts` precedent).

- [X] T002 Write `kiln/packages/web/tests/frontend-pages.test.ts` with four checks (quickstart.md): (1) every `href="s\d+-...\.html"` across all 20 screens resolves to a file that exists under `public/` (SC-002); (2) no screen or `data/*.js` file contains `fetch(`, `XMLHttpRequest`, `import(`, or `type="module"` (FR-007/FR-030, research.md R2); (3) every screen's `<script src="data/...">` references a file that exists under `public/data/`, and every screen also loads `data/shared.js` (data-model.md §1-2); (4) `kiln/packages/web/public/shared.css` defines no raw hex color outside its own token-consuming rules.

**Checkpoint**: `node --experimental-strip-types --test kiln/packages/web/tests/frontend-pages.test.ts` runs and fails only on checks (2)-(3) above, since no screen has its `data/*.js` file or script block yet.

---

## Phase 3: User Story 1 - Every screen is real, and the whole UX can be walked end to end (Priority: P1)

**Goal**: all 20 screens reachable from the home screen with no backend process running.

**Independent Test**: open `s1-workshop-overview.html` via `file://`, click through all 19 other screens and back, confirm each renders real mock content (spec.md's own Independent Test).

No new tasks: already satisfied by the existing 20-screen build (committed, pushed, user-approved in the
design-draft phase) — T002's dead-link check (above) and the final manual walkthrough (T025, below) are what
verify it stays true as the screens are wired in Phase 4.

**Checkpoint**: unchanged by this phase; re-confirmed at T025.

---

## Phase 4: User Story 2 - Each real screen's own row starts from here, not from scratch (Priority: P1) 🎯 the row's own remaining work

**Goal**: every screen renders from its own swappable fixture file (data-model.md §1-2), not literal inline
text, so a later row's real-data swap touches exactly one `<script src>` line and one call site
(contracts/data-source-module.md).

**Independent Test**: for one screen, replace its `data/<id>.js` reference with a real `fetch(withSecret(path))` call; confirm the render function and every other line of markup are unchanged (spec.md's own Independent Test for US2).

One task per screen — each adds `id`/`data-*` hooks and a closing `<script>` block to that screen's own HTML
file, and creates that screen's own fixture file, transcribing its already-approved literal content so rendered
output does not change (SC-003). Each pair of files is independent of every other screen's, so all twenty are
`[P]`. **T003 (S1) does not touch `index.html`** — research.md R1.

- [X] T003 [P] [US2] Wire `kiln/packages/web/public/s1-workshop-overview.html` + new `kiln/packages/web/public/data/s1-workshop-overview.js` (does not touch `index.html`, research.md R1)
- [X] T004 [P] [US2] Wire `kiln/packages/web/public/s2-needs-you.html` + new `kiln/packages/web/public/data/s2-needs-you.js`
- [X] T005 [P] [US2] Wire `kiln/packages/web/public/s3-coming-back.html` + new `kiln/packages/web/public/data/s3-coming-back.js`
- [X] T006 [P] [US2] Wire `kiln/packages/web/public/s4-factory-live.html` + new `kiln/packages/web/public/data/s4-factory-live.js`
- [X] T007 [P] [US2] Wire `kiln/packages/web/public/s5-feature-record.html` + new `kiln/packages/web/public/data/s5-feature-record.js`
- [X] T008 [P] [US2] Wire `kiln/packages/web/public/s6-gate-brief.html` + new `kiln/packages/web/public/data/s6-gate-brief.js`
- [X] T009 [P] [US2] Wire `kiln/packages/web/public/s7-roadmap.html` + new `kiln/packages/web/public/data/s7-roadmap.js`
- [X] T010 [P] [US2] Wire `kiln/packages/web/public/s8-knowledge.html` + new `kiln/packages/web/public/data/s8-knowledge.js`
- [X] T011 [P] [US2] Wire `kiln/packages/web/public/s9-models-and-policy.html` + new `kiln/packages/web/public/data/s9-models-and-policy.js`
- [X] T012 [P] [US2] Wire `kiln/packages/web/public/s10-team-space.html` + new `kiln/packages/web/public/data/s10-team-space.js`
- [X] T013 [P] [US2] Wire `kiln/packages/web/public/s11-first-run.html` + new `kiln/packages/web/public/data/s11-first-run.js`
- [X] T014 [P] [US2] Wire `kiln/packages/web/public/s12-agents.html` + new `kiln/packages/web/public/data/s12-agents.js`
- [X] T015 [P] [US2] Wire `kiln/packages/web/public/s13-flows.html` + new `kiln/packages/web/public/data/s13-flows.js`
- [X] T016 [P] [US2] Wire `kiln/packages/web/public/s14-hosts.html` + new `kiln/packages/web/public/data/s14-hosts.js`
- [X] T017 [P] [US2] Wire `kiln/packages/web/public/s15-health.html` + new `kiln/packages/web/public/data/s15-health.js`
- [X] T018 [P] [US2] Wire `kiln/packages/web/public/s16-insights.html` + new `kiln/packages/web/public/data/s16-insights.js`
- [X] T019 [P] [US2] Wire `kiln/packages/web/public/s17-bench.html` + new `kiln/packages/web/public/data/s17-bench.js`
- [X] T020 [P] [US2] Wire `kiln/packages/web/public/s18-people.html` + new `kiln/packages/web/public/data/s18-people.js`
- [X] T021 [P] [US2] Wire `kiln/packages/web/public/s19-feed.html` + new `kiln/packages/web/public/data/s19-feed.js`
- [X] T022 [P] [US2] Wire `kiln/packages/web/public/s20-records.html` + new `kiln/packages/web/public/data/s20-records.js`

**Checkpoint**: every screen loads `data/shared.js` + its own `data/<id>.js` and renders from them; T002's checks (2) and (3) now pass for all 20.

---

## Phase 5: User Story 3 - Every screen's design is signed off by a person before it is built interactive (Priority: P2)

**Goal**: confirm the data-module wiring in Phase 4 introduced no visual regression against the already-approved PNGs.

**Independent Test**: spec.md's own Independent Test (producing and approving a PNG) is already satisfied — sign-off happened in the design-draft phase, before this plan. What remains is confirming Phase 4 didn't quietly change what was approved.

- [X] T023 [US3] For each of the 20 screens, compare its post-wiring rendered output (open via `file://`) against its approved PNG in `specs/027-real-frontend-full/ui-designs/`; fix any fixture-transcription mismatch in that screen's own `data/<id>.js` or markup (data-model.md §3, SC-003). Depends on T003-T022.

**Checkpoint**: all 20 screens still match their approved design after wiring.

---

## Phase 6: User Story 4 - Design images match the written spec, not a separate illustration (Priority: P3)

**Goal**: already fully satisfied — every one of the 20 approved PNGs is already a screenshot of that screen's own real markup (not a separate illustration), produced during the design-draft phase.

No new tasks.

---

## Phase 7: Polish & Cross-Cutting Concerns

**Purpose**: the row's own final acceptance (FR-020/FR-021).

- [X] T024 Run `node --experimental-strip-types --test kiln/packages/web/tests/frontend-pages.test.ts` (quickstart.md) and confirm all four checks pass across all 20 screens. Depends on T002, T003-T022.
- [X] T025 Manual walkthrough per quickstart.md: open `s1-workshop-overview.html` via `file://` with no server running, click through all 20 screens and back, confirm each matches its approved PNG and every link resolves (FR-020/FR-021, SC-002, SC-004) — this manual step is the row's own required acceptance, not satisfied by T024 alone. Depends on T023, T024.

---

## Dependencies & Execution Order

### Phase Dependencies

- **Setup (T001)**: no dependencies — start immediately.
- **Foundational (T002)**: no dependencies on T001; may run in parallel with it, but BLOCKS nothing code-wise — it is the check every Phase 4 task must end up passing.
- **User Story 1 (Phase 3)**: no new tasks; depends on nothing further.
- **User Story 2 (T003-T022)**: each depends on T001 (needs `renderFrame` to exist to call it) but not on T002 or on each other — all twenty are `[P]`.
- **User Story 3 (T023)**: depends on T003-T022 (all 20 wired first).
- **User Story 4 (Phase 6)**: no new tasks.
- **Polish (T024, T025)**: T024 depends on T002 + T003-T022; T025 depends on T023 + T024.

### Parallel Example: Phase 4

```bash
# T003-T022 touch no file any other one of them touches — launch all twenty together:
Task: "Wire kiln/packages/web/public/s1-workshop-overview.html + data/s1-workshop-overview.js"
Task: "Wire kiln/packages/web/public/s2-needs-you.html + data/s2-needs-you.js"
# ...through T022 (s20-records)
```

## Implementation Strategy

### MVP scope

User Story 2 (T003-T022) is this row's own entire remaining deliverable — there is no smaller independently-
valuable slice, since every screen was already committed to by the design-draft phase (User Stories 1/3/4). The
"MVP" here is T001 + T002 + all twenty T003-T022 + T023-T025 — the whole phase list above, not a subset.

### Incremental delivery

Each of T003-T022 is independently committable (one screen's own two files) and independently verifiable
(re-run T002's test, which will show that one screen's checks passing). A natural incremental order: wire S1
first (T003, the one screen with a pre-existing real counterpart to be careful not to touch), confirm the
pattern against T002, then the remaining nineteen in any order.
