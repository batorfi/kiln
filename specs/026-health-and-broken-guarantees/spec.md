# Feature Specification: Health and broken guarantees

**Feature Branch**: `026-health-and-broken-guarantees`

**Created**: 2026-12-15

**Status**: Draft

**Input**: User description: "r27 — Health and broken guarantees (kiln-v1 program, row r27). The observe-never-act health watcher with signals, baselines and unknown-since states; broken-guarantee signals always critical and kept in the record; core metrics derived from events; kiln health. Scope: PRD OBS-3, OBS-5, OBS-6, and the core (Must) half of OBS-1. Traces and insights (OBS-2, OBS-4) are r36's job; `kiln doctor` is r28's; local OTLP export and team-space health-sharing are each a later row's."

## Clarifications

### Session 2026-12-15

- Q: The experience charter lists S15 "Health" as a screen with no row claiming it yet, and PRD WEB-3 lists "health" generally among the web front door's surfaces with no row tying it to one. Does this row build that screen? → A: **No screen this row.** The row's own text says "kiln health" by name — a command, not a screen — and never mentions the browser, the same way r26's own text named "the Agents screen" explicitly when it meant one. Following r23's Clarification 4 and r24's and r26's own Assumption (build what the row's own text clearly names, stay CLI/file-only for what is not clearly named), this row delivers the watcher, its signals, baselines, broken-guarantee events, the `kiln health` command, and the diagnostic bundle — all without a new web screen. S15 stays unclaimed, left for r36 ("Observability in full," which already owns the rest of the observability surface) or a dedicated web-surface row not yet created.
- Q: `health.md` §4.1 and PRD OBS-5 both name "two store owners of one durable store" as a broken-guarantee condition to detect — but `packages/durable/src/owner-lock.ts`'s `acquireLock` already PREVENTS a second owner outright (it refuses a second starter whenever the recorded owner is a live pid, on this host or another), so a live two-owner state essentially cannot occur to be detected after the fact. How should this row's own requirement be worded? → A: **Prevention-plus-telemetry, not after-the-fact detection.** The owner lock already closes the race; this row's job is to make the REFUSAL itself visible as a critical signal and a permanent domain event — surfacing what the lock already decided, not re-deciding it. A requirement written as "detect two live owners" would describe a race condition this codebase does not have; the correct, honest requirement is "every refused second-owner attempt the lock produces is shown as a broken-guarantee signal," which is what this row actually builds.
- Q: `health.md` §9 says "the team space only shows team-level conditions... no member sees another member's workshop health unless they share it" — but team space itself (r38/r39) does not exist in this codebase yet. Does this row build any part of that sharing? → A: **No — Health stays workshop-local until team space exists.** This row's watcher, signals and `kiln health` all report on the ONE workshop they run in; there is no cross-workshop health view to build or to restrict, because there is no team space to view it through. The sharing rule itself — a member's explicit choice to show their workshop's health to a team — is r38's and r39's own job once team space exists, the same "mechanism now, cross-workshop layer later" split r26 used for team-required gates.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Health says plainly what looks wrong, and why it matters (Priority: P1)

A watcher runs on the host, observing steps and the lane, models, hosts, the record and its views, gates, policy and security, knowledge, configuration and dependencies, and the bench. When a condition looks wrong — a model loading far slower than its usual, a step resumed twice, the outbox growing faster than it drains — Health raises a signal that explains itself: a headline, what it concerns, its severity, when it started, why it matters, the evidence behind it, a likely cause where one is knowable, what a person could do about it, and what clears it. Signals that persist are quiet by default — deduplicated, grouped, resolved automatically the moment their condition clears — and a person can acknowledge or snooze a warning, never a critical one into silence.

**Why this priority**: this is the row's own first clause and the thing every other story in this row depends on — broken-guarantee signals, watching the watcher, and `kiln health` are all specific cases of a signal that has to exist and explain itself before any of them mean anything.

**Independent Test**: configure a lower-than-usual threshold for one domain (e.g. a model's load time), trigger the condition, confirm a signal appears with every part of its anatomy filled in, confirm it resolves on its own once the condition clears, and confirm acknowledging a warning keeps it visible but marked seen without raising a notification again.

**Acceptance Scenarios**:

1. **Given** a condition in any watched domain crosses its threshold, **When** the watcher next observes it, **Then** a signal is raised carrying a headline, subject, severity, since-when, why it matters, evidence, a likely cause if one is knowable, what a person could do, what the director already did (if anything), and its clearing condition.
2. **Given** a signal already raised, **When** new evidence of the same condition arrives, **Then** the existing signal is updated, never duplicated into a second one.
3. **Given** a signal's own clearing condition becomes true, **When** the watcher next observes it, **Then** the signal resolves automatically, with its history kept.
4. **Given** a warning signal, **When** a person acknowledges it, **Then** it stays visible, marked as seen, and does not notify again unless the condition changes — except for one digest line a day while it persists.
5. **Given** a warning signal, **When** a person snoozes it for a period, **Then** it is quiet for that period and the snooze itself is recorded.
6. **Given** a critical signal, **When** a person attempts to snooze it, **Then** the attempt is refused — a critical signal may only be acknowledged, never silenced.
7. **Given** a host with no prior history for a given condition, **When** a threshold would otherwise fire, **Then** the signal says the baseline is still learning rather than firing on a default alone.
8. **Given** a watched condition with an established baseline on this host, **When** a measurement falls far outside that baseline, **Then** the signal fires relative to the baseline, not to a fixed default a differently-sized host would also trip.

---

### User Story 2 - A broken guarantee is never quiet (Priority: P1)

A small, named set of conditions means a KILN guarantee may have been broken: a gate settled without a committed move, a judge step that ran on a model other than the strongest bound one, a request that reached a destination policy did not allow, a projection rebuild that is not byte-identical, or an attempt to acquire a durable store already owned live. Any of these is always a critical signal, cannot be snoozed or configured away, and is written as a permanent domain event rather than ordinary 90-day telemetry. Health does not act on it — the director's own fail-closed checks stop the affected factory at its next step boundary, and the signal shows both the condition and what the director already did, by which rule.

**Why this priority**: named second in the row's own text, and the one guarantee in this row that cannot be softened by configuration — a broken-guarantee signal that could be snoozed or tuned away would defeat the entire point of having one.

**Independent Test**: force one broken-guarantee condition (e.g. attempt to open a second owner on a store already live-owned by this process) and confirm a critical, permanent signal is raised naming the condition, that it cannot be snoozed, and that it is written to the record alongside whatever the director's own fail-closed check did in response.

**Acceptance Scenarios**:

1. **Given** any of the five named broken-guarantee conditions occurs, **When** it is observed, **Then** a critical signal is raised that cannot be snoozed or have its severity configured away.
2. **Given** a broken-guarantee signal, **When** it is written, **Then** it is committed as a permanent domain event, kept with the record forever — not as 90-day telemetry.
3. **Given** a durable store already owned by a live process, **When** a second process attempts to acquire it, **Then** the existing owner-lock refusal is itself surfaced as a broken-guarantee signal and event, rather than this row re-detecting an already-prevented race.
4. **Given** a broken-guarantee condition that stops a factory, **When** the director's own fail-closed check runs, **Then** Health's own signal shows what the director did and by which rule, attributed to the director, never to Health.
5. **Given** a broken-guarantee signal already raised, **When** a person attempts to acknowledge it, **Then** acknowledgement is allowed, but the signal still cannot be snoozed or dismissed into silence.
6. **Given** no broken-guarantee condition has ever occurred on a workshop, **When** its health is inspected, **Then** nothing in this row's own behaviour changes from before this row existed.

---

### User Story 3 - Watching the watcher, and asking it directly (Priority: P2)

Each host's watcher writes a heartbeat; when a watcher, a view, or a host stops reporting, Health shows "unknown since &lt;time&gt;" for what it covered, never a quiet green light. After a crash, Health reports the recovery: what resumed, what kept waiting, that nothing was approved by the restart itself, and when every view caught up. A person can ask for the current state directly from the terminal with `kiln health`, and can request a local, content-free diagnostic bundle — health history, versions, configuration hashes, recent system events, no prompts, code, or secrets — shown before it is exported, never sent anywhere by KILN itself. An Operator may also write a pause-only director rule triggered by a health condition: it may pause a factory or hold new steps, and nothing else.

**Why this priority**: named third and fourth in the row's own text ("unknown-since states... kiln health") — it depends on Story 1's signals already existing, and is the row's own honesty mechanism: a watcher that goes quiet must never be mistaken for a healthy one.

**Independent Test**: stop a host's watcher process, confirm Health shows "unknown since" rather than "healthy" for what it covered; restart it after a simulated crash and confirm a recovery report; run `kiln health` and confirm it shows the same signals the Health data would show; request a diagnostic bundle and confirm it is shown before export and contains no prompts, code, transcripts, or secrets.

**Acceptance Scenarios**:

1. **Given** a host's watcher is running normally, **When** it observes on its usual interval, **Then** it writes a heartbeat the workshop can see as recently heard from.
2. **Given** a watcher, a view, or a host stops reporting, **When** its last heartbeat ages past the expected interval, **Then** Health shows "unknown since &lt;time&gt;" for what it covered, never "healthy."
3. **Given** a crash and restart, **When** the factory resumes, **Then** Health reports what resumed, what is still waiting, that the restart itself approved nothing, and when every view caught back up.
4. **Given** a terminal session on the host, **When** `kiln health` is run, **Then** it prints the current signals and the watcher's own view, matching what the same data would show on a Health page.
5. **Given** a request for a diagnostic bundle, **When** it is produced, **Then** it is a local, versioned, documented archive containing health history, versions, configuration hashes, and recent system events, with no prompts, artifacts, code, or secrets, shown to the person before any export.
6. **Given** a diagnostic bundle has been produced, **When** nothing further is done, **Then** KILN itself never sends it anywhere — export is the person's own action.
7. **Given** an Operator writes a director rule triggered by a health condition, **When** that condition occurs, **Then** the rule may only pause the factory or hold new steps — never settle, skip, or reopen a gate, change a model, or resume anything — and the rule's action is attributed to the director, by the Operator's own rule name.
8. **Given** an acknowledged warning that persists, **When** a day passes with the condition still present, **Then** exactly one digest line about it appears that day, never a repeat of the full notification.

---

### User Story 4 - The numbers behind every signal come from the record itself (Priority: P3)

The watcher's own thresholds and baselines are not guesses: every measurement — a model's load time, a step's length, a view's lag — is derived from the committed event stream, the same record every other KILN guarantee already rests on. A person or a later feature can trust that a signal's "usual" is a real, computed figure, not a hardcoded assumption, even before any dashboard or trend report exists to show it over time.

**Why this priority**: named third in the row's own text ("core metrics derived from events") and the smallest, most infrastructural piece — every other story's own baselines and evidence already depend on it existing, but it needs no interface of its own to be independently true and testable.

**Independent Test**: generate a known sequence of events for one measured condition (e.g. several model loads of known duration), confirm the derived metric matches the known values, and confirm a signal's own "usual" evidence cites that same, computed figure rather than a fixed constant.

**Acceptance Scenarios**:

1. **Given** a sequence of committed events for a measured condition, **When** the corresponding metric is computed, **Then** it is derived purely from those events, reproducibly, from the record alone.
2. **Given** a baseline learned from a host's own history, **When** a signal cites it as evidence, **Then** the cited figure matches what the same metric, recomputed from the record, would show.
3. **Given** two hosts with different histories for the same kind of condition, **When** each host's baseline is computed, **Then** the two baselines are independent — one host's history never sets another host's threshold.

### Edge Cases

- What happens when a sleeping host stops reporting? It is shown as "sleeping" (info), not "offline" or "unknown" — it becomes a warning only if it fails to wake when asked, per `health.md` §9.
- What happens when a signal's own evidence or likely cause cannot be determined? The signal still shows what is known (headline, subject, severity, since, why it matters) with the undeterminable parts honestly absent rather than guessed.
- What happens when two unrelated broken-guarantee conditions occur at once? Each is its own signal and its own permanent event; they are never merged into one.
- What happens when a health threshold in `kiln.config/health.yaml` is edited to try to soften a broken-guarantee signal's severity? The edit is refused — broken-guarantee severity is the one threshold this row never allows configuration to change.
- What happens when the diagnostic bundle format itself needs to change later? It is versioned and documented from the start, so a later bundle can be told apart from an earlier one without guessing its shape.
- What happens when a pause-only director rule's triggering health condition clears while the factory is paused? The rule itself decides whether to resume, exactly as the Operator wrote it; Health does not resume anything on the condition's own clearing — resuming is never something Health or an unwritten rule does automatically.
- What happens when no watcher has ever run on a host at all (a brand new workshop)? Every domain shows "unknown" rather than "healthy," honestly reflecting that nothing has been observed yet.

## Requirements *(mandatory)*

### Functional Requirements

**The health watcher and its signals (OBS-3)**

- **FR-001**: The system MUST run a health watcher per host that observes, at minimum, the domains `health.md` §4 names: steps and the lane, models, hosts, the record and its views, gates, policy and security, knowledge, configuration and dependencies, and the bench.
- **FR-002**: Every signal the watcher raises MUST carry a headline, subject, severity (critical, warning, or info), since-when (including recurrence count), why it matters, evidence, a likely cause when one is knowable (labelled as a guess), what a person could do, what the director already did by which rule (if anything), and its own clearing condition.
- **FR-003**: Severity levels other than broken-guarantee critical MUST be configurable in a workshop's own configuration (thresholds, reminder intervals, which warnings notify, quiet hours), checked and recorded like any other configuration change.
- **FR-004**: Thresholds MUST default out of the box and MUST adapt to baselines the watcher learns from this host's own history; a signal fires against a measurement far outside its baseline, not merely above a fixed constant.
- **FR-005**: A condition new to a host with no established baseline yet MUST say the baseline is still learning, never fire against a default as if it were already measured.
- **FR-006**: Signals MUST be de-duplicated and grouped — new evidence of the same condition updates the existing signal rather than creating a new one — and MUST resolve automatically the moment their clearing condition holds.
- **FR-007**: A warning signal MUST be acknowledgeable (stays visible, marked seen, no repeat notification beyond one daily digest line while it persists) or snoozable for a period; a critical signal MUST be acknowledgeable but MUST NEVER be snoozable.
- **FR-008**: Health MUST NOT abort, pause, or restart a step; move, hold, or release the lane; settle, skip, delay, or reopen a gate; change a policy or a configuration file; send anything off the machine; or rank or judge people — every corrective action is a person's command or an existing director rule, never Health's own.

**Broken-guarantee signals (OBS-5)**

- **FR-010**: The system MUST treat the following as broken-guarantee conditions, always critical: a gate settled without a committed move or settled by a restart; a judge step that ran on a model other than the strongest bound one; a request that reached a destination its policy did not allow; a projection rebuild that is not byte-identical to the record it rebuilds from; an attempt to acquire a durable store already owned by a live process (surfacing the existing owner-lock refusal as telemetry — see Clarifications — never re-detecting an already-prevented race); and a model loaded outside KILN's residency path (surfacing the lane's existing `residency.reconcile()` refusal as telemetry, the same prevention-plus-telemetry shape as the owner-lock condition — added during implementation, user decision 2026-12-16: a 6th condition, not a re-scope of the other five).
- **FR-011**: A broken-guarantee signal MUST always be critical, and its severity MUST NOT be configurable away by any workshop setting.
- **FR-012**: A broken-guarantee signal MUST NEVER be snoozed, only acknowledged.
- **FR-013**: A broken-guarantee signal MUST be written as a permanent domain event, kept with the record indefinitely — not as the ordinary, time-limited telemetry other signals use.
- **FR-014**: When a broken-guarantee condition occurs, the director's own fail-closed check MUST stop the affected factory at its next step boundary; Health MUST show both the signal and what the director already did, attributed to the director's own rule, never to Health.

**Watching the watcher and diagnostics (OBS-6)**

- **FR-020**: Each host's watcher MUST write a heartbeat; the workshop MUST be able to show when each watcher was last heard from.
- **FR-021**: When a watcher, a view, or a host stops reporting past its expected interval, Health MUST show "unknown since &lt;time&gt;" for what it covered, and MUST NEVER show it as healthy by default.
- **FR-022**: After a crash and restart, Health MUST report a recovery: what resumed, what is still waiting, that the restart itself approved nothing, and when every view caught back up.
- **FR-023**: The system MUST provide a `kiln health` command that shows the current signals and the watcher's own view from the terminal.
- **FR-024**: The system MUST be able to produce, on request, a local diagnostic bundle — health history, versions, configuration hashes, and recent system events, in a versioned, documented format — with no prompts, artifacts, code, transcripts, or secrets, shown to the person before any export.
- **FR-025**: KILN MUST NOT itself send the diagnostic bundle anywhere; exporting it is always the person's own action.
- **FR-026**: An acknowledged warning that continues to hold MUST re-surface as exactly one digest line per day while it persists, never a repeated full notification.
- **FR-027**: An Operator MUST be able to write a director rule triggered by a health condition, recorded as configuration; such a rule MUST be able only to pause a factory or hold new steps, and MUST NEVER settle, skip, or reopen a gate, change a model, or resume anything.

**Core metrics derived from events (OBS-1, core half)**

- **FR-030**: The system MUST derive the watcher's own baseline measurements — a model's usual load time, a role's usual step length, a view's usual lag — purely from the committed event stream, reproducibly.
- **FR-031**: A baseline learned on one host MUST NOT be shared with or applied to another host; each host's own history sets its own baseline.
- **FR-032**: A signal's cited evidence figure MUST match what recomputing the same metric from the record would show — no separately-maintained number that could drift from the record itself.

**Scope boundaries (constitution; this row's own text)**

- **FR-040**: This row MUST NOT build per-feature traces, insights with honest numbers over time, or any trend reporting beyond the baselines FR-004/FR-030 already compute — that is r36's own job (Clarifications, Assumptions).
- **FR-041**: This row MUST NOT build `kiln doctor` or any other first-run/setup check — `kiln doctor` is r28's own, separately named command.
- **FR-042**: This row MUST NOT build local OpenTelemetry export, a web Health screen, or any cross-workshop team-space health sharing — each stays a later row's job (Clarifications).
- **FR-043**: A workshop with no health conditions ever triggered MUST behave, in every externally observable way, exactly as it did before this row existed, beyond the new `kiln health` command and the watcher's own quiet background observation.

### Key Entities

- **Signal**: one raised condition in a watched domain, carrying the full anatomy of FR-002, moving through raised → updated → resolved, optionally acknowledged or snoozed (never snoozed if broken-guarantee).
- **Baseline**: a per-host, per-condition learned measurement (a model's usual load time, a role's usual step length, a view's usual lag) that a signal's threshold fires against instead of a fixed constant.
- **Broken-guarantee event**: a permanent domain event recording one of the five always-critical conditions, kept with the record forever, distinct from a signal's own 90-day telemetry.
- **Heartbeat**: a per-host watcher's own periodic proof of life, whose absence past the expected interval turns Health's view of that host's coverage into "unknown since."
- **Diagnostic bundle**: a local, versioned, content-free archive of health history, versions, configuration hashes, and recent system events, shown before export and never sent anywhere by KILN itself.
- **Pause-only director rule**: an Operator-written, recorded rule triggered by a health condition, limited to pausing a factory or holding new steps.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: Every signal shown to a person carries all ten parts of its own anatomy (FR-002) — **100%** of signals, with any undeterminable part honestly absent rather than guessed.
- **SC-002**: A broken-guarantee condition is always shown as critical and is never snoozable — **100%** of occurrences, **0** that can be configured to a lower severity.
- **SC-003**: Every broken-guarantee occurrence is kept with the record permanently — **0** broken-guarantee events ever expire alongside ordinary 90-day telemetry.
- **SC-004**: A host, view, or watcher that stops reporting is shown as "unknown since" rather than healthy within one missed heartbeat interval — **0** false "healthy" readings on stale data.
- **SC-005**: A diagnostic bundle contains no prompts, code, transcripts, or secrets in **100%** of exports, confirmed before each export is shown to the person.
- **SC-006**: A pause-only director rule never performs an action outside pause-or-hold — **0** observed rule actions that settle, skip, reopen a gate, change a model, or resume anything.
- **SC-007**: A workshop that has never triggered a health condition shows **0** behavioural difference anywhere outside the new `kiln health` command, compared to its behaviour before this row.

## Assumptions

- **This row's scope is OBS-3, OBS-5, OBS-6, and the core (Must) half of OBS-1 only; OBS-2 (traces) and OBS-4 (insights) are explicitly r36's job.** Confirmed directly: of every roadmap row's own text, only r36 ("Observability in full, kiln-v1.x") mentions per-feature traces or insights with honest numbers; this row's own text names signals, baselines, unknown-since states, broken guarantees, and `kiln health` only.
- **Nothing in this codebase exists for this row to build on yet — confirmed by direct grep, not assumed.** No `health.*` event exists in the events catalog; no `fail-closed` mechanism exists anywhere in `packages/director/src` or `packages/durable/src`; no factory-wide pause mechanism exists (the only existing `pause` code is r21's unrelated per-risky-tool-call pause); no `health` or `doctor` command exists in the CLI's dispatch. This row starts from zero, unlike r26's `agent.try-run`, which already had a pre-seeded, unused catalog entry.
- **Two pieces of existing, already-built machinery are this row's own first consumers, not new designs.** `packages/workshop/src/worktree.ts`'s `orphanedWorktrees(store)` (r25, WORK-6: "Health flags orphans") is a pure function with zero callers anywhere today — this row's watcher is explicitly what it was written for. `packages/durable/src/owner-lock.ts`'s `acquireLock` already prevents two live owners of one store outright; this row's own broken-guarantee signal for that condition surfaces the resulting refusal as telemetry rather than re-detecting a race the lock has already closed (Clarifications).
- **The constitution needs no amendment for this row — confirmed by direct re-reading of all twelve Core Principles.** No Health section exists in `.specify/memory/constitution.md`, and none is needed: this row is built ON TOP of existing invariants, never changing them. Principle II (every judge on the strongest model) is exactly what "a judge step off the strongest model" is a signal ABOUT; Principle V (a missing person never approves; settlement only by committed move) is what "a gate settled without a committed move" is about; Principle VII (everything recorded) is why a broken-guarantee event is permanent; Principle IX (one committed state, identical projection rebuilds) is what "a non-identical projection rebuild" is about. This row adds detection and surfacing of violations of these existing guarantees, not a new guarantee of its own.
- **`packages/host/src/scheduler.ts` and `packages/lane` are this row's own hook points for the pause-only director rule and the "Models"/"Steps and the lane" domain signals — this row observes and narrowly pauses on top of them, it does not redesign scheduling.** Both packages already exist and already do the scheduling this row's watcher reports on and its pause-only rule may act against; no rework of either is needed.
- **The S15 "Health" web screen is not built this row (this author's own call — see Clarifications).** This row's own text names `kiln health`, a command, not a screen; following r23's, r24's, and r26's own precedent, the screen stays unclaimed for a later row (most likely r36, which already owns the rest of the observability surface).
- **The "two store owners" broken-guarantee signal is worded as prevention-plus-telemetry, not after-the-fact detection (this author's own call — see Clarifications).** `owner-lock.ts` already refuses a second live owner outright; this row's own job is making that refusal visible as a critical signal and a permanent event, not building a second, redundant detection mechanism for a race the lock has already closed.
- **Team-space health sharing is out of scope; Health stays workshop-local until team space exists (this author's own call — see Clarifications).** `health.md` §9's own sharing rule presupposes a team space that is r38's and r39's job, not yet built; this row's watcher, signals, and `kiln health` all report on the one workshop they run in.
- **`kiln doctor`, local OpenTelemetry export, and anything from `factories-anywhere.md` are out of scope.** `kiln doctor` is r28's own row text names it explicitly; local OTLP export ties to the same machinery OBS-2/r36 owns; physical-hosts territory is r37's (`deps: ["r32"]`), unrelated to this row regardless.
