# Feature Specification: Gates on the web

**Feature Branch**: `018-gates-on-the-web`

**Created**: 2026-12-05

**Status**: Draft

**Input**: User description: "r20 — Gates on the web (kiln-v1 program, row r20). The ten-part gate brief with its headline; moves bound to the state version they were made against; the brief recorded as seen; and Needs you — one inbox per person. A person decides every gate of a real feature in the browser and from the `kiln` CLI (`kiln status`, `kiln needs`, `kiln gate`), and a move on a stale state version is refused. Scope: PRD BRIEF-1…4, BRIEF-6, WEB-3 (core), WEB-6, DIR-6, EXP-3 (briefs)."

## Clarifications

### Session 2026-12-05

- Q: For Needs you's "Suggestions" and "Worth knowing" sections, what should populate them in this row, given their own real sources (director/keeper/teammate suggestions, corrections, delegations) are later-row features that don't exist in the system yet? → A: Build all 3 sections now; "Worth knowing" surfaces real, already-available facts (recently settled gates and moves, reusing r19's own read model); "Suggestions" renders structurally but stays honestly empty, since nothing in the system yet produces a real suggestion.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Deciding a real gate from its full brief in the browser (Priority: P1)

A person opens a feature's open gate in the browser and sees the ten-part brief — orientation, the decision, the work, the yardstick, the evidence, risks and open issues, provenance, history, the options with their consequences (and the moves not available, and why), and other actions. Nothing about the gate is hidden or still loading. They choose a move from the options shown; the move commits, and the fact that they saw the full brief is recorded together with it.

**Why this priority**: This is the row's own acceptance line — "a person decides every gate of a real feature in the browser" — and the foundation every other story in this row builds on (Needs you links into this screen; the CLI mirrors it).

**Independent Test**: Open a real gate (e.g. the Code review gate of a feature mid-walk) in the browser with no other story built, confirm every one of the ten parts renders from real record data (never a placeholder), make a move, and confirm it committed with the same outcome `kiln gate move` would report.

**Acceptance Scenarios**:

1. **Given** a feature has an open gate, **When** a person opens that gate's brief in the browser, **Then** all ten parts render fully before any move control becomes available, each one showing real data traceable to the record (not a mockup or a placeholder).
2. **Given** the full brief is showing, **When** the person chooses one of the offered moves, **Then** the move commits, and the record gains both the move and the fact that this brief was seen, as one atomic unit — never two separate steps a person could skip between.
3. **Given** a gate rules out a move for a stated reason (e.g. a required note is missing, or a target isn't one this gate can send work to), **When** the brief is shown, **Then** that unavailable move and its reason appear in the options part — never silently absent.
4. **Given** the headline for this same gate appears elsewhere (Needs you, the factory live view, the browser tab title), **When** the person tries to act from the headline alone, **Then** no move control is offered there — a move is only ever possible from the full brief.

---

### User Story 2 - Deciding the same gate from the CLI, under the same rules (Priority: P1)

A person who prefers the terminal runs `kiln gate` to read a gate's full ten-part brief as plain text and submit the same moves the browser offers, under the exact same rules (the same vocabulary, the same refusals, the same recorded-as-seen guarantee). The CLI and the browser are never two different gatekeepers.

**Why this priority**: WEB-6 names the CLI an *equal* terminal surface, not a fallback; this is the row's second acceptance line ("...and from the `kiln` CLI").

**Independent Test**: Run `kiln gate brief --store <dir> --gate <id>` against the same open gate from User Story 1, confirm the same ten parts appear as readable text with the same facts, then `kiln gate move` the same move and confirm the same outcome (including the same refusal if the brief has since changed).

**Acceptance Scenarios**:

1. **Given** an open gate, **When** a person asks for its brief at the CLI, **Then** the same ten parts appear as plain text, carrying the same facts as the browser's rendering of the same gate at the same moment.
2. **Given** the CLI has shown the full brief, **When** the person submits a move through `kiln gate move`, **Then** it is accepted or refused by the exact same rule that governs a browser-submitted move for that gate (same vocabulary, same stale/state-version check, same recorded-as-seen guarantee) — never a looser or stricter CLI-only path.
3. **Given** a gate was just decided from the browser, **When** the CLI's `kiln gate state` is read immediately after, **Then** it reflects the settled outcome with no delay and no separate confirmation step.

---

### User Story 3 - Needs you: one inbox for everything waiting on a person (Priority: P2)

A person opens "Needs you" (browser) or runs `kiln needs` (CLI) and sees everything waiting on them in one place — gates awaiting their move, suggestions, and things worth knowing — each with its headline and what it blocks, ordered by stakes, then by what else it blocks, then by how long it has waited. They may choose a different order; nothing is ever hidden by that choice.

**Why this priority**: DIR-6's own inbox guarantee, and the entry point most people will actually use to find the gate from User Stories 1/2 in the first place.

**Independent Test**: With two or more gates open across a feature (or two features), open Needs you and confirm every one of them appears, in the stated default order, with its correct headline and blocking fact; change the order and confirm the same set of items is still all present, merely resorted.

**Acceptance Scenarios**:

1. **Given** one or more gates are open and waiting on a person, **When** they open Needs you, **Then** every one appears in the "waiting on you" section with its headline and what it blocks — none missing, none duplicated.
2. **Given** the default order (stakes, then blocking-others, then waiting time), **When** a person switches to a different order (oldest first, teammates first, by factory), **Then** the same items reappear, resorted — never filtered out.
3. **Given** nothing is waiting on a person, **When** they open Needs you, **Then** the "waiting on you" section shows plainly that nothing is there, rather than an error or a blank screen.
4. **Given** Needs you is open, **When** time passes with no new event, **Then** nothing in it changes until a real event causes it to (never a clock-driven reshuffle, per constitution IX).
5. **Given** a gate or move has recently settled, **When** Needs you is opened, **Then** it appears in "worth knowing" (this row's own real source for that section); **given** nothing in the system yet produces a genuine suggestion (director/keeper/teammate suggestions are later rows' work), **then** "suggestions" renders as its own section, honestly empty, never fabricated or omitted (Clarifications).

---

### User Story 4 - A move against a changed gate is refused, honestly (Priority: P2)

Two people (or a person at two different moments, two tabs, the CLI and the browser) view the same gate's brief. Before either of them moves, the gate changes underneath them — an automatic fix round completes, for instance. The first move to actually reach the gate in its current state is accepted; any move still carrying the earlier state is refused, with a reason that tells the person to re-read the (now current) brief rather than retry blindly.

**Why this priority**: This is the row's own "Proven when" line — "a move on a stale state version is refused" — and the concrete form of BRIEF-3's "honest about gaps; complete before presentation": a brief that was complete and honest WHEN SHOWN can still go stale a moment later, and the system must say so rather than accept a decision made on outdated facts.

**Independent Test**: Open a gate with an automatic-fix-round mechanism (e.g. the Code review gate), capture its brief's state version, let a fix round complete, then submit a move stamped with the captured (now outdated) version; confirm it is refused by name, and that reading the brief again and moving again succeeds.

**Acceptance Scenarios**:

1. **Given** a person has been shown a gate's full brief, **When** something about that gate's own rendered facts changes before they move (e.g. a fix round completes, an upstream recross occurs), **Then** a move submitted with the brief's earlier state version is refused, naming why, rather than committed against now-stale facts.
2. **Given** a move was refused as stale, **When** the person re-reads the gate's current brief and moves again, **Then** the new move is judged against the CURRENT state and succeeds normally (this is a recoverable, expected path, not a dead end).
3. **Given** two people submit genuinely concurrent moves against the same unchanged gate, **When** both arrive, **Then** the first to actually commit wins and the other receives that outcome (the EXISTING first-move-wins/idempotent-key guarantee) — this is a distinct case from state staleness and keeps its own existing refusal shape.

---

### User Story 5 - Per-gate emphasis: the Roadmap gate and the Merge gate (Priority: P3)

At the Roadmap gate, the brief emphasizes the proposal, the profile, the policy, the budget and the host it would run on — and is honest that knowledge context isn't available yet (the factory wiki is a later row). At the Merge gate, the brief emphasizes the end-to-end story of what was built and what it would add to the factory's knowledge, with the same honest "not yet available" where knowledge doesn't exist yet.

**Why this priority**: BRIEF-4's own named emphasis; lower priority than Stories 1-4 since it is a rendering refinement of the already-working ten-part structure, not a new mechanism.

**Independent Test**: Open the Roadmap gate's brief for a real admission and confirm its yardstick/evidence parts surface profile, policy, budget and host facts prominently and name knowledge context as not yet available; open a real feature's Merge gate brief and confirm it tells the end-to-end story with the same honest knowledge note.

**Acceptance Scenarios**:

1. **Given** the Roadmap gate's brief, **When** it is rendered, **Then** it surfaces the admission's profile, policy, budget and host facts as its own emphasis, and states plainly that knowledge context is not available in this row rather than fabricating any.
2. **Given** a feature's Merge gate brief, **When** it is rendered, **Then** it tells the end-to-end story of the feature's own walk (what was built, how) and states what the feature would add to knowledge once knowledge exists, again honestly degrading where it doesn't yet.
3. **Given** a gate with an in-scope interface gate (Experience design or UI review), **When** its brief is rendered, **Then** the same ten-part structure is used (nothing special-cased), with the yardstick part naming the specific experience-charter and design-system ids and versions it is judged against, and an options or evidence part comparing what was approved against what was built.

---

### User Story 6 - An honest brief: no recommended move, and evidence on request (Priority: P3)

The brief never tells the person what to do — no recommended or pre-selected move anywhere in it. If they want KILN's own opinion, they ask for it explicitly, and it appears as a clearly labelled, separate planner note, never blended into the evidence. If they want more evidence before deciding, they can request it; the request is additive (nothing already shown is replaced or hidden), its cost is shown before it runs, and it is refused — as a policy decision, not quietly skipped — if it would exceed budget, use a model the policy disallows, or need egress the policy forbids.

**Why this priority**: BRIEF-6's own Must requirement; named last because it is a constraint on HOW the first four stories' briefs are built and worded, provable by inspecting any brief from Stories 1/2/5 rather than needing its own screen.

**Independent Test**: Inspect several real gate briefs across different gate kinds and confirm none contains a recommended or pre-selected move; ask explicitly for KILN's opinion on one and confirm it appears as a separate, labelled note; request more evidence at a gate near its budget and confirm a policy-stop outcome, not a silent skip or a silent downgrade.

**Acceptance Scenarios**:

1. **Given** any gate's brief, **When** it is read in full, **Then** no part of it recommends or pre-selects a move.
2. **Given** a person explicitly asks for KILN's opinion at a gate, **When** it is given, **Then** it appears as a separate, clearly labelled planner note, apart from and never mixed into the evidence part.
3. **Given** a person requests more evidence, **When** it is granted, **Then** the new evidence is added alongside what was already shown — no existing verdict is replaced or hidden.
4. **Given** a request for more evidence would exceed the factory's budget, use a model the policy disallows, or require egress the policy forbids, **When** the request is made, **Then** it is refused as a named policy stop, visible to the person as a decision — never silently skipped, downgraded, or run anyway.

---

### Edge Cases

- A gate with no conditional interface gate applicable (e.g. a feature with no UI surface skips "6a-ui-review") shows that plainly in its own brief's applicability facts — never a blank slot where that gate would have been.
- The Roadmap gate's brief for the very first admitted feature, or any gate whose brief would otherwise cite the factory wiki, states knowledge context as "not yet available" rather than empty or fabricated (r23 hasn't shipped yet).
- A browser tab and a CLI session open the same gate's brief at nearly the same instant; both show the same state version; whichever move actually commits first wins, the other is told so (User Story 4, Acceptance Scenario 3).
- A person's browser session is closed, the owner process restarts, or the connection drops while a gate is still open: the gate stays exactly as it was (constitution V) and reappears unchanged in Needs you and in the gate's own brief once reconnected — no decision was ever inferred from the absence.
- A move is attempted with a missing, empty, or non-string state version: refused as `invalid-move`, the same shape every other malformed-move refusal already takes. A move carrying a well-formed but non-matching state version — including one computed for a DIFFERENT gate — is refused as `stale` exactly like any other outdated state version; the system has no way to distinguish "wrong gate" from "outdated" once a value is well-formed, and deliberately builds no special case to do so (a content digest carries no gate identity of its own).
- "Request more evidence" is asked for at a gate kind with no evidence-gathering unit defined at all: refused as not available for this gate kind, not silently accepted and then nothing happens.
- Needs you's "suggestions" section has nothing to show (expected in this row, per Clarifications): it still renders as its own, clearly-empty section — never hidden, never silently merged into "worth knowing."

## Requirements *(mandatory)*

### Functional Requirements

**The ten-part brief (BRIEF-1, BRIEF-3)**

- **FR-001**: The system MUST present every gate's brief in ten named parts: orientation, the decision, the work, the yardstick, the evidence, risks and open issues, provenance, history, the options (with their consequences, and the moves not available with the reason each is unavailable), and other actions — identically structured across every gate kind.
- **FR-002**: Every part MUST be built from the real record (the committed event stream, the flow definition, and the walk's own existing facts) — never from illustrative or placeholder content, and never from a static document written for an earlier, pre-implementation design.
- **FR-003**: A gate's brief MUST be complete in every part before it is presented to a person — never progressively rendered or partially available while they read it.
- **FR-004**: When any gap in available facts exists (e.g. knowledge context that doesn't exist yet), the brief MUST state that honestly in the relevant part rather than omitting the part or fabricating content.
- **FR-005**: A gate's headline (used wherever the gate appears outside its own brief — Needs you, the live view, a tab title) MUST be derived from the same real facts as its brief, and MUST NOT by itself offer any move control.

**The move: bound to a state version, recorded as seen (BRIEF-2, BRIEF-3)**

- **FR-006**: A move MUST only be possible from a view where the gate's full, current brief has just been shown — never from a headline, a list row, or any other partial view.
- **FR-007**: Every rendering of a gate's full brief MUST carry a state version identifying exactly which underlying facts it reflects.
- **FR-008**: A submitted move MUST name the state version of the brief it was made against. If the gate's own rendered facts have changed since that version was issued (e.g. an automatic fix round completed, an upstream recross occurred), the move MUST be refused, naming the staleness as the reason, distinctly from a refusal caused by someone else's move already having settled the gate (User Story 4).
- **FR-009**: The fact that the full brief was shown and seen by the decider MUST be recorded together with the move's own commit, as one atomic event — never as a separate, skippable step before or after the move.
- **FR-010**: Everything the existing move intake already guarantees (first-move-wins, idempotent resubmission by the same key, the gate's own move vocabulary, a required note on a corrective move, a target's validity) MUST continue to hold unchanged; the state-version check is an ADDITIONAL refusal reason, not a replacement for any of them.

**Per-gate emphasis (BRIEF-4)**

- **FR-011**: The Roadmap gate's brief MUST emphasize the admission's proposal, profile, policy, budget and host facts.
- **FR-012**: The Merge gate's brief MUST emphasize the feature's own end-to-end story (what was built and how) and what it would add to the factory's knowledge.
- **FR-013**: Wherever a brief would cite knowledge-base content that does not exist yet in this system, it MUST say so honestly rather than fabricate or omit the part.
- **FR-014**: The Experience design and UI review gates' briefs MUST use the same ten-part structure as every other gate, with their yardstick part naming the specific experience-charter and design-system ids and versions they are judged against, and an approved-versus-built comparison visible in the brief.

**No recommendation; evidence on request (BRIEF-6)**

- **FR-015**: No part of any gate's brief MUST recommend or pre-select a move.
- **FR-016**: KILN's own opinion about a gate MUST be available only on explicit request, and MUST appear as a separate, clearly labelled note, never mixed into or indistinguishable from the evidence part.
- **FR-017**: A request for more evidence at a gate MUST be additive — it MUST NOT replace or hide any verdict or evidence already shown.
- **FR-018**: A request for more evidence MUST show its cost before it runs, and MUST be refused (as a named policy stop, not a silent skip or downgrade) if it would exceed the factory's budget, require a model the policy disallows, or require egress the policy forbids.

**Needs you (DIR-6)**

- **FR-019**: The system MUST present one inbox, "Needs you," listing everything waiting on a person in three sections: waiting on you, suggestions, and worth knowing. "Waiting on you" MUST be populated from real open gates; "worth knowing" MUST be populated from real, already-available facts (recently settled gates and moves); "suggestions" MUST render as its own section but MAY be honestly empty in this row, since nothing in the system yet produces a genuine suggestion (director, keeper, or teammate suggestions are later rows' work) — never filled with fabricated or placeholder content (Clarifications).
- **FR-020**: Each item in Needs you MUST carry its own headline and what it blocks.
- **FR-021**: The default order MUST be by stakes, then by what else the item blocks, then by how long it has waited.
- **FR-022**: A person MUST be able to choose a different order (oldest first, teammates first, by factory); choosing an order MUST only resort the items, never hide any of them. (Teammates-first and by-factory options MAY be inert in a single-person, single-factory workshop, but the ordering mechanism MUST be built so a later row can populate them without changing this row's own contract.)
- **FR-023**: Needs you MUST NOT itself decide or expire anything — it is a projection, never a decision point.
- **FR-024**: Needs you MUST update only in response to real committed events — never on a timer, and never showing something different after idle time passes with no new event.

**The CLI as an equal surface (WEB-6)**

- **FR-025**: `kiln status` MUST show the same workshop/factory projection the browser's workshop overview shows.
- **FR-026**: `kiln needs` MUST show the same Needs you projection, in the same three sections and the same orderable form, as the browser.
- **FR-027**: The existing `kiln gate` command MUST gain the ability to render a gate's full ten-part brief as readable plain text, carrying the same facts and the same state version the browser's rendering of the same gate at the same moment would carry.
- **FR-028**: `kiln gate move` MUST submit a move through the exact same move intake, judged by the exact same rules (including the state-version check), as a move made from the browser — never a separate or looser code path.

**Session security for a state-changing surface (WEB-2, constitution VIII/IX)**

- **FR-029**: Every state-changing request (a move, a request for more evidence) MUST pass the same session check r19 already applies to every read request (loopback bind, Host/Origin match, correct secret) before anything else happens. (A Needs-you reorder is a pure re-sort of an assembled, never-stored projection — FR-022/FR-023 — so it is a read, governed by this same session check but not by FR-030's header-secret rule below.)
- **FR-030**: A state-changing request MUST additionally require the secret to arrive by a means a cross-site form submission cannot forge (e.g. a custom request header, never relying on an automatically-attached cookie alone) — ambient-cookie-only authorization on a request that changes state is not sufficient once moves exist, unlike r19's read-only surface.
- **FR-031**: A move made from the browser MUST derive `decidedBy` from the authenticated session's own identity, never from a value the request body alone supplies, so the browser surface cannot be made to misattribute a decision to someone else's name.
- **FR-032**: The front door's security posture MUST continue to hold for every new route this row adds — a non-loopback listener, or a request missing any required check, is refused outright, exactly as r19 already established.

### Key Entities

- **Gate brief**: the ten named parts for one gate's one open decision, assembled fresh from the record each time it is rendered; carries a state version and a headline.
- **State version**: an identifier, attached to a rendered gate brief, naming exactly which underlying facts it reflects; a move must name the state version of the brief it was shown, and is refused if that version is no longer current.
- **Needs you item**: one thing waiting on, suggested to, or worth knowing by a person — a headline, what it blocks, its section, and the facts the default order is computed from (stakes, blocking-others, waiting time).
- **Move** (existing entity, extended): now also carries the state version of the brief it was made against, alongside its existing kind, decider, brief reference, and optional note/target/admit fields.
- **More-evidence request**: an additive action against an open gate — its own cost, the policy/budget check that gates it, and the new evidence it adds once granted (never removing or replacing prior evidence).

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: A person can decide every gate of a real feature's full walk in the browser, start to finish, with the full ten-part brief shown immediately before every one of their moves.
- **SC-002**: A person can decide the identical sequence of gates from the `kiln` CLI alone, seeing the same brief content as text and reaching the same outcomes as the browser would have, for every gate kind the feature's flow uses.
- **SC-003**: A move submitted against a gate whose underlying facts changed since its brief was shown is refused every time, with no exception — never silently accepted against outdated facts.
- **SC-004**: Needs you lists every item genuinely waiting on, suggested to, or worth knowing by a person, with zero omissions and zero duplicates, across at least two re-orderings a person may choose.
- **SC-005**: Inspecting any gate brief this row produces finds zero instances of a recommended or pre-selected move.
- **SC-006**: Every gate brief a person is shown renders as fully complete — zero instances of a part that is missing, loading, or visibly incomplete at the moment a move becomes available.

## Assumptions

- **State version, defined concretely**: this row binds "the state version a move was made against" to the facts actually rendered in that ONE gate's own brief — not the whole feature's walk, and not the whole factory's record. Concretely: the gate's own stored document (`kiln.gate`/`kiln.move`) plus the walk facts `gateBrief()`/`admissionBrief()` already compute for it (applicability, recross, fix-round usage) are the material that can go stale; a change to a DIFFERENT gate or a different feature never staleness-refuses this one. This is grounded directly in an existing, real scenario already possible in the code today: an automatic `mitigate` round (packages/durable/src/gate/move.ts) can complete WHILE a person is reading a review-gate brief with a `mitigationCap`, changing the very `fix.used`/`verdicts` facts their brief showed — exactly the case this row's state-version check exists to catch. This is a design decision, not a requirement text; `/speckit-clarify` or `/speckit-plan` may refine the exact mechanism (a monotonic counter vs. a content digest) without changing this scope.
- **"Request more evidence" execution**: this row builds the request/grant contract (additive, costed, policy/budget-bound, refusable as a named policy stop) and reuses whatever worker/judge invocation primitives r16-r18 already built to actually gather evidence; it does not build any new evidence-gathering mechanism beyond wiring the existing ones to this new, costed, human-initiated entry point.
- **Knowledge context**: the factory wiki (r23) does not exist yet. Every brief part that would cite it (Roadmap gate's "knowledge context," Merge gate's "what this adds to knowledge") degrades honestly to "not yet available" in this row, the same discipline r19 applied to OBS-1's metrics.
- **Single-workshop, single-factory scope**: Needs you's "across factories, workshop and team space" wording in DIR-6 is built as a single-factory, single-workshop inbox now (nothing else exists yet); the ordering options that only make sense with more than one factory or teammate (teammates-first, by-factory) are present as inert, structurally-ready choices, not hidden or omitted, so r25/the team-space rows can populate them later without changing this row's contract.
- **EXP-3's gates already exist**: the "2a-experience" and "6a-ui-review" conditional gates (and their `applies_when` logic) were already built by an earlier row (confirmed directly in `packages/contracts/src/flow/v2.ts`); this row's own EXP-3 work is presenting their briefs with the standard ten-part structure and the charter/design-system citation BRIEF-4 calls for — it does not define or change which gates exist or when they apply.
- **Roadmap gate's "profile, policy, budget, host" (BRIEF-4)**: confirmed by direct reading (`packages/durable/src/walk/input.ts`'s `WalkInput`, `packages/contracts/src/director/draft.ts`'s `Draft`/`DraftProposal`, and `kiln.config/`) that only the **proposal** part of this emphasis has real, structured data today — a roadmap-proposal draft's `choices`/`proposals`/`references`. No per-admission "profile," "policy," "budget" or "host" fact exists anywhere in the system yet (host placement is HOST-4, explicitly Should and unbuilt; there is no budget/policy engine at all, only the per-move `cost` object `gate.settled` already carries). FR-004's general honest-gap rule governs here exactly as it does for knowledge context: the Roadmap gate's brief shows the real proposal and degrades "profile," "policy," "budget" and "host" to "not yet available," never fabricating placement or budget facts that don't exist.
- **"Request more evidence"'s policy/budget check is new, narrow infrastructure, not a reuse**: no budget or policy engine exists to wire into (confirmed: no "policy" or "budget" module anywhere under `packages/durable`, `packages/record` or `packages/contracts`). This row therefore builds the minimal check BRIEF-6 requires for this one entry point only — a model-allowlist read from `kiln.config/tiers.yaml`/`models.yaml` (already real, factory-wide config) and a simple per-gate request cap — never a general-purpose policy engine, and never claimed as more than that.
- **Charter/design-system "pinned at admission" (FR-014)**: confirmed by direct reading that no code anywhere pins a charter or design-system version to a feature at admission, and `experience.ts`'s own catalog comment says the `charter.approved`/`charter.amended`/`design-system.approved`/`design-system.amended` event types are "schemas and tests only; the setup artifacts that emit them are later rows'" — no amendment mechanism exists yet to make a pinned-vs-current version ever diverge. This row cites the version id read directly from the committed files' own frontmatter (`.specify/memory/experience-charter.md`'s `version: 0.1.0`, `.specify/memory/design-system/design-system.md`'s `version: 0.2.1`) at brief-render time — honestly equivalent to "pinned at admission" while no amendment path exists to disagree with it, never fabricating a stored per-feature pin that isn't there.
- **CSRF defense**: rather than a server-held CSRF token (which would need its own storage and lifecycle), this row defends every state-changing request by requiring the secret in a custom request header (which a cross-site HTML form cannot attach, and which a cross-site script cannot attach either without the server granting cross-origin access, which it never does) — a standard, simpler-to-reason-about equivalent that fits a single-user, loopback-only server without inventing new persisted state. `/speckit-plan` may choose a literal CSRF token instead if research surfaces a concrete reason to prefer one.
- **Out of scope, by the explainer's own words**: delegation, steering, and risky-action approvals (r21); knowledge/citations inside briefs beyond the honest "not yet available" degrade (r23); every WEB-3 surface beyond the gate brief (S6) and Needs you (S2) — knowledge, insights, models & policy, hosts, health, people remain r19's existing, unchanged screens or later rows' work entirely.
