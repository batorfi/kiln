# Feature Specification: Web front door, read-only (row r19)

**Feature Branch**: `017-web-front-door-read-only`

**Created**: 2026-12-04

**Status**: Draft

**Input**: the row **`r19`** — *"Web front door, read-only — the loopback server with a per-launch secret and Host/Origin checks, read models with live push and resume-from-seq, and the first screens: workshop overview, factory live view, record explorer — built under KILN's own experience charter and design system, approved by a person before the screens are."* Depends on **r15** (done, PR #8). Requirements: **WEB-1, WEB-2 (Must half), WEB-4, OBS-1 (basic), EXP-6**. Concept: [`docs/concepts/web-front-door.md`](../../docs/concepts/web-front-door.md) (§1, §4, §10, §11). Explainer: [`specs/explainers/r19-web-front-door-read-only.md`](../explainers/r19-web-front-door-read-only.md).

**Provenance (what r19 builds on, and does not re-open).**

- **r15** already built the one mechanism this row's whole acceptance line rests on: `durable/src/record/backbone.ts`'s `Backbone` and `consumer.ts`'s `Consumer` — an in-process dispatcher that hands committed events, in order, to registered consumers, each with its own durable cursor, with no timer and no polling (constitution IX, already true since r15). The only consumer built so far is the factory-log projector (`durable/src/record/consumers/factory-log.ts`). **This row adds new consumers of that exact mechanism — a state projector and a live-push channel — never a new event-delivery primitive.**
- `kiln/packages/server/` and `kiln/packages/web/` already exist as named, empty stubs (`kiln.json`: *"arrives with r19"* for both). **This row gives them their first real files.** No new package is declared.
- r12–r18 already built everything this row reads: the record (r15), real local workers (r16), configuration as files (r17), the director and planner (r18). **None of their own CLI-only surfaces changes.** This row adds a second, read-only *view* onto the same committed state — never a second source of truth (constitution IX: *"the front door is a loopback server that is never a source of truth"*).
- **Not this row**: any move or command reaching the factory from the browser (gate decisions, steering a step, arming a delegation) — that is **r20**'s (*"Gates on the web"*, DIR-6/BRIEF-1…4/WEB-3). Network-shared access — TLS, a team identity provider — is **r37**'s (*"Factories anywhere"*). Several factories on one host, and a cross-factory "Needs you", are **r25**'s. This row is read-only, single-factory, loopback-only, and reaches exactly three screens plus basic metrics — not the full nineteen-screen charter.
- **EXP-6's own precondition — KILN's experience charter and design system approved before this row's screens — is already satisfied**: both were approved at the Roadmap gate on 2026-12-04 (`specs/ROADMAP.md`'s gate log, entry 11), specifically because this row needed them. This row builds only the small, read-only slice of the charter's own 19-screen map that its own explainer names: **S1** (Workshop overview), **S4** (Factory live — its read-only regions only), **S5** (Feature record). Every other charter screen (S2 Needs you, S3 Coming back, S6 gate briefs, S7 roadmap, S8 knowledge, S9 models & policy, S10 team space, S11 first run, S12–S19) is documented in the charter for later rows and is **not** built now (Clarifications). **One thing was not asked as a clarification because the charter had already settled it**: the charter's own "Accessibility floor" (WCAG 2.2 AA, full keyboard, screen-reader labels, no colour-only state) applies to *every* KILN surface, unconditionally — not a choice this row has — so it is folded straight into the Functional Requirements (FR-024) and Success Criteria (SC-006) rather than treated as an open question.

## Clarifications

### Session 2026-12-04

