---

description: "Task list for serving the 20-screen frontend through kiln owner (r58)"
---

# Tasks: Serving the 20-screen frontend through kiln owner

**Input**: Design documents from `/specs/028-serving-frontend-kiln-owner/`
**Prerequisites**: plan.md, spec.md, research.md, data-model.md, contracts/frontend-serving.md, quickstart.md

This row's whole deliverable is one extension to `webRoutes` (`kiln/packages/cli/src/gate-commands.ts`) plus
one new test file. All three user stories are proven by the same implementation; they differ only in which
assertions in the new test file exercise them.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: Can run in parallel (different files, no dependencies)
- **[Story]**: Which user story this task belongs to (US1–US3)

## Phase 1: Setup

**Purpose**: the one piece of shared infrastructure every later task depends on.

- [ ] T001 Create `kiln/packages/cli/tests/frontend-serving.test.ts` with a test harness that starts a real web server (`startWebServer`/`webRoutes`) against a temporary test store, mirroring `web-front-door.test.ts`'s own setup/teardown — no assertions yet.

**Checkpoint**: every task below can add to this file's own running server.

---

## Phase 2: Foundational (Blocking Prerequisites)

**Purpose**: the automated check every implementation task below must end up passing.

**⚠️ CRITICAL**: write this first so it fails until the implementation tasks below make it pass (TDD discipline, matching r57's own `frontend-pages.test.ts` precedent).

- [ ] T002 In `frontend-serving.test.ts`, write the failing assertions for all three user stories (quickstart.md): (1) every one of the 19 non-S1 screens, `shared.css`, and every file under `data/` responds `200` with the correct content-type and byte-identical content, and the same request with no/wrong secret is refused `403` (US1); (2) `GET /s1-workshop-overview.html` responds `302` with `Location: /` (US2); (3) a parent-directory traversal path, a dotfile path, a non-allowlisted extension, a directory request, and `GET /index.html` (not separately registered) are all `404` (US3). Depends on T001.

**Checkpoint**: `node --experimental-strip-types --test kiln/packages/cli/tests/frontend-serving.test.ts` runs and fails on every assertion above, since `webRoutes` does not walk `public/` yet.

---

## Phase 3: User Story 1 - Every screen is a real URL inside a running kiln owner (Priority: P1) 🎯 MVP

**Goal**: every one of the 20 screens, `shared.css`, and every `data/*.js` fixture reachable at its own path on `kiln owner`'s own port, behind the existing session check.

**Independent Test**: start a real `kiln owner`, request each screen's own URL plus its shared assets with a valid secret, confirm correct content; repeat with no secret and confirm refusal (spec.md's own Independent Test for US1).

- [ ] T003 [US1] In `webRoutes` (`kiln/packages/cli/src/gate-commands.ts`), walk `kiln/packages/web/public/` and `kiln/packages/web/public/data/` (`readdirSync`, matching the directory-walk idiom `health/bundle.ts`/`rebuild-check.ts` already use elsewhere, research.md R1/R4), filter to `.html`/`.js`/`.css`, `readFileSync` each once, and register one `Route` per file at `/` + its relative path from `public/`, with content-type `text/html; charset=utf-8` / `text/javascript; charset=utf-8` / `text/css; charset=utf-8` respectively (data-model.md §1/§3). Exclude `index.html` itself from this walk — it keeps its own existing, separate `/` registration, never a second one at `/index.html` (data-model.md §1's exclusion). Depends on T001, T002.

**Checkpoint**: T002's US1 assertions now pass.

---

## Phase 4: User Story 2 - S1 has exactly one live front door, not two (Priority: P1)

**Goal**: `s1-workshop-overview.html`'s own path redirects to `/` instead of serving its own file content.

**Independent Test**: request `s1-workshop-overview.html`'s own path through a running `kiln owner` and confirm a `302` to `/`; separately confirm the file itself, opened directly, is untouched (spec.md's own Independent Test for US2).

- [ ] T004 [US2] In the same `webRoutes` walk (T003), special-case `s1-workshop-overview.html`: register its route with a handler that always responds `302 Found`, `Location: /`, never reading or returning that file's own bytes (data-model.md §2). Depends on T003 (the generic per-file registration loop must exist first, so this task overrides exactly one of its entries rather than duplicating the walk).

**Checkpoint**: T002's US2 assertion now passes; every other screen's own `href="s1-workshop-overview.html"` link needs no change to work through this redirect.

---

## Phase 5: User Story 3 - The serving mechanism never serves anything beyond the intended files (Priority: P2)

**Goal**: confirm the fixed, startup-enumerated design (T003) closes path traversal and the extension/dotfile/directory-listing surface by construction, not by an added runtime check.

**Independent Test**: spec.md's own Independent Test for US3 (a traversal attempt, a dotfile, a non-allowlisted extension) is already satisfied by T003's own design — there is no filesystem read ever driven by a request's own path, so nothing not already in the fixed route table can ever be reached (research.md R1). No new implementation task; what remains is confirming it.

No new tasks — already satisfied by T003's design.

**Checkpoint**: re-confirmed at T005 (below), via T002's own US3 assertions.

---

## Phase 6: Polish & Cross-Cutting Concerns

**Purpose**: the row's own final acceptance (quickstart.md).

- [ ] T005 Run `node --experimental-strip-types --test kiln/packages/cli/tests/frontend-serving.test.ts` and confirm every assertion from T002 now passes (GREEN). Depends on T002, T003, T004.
- [ ] T006 Run `node --experimental-strip-types --test kiln/packages/cli/tests/web-front-door.test.ts` and confirm it still passes unmodified — no existing route's behavior changed (SC-004). Depends on T003, T004.
- [ ] T007 Manual walkthrough per quickstart.md steps 1-7: start a real `kiln owner`, confirm a non-S1 screen loads correctly through it, confirm the S1 redirect from both a nav-rail click and a direct request, confirm the same file opened directly (no `kiln owner`) is unaffected, confirm a traversal/non-allowlisted-extension request 404s, and confirm `index.html`'s own existing regions are unchanged. Depends on T005, T006.

---

## Dependencies & Execution Order

### Phase Dependencies

- **Setup (T001)**: no dependencies — start immediately.
- **Foundational (T002)**: depends on T001 (needs the harness to add assertions to); BLOCKS nothing code-wise — it is the check every Phase 3/4 task must end up passing.
- **User Story 1 (T003)**: depends on T001, T002.
- **User Story 2 (T004)**: depends on T003 (overrides one entry T003's walk would otherwise register generically).
- **User Story 3 (Phase 5)**: no new tasks; depends on T003.
- **Polish (T005-T007)**: T005 depends on T002-T004; T006 depends on T003-T004; T007 depends on T005-T006.

### Parallel Example

None — this row's entire implementation is one function (`webRoutes`) modified sequentially (T003 then T004, since T004 overrides one of T003's own entries); there is no pair of independent files to parallelize the way r57's twenty per-screen tasks could.

## Implementation Strategy

### MVP scope

T001-T004 are this row's entire implementation — there is no smaller independently-valuable slice, since US1's
own generic registration (T003) is also the prerequisite US2's redirect (T004) overrides one entry of, and US3
(Phase 5) is a structural property of T003's own design rather than a separate task.

### Incremental delivery

T003 alone already delivers US1 in full (every screen but the redirect behaves as an ordinary served file,
including `s1-workshop-overview.html` serving its own content rather than redirecting) and is independently
committable/testable against T002's US1 assertions. T004 is a small, additive follow-up confirmed by T002's
own US2 assertion. T005-T007 are verification only, adding no new behavior.
