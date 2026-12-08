# Feature Specification: Stepping in

**Feature Branch**: `019-stepping-in`

**Created**: 2026-12-07

**Status**: Draft

**Input**: User description: "r21 — Stepping in (kiln-v1 program, row r21). People should not have to watch every step: this row lets them step in when they choose and step back when they trust the path — delegation of the routine gates (the unattended tail), steering of a worker mid-step, and approvals for risky tool calls — all bounded and recorded. Scope: PRD HITL-1/2, GATE-4, WEB-5."

## Clarifications

### Session 2026-12-07

- Q: Should a person be able to voluntarily cancel an armed delegation before it ends on its own (through a judge's objection or reaching the end of its scope)? → A: Yes — a person may disarm an armed tail at any time; disarming is recorded as its own distinct event, ending auto-settlement for every later gate the same way an objection would.
- Q: Should a risky tool call be flagged at the whole-tool level (every call to that tool always pauses) or evaluated per call based on its actual arguments? → A: Whole-tool level — a declared boolean per tool, alongside the existing `replaySafe` flag; every call to a flagged tool pauses regardless of its arguments.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Arming the unattended tail, and having it stop at the first objection (Priority: P1)

A person who has just approved a feature's Specification gate arms the unattended tail: from here, Work plan through Documentation may be auto-crossed on their behalf, as long as every judge's verdict along the way is clean. They may choose whether Merge is included; by default it is not. The moment any judge objects — a critic's objection, a reviewer's restart, a verifier's reject, a split proposed at Implementation — the tail stops at that gate and waits for the person like any other gate, and every gate after it does too.

**Why this priority**: This is the row's own acceptance line — "an armed tail crosses clean gates as delegated, and stops at the first objection" — and the mechanism the other stories either feed into (steering, risky-action approvals, both reachable while a tail is running) or exist independently of.

**Independent Test**: Arm the tail at a real feature's Specification gate, let it walk a clean sequence of gates with no objection, confirm each one settled with an auto-approve recorded as delegated (never as a person); then run a second feature where a judge objects partway through, and confirm the tail stops exactly at that gate and every later gate waits for a person.

**Acceptance Scenarios**:

1. **Given** a person has just approved a feature's Specification gate, **When** they arm the unattended tail, **Then** the arming is recorded as its own event, naming who armed it, when, and whether Merge is included — never as a person's move on any later gate.
2. **Given** an armed tail and a gate that is clean (every judge's verdict is a plain approve, nothing to revise or reject), **When** that gate opens, **Then** it settles with an auto-approve move whose decider names the delegation, never a person, and whose record says plainly that no objection was raised.
3. **Given** an armed tail, **When** a judge objects at any gate under it (a critic's objection, a reviewer's restart, a verifier's reject, a proposed split at Implementation), **Then** the tail stops: that gate, and every gate after it, waits for a person exactly as if no delegation had ever been armed.
4. **Given** the tail was armed without Merge included, **When** the walk reaches the Merge gate, **Then** Merge waits for a person regardless of how clean every earlier gate was.
5. **Given** a person tries to arm the tail at any gate other than Specification, or tries to arm it reaching the Roadmap gate, **Then** the attempt is refused by name — the tail is armed only at Specification, and never reaches the Roadmap gate under any circumstance.
6. **Given** an armed tail auto-crosses several gates in a row, **When** the record of that walk is read afterward, **Then** every auto-crossed gate's settlement is visibly and distinctly marked as delegated, never indistinguishable from a person's own live approve.
7. **Given** an armed, not-yet-objected-to tail, **When** a person chooses to disarm it before it reaches the end of its scope, **Then** disarming is recorded as its own distinct event, and every later gate in that scope waits for a person from that point on — exactly as if a judge had objected (Clarifications).

---

### User Story 2 - Steering a running work step, never a judge (Priority: P2)

While a work step (an author, never a judge) is running, a person who notices it heading the wrong way sends it a short message — a correction, a redirection, new context. The running step picks the message up and factors it into what it does next, without being restarted or losing its progress so far. The same channel refuses outright, by name, if aimed at a judge step that is mid-verdict.

**Why this priority**: HITL-1's own Must requirement, and the row's second acceptance line ("a judge cannot be steered") — the one guarantee that must hold with zero exceptions, since steering a judge would be exactly the self-grading constitution I forbids.

**Independent Test**: While a real work step is running, send it a steering message and confirm the step's next action reflects it, recorded under the sending person's name, with the step's prior progress intact; attempt the same against a running judge step and confirm it is refused by name before anything reaches that step.

**Acceptance Scenarios**:

1. **Given** a work step (an author role) is currently running, **When** a person sends it a steering message, **Then** the message reaches the step before its next action, is recorded under that person's name, and the step's committed progress so far is unaffected.
2. **Given** a judge step (a critic, reviewer, verifier, or any other judge role) is currently running, **When** a person attempts to steer it, **Then** the attempt is refused by name, before the message ever reaches that step's running conversation.
3. **Given** a step has already finished (settled, failed, or aborted) by the time a steering message is sent, **When** the message is submitted, **Then** it is refused as naming a step that is no longer running — never silently queued for a future, unrelated step.
4. **Given** a steered step's eventual result, **When** the record of that step is read afterward, **Then** the steering message and who sent it appear in the record as their own distinct entries, never folded into or indistinguishable from the step's own output.

---

### User Story 3 - A risky tool call waits for a person's decision (Priority: P2)

A running step's tool call is one a factory's policy flags as needing a person's say — before it runs. The step pauses at exactly that call; a person is shown what it would do and allows or refuses it. Once decided, the step continues (or does not) accordingly. If the factory restarts before the person answers, the call is still waiting, exactly as they left it — nothing is inferred and nothing times out.

**Why this priority**: HITL-2's own Must requirement; placed alongside steering as the row's other beyond-gates human-in-the-loop mechanism, independent of delegation.

**Independent Test**: Configure the factory's policy to flag a specific tool call as risky, run a step that makes that call, confirm it pauses and is shown to a person for a decision, confirm an allow lets it proceed and a refuse stops it; restart the factory while a call is still waiting and confirm it resumes waiting unchanged.

**Acceptance Scenarios**:

1. **Given** a running step is about to make a tool call the factory's policy flags as risky, **When** that call is reached, **Then** the step pauses there — it does not execute the call — until a person records an allow or a refuse.
2. **Given** a risky call is waiting, **When** a person allows it, **Then** the call executes exactly as the model proposed it and the step continues; **given** a person refuses it, **When** they do, **Then** the call never executes and the step is told plainly that it was refused, never told it executed.
3. **Given** a risky call's allow/refuse decision has already been recorded, **When** the same call is somehow reached again (e.g. a replay after a crash), **Then** the remembered decision is reused rather than asking the person again.
4. **Given** a risky call is waiting when the factory restarts, **When** it comes back up, **Then** the call is still waiting, unchanged, for the same decision — never auto-allowed, never auto-refused, never silently dropped.
5. **Given** a risky-call decision is made, **Then** it is recorded as its own distinct record entry, never as a gate move and never able to settle a gate by itself.

---

### User Story 4 - Notifications tell a person something; they never decide anything (Priority: P3)

A person sets, per gate kind, whether it should actively notify them when it opens, or wait quietly in their inbox until they look. A gate they marked for notification opening up reaches them promptly; one they did not mark stays exactly as visible as before, in Needs you, with nothing escalating or expiring on its own no matter how long it waits.

**Why this priority**: WEB-5's own Must requirement; ordered last because it is a preference layer over gates and the inbox both of which already exist and already work correctly without it.

**Independent Test**: Mark one gate kind for notification and leave another unmarked; open a gate of each kind and confirm the marked one notifies while the unmarked one simply appears in Needs you as usual; leave a gate of either kind open and unanswered well past any ordinary wait, and confirm neither escalates, expires, or settles on its own.

**Acceptance Scenarios**:

1. **Given** a person has marked a specific gate kind to notify them, **When** a gate of that kind opens, **Then** they are actively notified of it.
2. **Given** a person has not marked a gate kind, **When** a gate of that kind opens, **Then** no active notification is sent — it is visible in Needs you exactly as every open gate already is, unchanged from before this row.
3. **Given** any notification sent under this row, **When** it is examined, **Then** it carries no option to decide, approve, or dismiss the gate from within it — it is information only, and acting on the gate still requires its full brief (constitution V, BRIEF-2).
4. **Given** a gate waits far longer than usual for a person, **When** that time passes, **Then** nothing about the gate escalates, nothing times out, and nothing is auto-decided because of how long it waited — the gate waits exactly as it would have with no notification preference set at all.

---

### Edge Cases

- A person arms the tail, then the SAME feature's flow is changed mid-walk by an Operator (a later row's own mechanism) such that a gate's `delegable` value would differ from what it was at arming time: the tail's own stored scope at arming time governs, never a live re-read of the flow that could silently widen or narrow what was armed.
- Two people attempt to arm the tail for the same feature at nearly the same moment: the same first-commit-wins discipline every other durable command already uses applies; the second attempt is told the tail is already armed, never silently overwriting the first.
- A steering message is sent to a step that is about to finish on its own (a race between the message arriving and the step's own natural completion): the message is either incorporated before the step's next action or honestly refused as "no longer running" — never silently dropped with no outcome reported.
- A risky-call policy is changed (a tool newly flagged, or un-flagged, as risky) while a call made under the OLD policy is still waiting for a decision: the waiting call keeps the policy state it was paused under; a policy read afterward never retroactively changes a decision already recorded.
- A person is both the one who armed the tail and the one notified of the objection that ends it: the record still distinguishes the arming event, the auto-approved gates, and the live decision at the gate that stopped it, as three distinct kinds of entry, never collapsed into one.
- A person's disarm request and a judge's objection at the currently-open gate arrive at nearly the same moment: whichever actually commits first ends the delegation; the other is told it was already ended, by the same first-commit-wins discipline every other durable command already uses — never two conflicting "what ended this" records for the same delegation.
- A notification preference names a gate kind that does not exist in a feature's chosen flow (e.g. a kind only an added, team-specific gate has): it has no effect for a feature that never opens that gate kind — never an error, never a crash.

## Requirements *(mandatory)*

### Functional Requirements

**Delegation — the unattended tail (GATE-4, constitution V/VI/VII)**

- **FR-001**: The system MUST allow a person to arm the unattended tail only as part of, or immediately following, their own approve move at the Specification gate — never at any other gate, and never as something inferred from silence or absence.
- **FR-002**: Arming the tail MUST record a distinct event naming who armed it, when, and whether the Merge gate is included in its scope; this event MUST NOT itself be, or be mistaken for, a move on any gate.
- **FR-003**: A person MUST be able to disarm an already-armed delegation at any time before it ends on its own; disarming MUST be recorded as its own distinct event, separate from an objection-caused end, and from that point every later gate in the delegation's scope MUST wait for a person, exactly as FR-006 already requires for an objection-ended delegation (Clarifications).
- **FR-004**: The tail's scope MUST cover only gates the flow's own definition already marks as delegable, in the delegable value each one already carries ("default" auto-included once armed, "explicit" only when the arming choice explicitly includes it, "never" excluded always, with no exception) — this row MUST NOT change, override, or duplicate which gates carry which value.
- **FR-005**: Once armed, a gate under the tail's scope MUST settle with an automatic approve ONLY when every judge's verdict for that gate's work is clean (no objection, no requested revision, no reject, no proposed split); ANY such objection MUST instead leave the gate waiting for a person, exactly as if the tail had never been armed.
- **FR-006**: The moment a gate under an armed tail is left waiting for a person — by an objection (FR-005) or by a person's own disarm (FR-003) — every later gate in that tail's scope MUST also wait for a person going forward; the tail does not resume auto-crossing later gates on its own.
- **FR-007**: An automatically-settled gate's record MUST be a distinct event naming the delegation that produced it, and MUST be unambiguously distinguishable from a person's own live move — never written as, or displayable as, a human decision.
- **FR-008**: The Roadmap gate MUST NEVER accept a delegated move under any circumstance, and no arming request MUST ever be able to name it as covered.

**Steering a work step, never a judge (HITL-1, constitution I)**

- **FR-009**: The system MUST let a person send a short message to a currently-running work step; the step MUST incorporate it into what it does next without losing its already-committed progress.
- **FR-010**: The system MUST refuse, by name, any attempt to send such a message to a currently-running judge step — before the message ever reaches that step's own running work.
- **FR-011**: A steering message MUST be recorded under the sending person's name, as its own distinct record entry, separate from the step's own output.
- **FR-012**: A steering message aimed at a step that is no longer running (already settled, failed, or aborted) MUST be refused by name, never silently queued or applied to some other step.

**Risky-action approvals (HITL-2, constitution V)**

- **FR-013**: The system MUST let a factory's policy flag a TOOL (never a specific call's arguments) as requiring a person's decision before it runs, declared alongside that tool's existing replay-safety declaration (Clarifications); every call to a flagged tool requires a decision, regardless of what arguments that particular call carries.
- **FR-014**: A step reaching a call flagged this way MUST pause there, without executing it, until a person records an allow or a refuse.
- **FR-015**: An allowed call MUST execute exactly as the model proposed it; a refused call MUST NOT execute, and the step MUST be told plainly that it was refused, never told that it ran.
- **FR-016**: A risky-call decision MUST be remembered durably, so that reaching the identical waiting call again (e.g. after a restart or a replay) reuses the remembered decision rather than asking again or guessing.
- **FR-017**: A risky call waiting across a factory restart MUST resume exactly as it was waiting before the restart — never auto-allowed, never auto-refused, and never silently dropped (constitution V: nothing is ever inferred from absence).
- **FR-018**: A risky-call decision MUST be its own distinct record entry; it MUST NOT be, or be treated as, a gate move, and it MUST NOT by itself settle any gate.

**Notifications — information only (WEB-5, constitution V)**

- **FR-019**: The system MUST let a person choose, per gate kind, whether a gate of that kind opening should actively notify them.
- **FR-020**: A gate kind a person has NOT marked for notification MUST continue to appear exactly as it already does (in Needs you and in its own brief) with no change in this row's behavior.
- **FR-021**: Any notification this row sends MUST carry information only — no control that approves, refuses, or otherwise decides the gate from within the notification itself.
- **FR-022**: A waiting gate MUST NEVER escalate, time out, or be auto-decided because of how long it has waited, with or without a notification preference set for its kind — this MUST hold identically to how a waiting gate already behaves today.

### Key Entities

- **Delegation**: a recorded choice, made by a person at a feature's Specification gate, naming who armed it, when, and whether the Merge gate is included; governs whether a later gate in its scope may settle by an automatic approve rather than waiting for a person; ends for a gate and everything after it the moment any judge objects at that gate, or the moment the arming person voluntarily disarms it (Clarifications) — each a distinct, separately-recorded way for it to end.
- **Delegated move**: the automatic approve a gate under an armed, un-objected-to delegation settles with; carries the delegation that produced it as its decider, distinct from and never confusable with a person's own live move.
- **Steering message**: a short message a person sends to a currently-running work step, recorded under their name; reaches only a running author step, never a judge step, and never a step that has already finished.
- **Risky-call decision**: a person's allow or refuse of one tool call a factory's policy flagged as needing it, remembered durably against that exact call so it is never asked, inferred, or re-decided differently later; never a gate move.
- **Notification preference**: a person's own per-gate-kind choice of whether that kind's opening should actively notify them; purely informational, changes nothing about whether, when, or how a gate itself settles.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: Across a real feature's full walk with the tail armed at Specification and no judge ever objecting, every gate from Work plan through Documentation settles automatically, with zero person intervention and zero gates recorded as human decisions.
- **SC-002**: The first judge objection anywhere under an armed tail stops automatic settlement at that gate and every gate after it, with zero exceptions across repeated runs.
- **SC-003**: Zero attempts to steer a running judge step ever reach that step's own running work, across every judge role the flow defines.
- **SC-004**: Every risky-call decision, once recorded, is reused identically on every later replay or restart that reaches the same waiting call — zero re-prompts, zero silent drops, zero auto-decisions.
- **SC-005**: A gate left waiting for a person, with or without a notification preference set, never escalates, times out, or settles on its own, across waits of any length.
- **SC-006**: A person can tell, for any gate in a feature's record, whether it was settled by a live human move or by a delegation, with zero ambiguous or unmarked cases.

## Assumptions

- **Arming is bound to the Specification-gate approve, not a separate standing command**: GATE-4's "armed only at the Specification gate" is read as "armed by the same person, at the same moment as (or immediately after) their own approve move there" — never a command reachable once the walk has moved past that gate, and never armable in advance of reaching it. `/speckit-plan` may refine the exact commit shape (one combined commit, or two committed together) without changing this scope.
- **What counts as "any judge's objection" (FR-004)**: concretely, this is a critic's objection (Architecture/Experience design), a code reviewer's `restart`, a verifier's `reject`, or a split proposed at Implementation — the same set `docs/concepts/web-front-door.md` §5.6 names as "any veto." A `revise` to the SAME author (never crossing a line of defense) is treated the same as an objection for this row's purpose: it is not a clean verdict, so it also ends automatic settlement at that gate, since GATE-4's text is "any judge's objection," and a revise still originates from a judge having found something to raise.
- **The flow-data layer this row builds on already exists and is unchanged by this row**: `packages/contracts/src/flow/types.ts`'s `Delegable` type (`"never" | "default" | "explicit"`) and `armsTail` field, and `v2.ts`'s own per-gate values (Roadmap/Concept/Architecture/Experience design/Specification/UI review: `"never"`; Work plan/Implementation/Code review/Verification/Documentation: `"default"`; Merge: `"explicit"`; Specification alone: `armsTail: true`), confirmed directly by reading those files, are r14's own prior work and this row's own ground truth for FR-003 — never re-derived or duplicated here.
- **No existing mechanism carries steering or risky-action approval today**: confirmed directly that `packages/workers/src/conversation.ts` runs its own hand-rolled, checkpoint-resumable `runTurn` loop directly over `@earendil-works/pi-ai` (never Pi Durable's own `Harness`/`Conversation`/`ToolTask` abstraction, whose real `mode: "steer"` inbox items and `beforeTool` hook — confirmed to exist in `node_modules/@earendil-works/pi-durable` — KILN's worker conversations never use). This row's steering and risky-action mechanisms are therefore designed to fit the ACTUAL architecture (a message or a pending decision threaded through `UnitCheckpoint`/`unit.ts`'s own resumable, one-call-at-a-time loop), not Pi Durable's Harness-level primitives that the concept documents' illustrative text assumed. `/speckit-plan` carries the concrete design of exactly how a checkpoint represents "paused for a risky call" or "a steering message is queued."
- **No tool in the system is risky today, by an earlier row's own explicit decision**: `packages/workers/src/tools.ts`/`packages/contracts/src/tools.ts` declare exactly two tools (`read-file`, `write-file`, neither destructive beyond an in-workspace write), and r16's own spec explicitly decided no shell/command tool and no subagent tool exist for any role (WORK-3). This row builds HITL-2's mechanism as a general, policy-driven capability — a declared `risky` flag per tool, alongside the existing `replaySafe` one, never a per-call argument evaluation (Clarifications) — but, the same honest-gap discipline r20 applied to HITL-3/egress, there is no built-in tool call today that this mechanism's pause-and-decide path can be exercised against in production; it is tested against a declared, policy-flagged fixture tool, not fabricated as if a real risky tool already existed.
- **"Each person chooses which gate kinds may interrupt them" (WEB-5) is a preference layer, never a second decision surface**: this row stores the preference and determines, per opened gate, whether it was marked; it deliberately treats the actual notification-delivery mechanism (what a person sees or hears when notified) as an implementation choice for `/speckit-plan` to make from what the existing browser/CLI surfaces already support (e.g. the already-live SSE stream, an existing blocking CLI wait call), rather than inventing a new delivery channel (email, push, desktop alerts) this local-first, loopback-only system has no other reason to have.
- **Needs you (r20, DIR-6) is unchanged by this row**: WEB-5's notification preference is additional and informational; it never replaces, filters, or changes what Needs you already shows a person — a gate not marked for notification is exactly as visible in Needs you as it already is today, with zero regression to r20's own guarantees.
- **CLI/browser parity (constitution IX)**: arming/disarming a delegation, sending a steering message, deciding a risky call, and setting a notification preference are each built once, behind the same channel-op pattern r19/r20 established (`durable/src/channel/{protocol,server,client}.ts`, `factory.ts`'s `serve()`), and reach both the browser and the `kiln` CLI through that one path — never a second, divergent intake for either surface.
- **Out of scope, by the explainer's own words and the roadmap row's own requirement list**: hand-over of a waiting decision to another permitted decider (HITL-4, r39); policy stops for remote models (HITL-3, a Should requirement this row's own PRD list does not name at all — budget/egress policy for LOCAL evidence already exists from r20 and is unaffected here).