- Q: The charter's own journey J2 ("come back after time away") maps to screen S3, which the row's own explainer does not list among its three delivered screens (workshop overview, factory live view, record explorer) — does this row build S3? → A: **No.** The explainer's own "What it delivers" bullet is the authoritative scope for this row (it is the document the Roadmap row table itself points to); it names exactly three screens, and S3 is not one of them. S1 (Workshop overview) absorbs a much smaller slice of J2's own need — "what changed" since the browser's own last connection, visible the moment it reconnects (WEB-4) — without the dedicated recovery narrative (what was blocked, what to pick up first) S3's own regions describe. A full "coming back" screen is left for a later row.
- Q: OBS-1 ("basic") metrics — the concept doc's own §6.6 describes a large taxonomy (human loop, quality, cost, throughput, model behaviour) that was never built; what does "basic" mean for this row? → A: **Counts and the most recent timestamp, per real, already-committed event type — nothing synthesized beyond what the existing event catalog already records.** No new instrumentation, no new event type, no derived rate or trend. The full taxonomy is a later row's own scope (plausibly r27, "Health and broken guarantees," or a dedicated insights row); this row proves metrics can be derived from events at all, not that every useful metric already exists.
- Q: Does this row's session security (WEB-2) need to defend an actual mutating endpoint, given the row is read-only and adds none? → A: **The secret and Host/Origin checks apply to every request this row serves, including the live-push connection's own upgrade — that is what proves "a second browser tab without the secret sees nothing," this row's own stated acceptance line. CSRF protection has no mutating endpoint to defend yet (r20 adds the first one) — this row's own session mechanism is built so r20 can add one without a redesign, not because this row itself is attacked by one.**
- Q: If the server itself crashes or restarts, does a browser's remembered secret still work, or does a restart mint a brand-new one (FR-002, User Story 3 Acceptance Scenario 4)? → A: **The secret persists across a restart of the same store — only a genuinely new store (a first launch ever, or a different `--store` directory) gets a fresh one.** This is what makes User Story 3's own claim ("the server itself restarted... the browser still resumes") actually true rather than contradicted by FR-002's "fresh secret at each launch": "launch" means the first time a given store is served, not every process start against the same one — matching how every other part of this codebase already treats a restart as resuming, never as starting over.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - A second browser tab without the secret sees nothing (Priority: P1)

An engineer starts KILN; the server prints a URL carrying a per-launch secret. Opening that URL works. Opening the bare origin, or the URL with a wrong or missing secret, shows nothing about the factory — no read model, no live event, not even an error that hints at what exists.

**Why this priority**: this is the row's own acceptance line, verbatim, from the roadmap row table — the single fact that proves the surface is safe to build anything else on top of.

