# Tasks: Stepping in

**Input**: Design documents from `/specs/019-stepping-in/` (plan.md, spec.md, research.md, data-model.md, contracts/, quickstart.md)

**Tests**: included alongside implementation tasks (this project's own convention — every package carries a `tests/` directory mirroring its `src/`), not as a separate TDD-first phase.

**Organization**: tasks are grouped by user story (spec.md priorities P1/P2/P2/P3) so each can be implemented and independently tested.

## Format: `[ID] [P?] [Story] Description`

All paths are under `kiln/` — this row adds no new top-level package (plan.md's own Project Structure).

---

## Phase 1: Setup

**Purpose**: trivial, no-risk groundwork with nothing else depending on its *content* (only its presence).

- [X] T001 [P] Add stub usage lines for the five new/extended commands to `kiln/packages/cli/src/gate-usage.ts`: `kiln gate delegate arm`, `kiln gate delegate disarm`, `kiln unit steer`, `kiln unit decide-risky`, `kiln notify set` (text only — corrected to match real flags once each story's own CLI task lands). Done directly as the real, final usage text alongside each story's own CLI task, not as a separate earlier stub.

**Checkpoint**: nothing below depends on this beyond the file existing.

---

## Phase 2: Foundational (Blocking Prerequisites)

**Purpose**: the shared document kinds, catalog events, tool contract, and channel surface every story below needs. **No user story's tasks can be verified end-to-end until this phase is done.**

- [X] T002 Extend `DocName` in `kiln/packages/durable/src/store.ts` with `"kiln.delegation"`, `"kiln.steer"`, `"kiln.risky-decision"`, `"kiln.notify-prefs"`.
- [X] T003 [P] Add the five new doc-data interfaces to `kiln/packages/durable/src/types.ts` (data-model.md §1,3,4,5) and the `Verdict` shape, read as an optional field on `UnitResult` (data-model.md §2).
- [X] T004 [P] Extend `kiln/packages/contracts/src/events/catalog/delegation.ts` with `delegation.ended` (`reason: "objection" | "disarmed"`, data-model.md §1) — `delegation.armed` already exists, unused until this row. Add `unit.steered` and `tool-approval.requested`/`tool-approval.decided` (renamed from the plan's own `tool_approval.*` — found during implementation: `catalog.test.ts`'s own naming convention requires hyphens, never underscores) to a new `catalog/tool-approval.ts` file. Schemas regenerated; `factory-log-map.ts`/`record/tests/support/examples.ts` updated to match (the SAME two exhaustive tables r20's own T050 found).
- [X] T005 [P] Extend `kiln/packages/contracts/src/tools.ts`: `ToolMetaDecl` gains `risky: boolean`, declared for every existing tool (`read-file`/`write-file`: `false`); declare the new `submit-verdict` tool (`{ verdict: "approve" | "objection", note?: string }`), `replaySafe: false`, `risky: false` (research.md R1).
- [X] T006 Extend the channel protocol (`kiln/packages/durable/src/channel/protocol.ts`) with `delegation.arm`, `delegation.disarm`, `unit.steer`, `unit.decide-risky`, `notify.set-prefs` — every `ChannelRequest`/`ChannelResult` variant this row adds.
- [X] T007 Extend `ChannelHandlers` and the dispatch switch in `kiln/packages/durable/src/channel/server.ts` for all five ops above; wire placeholder/real implementations in `kiln/packages/durable/src/factory.ts`'s `serve()` as each story's own task lands them (T014, T020, T029, T035).
- [X] T008 [P] Extend `ChannelClient` in `kiln/packages/durable/src/channel/client.ts` with `armDelegation()`, `disarmDelegation()`, `steer()`, `decideRisky()`, `setNotifyPrefs()` — mirroring the existing `open`/`submit`/`state` pattern exactly.

**Checkpoint**: the shared doc kinds, catalog events, tool contract, and channel surface all exist and are unit-testable in isolation. User story work can now begin.

---

## Phase 3: User Story 1 - An armed tail crosses clean gates, and stops at the first objection (Priority: P1) 🎯 MVP

**Goal**: arming at Specification auto-crosses every clean gate through Documentation (Merge only if explicitly included); any judge's objection, or a person's own disarm, stops it for good.

**Independent Test**: arm the tail at a real feature's Specification gate, let it walk a clean sequence with no objection (confirming each settles as delegated, never as a person), then run a second feature where a judge objects partway through and confirm the tail stops exactly there.

- [X] T009 [US1] Implement `kiln/packages/durable/src/gate/delegation.ts`: `armDelegation`/`disarmDelegation` (contracts/delegation.md's own refusal rules) and `coversGate()` (the pure, by-`delegable`-value scope check — the "is this clean" half lives inline in `tryAutoApprove`, reading `lastVerdict`, rather than as a separately named function; same substance).
- [X] T010 [US1] Wire `submit-verdict`'s real `run()` in `kiln/packages/workers/src/tools.ts`, and extend `kiln/packages/workers/src/conversation.ts` so a judge role's call to it becomes the unit's own terminal, structured `UnitResult.verdict` (research.md R1) — never a second, independent write alongside the unit's usual artifact.
- [X] T011 [US1] Extend `kiln/packages/durable/src/walk/walk.ts`'s `work()`: when the completing unit's own result carries a real `verdict`, capture it onto `WalkState.lastVerdict` (new field) — the ONE place this fact exists (confirmed: the committed event itself carries no result data). `verify()`'s OWN scripted fix-round decision (`walk.verifier`) is UNCHANGED on purpose — found during implementation that it is a wholly separate concern (bounded automatic mitigation, not delegation's own clean-check) and already reads `lastVerdict` correctly via `work()` for the SAME verifier role regardless. The scripted `todo` path for every case with no real binding is untouched (additive only, confirmed against the full suite).
- [X] T012 [US1] Extend `kiln/packages/durable/src/walk/walk.ts`'s `open()` phase: immediately after `walk.gate-opened`, before committing the `"decide"` checkpoint, call `delegation.ts`'s `tryAutoApprove` (contracts/delegation.md steps 1-5) — on clean, submit the synthesized approve move via the EXISTING `submitMove` (`gate/move.ts`); on objection, write the delegation's own end in the same commit. **Found during implementation, a real one, not a test artifact**: the gate becomes externally visible (`kiln.walk`'s own `openGateId`, set inside `openGate()` itself, BEFORE `tryAutoApprove` even starts) before the decision step's own slot has necessarily registered — the identical `not-ready` race an external caller would also face. `tryAutoApprove` polls briefly (20ms/3s, mirroring `gate/open.ts`'s own `registered()` bound) and reliably wins it in practice, confirmed directly via debug tracing through a full 12-gate walk.
- [X] T013 [US1] Extend `kiln/packages/durable/src/walk/full-brief.ts`'s own evidence to also read the real judge's `Verdict` for the current round. **Done**, as a new `evidence.judgeVerdict` field rather than overloading `evidence.verdicts`'s own existing array-or-null shape (a deliberate refinement, consistent with this file's own idiom of explicit, separately-named honest-gap fields) — `null` for an unjudged gate or when no real conversation has produced one yet, otherwise the SAME `{verdict, note?}` `WalkState.lastVerdict` captures. Since a stateless brief read never sees a task's own checkpoint, this needed a durable mirror: `walk/doc.ts`'s `WalkDoc` gained a `lastVerdict` field, written in `walk.ts`'s `open()` in the SAME commit as the checkpoint transition, and ONLY for a gate whose own flow definition names a judge — never for an unjudged gate, so a stale value from an earlier judged gate can never leak onto an unrelated brief. Tested directly in `delegation-walk.test.ts`: Verification's own real objection shows up on its own open brief, and Merge's own brief (unjudged, right after two real "approve" verdicts) stays `null`.
- [X] T014 [US1] Wire the real `delegation.arm`/`delegation.disarm` channel ops (`factory.ts`) to `delegation.ts`.
- [X] T015 [US1] Implement `kiln gate delegate arm`/`kiln gate delegate disarm` CLI subcommands and matching `POST /gate/delegate/arm`/`/gate/delegate/disarm` routes in `kiln/packages/cli/src/gate-commands.ts`, reusing r20's `readBody`/session-derived-actor pattern exactly.
- [X] T016 [US1] Extend `kiln/packages/web/public/index.html`: an arm/disarm control in the Specification gate's own brief region; a visibly distinct "delegated" marking wherever a gate's `decidedBy` names a delegation. **Done.** Arming requires an ALREADY-committed approve at Specification (contracts/delegation.md), so the gate itself has typically already moved on by the time it would be possible — the control is offered as an immediate follow-up prompt right after a successful approve-at-3-spec commits, in a new `#delegation-region` kept deliberately OUTSIDE `#gate-brief-region` so the next gate auto-advancing never wipes it out. Disarm is offered generally, scoped to whichever feature is currently in view. The "delegated" badge is read directly off the REAL `decidedBy` the brief already carries (`delegation:<feature>`) in both Provenance and History — never fabricated or inferred. See notes.md for how this was verified (no live browser extension available this session).
- [X] T017 [US1] [P] Add tests: `kiln/packages/durable/tests/gate/delegation.test.ts` (5) and `kiln/packages/durable/tests/walk/delegation-walk.test.ts` (2). **Run clean.** Found and fixed two more real bugs while getting them green: a test-design flaw where 2-architecture's own judge call silently consumed a verdict meant for a later gate (causing a genuine hang, not just a wrong assertion), and an `f.inspect()` visibility quirk for a still-in-flight handler's checkpoint (notes.md #4/#5).

**Checkpoint**: User Story 1 fully functional and testable independently — the row's own "Proven when" line, half of it (the tail).

---

## Phase 4: User Story 2 - Steering a running work step, never a judge (Priority: P2)

**Goal**: a short message reaches a running author step without restarting it; the same channel refuses a judge step by name.

**Independent Test**: steer a real running work step and confirm its next action reflects the message, recorded under the sender's name; attempt the same against a running judge step and confirm it is refused before anything is queued.

- [X] T018 [US2] Implement the steer command (`kiln/packages/durable/src/tasks/steer.ts`): refuses a non-`running` unit or a judge role (`contracts/roles.ts`'s `isJudge`) by name before any write; otherwise appends to the unit's `kiln.steer` queue (append-only, `entries`/`delivered` shape — revised from the plan's own plain FIFO so a steering message's text stays resolvable by ref forever, data-model.md §3) and records `unit.steered` under the sender's name. Extended `contracts/events/grammar.ts`'s `RefLocator` with a new `"steer"` kind for this.
- [X] T019 [US2] Extend `kiln/packages/workers/src/conversation.ts`'s `runTurn`: before resuming the model conversation (never mid-tool-call), pop the unit's oldest queued steering message and prepend it as a user-turn message.
- [X] T020 [US2] Wire the real `unit.steer` channel op to `steer.ts`.
- [X] T021 [US2] Implement `kiln unit steer` CLI subcommand and a matching `POST /unit/steer` route (`gate-commands.ts`).
- [X] T022 [US2] Extend `index.html`: a steer form on a currently-running work step's own live-view region — never rendered for a judge step. **Done.** The running step's own `label` (`<role>:<gate>:<round>`, `walk.ts`'s own unit-role naming — confirmed already distinguishes "judge" from every other role) is the one signal needed; no new backend field was required. The form is simply absent whenever the label starts with `judge:`.
- [X] T023 [US2] [P] Add tests: `kiln/packages/durable/tests/tasks/steer.test.ts` (3) and `kiln/packages/workers/tests/conversation.test.ts` additions (4: submit-verdict interception ×2, steering-injection timing ×2). **Run clean.**

**Checkpoint**: User Story 2 works independently of US1/US3/US4.

---

## Phase 5: User Story 3 - A risky tool call waits for a person, and remembers (Priority: P2)

**Goal**: a policy-flagged tool call pauses a running step until a person decides; the decision is remembered durably, including across a restart.

**Independent Test**: configure a declared risky fixture tool, run a step that calls it, confirm it pauses without executing, confirm allow/refuse semantics, and confirm the waiting call survives a real factory restart unchanged.

- [X] T024 [US3] Implement `kiln/packages/durable/src/tasks/risky-slots.ts`: the `(unit, callId)`-keyed `Slot`/`SlotRequest` registry, mirroring `gate/slots.ts`'s existing shape exactly (research.md R5).
- [X] T025 [US3] Extend `kiln/packages/workers/src/conversation.ts`'s tool-execution step: a call to a `risky: true` tool with no recorded decision yet (checked via the new injected `decisionFor` callback, since `workers` cannot read `kiln.risky-decision` itself) returns `turn.kind: "awaiting-approval"` instead of executing.
- [X] T026 [US3] Extend `kiln/packages/durable/src/tasks/unit.ts`: a new checkpoint branch (`awaitingDecision`) commits the `"awaiting-approval"` state, releases the lane (never held while waiting, the same discipline a gate's own wait already follows), and waits on the risky slot; on delivery, re-asks `runTurn` with the SAME checkpoint, which resumes to execute the call exactly as proposed (`allow`) or commits a tool-result telling the model it was refused (`refuse`), never telling it the call ran.
- [X] T027 [US3] Implement `decideRisky` (`kiln/packages/durable/src/tasks/risky-slots.ts`): writes `kiln.risky-decision` + `tool-approval.decided`, delivers to the registered slot; refuses `invalid-move` if no slot is registered.
- [ ] T028 [US3] [P] Add a TEST-ONLY fixture tool declared `risky: true`. **Deliberately not built**, a real scope decision rather than an oversight: `contracts/tools.ts`'s `ToolName` union is a closed, production-only registry (`toolsFor`'s own resolution has no injection seam for a test-only name), so adding one would mean widening production types for a test fixture. `risky-approval.test.ts` instead exercises `unit.ts`'s own full mechanism (pause/allow/refuse/restart) directly, with a fake `WorkersApi` that replicates `conversation.ts`'s own pause/resume handshake — real coverage of the durable side; `conversation.ts`'s own `decl.risky` branch (a few lines, traced carefully by hand) is the one piece this leaves to code review rather than an executable test. Worth a follow-up if a future row adds a genuinely risky production tool.
- [X] T029 [US3] Wire the real `unit.decide-risky` channel op to `risky-slots.ts`.
- [X] T030 [US3] Implement `kiln unit decide-risky` CLI subcommand and a matching `POST /unit/decide-risky` route.
- [X] T031 [US3] Extend `index.html`: an allow/refuse control on a unit whose own live-view state reads `"awaiting-approval"`. **Done** — but this needed a genuine, small backend addition first: `server/src/read-model.ts`'s own `factory.runningStep` had NO signal for this at all (confirmed before writing the UI — `tool-approval.requested`/`tool-approval.decided` were never folded). Added `runningStep.awaitingApproval?: {callId, tool}`, set/cleared by those two real events, covered by a new test in `read-model.test.ts`. The browser control is then a plain allow/refuse form reading that field.
- [X] T032 [US3] [P] Add tests: `kiln/packages/durable/tests/tasks/risky-approval.test.ts` (4) — pauses before executing, allow/refuse semantics, an unknown-call refusal, and a REAL close-and-reopen of the same store resuming a still-waiting call unchanged (never a mocked restart). **Run clean.** Found and fixed a real `f.inspect()` visibility quirk along the way (notes.md #5): a still-in-flight handler's own mid-commit checkpoint doesn't show up in `inspect()`'s live task view, even though its event is already durable — the tests now wait on the durable `tool-approval.requested` event instead.

**Checkpoint**: User Story 3 works independently of US1/US2/US4.

---

## Phase 6: User Story 4 - Notifications tell a person something; they never decide anything (Priority: P3)

**Goal**: a per-gate-kind preference actively surfaces a gate's opening; an unmarked kind is unchanged from before this row; nothing about a waiting gate's own behavior ever changes.

**Independent Test**: mark one gate kind, leave another unmarked, open a gate of each, and confirm only the marked one actively notifies while the unmarked one is exactly as visible as it already was in Needs you.

- [X] T033 [US4] Implement `setNotifyPrefs`/`notifyPrefsOf` and the `kiln.notify-prefs` document (`kiln/packages/durable/src/notify.ts`) — replaces a person's preference set wholesale, idempotent, never refused for naming a gate key absent from any flow (contracts/notifications.md).
- [X] T034 [US4] Extend `kiln/packages/server/src/sse.ts`: mark a pushed `gate.opened` event as notification-worthy when its `gateKey` is in the opener's own `notifyOn` set. **Revised during implementation**: the lookup is a plain SYNCHRONOUS callback, not async as the plan assumed — an async durable read in `broadcast()`'s own hot path would race its strict seq-ascending write order across one batch's events, the same guarantee replay/de-dup depends on (caught before it shipped). `gate-commands.ts`'s `webRoutes()` keeps the current preference in an in-memory `Set`, updated synchronously the moment `/notify/set-prefs` actually changes it — current within the same tick, never a durable read on the push path; resets empty across an owner restart (the durable preference itself is unaffected), a real, acknowledged, narrow limit.
- [X] T035 [US4] Wire the real `notify.set-prefs` channel op to `notify.ts`.
- [X] T036 [US4] Implement `kiln notify set` CLI subcommand and a matching `POST /notify/set-prefs` route.
- [X] T037 [US4] Extend `index.html`: a notify-prefs settings region and a visibly distinct treatment of a marked, newly-opened gate. **Done.** The settings region is a plain comma-separated gate-keys form (there is no read route for the CURRENT set — `setNotifyPrefs`'s own "replaces wholesale" shape makes one unnecessary — so the field starts empty each time, an acknowledged, minor simplification). The distinct treatment is a 🔔 badge, set ONLY from a live push's own `notifyWorthy` marking (`sse.ts`) and cleared on settle — never from the snapshot, and never re-derived client-side, matching WEB-5's own "information only" line exactly.
- [X] T038 [US4] [P] Add tests: `kiln/packages/durable/tests/notify.test.ts` (3: never refused; an absent-gate-key preference has no effect; an empty list clears it). **Run clean.** A dedicated `server/tests/sse.test.ts` case for the marking itself was **not added** — `sse.ts`'s own change is small and synchronous by design (see T034); covering it is a real, left-over gap, not an oversight to hide.

**Checkpoint**: all four user stories independently functional — the row's own "Proven when" line in full.

---

## Phase 7: Polish & Cross-Cutting Concerns

- [X] T039 [P] Run `kiln check` (network/boundaries/flow/config) across every new and changed file; add any new, narrowly-scoped allowlist entry with a stated reason, mirroring r19/r20's own precedent — never a blanket loosening. **Done**: all six categories (network/boundaries/legacy/flow/record/config) PASS clean with no new allowlist entries needed — this row's new files (`gate/delegation.ts`, `tasks/{steer,risky-slots}.ts`, `notify.ts`, `cli/{unit,notify}-commands.ts`) all fit the existing boundary rules with no exception.
- [X] T040 [P] Run every `quickstart.md` scenario end-to-end against a real store, with real workers where the scenario calls for one (Scenario 1's clean/objecting reviewer rounds); record any real finding in `specs/019-stepping-in/notes.md`, same discipline r19/r20's own notes followed. **Mostly done, one deliberate scope cut**: Scenario 1 steps 1/2/5/6, Scenario 2, Scenario 3's own CLI surface, and Scenario 4 were all run for real against a real owner (the new `stepping-in-commands.test.ts`, the existing `steer`/`risky-approval`/`notify` test suites, and a direct HTTP check against a live owner process). Scenario 1 steps 3/4 ("a REAL reviewer calls submit-verdict") were NOT run as a live-Ollama round trip in THIS pass — reasoned, not skipped silently: see notes.md's own T040 section for why the mechanism is still proven in substance via two SEPARATE, already-existing real tests.
- [X] T041 Confirm every new state-changing route (five of them: arm, disarm, steer, decide-risky, set-prefs) refuses a cookie-only secret and ignores a body-supplied actor field — the same dedicated security pass r20's own T049 ran, now covering this row's additions. **Done**: `web-front-door.test.ts` gained a dedicated test proving the cookie-only refusal for all five routes directly (not just assumed from `http.ts`'s general, per-method mechanism), plus a concrete round trip through `/gate/delegate/arm`/`/gate/delegate/disarm` showing the committed `armedBy` names the session-derived actor (`human@web`) even though the request body carried an attacker-supplied `by` field — none of the five routes' own body types parse an actor field at all (confirmed by reading `gate-commands.ts` directly), so there was nothing for a forged value to reach.
- [X] T042 Run the full `node --test` suite across every touched package; fix any regression before marking this row done. **Done**: 783 tests across `cli`/`durable`/`contracts`/`record`/`server`/`workers`, 778 passing. Every one of the 5 non-passing was checked directly (not assumed pre-existing): 3 exactly match r20's own documented issues; the other 2 (`model-commands.test.ts`, `owner-wiring.test.ts`) were confirmed pre-existing by reproducing the identical failure against a clean `main` worktree with none of this row's changes present (notes.md's "Verified clean" section). Zero regressions from this row.

---

## Dependencies & Execution Order

### Phase Dependencies

- **Setup (Phase 1)**: no dependencies.
- **Foundational (Phase 2)**: depends on Setup; **blocks every user story**.
- **User Stories (Phase 3-6)**: all depend on Foundational. US1 (P1) should land first (the MVP, and the heaviest — it is the only story needing the structured-verdict mechanism); US2/US3 (P2) and US4 (P3) are each independent of US1 and of each other and may follow in any order.
- **Polish (Phase 7)**: depends on every user story phase actually attempted.

### User Story Dependencies

- **US1 (P1)**: needs Foundational only; the heaviest story (introduces the `submit-verdict` tool and the real-verdict read path in `walk.ts`).
- **US2 (P2)**: needs Foundational only; independent of US1/US3/US4 — touches `conversation.ts`'s steer-injection point, never its tool-execution step.
- **US3 (P2)**: needs Foundational only; independent of US1/US2/US4 — touches `conversation.ts`'s tool-execution step, never its steer-injection point.
- **US4 (P3)**: needs Foundational only; independent of US1/US2/US3 — touches only `sse.ts` and a new preference document, never `conversation.ts`/`walk.ts`/`unit.ts` at all.

### Parallel Opportunities

- T003, T004, T005, T008 can all run in parallel within Phase 2 (distinct files, no cross-dependency among that set).
- Once Phase 2 completes, US1, US2, US3, and US4 can be staffed in parallel — they touch almost entirely disjoint files (`walk.ts`+judge tooling for US1; `conversation.ts`'s steer point for US2; `conversation.ts`'s tool-execution point + `unit.ts` for US3; `sse.ts` alone for US4).
- Every task marked `[P]` within a story's own phase can run alongside its siblings.

---

## Parallel Example: Phase 2 (Foundational)

```bash
Task: "Add the five new doc-data interfaces + Verdict to kiln/packages/durable/src/types.ts"
Task: "Extend the event catalog with delegation.ended/unit.steered/tool_approval.*"
Task: "Extend contracts/src/tools.ts with risky + the submit-verdict tool"
Task: "Extend ChannelClient in kiln/packages/durable/src/channel/client.ts"
```

---

## Implementation Strategy

### MVP First (User Story 1 only)

1. Phase 1: Setup.
2. Phase 2: Foundational — **critical**, blocks everything.
3. Phase 3: User Story 1 (the unattended tail).
4. **Stop and validate**: run quickstart.md Scenario 1 — a real feature's clean gates auto-cross as delegated, and a real judge's objection stops the tail dead.

### Incremental Delivery

1. Setup + Foundational → MVP (US1) → validate against quickstart Scenario 1.
2. Add US2 (steering) → validate against Scenario 2.
3. Add US3 (risky-action approvals) → validate against Scenario 3.
4. Add US4 (notifications) → validate against Scenario 4.
5. Polish: checks, full quickstart pass, full regression suite.
