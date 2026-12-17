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

- [ ] T001 [P] Create `kiln/packages/workshop/tests/feed.test.ts` with a harness that opens a real `WorkshopStore` against a temporary directory, mirroring `store-health.test.ts`'s own setup/teardown — no assertions yet.
- [ ] T002 [P] Create `kiln/packages/cli/tests/feed-cli.test.ts` with a harness that starts a real `kiln owner` against a temporary store (`withOwner`, matching `frontend-serving.test.ts`'s own helper) — no assertions yet.

**Checkpoint**: every task below can add to one of these two running harnesses.

---

## Phase 2: Foundational (Blocking Prerequisites)

**Purpose**: the storage, event, and channel substrate every user story depends on.

**⚠️ CRITICAL**: no user story task can be implemented until this phase is complete.

- [ ] T003 In `kiln/packages/workshop/src/store.ts`, add the `feed_item`, `feed_capture`, `feed_version`, `feed_proposal`, and `feed_routing` tables to `WorkshopStore`'s own `SCHEMA` block (data-model.md §1-§3), plus matching methods (`captureItem`, `recordCapture`, `recordVersion`, `writeProposal`, `rejectProposal`, `routeItem`, `unrouteItem`, `withdrawRouting`, `getItem`, `listItems`, `getProposal`, `listRoutings`) following the exact naming/row-mapping style the existing `health_signal`/`health_baseline` methods already use.
- [ ] T004 Create `kiln/packages/workshop/src/feed-events.ts`: free functions (never `WorkshopStore` methods, mirroring `health-telemetry.ts`'s own `commit` wrapper exactly) that call a `WorkshopStore` method from T003 and then `appendEvent(join(hostDir, EVENTS_LOG_NAME), {...}, now)` for each of `feed.captured`, `feed.sorted`, `feed.sort-failed`, `feed.routed`, `feed.unrouted` (data-model.md §4). Depends on T003.
- [ ] T005 [P] In `kiln/packages/workshop/tests/feed.test.ts` (T001), write failing assertions for the full capture → sort → route → take-back round trip against a real `WorkshopStore` + `feed-events.ts`: capture creates a `feed_item` row and a `feed.captured` event; a duplicate-hash capture adds a `feed_capture` row, not a new item; a secret-shaped capture is flagged but not blocked; routing creates a `feed_routing` row and a `feed.routed` event; a second routing of the same already-active destination is refused; take-back sets `state: "taken-back"` and commits `feed.unrouted`. Depends on T003, T004.
- [ ] T006 Create `kiln/packages/workshop/src/feed-raw-store.ts`: write/read an item's own raw content to/from `<hostDir>/feed/<itemId>/original.<ext>` (plus an `extracted.txt` sidecar when present), never inside SQLite or the event log (data-model.md §5). Depends on T003.
- [ ] T007 In `packages/durable/src/channel/protocol.ts` and `packages/durable/src/channel/client.ts`'s `ChannelClient` interface, add `feedCapture`, `feedList`, `feedItem`, `feedRoute`, `feedUnroute` method signatures, following the exact shape every existing method there already uses (e.g. `wikiIngest`, `needs`). Depends on T003.
- [ ] T008 In `packages/durable/src/channel/server.ts`, implement the five new dispatch cases from T007 against the `WorkshopStore`/`feed-events.ts` functions from T003/T004/T006. Depends on T004, T006, T007.
- [ ] T009 [P] Create `kiln/packages/cli/src/feed-commands.ts`: `feedCommand` dispatching `kiln feed <text|path>` / piped stdin, connecting to the owner channel exactly like `wiki-commands.ts`'s own `withClient` helper, calling `feedCapture`. Register it in `kiln/packages/cli/src/main.ts`'s dispatch block, alongside `wiki`/`roadmap` (contracts/feed.md). Depends on T007.

**Checkpoint**: `node --experimental-strip-types --test kiln/packages/workshop/tests/feed.test.ts` passes; the channel and CLI plumbing exists, even though no destination or sorting logic is wired yet.

---

## Phase 3: User Story 1 - Feed KILN anything, kept exactly as given (Priority: P1) 🎯 MVP

**Goal**: a person can feed any of the seven kinds from the web front door or the CLI, stored untouched (spec.md FR-001…006).

**Independent Test**: `kiln feed "some text"` and `kiln feed ./a-file.txt` against a real workshop; confirm byte-identical storage, capture metadata, and the secret-scan/dedup/size-cap behaviors (spec.md's own Independent Test for US1).

- [ ] T010 [US1] In `feed-commands.ts`/the channel server's `feedCapture` handler, detect `kind` from the capture surface (text literal, file extension/MIME, piped stdin as text) and call `WorkshopStore.captureItem` (T003) + `feed-raw-store.ts` (T006) + `feed-events.ts`'s capture wrapper (T004).
- [ ] T011 [US1] Wire `findSecretLike` (`packages/record/src/config/secrets.ts`, research.md R6-adjacent reuse) into the capture path: a match sets `secretFlagged: true` on the `feed_item` row, never blocks capture (FR-003).
- [ ] T012 [US1] Wire content-hash deduplication: a capture whose hash matches an existing `feed_item` adds a `feed_capture` row (T003) instead of a new item (FR-004).
- [ ] T013 [US1] Wire the size-cap/unsupported-kind refusal: a capture over the configured cap, or of an unrecognized kind, is refused with the reason and the cap stated, nothing partially stored (FR-005).
- [ ] T014 [P] [US1] In `kiln/packages/web/public` (the shared frame markup already present on all 20 screens since r57), wire the existing "Feed KILN" button/drag-and-drop/paste action to call `feedCapture` through the web front door's own existing channel, matching how other write actions already call it.
- [ ] T015 [US1] In `kiln/packages/cli/tests/feed-cli.test.ts` (T002), write assertions for: a real `kiln feed "text"` round trip, a real `kiln feed ./file` round trip, the duplicate-hash collapse, the secret-flag path, and the size-cap refusal (US1 Scenarios 1-5). Depends on T010-T013.

**Checkpoint**: T015's assertions pass; a fed item exists, untouched, with no proposal or routing yet.

---

## Phase 4: User Story 2 - See what KILN found, and choose where it goes (Priority: P1)

**Goal**: a labelled, checked draft proposes destinations from the closed list; a person's choice produces its own fixed, real effect (spec.md FR-010…027).

**Independent Test**: feed an item, confirm its draft names only closed-list destinations and real citations, then choose each destination in turn and confirm its own documented effect — and that "not now" does nothing (spec.md's own Independent Test for US2).

- [ ] T016 [US2] Create `kiln/packages/workshop/src/feed-sort.ts`: schedules the sorting `kiln.unit` (research.md R1 — the keeper/planner precedent, workshop-scoped), duplicating `keeper.ts`'s own `finalAnswer`/`stripCodeFence` output parsing rather than importing it.
- [ ] T017 [US2] In `feed-sort.ts`, implement the deterministic "intake" extraction (research.md R6): plain text of text/file/folder content, ticket-id/path regex matches, a link's URL and (if egress policy allows) its page title; an image/voice item's own proposal states extraction is not yet available for that kind.
- [ ] T018 [US2] In `feed-sort.ts`, validate the sorting unit's own output against the closed list and against each cited target's own existence (FR-012, data-model.md §2) before writing a `feed_proposal` row; a failing output calls `feed-events.ts`'s sort-failed path instead (`could-not-be-sorted`, reason recorded) and writes no `feed_proposal` row.
- [ ] T019 [US2] Hook `feed-sort.ts` into the same periodic/event-driven trigger point the health watcher's own tick already uses (`health-telemetry.ts`'s `health.watcher-heartbeat` precedent) so a newly-captured item is sorted automatically, without a person's own command.
- [ ] T020 [P] [US2] Add `pointers`-append support to `kiln/packages/director/src/roadmap/session.ts`: a "roadmap input" routing appends one labelled plain-text line to the existing roadmap brief's `pointers` field (research.md R5, data-model.md §6) — no schema change.
- [ ] T021 [P] [US2] Create `kiln/packages/durable/src/gate/feed-evidence.ts`: an additive `{gateId, itemId, attachedBy, attachedAt}` fact appended to a named, still-open gate's own document (`gate/documents.ts`'s existing evidence-grants convention), surfaced in that gate's brief's evidence part only (research.md R3, data-model.md §6).
- [ ] T022 [P] [US2] In `kiln/packages/durable/src/types.ts` and wherever `NeedsYouItem` is assembled, add a `"worth-knowing"` entry sourced from `feed_routing` rows targeting `"suggestion"`, naming the fed item and its target foundation (research.md R4, data-model.md §6) — no owner-routing logic, since `kiln-v1` has one engineer.
- [ ] T023 [P] [US2] Wire "knowledge page" routing to the existing keeper-unit round trip unmodified (`scheduleKeeperUnit`/`awaitKeeperOutput`/`finalizeKeeperWork`, role `"keeper"`, operation `"ingest"`), passing the item's own content/extracted text as `inputs` (data-model.md §6).
- [ ] T024 [P] [US2] Wire "question for a step" routing to hold the item (`feed_routing.state: "active"`, `target: <step kind>`) and append it, labelled, to the next matching step's own `inputs` field once that step is scheduled (data-model.md §6) — the same `inputs` mechanism `scheduleKeeperUnit`/`schedulePlannerUnit` already use.
- [ ] T025 [US2] Wire "not now" as a true no-op (FR-026) and the redundant-routing refusal (FR-027, already covered by T003/T005's own `WorkshopStore` validation — confirm here against the full routing dispatch, not just the store method).
- [ ] T026 [US2] In `kiln/packages/workshop/tests/feed.test.ts` and `kiln/packages/cli/tests/feed-cli.test.ts`, write assertions covering all nine US2 acceptance scenarios: a draft naming only closed-list destinations; each of the five real destinations' own documented effect; "not now"; a could-not-be-sorted item remains routable by hand; a fabricated/nonexistent-target proposal is rejected before being shown. Depends on T016-T025.

**Checkpoint**: T026's assertions pass; every destination in the closed list does its own real, documented thing.

---

## Phase 5: User Story 3 - A trail, and the ability to take it back (Priority: P2)

**Goal**: every use of a fed item shows "from your feed" with a working link back; every reversible destination can be taken back (spec.md FR-030…033).

**Independent Test**: route one item to each reversible destination, confirm the "from your feed" label and link on each destination's own surface, then take one back and confirm the destination's content reverts and the item returns to `waiting` (spec.md's own Independent Test for US3).

- [ ] T027 [P] [US3] Add the "from your feed" label + link to the roadmap brief's rendering of a Feed-sourced `pointers` entry (T020).
- [ ] T028 [P] [US3] Add the "from your feed" label + link to a gate brief's rendering of a `feed-evidence.ts` fact (T021) in its evidence part.
- [ ] T029 [P] [US3] Add the "from your feed" label + link to the Needs-you rendering of a `"worth-knowing"` suggestion entry (T022).
- [ ] T030 [P] [US3] Add the "from your feed" label + link to a knowledge page drafted from a fed item (T023) — the same "filed from a person" labelling `keeper.ts` already supports, extended to also name the fed item.
- [ ] T031 [US3] Implement take-back (`feedUnroute`) for the three reversible destinations: roadmap input (remove the `pointers` line), gate evidence (remove the fact — only while the gate is still open), question for a step (remove from the held `inputs` queue, only while not yet consumed) — each via `feed-events.ts`'s unroute wrapper (T004).
- [ ] T032 [US3] Implement auto-withdrawal (FR-033): when a routed destination's own target disappears before consumption (the gate closes, the step is never scheduled before some reasonable retention window, the mentioned factory is archived), the routing's `state` becomes `"withdrawn"` and the item returns to `waiting` for that destination, committing `feed.unrouted` with `actor: "system"`.
- [ ] T033 [US3] In `kiln/packages/workshop/tests/feed.test.ts`, write assertions for the full trail (an original item lists every destination, who, when, state) and take-back round trip across all three reversible destinations, plus the auto-withdrawal path. Depends on T027-T032.

**Checkpoint**: T033's assertions pass; a fed item's own trail is visible and reversible everywhere FR-030 names.

---

## Phase 6: Screen wiring (WEB-3, EXP-6)

**Purpose**: the web front door's existing S19 Feed screen shows this row's own real data (spec.md FR-040…042).

- [ ] T034 Replace `kiln/packages/web/public/data/s19-feed.js` (r57's fixture module) with a real data-source module reading `feedList`/`feedItem` through the web front door's existing channel, per r57's own `contracts/data-source-module.md` convention — `s19-feed.html`'s own markup is unchanged.
- [ ] T035 Confirm (and where needed, adjust only the data-source module, never the markup) that a proposal action belonging to a destination this row does not build ("Feature candidate", "Keep as note") remains visually present but produces no effect when clicked (FR-041).
- [ ] T036 [P] Confirm the "Feed KILN" action (T014) is reachable from every one of the 20 screens' own shared frame, not only `s19-feed.html` (FR-042).
- [ ] T037 Re-run `kiln/packages/web/tests/frontend-pages.test.ts` and `kiln/packages/web/tests/design-system.test.ts` and confirm both still pass unmodified (SC-006) — no screen markup changed.

**Checkpoint**: the Feed screen renders real items/proposals/trail with no markup rebuild.

---

## Phase 7: Polish & Cross-Cutting Concerns

**Purpose**: the row's own final acceptance (quickstart.md).

- [ ] T038 Run the full new-test suite: `feed.test.ts`, `feed-cli.test.ts`, `frontend-pages.test.ts`, `design-system.test.ts` — all green.
- [ ] T039 Re-run `kiln/packages/workshop/tests/store-health.test.ts` and `kiln/packages/workshop/tests/registry.test.ts` and confirm both still pass unmodified (no existing `WorkshopStore` table or method changed shape).
- [ ] T040 Run `node packages/cli/src/main.ts check` and confirm no new failure beyond the already-known, pre-existing `agent.try-run` catalog-dead-type finding.
- [ ] T041 Manual walkthrough per quickstart.md steps 1-11 against a real `kiln owner`.
- [ ] T042 Update `specs/029-feed/implementation-report.md` (new file, matching r28's own convention) summarizing what was built, the three author-resolved calls (gate evidence/suggestion mechanisms, OCR/transcription scope-down, editor-capture deferral), and verification performed.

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