**Independent Test**: start the server; fetch its root page with no secret, with a wrong secret, and with the right one; show the first two return nothing factory-related (a generic refusal, never a hint of what's being protected) and the third works; repeat for the live-push connection itself, not only the page load.

**Acceptance Scenarios**:

1. **Given** a freshly started server, **When** a browser requests any page or the live-push connection with the correct per-launch secret, **Then** it is served normally.
2. **Given** the same server, **When** a request carries no secret, an empty one, or a wrong one, **Then** it is refused uniformly — no read model, no event, no distinguishing detail between "wrong secret" and "right secret, wrong Host" is ever revealed.
3. **Given** a request whose `Host` or `Origin` header does not match the server's own loopback address, **When** it is received, **Then** it is refused the same way, even if it somehow carried the correct secret.
4. **Given** a server that has been running for some time, **When** it is asked whether its secret is still the one printed at launch, **Then** it is — no secret rotation, expiry or multi-secret scheme is required or assumed.

---

### User Story 2 - Watching one factory's current work, live, with no polling (Priority: P1)

An engineer opens the factory live view. It shows the gate rail, the step currently running, and what's next — and it updates the instant something changes, never a second later than the event that caused it, and never because the browser asked again.

**Why this priority**: this is WEB-4's own acceptance line and constitution IX's own guarantee, applied to the first real screen that needs it — proving the event-driven mechanism r15 built actually reaches a browser, not just a file projection.

**Independent Test**: open the factory live view; trigger a real state change (a step starts, a gate opens) through the existing CLI, with no browser action at all; show the screen updates on its own, and that no request the browser makes repeats on a timer.

**Acceptance Scenarios**:

1. **Given** the factory live view open in a browser, **When** a gate opens or a step's status changes (through the existing `kiln` CLI, unchanged by this row), **Then** the screen reflects it without the browser having asked again.
2. **Given** a browser with the page open, **When** its network traffic is observed for sixty seconds with nothing happening in the factory, **Then** no request repeats on a timer — the only traffic is the one open live-push connection, idle.
3. **Given** the factory live view, **When** it is read side by side with the real state (the record, or the existing CLI's own read of it), **Then** they agree — the view is never ahead of, behind, or different from, the committed state it reflects.
4. **Given** the running step region, **When** nothing is currently running, **Then** it says so plainly — never a blank area, never a stale "running" label left over from the last thing that was.

---

### User Story 3 - A reconnecting browser picks up exactly where it left off (Priority: P1)

A browser tab is closed, or the connection drops, for any reason — a laptop sleeps, a network blips, the server itself restarts. On reconnecting, the same tab shows everything that happened while it was away, in order, with nothing missed and nothing shown twice.

**Why this priority**: this is WEB-4's other half, and the row's own proof that "the front door is never a source of truth" (constitution IX) — a closed browser must lose nothing, because nothing lived in it.

**Independent Test**: open the factory live view; disconnect it (close the tab, kill the network, or restart the server); cause several real state changes while it is disconnected; reconnect; show every missed change appears, in order, exactly once.

**Acceptance Scenarios**:

1. **Given** a browser that was connected and is now not, **When** several events commit while it is away, **Then** none of them is lost — each is still committed in the record regardless of whether any browser was watching.
2. **Given** a reconnecting browser that remembers the last event `seq` it saw, **When** it reconnects, **Then** it receives every event after that `seq`, in order, and nothing before it twice.
3. **Given** a browser reconnecting with no remembered `seq` at all (a first visit, or cleared state), **When** it connects, **Then** it receives a full, current snapshot of the read models — never an error, never an assumption that history exists in the browser.
4. **Given** the server itself restarted between a browser's disconnect and reconnect, **When** the browser reconnects, **Then** the same guarantee holds — a restarted server loses no committed state and the browser still resumes from its own last `seq`.

---

### User Story 4 - Seeing the whole factory from one screen (Priority: P2)

An engineer opens KILN and sees, in one place, what needs their attention and where the (one, today) factory stands — without hunting through the CLI.

**Why this priority**: this is the explainer's own "workshop overview" screen (S1) — the home screen every other journey starts from, per the experience charter.

**Independent Test**: open the workshop overview with the factory in a few different states (idle, a gate waiting, mid-step); show each state is visible at a glance, correctly, with no CLI call needed to confirm it.

**Acceptance Scenarios**:

1. **Given** the workshop overview, **When** the factory has a gate waiting on a person, **Then** that is the most prominent thing on the screen.
2. **Given** the workshop overview, **When** nothing is currently waiting and nothing is currently running, **Then** the screen says so plainly, never an empty space with no explanation.
3. **Given** this row's own single-factory scope (no workshop/host mechanism exists yet — later rows), **When** the overview is shown, **Then** it shows exactly the one factory honestly, never a plural "factories" affordance implying more exist.
4. **Given** the overview open, **When** the factory's state changes, **Then** it updates the same way User Story 2 describes — live, no polling.

---

### User Story 5 - Rebuilding one feature's story from the record alone (Priority: P3)

An engineer (or, later, an auditor) opens a finished or in-progress feature's own record view and sees every gate it crossed, who decided each one, and every step that ran — reconstructed entirely from the committed record, not from memory or a log file.

**Why this priority**: the explainer's third named screen (record explorer / S5) — the smallest, safest "read the past" surface, needing nothing live.

**Independent Test**: pick a feature that has already crossed several gates (through the existing CLI/record tooling); open its record view; show every gate, decider and step it lists matches exactly what `kiln record show`'s own read of the same feature already proves.

**Acceptance Scenarios**:

1. **Given** a feature with a committed history, **When** its record view is opened, **Then** every gate it crossed, its decider, and its outcome are shown, each traceable to a specific committed event.
2. **Given** the same feature, **When** its record view and the existing `kiln record show` output are compared, **Then** they agree — the screen is a rendering of the record, never a second account of it.
3. **Given** a feature with no history at all (just admitted), **When** its record view is opened, **Then** it says so, never a blank page.
4. **Given** a feature's record view, **When** read side by side with its current live view (User Story 2), **Then** nothing in the record view ever contradicts the live view's own account of the same state.

---

### User Story 6 - A few honest numbers, derived from the record (Priority: P3, Should)

An engineer glances at a small set of counts — how many gates have settled, how many fix rounds have run, how many times the lane has swapped models — each a direct count of real, already-committed events.

**Why this priority**: OBS-1's own "basic" half (a Should, not a Must) — the smallest slice of observability worth shipping now, deliberately far short of the full metrics taxonomy a later row will build.

**Independent Test**: drive a feature through a few gates and a model swap or two (through the existing CLI); show the displayed counts match exactly what counting the same event types directly in the record would give.

**Acceptance Scenarios**:

1. **Given** a factory with some real history, **When** its basic metrics are shown, **Then** each number is a count (or a most-recent timestamp) of one real, already-cataloged event type, named plainly as what it counts.
2. **Given** the same factory, **When** a new matching event commits, **Then** the relevant count updates live, the same way every other read model does (User Story 2) — never a separate, polled metrics refresh.
3. **Given** no events of a given type have ever committed, **When** its metric is shown, **Then** it reads zero, never blank or omitted.
4. **Given** this row's own stated limit, **When** a metric this row does not build is asked for (human-loop timing, cost, throughput, model behaviour in full), **Then** nothing fabricates an answer — it is simply not on the screen.

---

### Edge Cases

- The server is asked for a page or a live-push connection before it has fully started (mid-recovery, resuming tasks after a restart): refused or held, never served a half-correct read model (constitution V's own "a missing surface never approves" cousin — here, "an unready surface never pretends to be ready").
- Two browser tabs are open with the same valid secret at once: both work independently; neither's reconnect-from-`seq` logic is confused by the other's.
- A read model's own consumer (the state projector) is behind the live record for a moment (catching up after a restart): the browser is told its view may be a moment behind, never shown a silently stale screen presented as current.
- The per-launch secret appears in a browser's own history or an accidentally shared URL: this row's own mitigation is exactly what WEB-2 names (loopback bind, Host/Origin checks) — a shared URL still only works from the same machine's loopback interface; wider protection (revocation, expiry) is not this row's scope.
- A request's `Host`/`Origin` header is missing entirely (some non-browser client): refused by the same rule as a mismatched one — never treated as an exemption.
- The server is restarted against the same store it served before: the secret already-open browser tabs hold still works, with no re-entry needed (Clarifications, FR-002). Restarted against a *different* store (or a store it has never served before): a new, independent secret is generated, and a tab holding the old one is refused exactly like any other wrong secret.

## Requirements *(mandatory)*

### Functional Requirements

**Session security (WEB-2, Must)**

- **FR-001**: The server MUST bind to loopback only (constitution VIII) — never a non-loopback interface, with no configuration option this row provides to change that.
- **FR-002**: The server MUST generate a fresh, unguessable secret the first time it ever serves a given store, and MUST require it on every request it serves, including the live-push connection's own upgrade — a missing, empty or wrong secret MUST be refused uniformly, with no detail that distinguishes *why* (Edge Cases, User Story 1). A restart against the **same** store MUST reuse that same secret, so a browser tab opened before the restart keeps working (User Story 3 Acceptance Scenario 4, Clarifications); only a genuinely different store gets its own, independent secret.
- **FR-003**: The server MUST check every request's `Host` and `Origin` (where present) against its own loopback address and refuse a mismatch the same way as a wrong secret — before any read model or event is served.
- **FR-004**: The session mechanism MUST be built so a later row (r20) can add a state-changing request without a redesign — this row itself adds none, so no CSRF attack surface yet exists to exercise (Clarifications).

**Live, event-driven read models (WEB-1, WEB-4, Must)**

- **FR-010**: The server MUST build its read models as one or more new consumers of the existing backbone (`durable/src/record/backbone.ts`'s `Consumer` interface, r15, unchanged) — never a new event-delivery mechanism, and never a path that reads anything the backbone does not already deliver.
- **FR-011**: A browser's connection MUST receive every update caused by a committed event, and MUST NOT poll or be polled — no request on a timer, under any circumstance (constitution IX, User Story 2).
- **FR-012**: A reconnecting browser that names the last event `seq` it saw MUST receive every event after it, in order, exactly once; a browser with no remembered `seq` MUST receive a full, current snapshot instead (User Story 3).
- **FR-013**: Nothing the browser is shown MUST ever be a second account of state that disagrees with the record itself — every read model is a rendering of committed events, never an independently-held fact (constitution IX: "the front door is never a source of truth").
- **FR-014**: Stopping or restarting the server MUST lose no committed state and MUST settle no gate — a browser that was connected simply reconnects and resumes from its own last `seq` (User Story 3 Acceptance Scenario 4).

**The three screens (EXP-6, charter-scoped)**

- **FR-020**: The server MUST serve exactly the three screens the explainer names: Workshop overview (S1), Factory live view (S4, its read-only regions only — no delegation or step-in regions), and Feature record / record explorer (S5) — per the experience charter's own region lists for each, approved 2026-12-04.
- **FR-021**: Workshop overview MUST show the one factory this row knows about honestly as one, never implying a plural workshop of several factories (Clarifications; User Story 4 Acceptance Scenario 3).
- **FR-022**: Factory live view MUST show the gate rail, the currently-running step (or plainly that nothing is running), and what's next — never a move, a steer, a pause or any other action that would change factory state (that is r20's).
- **FR-023**: Feature record MUST reconstruct a feature's full gate/decider/step history from the record alone, verifiable against the existing `kiln record show` tooling's own account of the same feature (User Story 5).

**Accessibility (EXP-6 — not a question, already decided by the approved charter itself)**

- **FR-024**: All three screens MUST meet the already-approved experience charter's own accessibility floor: every state readable without colour (word and shape, not colour alone); full keyboard operation with a visible focus order; a screen-reader label for every charter region id; respecting the browser/OS's reduced-motion and contrast/size settings. This is not a new rule this row invents — the charter (`.specify/memory/experience-charter.md`, approved 2026-12-04) already commits every KILN surface to it; this row is simply the first one it actually applies to.

**Basic metrics (OBS-1, Should)**

- **FR-030**: The server MAY show a small set of metrics, each a direct count or most-recent-timestamp of one real, already-cataloged event type — never a derived rate, a synthesized trend, or any metric this row's own event catalog cannot directly support (Clarifications).
- **FR-031**: A metric with zero matching events MUST read as zero, never blank or omitted (User Story 6 Acceptance Scenario 3).

### Key Entities

- **Session**: the secret and the Host/Origin check together — not a stored, multi-user concept this row builds; one secret per *store* (not per process start — a restart against the same store reuses it, Clarifications), checked on every request.
- **Read model**: a projection built by a new backbone consumer (state projector) from the committed event stream — the workshop/factory/feature views the browser reads, never a second source of truth.
- **Live-push connection**: the browser's one open channel receiving events in order, by `seq`, as they commit — never polled, never re-established on a timer.
- **Reconnect cursor**: the last event `seq` a browser remembers — what makes "resume, don't restart" possible; held by the browser, not trusted as an authority (a missing or invalid one simply triggers a fresh snapshot).
- **Basic metric**: a named count or timestamp, each traceable to exactly one real event type in the existing catalog.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: **100%** of requests (including the live-push connection's own upgrade) carrying no secret, an empty secret, a wrong secret, or a mismatched Host/Origin are refused uniformly, across a negative suite covering each case — the row's own stated acceptance line, proven exhaustively.
- **SC-002**: **0** polling requests appear in a browser's own network activity across a sustained, idle connection — every update the screen shows traces to a specific committed event's `seq`.
- **SC-003**: **100%** of events committed while a browser was disconnected are received, in order, exactly once, on reconnect, across a suite covering a closed tab, a dropped connection, and a server restart.
- **SC-004**: **100%** of the three screens' own displayed state matches the record's own account of the same state, checked directly against existing `kiln` CLI tooling (record show, feature state) for the same facts.
- **SC-005**: **0** state-changing requests (moves, commands) are accepted by this row's server — confirmed by its own request-handling surface having none to accept.
- **SC-006**: **100%** of the three screens' non-colour states pass a greyscale check (the same check the charter's own wireframes are already held to), and every charter region id carries a screen-reader label — the approved charter's own accessibility floor, applied for the first time.

## Assumptions

- **Single factory, single workshop, single engineer** — no `workshop`/`host` package exists yet (confirmed: neither directory exists under `kiln/packages/` today); the plural "factories" and cross-engineer concerns the charter's own S1 region describes are a later row's (r25).
- **S3 "Coming back" is not built this row** (decided, see Clarifications) — the explainer's own three named screens are the whole of this row's screen scope.
- **OBS-1's "basic" metrics are direct counts/timestamps of existing event types only** (decided, see Clarifications) — no new instrumentation, no new event type, no derived measure.
- **No state-changing request exists in this row at all** — moves, commands, and any write path are entirely r20's; this row's own CSRF-readiness is structural preparation, not something it exercises itself.
- **The per-store secret is the whole of this row's session mechanism** — no login, no multi-user accounts, no rotation beyond what a genuinely new store gets (Clarifications); matches the single-engineer, single-machine scope every prior row has shared.
- **The experience charter and design system are already approved** (2026-12-04, Roadmap gate log entry 11) — this row builds its three screens to the regions and journeys those documents already name, not from scratch.
