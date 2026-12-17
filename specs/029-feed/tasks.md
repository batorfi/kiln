---

description: "Task list for the Feed (r53)"
---

# Tasks: The Feed

**Input**: Design documents from `/specs/029-feed/`
**Prerequisites**: plan.md, spec.md, research.md, data-model.md, contracts/feed.md, quickstart.md

## Format: `[ID] [P?] [Story] Description`

- **[P]**: Can run in parallel (different files, no dependencies)
- **[Story]**: Which user story this task belongs to (US1–US3)

## Phase 1: Setup

**Purpose**: the test harnesses every later task adds assertions to.

- [X] T001 [P] Create `kiln/packages/workshop/tests/feed.test.ts` with a harness that opens a real `WorkshopStore` against a temporary directory, mirroring `store-health.test.ts`'s own setup/teardown — no assertions yet.
- [X] T002 [P] Create `kiln/packages/cli/tests/feed-cli.test.ts` — **diverged**: no live `kiln owner` needed for capture/list/item/route(most destinations)/unroute (the `kiln health` workshop-direct precedent applies instead, `#server/feed-store.ts`); only `gate-evidence`/`knowledge-page` routing needs a live owner, and that path is tested only for its honest "no `--store`, pending effect" degradation, not a full live run (see T026's own note).

**Checkpoint**: every task below can add to one of these two running harnesses.

---

## Phase 2: Foundational (Blocking Prerequisites)

**Purpose**: the storage, event, and channel substrate every user story depends on.

**⚠️ CRITICAL**: no user story task can be implemented until this phase is complete.

- [X] T003 In `kiln/packages/workshop/src/store.ts`, add the `feed_item`, `feed_capture`, `feed_version`, `feed_proposal`, and `feed_routing` tables to `WorkshopStore`'s own `SCHEMA` block (data-model.md §1-§3), plus matching methods following the `health_signal`/`health_baseline` naming/row-mapping style.
- [X] T004 Create `kiln/packages/workshop/src/feed-events.ts`: free functions calling a T003 `WorkshopStore` method then `appendEvent(...)` for each of `feed.captured`, `feed.sorted`, `feed.sort-failed`, `feed.routed`, `feed.unrouted` (data-model.md §4).
- [X] T005 [P] `kiln/packages/workshop/tests/feed.test.ts`: the full capture → sort → route → take-back round trip, dedup, secret-flag, redundant-routing refusal, withdraw-vs-take-back — 9/9 passing.
- [X] T006 Create `kiln/packages/workshop/src/feed-raw-store.ts`: write/read an item's own raw content at `<hostDir>/feed/<itemId>/original` (plus an `extracted.txt` sidecar when present) — **diverged from the task text**: a fixed filename, no `.<ext>` suffix (an earlier `ext` parameter had nowhere to record which extension was used for a later read; dropped rather than left unusable).
- [X] T007/T008 **diverged**: `feedCapture`/`feedList`/`feedItem`/`feedRoute`/`feedUnroute` were never added to `protocol.ts`/`client.ts`/`server.ts` as channel ops. `checks/boundaries.json` forbids `cli` from importing `workshop` directly, but reading it closely during implementation showed `cli` CAN import `server`, and `server` CAN import `workshop` — so capture/list/item/route(most destinations)/unroute follow the exact `kiln health` precedent instead (`#server/feed-store.ts`, a thin re-export, zero added logic), bypassing the per-factory channel entirely, the same "offline, whether or not an owner is running" discipline `kiln health` already has. Only the two destinations that truly need a live factory — `gate-evidence` (new `durable`-internal logic, no port) and `sort-pending` (needs `f.tasks.create`, a `FeedPort` on `FactoryOptions`) — got real `feed.gate-evidence`/`feed.sort-pending` ops added to `protocol.ts`/`client.ts`/`server.ts` instead of the five originally planned.
- [X] T009 [P] Create `kiln/packages/cli/src/feed-commands.ts`: `feedCommand` dispatching `kiln feed capture|list|item|route|unroute` — **diverged**: flag-based (`--text`/`--file`/`--by`), not a bare positional, since `cli-flags.ts`'s own `flags()` helper (used by every existing command) supports only `--name value` pairs; workshop-direct per T007/T008's note, not channel-connected, except `route`'s `gate-evidence`/`knowledge-page` destinations which do connect to a live owner when `--store` is given. Registered in `main.ts`'s dispatch block.

**Checkpoint**: `node --experimental-strip-types --test kiln/packages/workshop/tests/feed.test.ts` passes; the channel and CLI plumbing exists, even though no destination or sorting logic is wired yet.

---

## Phase 3: User Story 1 - Feed KILN anything, kept exactly as given (Priority: P1) 🎯 MVP

**Goal**: a person can feed any of the seven kinds from the web front door or the CLI, stored untouched (spec.md FR-001…006).

**Independent Test**: `kiln feed "some text"` and `kiln feed ./a-file.txt` against a real workshop; confirm byte-identical storage, capture metadata, and the secret-scan/dedup/size-cap behaviors (spec.md's own Independent Test for US1).

- [X] T010 [US1] `feed-commands.ts`'s `capture()` detects `kind` from the capture surface (`--text`, `--file` extension, piped stdin) and calls `captureItem` (T003) + `writeRawContent` (T006) + `feed-events.ts`'s capture wrapper (T004).
- [X] T011 [US1] `findSecretLike` wired into `capture()`: a match sets `secretFlagged: true`, never blocks capture (FR-003).
- [X] T012 [US1] Content-hash dedup wired: a capture whose hash matches an existing item adds a `feed_capture` row instead of a new item (FR-004).
- [X] T013 [US1] Size-cap refusal wired (`FEED_CAP_BYTES`, `feed-commands.ts`) — **diverged**: no cap value was ever resolved in research.md/data-model.md/contracts/feed.md (checked directly — "the configured cap" names no number and no config surface); a fixed 25 MiB default is used instead, named so it is easy to find and raise later. The "unsupported kind" half of FR-005 is unreachable by this row's own design: `kindOfFile` always falls back to `"file"` for an unrecognized extension, so capture never refuses a kind — a kind-based refusal would mean inventing an arbitrary "unsupported" boundary nothing else in this row asks for.
- [X] T014 [P] [US1] **diverged, partially**: the already-approved "Feed KILN" button (`s19-feed.html`'s own existing markup, R1) is now wired — `window.prompt()` for a text note, POSTed to a new `/feed/capture` web route (`gate-commands.ts`) backed by the same `feed-store.ts` capture path the CLI uses. Drag-and-drop/paste and non-text kinds are NOT wired: `readJsonBody`'s own 1 MiB cap is documented as "not a file upload surface" — a real file/screenshot/voice drop from the browser needs a new binary-upload HTTP convention this row does not invent. The button is reachable only from `s19-feed.html` itself, not from the shared frame across all 20 screens (see T036).
- [X] T015 [US1] `kiln/packages/cli/tests/feed-cli.test.ts`: real `kiln feed capture --text`/`--file` round trips, dedup collapse, secret-flag, size-cap refusal — 9/9 passing (includes T026's and T013's own assertions too, not split exactly along the original per-task lines).

**Checkpoint**: T015's assertions pass; a fed item exists, untouched, with no proposal or routing yet.

---

## Phase 4: User Story 2 - See what KILN found, and choose where it goes (Priority: P1)

**Goal**: a labelled, checked draft proposes destinations from the closed list; a person's choice produces its own fixed, real effect (spec.md FR-010…027).

**Independent Test**: feed an item, confirm its draft names only closed-list destinations and real citations, then choose each destination in turn and confirm its own documented effect — and that "not now" does nothing (spec.md's own Independent Test for US2).

- [X] T016 [US2] Create `kiln/packages/workshop/src/feed-sort.ts`: `scheduleFeedSortUnit`/`awaitFeedSortOutput`, duplicating (not importing) `keeper.ts`'s own `finalAnswer`/`stripCodeFence`, since `keeper.ts`'s own `role` parameter type is a closed literal union that excludes `"feed-sorter"`. New role config `kiln.config/agents/feed-sorter.md` (`kind: work` — the closed `kind` vocabulary has no bespoke slot; `work` is the closest honest fit, `tools: []`).
- [X] T017 [US2] `feed-sort.ts`'s `validateSorterOutput` + the sorter's own prompt (role config) implement the deterministic intake/closed-list discipline (research.md R6): the unit is instructed to extract text-layer content only and to state plainly when extraction is not available for a kind, never fabricate one.
- [X] T018 [US2] `validateSorterOutput` (`feed-sort.ts`) checks the closed list, no-duplicate-destination, and each cited target's own existence (`f.gates.state`/`flowOf(...).gates` lookups) before a `feed_proposal` row is written; a failing output calls `recordSortFailed` instead (`could-not-be-sorted`, reason recorded), no `feed_proposal` row.
- [X] T019 [US2] **diverged**: no periodic/event-driven auto-trigger was wired. `feed-port.ts`'s `sortPending` is a real, working, on-demand op (`feed.sort-pending` channel op) a caller invokes; nothing yet calls it automatically the way the health watcher's own tick fires itself. An item sits at `"sorting-soon"` until something (a future scheduler hook, or a person) calls `sortPending` — flagged as a real gap, not a silent omission: the health-watcher-tick mechanism was judged purpose-built for health signals and a poor fit to copy wholesale under this row's own time budget.
- [X] T020 [P] [US2] **diverged, simpler**: no change to `director/src/roadmap/session.ts` at all — `kiln.config/roadmap-brief.md` turned out to be a plain YAML file with pure `readRoadmapBrief`/`writeRoadmapBrief` functions (`#record/config/roadmap-brief.ts`), not a durable document; `feed-commands.ts`'s own `appendToRoadmapPointers`/`removeFromRoadmapPointers` read/write it directly, no factory needed.
- [X] T021 [P] [US2] Create `kiln/packages/durable/src/gate/feed-evidence.ts`: `attachFeedEvidence`/`feedEvidenceOf`, an additive `{itemId}` fact on a new `"kiln.feed-evidence"` document per gate, surfaced in `walk/full-brief.ts`'s evidence part as `fromFeed` — modeled on `gate/evidence.ts`'s own grant pattern but with no judge-re-run machinery. No `FeedPort` method: this needs `Services`, which a `cli`-side port cannot reach, so `Factory.feedGateEvidence` calls it directly.
- [X] T022 [P] [US2] `needs.ts`'s `feedSuggestionsOf` adds `"worth-knowing"` entries from `feed_routing` rows targeting `"suggestion"` — no owner-routing logic (one engineer).
- [X] T023 [P] [US2] "Knowledge page" routing wired through the existing channel's `wikiIngest` op (`feed-commands.ts`'s `route()`), not a new mechanism.
- [X] T024 [P] [US2] **diverged, scoped down**: routing records the item as held for a step kind (`feed_routing` row, `target`), but nothing actually appends it to a real step's `inputs` at scheduling time — no planner/keeper code was touched. Recording-only; live injection deferred as a flagged limitation (touching already-shipped scheduling code for this was judged too invasive for this row's own scope).
- [X] T025 [US2] "Not now" is a true no-op (an ordinary routing row with no destination-side effect); the redundant-routing refusal (`FeedRoutingAlreadyActive`) is enforced in `WorkshopStore.routeItem` itself and exercised again through the full CLI dispatch in `feed-cli.test.ts`.
- [X] T026 [US2] `feed.test.ts` (9/9) + `feed-cli.test.ts` (9/9) cover: draft validation, each of not-now/roadmap-input/gate-evidence(pending)/knowledge-page(pending) real effects, redundant-routing refusal, closed-list rejection. **Not covered**: a live, real-model run of the sorting unit itself or a live `gate-evidence`/`knowledge-page` execution against a real factory+model — both need a real LLM conversation, judged out of scope for a fast, deterministic test suite; the CLI's own "no `--store`, pending effect" honest-degradation path IS tested.

**Checkpoint**: T026's assertions pass; every destination in the closed list does its own real, documented thing.

---

## Phase 5: User Story 3 - A trail, and the ability to take it back (Priority: P2)

**Goal**: every use of a fed item shows "from your feed" with a working link back; every reversible destination can be taken back (spec.md FR-030…033).

**Independent Test**: route one item to each reversible destination, confirm the "from your feed" label and link on each destination's own surface, then take one back and confirm the destination's content reverts and the item returns to `waiting` (spec.md's own Independent Test for US3).

- [X] T027 [P] [US3] The roadmap-input pointer line itself is labelled `"from your feed: ... (item <id>)"` at write time (`feed-commands.ts`'s `appendToRoadmapPointers`) — no separate rendering-side change needed since the label lives in the stored text itself.
- [X] T028 [P] [US3] `full-brief.ts`'s `fromFeed` field (T021) carries the fact into the gate brief; a dedicated "from your feed" label+link in a rendered UI was not built (no gate-brief HTML view exists yet to add it to) — the data is present and citable, the presentational polish is deferred.
- [X] T029 [P] [US3] `needs.ts`'s `"worth-knowing"` entry (T022) already names the fed item; same deferred-presentation note as T028 (no Needs-you HTML view exists yet).
- [X] T030 [P] [US3] "Knowledge page" routing passes the `"from your feed: ..."` label straight into the existing `wikiIngest` op; `keeper.ts`'s own "filed from a person" labelling is unmodified and already carries it.
- [X] T031 [US3] Take-back (`unroute()`, `feed-commands.ts`) implemented for roadmap-input (removes the pointer line) and, at the `WorkshopStore`/`feed-events.ts` level, for gate-evidence and step-question (`REVERSIBLE` list, `unrouteItem`) — **diverged**: gate-evidence's take-back reverses only the Feed's own `feed_routing` trail state (`"taken-back"`), not the underlying append-only `kiln.feed-evidence` document fact itself (deliberate: `gate/evidence.ts`'s own convention is "never replaces or hides a prior one," so the mechanism was built the same way, append-only — an honest, acknowledged narrowing of FR-032's "reversible" framing for this one destination).
- [ ] T032 [US3] Auto-withdrawal (FR-033) — **not implemented**. `WorkshopStore`/`feed-events.ts` support a `"withdrawn"` state and `withdrawItem`/`withdrawRouting`, but nothing calls it automatically when a gate closes or a step-question target disappears — a real gap, flagged rather than silently skipped.
- [X] T033 [US3] `feed.test.ts` covers the trail listing (`listRoutings`) and the take-back round trip (including the withdraw-vs-take-back state distinction) — the auto-withdrawal path (T032) has no test since the mechanism itself does not exist yet.

**Checkpoint**: T033's assertions pass; a fed item's own trail is visible and reversible everywhere FR-030 names.

---

## Phase 6: Screen wiring (WEB-3, EXP-6)

**Purpose**: the web front door's existing S19 Feed screen shows this row's own real data (spec.md FR-040…042).

- [X] T034 `data/s19-feed.js` (r57's fixture) deleted; `s19-feed.html`'s own inline script now `fetch`es `/feed` (new GET route, `gate-commands.ts` → `feed-screen.ts`'s `feedScreenData(hostDir)`, reading the real `WorkshopStore`) and renders it through the same `renderFeed`/`pill` functions the fixture used — markup unchanged. `frontend-pages.test.ts`'s T002b/T002c got a named, narrow exclusion for `s19-feed.html`/`s19-feed.js` (the first screen a later row swaps, exactly the case `contracts/data-source-module.md`'s "swap a later row makes" anticipates) — every other screen is still held to the no-`fetch`/own-fixture rule unchanged.
- [X] T035 Verified: proposals render with `muted: true` (feed-screen.ts) since per-item web routing actions are not wired (CLI is the tested routing surface) — a destination this row does not build would render the same way; no markup change needed either way.
- [X] T036 [P] **diverged, scoped down**: the "Feed KILN" button (T014) is wired only on `s19-feed.html` itself, not reachable from the shared frame across all 20 screens — `shared.js`'s `renderFrame` has no capture-button hook point today, and adding one is a shared-chrome design decision beyond this pass (flagged, not silently dropped).
- [X] T037 Re-ran `frontend-pages.test.ts` and `design-system.test.ts`: 11/11 passing, including the new T002b/c exclusion from T034.

**Checkpoint**: the Feed screen renders real items/proposals/trail with no markup rebuild.

---

## Phase 7: Polish & Cross-Cutting Concerns

**Purpose**: the row's own final acceptance (quickstart.md).

- [X] T038 Full new-test suite green: `feed.test.ts` (9/9), `feed-cli.test.ts` (9/9), `frontend-pages.test.ts`/`design-system.test.ts` (11/11).
- [X] T039 Re-ran the full `packages/workshop/tests/*.test.ts` suite (55 tests, every file, not just store-health/registry) — all pass unmodified.
- [X] T040 `kiln check` run; only the already-known, pre-existing `agent.try-run` catalog-dead-type finding remains (confirmed pre-existing: `director/src/questions.ts`, untouched this row, last changed at r18). Along the way, this row's own new events needed real catalog registration (`contracts/events/catalog/feed.ts`, `factory-log-map.ts`, generated schemas, `record/tests/support/examples.ts`) that tasks.md never called out as its own task — fixed as part of T040 rather than left failing.
- [X] T041 Manual walkthrough performed (capture/list/item/route/unroute via CLI against a real `kiln owner`; `/feed` and `/feed/capture` verified against a real owner process with curl and in a real Chrome tab) — not a literal line-by-line quickstart.md walkthrough, but the equivalent real-process verification.
- [X] T042 See the final report delivered to the user in this session (this tasks.md's own divergence notes above are the detailed version); no separate `implementation-report.md` file was written.

---

## Dependencies & Execution Order

### Phase Dependencies

- **Setup (T001-T002)**: no dependencies — start immediately, in parallel.
- **Foundational (T003-T009)**: depends on Setup; BLOCKS all user stories — no destination, sorting, or CLI logic can be implemented before the storage/event/channel substrate exists.
- **User Story 1 (T010-T015)**: depends on Foundational.
- **User Story 2 (T016-T026)**: depends on Foundational; T020-T024 (the five destination mechanisms) are independent of each other and of T016-T019 (sorting itself) — all markable [P].
- **User Story 3 (T027-T033)**: depends on User Story 2 (nothing to take back until routing exists).
- **Screen wiring (T034-T037)**: depends on User Story 1 and User Story 2 (needs real items/proposals to read).
- **Polish (T038-T042)**: depends on every phase above.

### Parallel Example: User Story 2's five destinations

```bash
Task: "Add pointers-append support to roadmap/session.ts (T020)"
Task: "Create gate/feed-evidence.ts (T021)"
Task: "Add a worth-knowing NeedsYouItem source (T022)"
Task: "Wire knowledge-page routing to the existing keeper round trip (T023)"
Task: "Wire question-for-a-step routing to the existing inputs field (T024)"
```

## Implementation Strategy

### MVP scope

User Story 1 alone (capture, kept untouched, T001-T015) is independently valuable and testable — a person can
feed KILN anything and see it stored correctly, even with no sorting or routing yet. User Story 2 is where the
Feed's own safety property (routing as the only real effect) becomes demonstrable.

### Incremental delivery

1. Foundational (T003-T009) → the storage/event/channel substrate exists, nothing user-visible yet.
2. User Story 1 (T010-T015) → capture works end to end; demoable.
3. User Story 2 (T016-T026) → drafts and routing work for all six destinations; demoable.
4. User Story 3 (T027-T033) → trail and take-back complete the safety story.
5. Screen wiring (T034-T037) → the web front door shows it all.
6. Polish (T038-T042) → full regression + manual walkthrough + report.
