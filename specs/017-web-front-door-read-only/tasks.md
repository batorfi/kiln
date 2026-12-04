---

description: "Task list for web front door, read-only (row r19)"
---

# Tasks: Web front door, read-only (row r19)

**Input**: Design documents from `/specs/017-web-front-door-read-only/`

**Prerequisites**: [plan.md](./plan.md), [spec.md](./spec.md); [research.md](./research.md) (R1–R7), [data-model.md](./data-model.md), [contracts/](./contracts/) (`web-session.md`, `web-live-push.md`, `web-screens.md`), [quickstart.md](./quickstart.md).

**Tests**: **Included — they are the acceptance.** The row's own words are "a second browser tab without the secret sees nothing; a reconnect resumes from its last seq with no polling" — a guarantee nobody tried to break proves nothing (r13–r18's lesson, carried forward).

**Organization**: by user story, in the order the *implementation* needs them. **Foundational (the secret document, the bare HTTP server, owning its lifecycle inside `kiln owner`) → US1 (session security — self-contained, no backbone dependency) → US2 (the live-push mechanism + the Factory live view screen it serves) → US3 (reconnect/resume — extends US2's own connection handling) → US4 (Workshop overview) → US5 (Feature record) → US6 (basic metrics, Should) → Polish**. This mirrors r18's own tasks.md departing from spec display order for the same reason: US1/US2/US3 are all spec P1, but US1 needs nothing from the backbone at all, so it is provably correct before the live-push machinery exists; US3 cannot be built or tested before US2's own connection/batching code exists to extend.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: can run in parallel (different files, no dependency on an unfinished task)
- **[Story]**: US1…US6 as in [spec.md](./spec.md); Setup, Foundational and Polish tasks have none
- Paths are relative to the repository root. `kiln/` is the codebase. Abbreviations: `C/` = `kiln/packages/contracts/`, `D/` = `kiln/packages/durable/`, `SRV/` = `kiln/packages/server/` (new source, pre-existing package stub), `WEB/` = `kiln/packages/web/` (new static assets, pre-existing package stub), `CLI/` = `kiln/packages/cli/`, `S/` = `specs/017-web-front-door-read-only/`.

## Ground rules (from the plan, the Constitution Check, and research.md)

- **Every r12–r18 test stays green at every commit.** The existing Unix-socket channel (`D/src/channel/*`) is never touched — if a task seems to need a new channel op for events, stop: research R1 decided the web server runs *inside* the owner process precisely to avoid that.
- **No new dependency.** `node:http` and Server-Sent Events only (research R2) — if a task seems to need a WebSocket library or a routing framework, stop.
- **The secret lives in a durable document (`kiln.web-session`), never in `owner-lock.ts`'s own lock row** (research R3) — that row is deleted on every clean stop; a task that stores the secret there would break the row's own clarified "survives a restart of the same store" guarantee.
- **The read model is a cache, never persisted** (research R4) — if a task seems to commit it as a document, stop: rebuilding from `seq` 1 on every process start is the whole point, and it costs nothing because the backbone already guarantees it.
- **Every request this row serves passes the same session check, with no exception** — the shell page, any static asset, and the SSE connection's own opening request alike (FR-002/003, `web-session.md`).
- **This row adds zero state-changing requests.** If a task seems to add a route that writes anything to the factory, stop: that is r20's, not this row's (SC-005).
- **S3 "Coming back," the full OBS-1 metrics taxonomy, and anything beyond S1/S4(read-only)/S5 are explicitly not this row** (Clarifications) — if a task seems to need one of them, stop.
- Every phase ends with a commit and a recorded checkpoint in `S/baseline.md`. Nothing here edits `specs/ROADMAP.md`: closing r19 is the human's Roadmap-gate move. `legacy/` is not touched.

---

## Phase 1: Setup

**Purpose**: the baseline reading and the directories the design needs.

- [X] T001 Take the **"before"** readings and create `S/baseline.md`: Node/npm versions; `cd kiln && npm test`, `npm run proof`, `npm run check` exit codes, counts and seconds (r18's closing state, PR #11); `git rev-parse HEAD:legacy` and the hash of `specs/ROADMAP.md`.
- [X] T002 [P] Scaffold `SRV/src/` and `SRV/tests/` (the package's first source files — `kiln.json` already exists, reading "arrives with r19").
- [X] T003 [P] Scaffold `WEB/public/` with a minimal placeholder `index.html` (so `http.ts` has something real to serve from day one — the real markup for each screen is built in that screen's own phase, US2/US4/US5).

**Checkpoint**: `npm test` and `npm run check` unaffected (empty `server/src/` and a placeholder asset don't change any existing behavior yet).

---

## Phase 2: Foundational (the secret document, the bare HTTP server, owner-process lifecycle — blocking)

**Purpose**: everything every user story needs before any request can be served at all. **No screen content yet.**

**⚠️ CRITICAL**: no user story work begins until the checkpoint at T008.

- [X] T004 [P] `D/src/store.ts` (research R3): `DocName`/`DOC_NAMES` gains `"kiln.web-session"` — the same one-line addition r17's `"kiln.config-blob"` and r18's `"kiln.draft"`/`"kiln.draft-target"` already made. Tests: none needed in isolation (the type addition has no behavior of its own); exercised directly by T005's own tests.
- [X] T005 `SRV/src/session.ts` (data-model.md §1, contracts/web-session.md): `loadOrCreateSecret(commands: CommandApi): Promise<string>` — commits (or reads back, "create from seed if absent") the `kiln.web-session/secret` document inside one commit, the exact pattern `director/src/store.ts`'s own `commitDraftCreated` already uses (depends on T004). Tests `SRV/tests/session.test.ts`: against a real, in-process factory (the same `withFactory` test-harness style r18's own `director/tests/*.test.ts` use), the first call seeds a fresh secret; a second call against the SAME factory returns the identical value; a call against a DIFFERENT store's factory returns a different one.
- [X] T006 `SRV/src/http.ts`: a bare `node:http` server — binds to loopback only (FR-001, no configuration option to widen it), listens, serves a generic 404 for any route (no real routes yet), and exposes `start()`/`stop()` matching the owner's own lifecycle. Tests: starts and stops cleanly in isolation; confirms it never binds to a non-loopback address.
- [X] T007 `CLI/src/gate-commands.ts`'s `ownerCommand`: starts `http.ts`'s server (and calls `session.ts`'s `loadOrCreateSecret` once, via `real.lane`'s already-open `Factory.commands`) alongside the existing Unix-socket channel, after `startOwner` resolves; stops it on the same shutdown path the channel already uses (depends on T005, T006). Tests `CLI/tests/`: a real `kiln owner --store <dir>` now also has an HTTP port open; stopping the owner (SIGTERM) closes both the channel and the HTTP server cleanly.
- [X] T008 **Checkpoint**: `npm test` green; `npm run check` unaffected (no new `kiln check` subcommand this row); commit; append to `S/baseline.md`.

**Checkpoint**: the secret exists and survives a restart of its own store; a bare HTTP server starts and stops with the owner — but nothing it serves yet.

---

## Phase 3: User Story 1 — a second browser tab without the secret sees nothing (Priority: P1)

**Goal**: the row's own acceptance line, proven on top of Foundational's own machinery, before any read model exists.

**Independent Test**: start the server; fetch its root with no/wrong/right secret and with a mismatched Host/Origin; show the first three refuse identically and the fourth works.

- [X] T009 [P] [US1] `SRV/src/session.ts` (contracts/web-session.md): `checkRequest(req, secret): { ok: true } | { ok: false }` — pure function checking `Host`/`Origin` against the server's own loopback address, then the secret (query param or cookie — a plan-level detail), both refusals shaped identically (FR-002/003) (depends on T005).
- [X] T010 [US1] `SRV/src/http.ts`: every route (including the 404 fallback from T006) passes through `checkRequest` first — a failing check short-circuits before anything else runs (depends on T006, T009).
- [X] T011 [US1] Tests `SRV/tests/session.test.ts` extended: missing/empty/wrong secret, and a mismatched Host/Origin with the *correct* secret, each refused with the identical status and body (User Story 1 Acceptance Scenarios 2/3).
- [X] T012 [US1] CLI-level test (`CLI/tests/`, the real `kiln owner` + HTTP server from T007): fetch root with no secret, wrong secret, correct secret, and a mismatched Host header with the correct secret — matching quickstart Scenario 1 steps 1, 2 and 4 exactly (step 3, the SSE endpoint, is re-tested in US2's own phase once it exists).
- [X] T013 [US1] **Checkpoint**: green; commit; `S/baseline.md`.

**Checkpoint**: the session mechanism is provably correct and uniform — proven before anything live exists to protect.

---

## Phase 4: User Story 2 — watching one factory's current work, live, with no polling (Priority: P1)

**Goal**: the live-push mechanism itself, plus the one screen (Factory live view, S4) that needs it.

**Independent Test**: open the factory live view; trigger a real state change through the existing CLI; show the screen updates with no further request from the browser.

- [X] T014 [P] [US2] `SRV/src/read-model.ts` (data-model.md §2): the new **effect**-mode `Consumer` (`consumer.ts`'s interface, unchanged) — `deliver(batch, signal)` folds each `Event` into an in-memory `ReadModel`'s `factory` slice (`liveGate`, `runningStep`, `upNext`), grouping by `Event.correlation` where one exists (`contracts/src/events/grammar.ts`'s `correlationOf`, unchanged, research R4).
- [X] T015 [US2] `CLI/src/gate-commands.ts`'s `ownerCommand`: registers the new consumer via `f.backbone.register(...)` (the tested "late registration" path, research R1) once `startOwner` resolves, right alongside T007's own wiring (depends on T007, T014).
- [X] T016 [US2] `SRV/src/sse.ts` (contracts/web-live-push.md): a new SSE endpoint — on connect, writes a full current snapshot of `ReadModel.factory`, then tails live: every batch `read-model.ts` folds is also forwarded to every open connection as one SSE frame per event, `id:` set to that event's own `seq` (no reconnect/`Last-Event-ID` handling yet — that's US3) (depends on T014).
- [X] T017 [US2] `SRV/src/http.ts`: wires the SSE route behind `checkRequest` (T010) (depends on T016).
- [X] T018 [P] [US2] `WEB/public`: the Factory live view (S4) markup — the gate rail, the running step (or plainly that nothing is running), and what's next; explicitly no delegation or step-in regions (FR-022, `contracts/web-screens.md`).
- [X] T019 [US2] `SRV/src/http.ts`: serves the Factory live view route (depends on T018).
- [X] T020 [US2] Tests: drive a real feature through a gate via the existing CLI (unchanged); confirm the SSE stream emits the matching frame with no browser-side request repeating (User Story 2 Acceptance Scenarios 1/2, quickstart Scenario 2); confirm the screen's displayed state matches `kiln feature state`'s own account exactly (Acceptance Scenario 3); confirm an idle running-step region says so plainly, never a stale label (Acceptance Scenario 4).
- [X] T021 [US2] **Checkpoint**: green; commit; `S/baseline.md`.

**Checkpoint**: a real event, committed through the unchanged CLI, reaches a browser with no polling anywhere in the path.

---

## Phase 5: User Story 3 — a reconnecting browser picks up exactly where it left off (Priority: P1)

**Goal**: `Last-Event-ID`-based resume, extending US2's own connection handling — never a second mechanism.

**Independent Test**: open the factory live view; disconnect it (tab close, network drop, or server restart); cause several real changes while away; reconnect; show every missed change arrives, in order, exactly once.

- [X] T022 [US3] `SRV/src/sse.ts` (contracts/web-live-push.md): a new connection carrying `Last-Event-ID: <seq>` is first replayed every event after `<seq>` via `readRecord(fromReader(store), { from: seq + 1 })` (the backbone's own existing function, research R4), THEN switched to the same live tail T016 already builds; a `Last-Event-ID` naming a `seq` the record never reached falls back to the full-snapshot path, never an error (depends on T016).
- [X] T023 [US3] Tests: a browser disconnects, several real events commit, it reconnects with a valid remembered `seq` — every missed event arrives once, in order (Acceptance Scenario 2); a reconnect with no remembered `seq` gets a full snapshot (Acceptance Scenario 3); a reconnect with a stale/corrupted `seq` gets the same full-snapshot fallback.
- [X] T024 [US3] CLI-level test: the OWNER PROCESS ITSELF restarts (same `--store`) between a disconnect and a reconnect — confirm the same resume guarantee holds AND the secret from before the restart still works (ties directly to US1's own T005, Clarifications' "restart against the same store reuses the secret" decision) — quickstart Scenario 3 step 5.
- [X] T025 [US3] **Checkpoint**: green; commit; `S/baseline.md`.

**Checkpoint**: nothing a browser saw is ever lost, across a dropped connection or a full server restart — WEB-4 proven in full.

---

## Phase 6: User Story 4 — seeing the whole factory from one screen (Priority: P2)

**Goal**: the Workshop overview (S1) screen — the explainer's own "home" screen.

**Independent Test**: open the workshop overview in a few factory states (idle, a gate waiting, mid-step); show each is visible at a glance, correctly.

- [X] T026 [P] [US4] `SRV/src/read-model.ts`: the `workshop` slice (`factoryCount: 1`, `needsAttention`) — folded from the same event batches T014 already processes, no second read path (data-model.md §2).
- [X] T027 [P] [US4] `WEB/public`: the Workshop overview (S1) markup — per the approved charter's own region list (R1 Page header … R5 Legend), showing the one factory honestly as one (FR-021).
- [X] T028 [US4] `SRV/src/http.ts`: serves the Workshop overview route, behind the session check (depends on T026, T027).
- [X] T029 [US4] Tests: a gate-waiting state is the most prominent thing shown (Acceptance Scenario 1); an idle factory says so plainly (Acceptance Scenario 2); the screen never implies more than one factory (Acceptance Scenario 3); it updates live, the same way US2's screen does (Acceptance Scenario 4, quickstart Scenario 4).
- [X] T030 [US4] **Checkpoint**: green; commit; `S/baseline.md`.

---

## Phase 7: User Story 5 — rebuilding one feature's story from the record alone (Priority: P3)

**Goal**: the Feature record (S5) screen — the smallest, safest "read the past" surface.

**Independent Test**: open a feature's record view; show every gate, decider and step matches `kiln record show`'s own account exactly.

- [X] T031 [P] [US5] `SRV/src/read-model.ts`: the `features` map slice (one entry per feature with a committed history: gates, deciders, steps), folded from the same events, keyed by `Event.correlation` (data-model.md §2).
- [X] T032 [P] [US5] `WEB/public`: the Feature record (S5) markup — per the approved charter's own region list (R1 Page header … R5 Steps).
- [X] T033 [US5] `SRV/src/http.ts`: serves the Feature record route for a given feature, behind the session check (depends on T031, T032).
- [X] T034 [US5] Tests: a feature with real history shows every gate/decider/outcome, each traceable to a specific event (Acceptance Scenario 1); compared directly against `kiln record show`'s own output for the same feature, they agree (Acceptance Scenario 2, quickstart Scenario 4); a feature with no history at all says so, never a blank page (Acceptance Scenario 3); nothing in it ever contradicts the live view (Acceptance Scenario 4).
- [X] T035 [US5] **Checkpoint**: green; commit; `S/baseline.md`.

---

## Phase 8: User Story 6 — a few honest numbers, derived from the record (Priority: P3, Should)

**Goal**: OBS-1's own "basic" half — direct counts/timestamps of real event types, nothing synthesized.

**Independent Test**: drive a feature through a few gates and a model swap; show displayed counts match a direct count of the same event types.

- [X] T036 [US6] `SRV/src/metrics.ts` (data-model.md §5): folds the same event batches `read-model.ts` already processes into `Map<eventType, {count, lastAt}>` — no new read path, no derived rate (FR-030, Clarifications).
- [X] T037 [US6] `WEB/public`: a small metrics panel added to the Workshop overview (S1) markup from T027 (depends on T027, T036).
- [X] T038 [US6] Tests: each displayed number matches a direct count/timestamp of one real event type (Acceptance Scenario 1); it updates live, the same as every other read model (Acceptance Scenario 2); zero matching events reads as `0`, never blank (Acceptance Scenario 3, FR-031); a metric this row does not build (human-loop timing, cost, throughput) is simply absent, never fabricated (Acceptance Scenario 4).
- [X] T039 [US6] **Checkpoint**: green; commit; `S/baseline.md`.

---

## Phase 9: Polish

**Purpose**: the guardrails, the documents, and the accessibility pass across all three screens.

- [ ] T040 [P] FR-024/SC-006: a greyscale pass and a screen-reader-label audit across all three screens' own markup (S1, S4, S5) — the already-approved charter's own accessibility floor, applied for the first time (`contracts/web-screens.md`'s own "Accessibility" section).
- [ ] T041 `npm run check` unaffected (still the same count, `PASS`) — confirmed directly, foreground; `kiln check boundaries` confirms `SRV/src/` imports only `contracts`, `record`, `durable` (already granted, no new edge needed).
- [ ] T042 [P] Ran `S/quickstart.md`'s six scenarios end to end — recorded in `S/baseline.md`, any doc defect found fixed in `quickstart.md`/`contracts/*.md` directly.
- [ ] T043 [P] `SRV/kiln.json`'s and `WEB/kiln.json`'s `responsibility` strings confirmed still accurate now that both have real content. `S/overview.md` and `S/implementation-report.md` written, matching r17/r18's own house style.
- [ ] T044 SC-005 confirmed directly: enumerate every route this row's own server accepts; confirm none is a move, a command, or anything else that changes factory state (quickstart Scenario 6).
- [ ] T045 Final guardrails, all confirmed directly: `git diff main -- legacy` empty; `legacy/` tree id unchanged from T001; `specs/ROADMAP.md` sha256 unchanged from T001; `npm run check` all `PASS`. Full final `npm test`/`npm run proof` sweep, no new failure class beyond any already-established flake.

---

## Dependencies & Execution Order

### Phase dependencies

- **Setup (1)**: none.
- **Foundational (2)**: after Setup; blocks everything. T004 first (T005 needs it); T006 independent, can run in parallel with T004/T005; T007 needs T005 and T006.
- **US1 (3)**: after Foundational — needs T005 (the secret) and T006 (the server to attach checks to); independent of US2–US6.
- **US2 (4)**: after Foundational and US1 (every route it adds must already pass the session check) — T014/T018 are independent files and run in parallel; T015–T017/T019 depend on them in sequence.
- **US3 (5)**: after US2 (T016's own connection/batch handling must exist to extend) — the single most sequential story in this row.
- **US4 (6)**: after Foundational and US1 only — independent of US2/US3's own code, shares no file with either beyond `read-model.ts`/`http.ts` (sequential within those two files).
- **US5 (7)**: after Foundational and US1 only — independent of US2/US3/US4's own tests, same file-sharing note as US4.
- **US6 (8)**: after US4 (T027's own markup is where the metrics panel is added) — needs no backbone work of its own beyond what US2 already built.
- **Polish (9)**: after US6.

### Within each story

Tests ride with the code they judge; negative/refusal paths land in the same phase as the behavior they attack, so `npm run check` and the default tier are green at every commit.

### Parallel opportunities

- Foundational: T004 alone, T006 alone, in parallel; T005 after T004.
- US1: T009 alone; T010–T012 sequential after it.
- US2: T014 and T018 together (independent files); T015–T017/T019/T020 sequential after their own dependencies.
- US4: T026 and T027 together; T028–T029 sequential after both.
- US5: T031 and T032 together; T033–T034 sequential after both.
- Polish: T040, T042, T043 together.

---

## Parallel example: Foundational

```bash
# Launch together once Setup lands:
Task: "D/src/store.ts — DocName gains kiln.web-session (T004)"
Task: "SRV/src/http.ts — a bare node:http server, loopback only (T006)"
```

---

## Implementation Strategy

### MVP first (Foundational + US1 + US2)

1. Setup, then Foundational → the secret exists, a bare server starts/stops with the owner (**T008**).
2. US1 → the row's own acceptance line proven, cheapest and most self-contained first. US2 → a real event reaches a real browser, live, with no polling (**T021**, this row's own central safety claim).
3. **Stop and validate**: `npm test`/`npm run proof` green; WEB-1's "read models and a live event push" and WEB-2's session security both hold. Shippable on its own, even without resume or the other two screens.

### Incremental delivery

4. US3 (resume) extends US2 directly — next, since it cannot be built or tested first.
5. US4 and US5 (the other two screens) can proceed in parallel with each other, and in parallel with US3, by a second person — neither needs anything from US3's own code.
6. US6 (basic metrics) needs US4's own markup to attach to — last of the user stories.
7. Polish.

### Stop conditions

- If a task needs a new Unix-channel op for events, stop (research R1) — the web server runs inside the owner process precisely to avoid this.
- If a task needs a WebSocket library or any routing framework, stop (research R2, WEB-1's own words).
- If a task stores the secret anywhere but the `kiln.web-session` document, stop (research R3) — `owner-lock.ts`'s own row does not survive a clean restart.
- If a task persists the read model as a document, stop (research R4) — it is a cache, rebuilt from `seq` 1 every time, by design.
- If a task adds a route that writes anything to the factory, stop (SC-005) — that is r20's, not this row's.

---

## Notes

- [P] tasks = different files, no dependencies.
- [Story] maps a task to a user story for traceability.
- Commit after each task or logical group; stop at any checkpoint to validate a story independently.
- Same-file sequencing: `SRV/src/read-model.ts` is touched by T014 (US2), T026 (US4), T031 (US5) — sequential, same file, one slice added per story. `SRV/src/http.ts` is touched by T010 (US1), T017/T019 (US2), T028 (US4), T033 (US5) — sequential, one route added per story. `CLI/src/gate-commands.ts` is touched by T007 (Foundational) and T015 (US2) — sequential.
- Avoid: vague tasks, same-file conflicts beyond those listed above, and treating US3 as independently startable before US2's own connection handling exists.
