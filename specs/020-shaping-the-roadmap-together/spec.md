# Feature Specification: Shaping the roadmap together

**Feature Branch**: `020-shaping-the-roadmap-together`

**Created**: 2026-12-08

**Status**: Draft

**Input**: User description: "r22 — Shaping the roadmap together (kiln-v1 program, row r22). A roadmap is not something the planner hands over for a yes or no: the engineer writes their own inputs (goals, must-haves, constraints, order, appetite, own rows, pointers) for the planner to read first, shapes it in a recorded conversation with the planner, edits rows directly with pins the planner must never silently change, and every version is checked before the Roadmap gate reads a specific one of them — approve admits exactly that version. Scope: PRD DIR-7 (Must), EXP-5 (Should)."

## Clarifications

### Session 2026-12-08

- Q: `the-director.md` §4.3's "a recorded conversation with the planner role" (planner asks, engineer asks back, alternatives drafted one at a time) — is this a real multi-turn interactive exchange with a planner unit (a new, conversational task shape), or a sequence of discrete, one-shot planner draft steps (r18's existing `schedulePlannerUnit`/`draftFromUnitOutput` mechanism, run repeatedly, each asking one question or drafting one alternative) stitched together into a session the person reads as a conversation? → A: **The latter.** No new conversational/interactive task kind is built this row. A shaping session is a sequence of r18's existing one-shot planner steps — each produces exactly one labelled, checked artifact (a "roadmap-proposal" draft, or an answer to a specific question) — recorded together under one session so a person reads them back as a conversation. This reuses `schedulePlannerUnit`/`draftFromUnitOutput`/`checkDraft` verbatim (r18) rather than building a second, bespoke interactive loop alongside `workers/src/conversation.ts`'s own turn loop; it costs the row the ability to have the planner react mid-turn to a half-typed thought, which no part of this row's acceptance line or DIR-7's own text actually requires.
- Q: r18's own spec left an explicit open hedge — wiring a planner's "split" draft into r14's existing `split+revise` Implementation-gate move is "a later row's job, likely alongside r22" (not a decision). Does this row build that wiring too, alongside the roadmap-proposal wiring DIR-7 names? → A: **No — out of scope.** This row's own requirements (DIR-7, EXP-5) and its own acceptance line name only the roadmap and the Roadmap gate; a split draft's wiring into the Implementation gate is a different gate, a different draft kind, and no part of DIR-7's text. r18's hedge is resolved here as: not this row's job. A split draft stays, after this row, exactly as r18 left it — a standalone, checked, accept/reject-able artifact with no live gate wired to it. Whichever later row needs it decides then.
- Q: Is the roadmap brief (the engineer's own goals/must-haves/constraints/order/appetite/own-rows/pointers) a file a person can hand-edit directly — matching r17's "configuration as files" convention the planner's own role file already follows — or reached only through commands/the browser, with no on-disk file a person is meant to open? → A: **A file**, consistent with r17's convention and `the-director.md`'s own words ("a short, living document per factory that the engineer writes"). It lives at `kiln.config/roadmap-brief.md`, alongside the other per-factory configuration r17 already put under `kiln.config/`, validated through the same shape-checking discipline (`record/src/config/`) every other configuration file already uses — never a planner-specific file format or a second validation path.
- Q: Can the Roadmap gate be approved while a planner's proposal against the current version is still pending (not yet accepted or rejected), or must every pending proposal be resolved first? → A: **Approved with pending proposals left as-is.** A version can be approved even with unresolved proposals; the gate admits exactly the rows and order the version's own content actually contains — an unaccepted proposal never took effect, matching r18's existing "a proposal alone changes nothing live" guarantee — and any proposal still pending at approval simply carries forward, unresolved, into whatever shaping happens before the next Roadmap gate. Clearing every suggestion is never a precondition for admitting a roadmap.
- Q: How does a shaping session end — does a person explicitly close it, or does it stay open indefinitely with no formal end state? → A: **No explicit open or close.** A shaping session has no lifecycle state of its own: it is simply every planner-step turn and direct edit recorded, in order, since the roadmap was last admitted at the Roadmap gate. "Finished" means only that no further turns have been added; reading it back as a conversation needs no session-status state machine, and a Roadmap gate approval does not end, close, or reset it — the next turn after an approval simply continues the same running log for whatever comes next.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Your inputs, read first (Priority: P1)

An engineer writes their own goals, must-haves and must-nots, constraints, order preferences, appetite, their own rows, and pointers into the roadmap brief — a short, living file the planner must read before it ever drafts anything about the roadmap. The brief can exist before any draft does, and can be added to at any time.

**Why this priority**: every other part of this row depends on there being real inputs for the planner to read, ask about, or draft against; without a brief, "shaping together" degrades to the planner handing over an unprompted guess — exactly what DIR-7 exists to prevent.

**Independent Test**: write a roadmap brief naming a goal, a must-not, and one of the engineer's own candidate rows; run a planner roadmap-proposal step; confirm the draft's own reasons cite the brief's specific inputs by name, and that a brief with nothing in it yet is accepted (not refused) as a legitimate starting state.

**Acceptance Scenarios**:

1. **Given** a roadmap brief with at least one goal, constraint, or must-have written in it, **When** a planner roadmap-proposal step runs, **Then** the step reads the brief first, and any choice the draft makes that responds to a specific brief entry cites that entry by name in its reason.
2. **Given** no roadmap brief exists yet for a factory, **When** a person asks to shape the roadmap, **Then** an empty brief is treated as a valid starting state, never an error — the planner proceeds (or asks what it needs) rather than refusing for lack of input.
3. **Given** a brief already exists, **When** a person adds or edits an entry in it, **Then** the change is validated through the same configuration-file shape-checking (`record/src/config/`) every other `kiln.config/` file already uses, and the previous content is not silently discarded if the new content fails validation.
4. **Given** an entry in the brief naming the engineer's own candidate row, **When** a roadmap-proposal draft is produced afterward, **Then** that row is labelled as originating **from you**, never relabelled as the planner's own idea.

---

### User Story 2 - A shaping session with the planner (Priority: P1)

An engineer starts shaping: the planner asks where the brief's inputs are thin or in tension, the engineer asks back ("why is r12 before r13?", "what if billing export went first?"), and the engineer can ask for alternatives, each drafted as its own labelled roadmap-proposal with its own reasons, one at a time, with its estimated cost shown before it runs. Every turn of the session — a planner question, an engineer's own question, an alternative drafted — is recorded under the session.

**Why this priority**: this is DIR-7's own second named part, and the mechanism that turns the brief from a one-way document into an actual two-way shaping exercise, not a form submitted into a void.

**Independent Test**: open a session against a real brief with a stated tension (a date constraint and an appetite that cannot both hold); confirm the planner's question names the specific tension; ask the planner "why is row X before row Y" and confirm the answer is either a record citation (if it is one of r18's supported question templates) or a new planner step producing a reasoned answer; ask for an alternative roadmap and confirm its estimated machine time is shown before it is run, and that it becomes its own distinct, separately-checked draft once run.

**Acceptance Scenarios**:

1. **Given** an open shaping session and a brief with inputs in tension (e.g. a date and an appetite that cannot both hold), **When** the planner's next step runs, **Then** its question names the specific tension, and the engineer's eventual answer is recorded as part of the brief going forward (User Story 1).
2. **Given** an engineer asks the planner a question during a session ("why is r12 before r13?"), **When** that question matches one of the existing record-answered templates (r18, DIR-4), **Then** it is answered instantly from the record with a citation, committing nothing, exactly as r18 already proved; a question needing synthesis beyond the record is answered by a new, separate planner step, never guessed by the record-answer path.
3. **Given** an engineer asks for an alternative roadmap ("a version that ships something user-visible this week"), **When** the request is made, **Then** its estimated machine time is shown before that alternative's own planner step runs, and the alternative is produced as its own separate, checked roadmap-proposal draft — never silently merged into or overwriting the draft already in front of the engineer.
4. **Given** a finished shaping session, **When** its record is read back, **Then** every planner question, every engineer question and its answer, and every alternative requested appears as its own distinct, timestamped entry, in order — a session reads back as a conversation, never as an unordered pile of artifacts.

---

### User Story 3 - Direct edits and pins the planner never silently changes (Priority: P1)

An engineer adds, removes, reorders, splits, merges or renames a row, or writes one from scratch, directly — no planner step required. Rows the engineer writes or changes are labelled **from you**; the planner may propose a change to one, shown as a suggestion with its own reason alongside the engineer's original, but it can never silently rewrite it. The engineer can also **pin** a row, an order, or a constraint — once pinned, every later planner draft must respect it, proposing a change (never applying one) even for a row the planner itself originally authored.

**Why this priority**: this is DIR-7's own central guarantee, and constitution I's producer/judge boundary applied to the planner specifically — a planner draft that could silently rewrite a person's own word, or a pin, would be a producer approving its own change.

**Independent Test**: write a row directly, then have the planner draft a change to it; confirm the draft can only propose the change (original and proposed both visible, reason attached), never apply it. Pin a different row that the planner itself originally drafted, then have a later planner draft try to change it; confirm the pin is respected the same way — proposed, never silently applied — even though the planner, not the engineer, wrote that row first.

**Acceptance Scenarios**:

1. **Given** a row the engineer wrote or last changed directly, **When** a planner draft would change it, **Then** the draft records the change as a proposal (r18's existing `DraftProposal`/accept-reject mechanism) — original and proposed value both visible, reason attached — never as an applied edit, reusing `director/src/checks.ts`'s existing unattributed-change check unmodified.
2. **Given** a row, order, or constraint the engineer has explicitly pinned — regardless of who originally authored it — **When** a later planner draft would change it, **Then** the change is recorded as a proposal, exactly as for an engineer-authored row, never silently applied; pinning is a property this row adds, distinct from and layered on top of r18's existing person/planner row-attribution.
3. **Given** an unresolved proposal against a pinned or engineer-owned row, **When** nothing else happens, **Then** the pinned or engineer-owned value stays exactly as it was — a proposal alone changes nothing live (r18's existing guarantee, unchanged).
4. **Given** a person's own direct edit (add, remove, reorder, split, merge, rename, or write from scratch), **When** it is saved, **Then** it takes effect immediately as the current draft version's content, labelled **from you**, with no deterministic check standing between a person's own edit and its being recorded (checks apply to what is read at the gate, per User Story 4, never block a person's own edit from being made).

---

### User Story 4 - Every version checked, kept, and compared (Priority: P2)

Each edit or redraft makes a new version of the proposed roadmap. Immediately after, the deterministic checks already proven for every draft kind (r18: dependencies resolve, no cycle, no unattributed change to a pinned or person-owned row) run again against the new version. Versions are kept, so "what did I change, what did the planner change" between any two of them is always answerable.

**Why this priority**: without this, "pins the planner never silently changes" (User Story 3) would hold only at the moment a draft is made, not across however many edits follow it — versioning is what makes the guarantee durable across a whole shaping session rather than a single step.

**Independent Test**: make an edit, confirm a new version exists and the deterministic check ran against exactly that version; make a second edit that introduces a dependency cycle between two candidate rows, confirm that version is flagged failed by name without discarding the version before it; compare two versions and confirm the specific rows or fields that differ are identifiable.

**Acceptance Scenarios**:

1. **Given** any edit or redraft (a direct edit, an accepted or rejected proposal, or a new planner draft), **When** it is committed, **Then** a new, distinct roadmap version is recorded, and `checkDraft` (r18, unmodified) runs against it before it is shown as valid.
2. **Given** a version that fails its check (an unresolved role/row, a dependency cycle, an unattributed change to a pinned or person-owned row), **When** it is shown to the engineer, **Then** it is labelled failed with the specific defect named, exactly as r18 already does for a single draft — never presented as though it had passed.
3. **Given** two versions of the same roadmap, **When** an engineer asks what changed between them, **Then** the specific rows, order, or fields that differ are identifiable — never a requirement to diff the full content by eye.
4. **Given** several versions accumulated across a shaping session, **When** the session's record is read back, **Then** every version is still present and individually addressable — an earlier version is never overwritten or discarded by a later one.

---

### User Story 5 - The Roadmap gate decides exactly the version read (Priority: P2)

When the engineer is ready, the Roadmap gate's brief is assembled for one specific version — showing every row's origin (from you, from the planner, from a candidate) and which brief inputs it answers. Approve admits the next feature from exactly that version. A move attempted against any other, older version is refused.

**Why this priority**: this is the row's own acceptance line's closing half ("approve admits exactly the version read") and constitution VI applied to a planner-authored artifact specifically — the one guarantee that keeps a conversation with the planner from quietly becoming the thing that actually decided the program.

**Independent Test**: assemble a gate0 brief from a specific, checked version; make a further edit to the roadmap after the brief was read but before a move is made; attempt to approve; confirm the attempt is refused by name as targeting a version that is no longer current, exactly as r20's own stale-state-version refusal already works for a factory's own gate moves.

**Acceptance Scenarios**:

1. **Given** a checked, passing roadmap version, **When** the Roadmap gate's brief is assembled (`kiln.roadmap`'s `openGate` call), **Then** the brief names that version's id, shows every row's origin, and shows which of the brief's own inputs each row answers.
2. **Given** a gate0 brief assembled for version N, **When** a further edit produces version N+1 before any move is made, **Then** an approve attempted against version N is refused by name as stale — matching the existing stateVersion-binding discipline (r20, WEB-6) applied here to a roadmap version instead of a factory's own state version.
3. **Given** an approve committed against the exact version the brief showed, **When** it settles, **Then** the Roadmap gate admits the next feature from exactly that version's content — no row, dependency, or order beyond what that version itself contained.
4. **Given** the roadmap can be opened and shaped at any time, not only when the Roadmap gate is open, **When** a feature is currently in progress, **Then** shaping it changes only the proposal that the next Roadmap gate will read — the feature already in progress is never altered by it.
5. **Given** a version with one or more proposals still pending (neither accepted nor rejected), **When** it is approved at the Roadmap gate, **Then** the approve succeeds and admits exactly that version's own content — an unaccepted proposal never took effect — and every still-pending proposal simply carries forward, unresolved, into whatever shaping happens next (Clarifications).

---

### User Story 6 - Journey coverage, read from the charter (Priority: P3)

While shaping, the planner reads the experience charter alongside the brief: a row that serves a journey cites that journey's step ids, and a journey with no row serving it anywhere in the roadmap is flagged in the brief's coverage map. The check is deterministic and never blocks a move.

**Why this priority**: EXP-5 is a Should, not a Must, and is the smallest, clearly-bounded addition once versions and the gate brief already exist (User Stories 4-5) — it reads an existing document (the charter) and reports, it decides nothing.

**Independent Test**: shape a roadmap where one charter journey has no row citing any of its step ids; confirm the coverage map in the version's check result and the gate0 brief names that journey as uncovered; add a row citing one of its step ids and confirm the same journey is no longer flagged, with no move or gate settled by the check itself.

**Acceptance Scenarios**:

1. **Given** the experience charter (`.specify/memory/experience-charter.md`) names a set of journeys with step ids, **When** a roadmap version is checked, **Then** the coverage map names, for each journey, which row(s) if any cite one of its step ids.
2. **Given** a journey with no row citing it anywhere in the roadmap, **When** the coverage map is computed, **Then** that journey is flagged by name as uncovered — never silently omitted, and never treated as blocking.
3. **Given** a row's own text cites a journey step id that does not exist in the charter, **When** the version is checked, **Then** that is flagged as a separate, named defect from "uncovered" — citing something real is distinct from nothing covering a real journey.
4. **Given** the coverage map's own computation, **When** it runs, **Then** it reads only the charter and the roadmap's own rows — no model call, no knowledge-index lookup (none exists, r18 Clarifications), and it settles no gate and commits no event by itself.

---

### Edge Cases

- A planner draft (a roadmap-proposal, during a shaping session) would propose changing a row that was pinned, or edited directly by the engineer, after the draft's own planner step started but before its output was committed: the check runs against the committed state at commit time, not at the moment the step started (same purity discipline as r18's `checkDraft`), so the proposal is correctly recorded as a proposal even though the row was not yet pinned when the step began.
- Two edits to the same roadmap are committed at nearly the same moment (a direct edit and an accepted proposal, say): the same first-commit-wins, exactly-once discipline every other durable command in this codebase already uses applies; the second committer is told a newer version already exists, never silently overwritten or silently merged.
- An engineer pins a row, then later un-pins it: un-pinning is itself a direct edit (User Story 3) producing a new version; a planner draft made before the un-pin that proposed a change to that row is unaffected retroactively — it stays recorded as a proposal against whatever version it was made against, re-evaluated fresh (accepted, rejected, or left pending) under the current version's own rules.
- The roadmap brief file is edited by hand (outside any shaping session) between two planner steps: the next planner step reads the brief as it is at that moment, exactly as any other `kiln.config/` file read already works (r17) — no staleness window, no cached copy.
- The Roadmap gate is approved against a version while one or more of its proposals are still pending: the approve succeeds regardless (Clarifications) — admitting exactly the version's own committed content — and every still-pending proposal is carried forward, unresolved, rather than auto-accepted, auto-rejected, or discarded by the approval.
- Turns continue to accumulate in the running log (Clarifications: no session has an explicit open/close) after a Roadmap gate approval: the approval neither closes, resets, nor invalidates anything already recorded — later turns simply continue the same log, now building toward whatever the next Roadmap gate will read.
- A journey coverage map is computed against a charter version that has itself been amended since the last roadmap version was checked: the coverage map always reads the charter's current, committed content at check time — never a cached or carried-forward copy from an earlier version's own check.
- A roadmap version that fails its check is nonetheless the one named by an in-flight gate0 brief (a race between a late edit and brief assembly): the brief assembly itself MUST read the latest version's check result before naming it current — a failed version is never the one a gate0 brief is assembled for.

## Requirements *(mandatory)*

### Functional Requirements

**The roadmap brief (DIR-7)**

- **FR-001**: The system MUST support a per-factory roadmap brief, a file at `kiln.config/roadmap-brief.md` (Clarifications), that an engineer writes and edits directly, holding at minimum: goals, must-haves and must-nots, constraints, order preferences, appetite, the engineer's own candidate rows, and pointers (knowledge pages, spikes, issues, or notebook entries).
- **FR-002**: The brief MUST be validated through the same configuration-file shape-checking discipline (`record/src/config/`) every other `kiln.config/` file already uses — no planner-specific validation path, and a failed validation MUST NOT discard the brief's previous, still-valid content.
- **FR-003**: A planner step producing a roadmap-proposal draft MUST read the current roadmap brief first; any choice responding to a specific brief entry MUST cite that entry by name in its reason (reusing the existing `DraftChoice.reason` field, r18).
- **FR-004**: An empty or not-yet-written roadmap brief MUST be accepted as a valid starting state, never refused for lack of input.

**A shaping session with the planner (DIR-7)**

- **FR-010**: The system MUST record every planner question, every engineer question and its answer, and every alternative roadmap requested, in order, as a running log of shaping turns — reusing r18's existing one-shot planner-step mechanism (`schedulePlannerUnit`/`draftFromUnitOutput`) for each turn; this row builds no new interactive or conversational task kind, and no session has an explicit open or close state (Clarifications) — a "session" is simply this running log, read back as a conversation.
- **FR-011**: An engineer's question during a session that matches one of r18's existing record-answered templates MUST be answered the same way r18 already proves (instant, from the record, cited, no model call, no event committed); a question needing synthesis beyond those templates MUST be answered by a new, separate planner step, never guessed by the record-answer path.
- **FR-012**: A request for an alternative roadmap MUST show its estimated machine time before that alternative's own planner step runs, and MUST produce the alternative as its own separate, independently checked roadmap-proposal draft, never merged into or overwriting the draft already in front of the engineer.
- **FR-013**: The running log of shaping turns MUST be readable back in order, as a sequence of distinct, timestamped entries (a planner question, an engineer's question and answer, an alternative requested) — never as an unordered collection, and never closed, reset, or truncated by a Roadmap gate approval (Clarifications).

**Direct edits and pins (DIR-7, constitution I)**

- **FR-020**: The system MUST let an engineer add, remove, reorder, split, merge, or rename a roadmap row, or write one from scratch, directly, taking effect immediately as the current version's content, labelled **from you** — no planner step or check gates a person's own edit from being made (User Story 3, Acceptance Scenario 4).
- **FR-021**: The system MUST let an engineer **pin** a specific row, an order between rows, or a constraint. Pinning MUST be respected by every later planner draft identically to how r18's existing unattributed-change check already treats a person-owned row (`director/src/checks.ts`'s `checkDraft`, `rowOwner`) — a change to a pinned target MUST be recorded as a proposal, never applied, even where the target was originally authored by the planner itself. This row's "pin" is a new property, layered on top of r18's existing person/planner row attribution, never a replacement for it.
- **FR-022**: A planner draft's proposed change to a row the engineer wrote, last changed, or pinned MUST reuse r18's existing `DraftProposal`/accept-reject mechanism (`durable/src/commands.ts`'s exactly-once ledger) unmodified — this row adds no second proposal or decision path.

**Every version checked, kept, and compared (DIR-7)**

- **FR-030**: Every committed edit or redraft (a direct edit, an accepted or rejected proposal, or a new planner draft) MUST produce a new, distinct roadmap version, individually addressable and never overwritten by a later one.
- **FR-031**: Every new version MUST be checked by r18's existing `checkDraft` logic, unmodified, before being shown as valid; a version that fails MUST be labelled failed with the specific defect named, exactly as r18 already proves for a single draft.
- **FR-032**: Given any two versions of the same roadmap, the system MUST be able to identify the specific rows, order, or fields that differ between them.
- **FR-033**: Two edits committed at nearly the same moment MUST resolve through the same first-commit-wins, exactly-once discipline (key + request hash) already proven across r13/r15/r17/r18 — never a silent overwrite or a silent merge (Edge Cases).

**The Roadmap gate reads exactly one version (DIR-7, constitution VI)**

- **FR-040**: The Roadmap gate's brief assembly (`kiln.roadmap`'s `openGate` call, `durable/src/tasks/roadmap.ts`) MUST name the specific, checked, passing roadmap version it was assembled for, and MUST show every row's origin (from you, from the planner, from a candidate) and which brief inputs each row answers. `kiln.roadmap`'s existing `brief: { kind: "roadmap", factory }` shape MUST be extended to carry this; its existing task mechanics (checkpoint phases, `openGate` call signature) are otherwise unchanged.
- **FR-041**: An approve move at the Roadmap gate MUST be bound to the exact version id its brief named; a move attempted after a newer version exists MUST be refused by name as stale, matching the existing stateVersion-binding discipline (r20, WEB-6) applied to a roadmap version instead of a factory's own state version.
- **FR-042**: An approve committed against the version its brief named MUST admit the next feature from exactly that version's rows, dependencies, and order — nothing from a later, uncommitted edit.
- **FR-043**: Shaping the roadmap MUST be possible at any time, not only while the Roadmap gate is open, and MUST NEVER alter a feature already in progress — a shaped change only ever becomes the proposal the next Roadmap gate reads.
- **FR-044**: A roadmap version that has failed its own check MUST NOT be the version a gate0 brief is assembled for (Edge Cases) — brief assembly MUST read the latest version's check result before naming it current.
- **FR-045**: An approve at the Roadmap gate MUST NOT be blocked, refused, or made to wait by any proposal against the approved version that is still pending (neither accepted nor rejected); the approve admits exactly that version's own committed content, and every still-pending proposal MUST carry forward unresolved — never auto-accepted, auto-rejected, or discarded by the approval itself (Clarifications).

**Journey coverage (EXP-5, Should)**

- **FR-050**: The system SHOULD compute a journey coverage map against the experience charter (`.specify/memory/experience-charter.md`) and the roadmap's own rows: for each charter journey, which row(s), if any, cite one of its step ids.
- **FR-051**: A journey with no row citing any of its step ids SHOULD be flagged by name as uncovered in the coverage map, never silently omitted.
- **FR-052**: A row citing a journey step id that does not exist in the charter SHOULD be flagged as a separate, named defect from "uncovered."
- **FR-053**: Computing the coverage map MUST read only the charter and the roadmap's own rows (no model call, no knowledge-index lookup — none exists, r18 Clarifications) and MUST settle no gate and commit no event by itself.

### Key Entities

- **Roadmap brief**: a per-factory file (`kiln.config/roadmap-brief.md`) an engineer writes and edits directly — goals, must-haves/must-nots, constraints, order preferences, appetite, the engineer's own candidate rows, and pointers — read first by every planner step that drafts a roadmap proposal.
- **Shaping session**: the running log of every planner question, engineer question and answer, and alternative-roadmap request, each produced by r18's existing one-shot planner-step mechanism and read back together, in order, as a conversation; has no open/close lifecycle of its own (Clarifications) — it simply keeps accumulating, unaffected by a Roadmap gate approval.
- **Roadmap version**: a checked, individually addressable snapshot of the proposed roadmap, produced by a direct edit, an accepted/rejected proposal, or a new planner draft; distinct from a single r18 `Draft` (which is this row's unit of planner-produced content, not the versioning wrapper around it).
- **Pin**: an engineer's own marker on a row, order, or constraint, forcing every later planner draft to treat it as protected — proposed, never silently applied — identically to how r18 already treats a person-owned row, regardless of who originally authored the pinned target. Distinct from the unrelated, pre-existing gate-applicability `Pins` type in `contracts/src/flow/engine.ts`.
- **Journey coverage map**: a deterministic report, computed from the experience charter and the roadmap's own rows, naming which journeys are served by some row and which are not.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: Every planner roadmap-proposal step's draft cites, by name, every specific roadmap-brief entry its choices responded to — zero uncited responses to a named brief input, across a negative suite covering an empty brief and a brief with entries in tension.
- **SC-002**: **100%** of planner-proposed changes to a pinned or person-owned row are recorded as proposals, never applied directly — including a row the planner itself originally authored before being pinned — across every case the negative suite exercises.
- **SC-003**: **100%** of committed edits or redrafts produce a new, individually addressable roadmap version; **0** versions are overwritten or lost to a race between two near-simultaneous commits.
- **SC-004**: **100%** of Roadmap gate approvals commit against the exact version their own brief named; **100%** of approvals attempted against a now-stale version are refused by name.
- **SC-005**: **0** gates settle and **0** domain events commit as a side effect of a planner shaping step, asking a question, requesting an alternative, or computing the journey coverage map, across every supported case.
- **SC-006**: Across a full shaping session — brief, conversation, direct edits, pins, several versions — an engineer can identify what changed between any two versions, and whether a given change was theirs or the planner's own proposal, with zero ambiguous or unmarked cases.
- **SC-007**: **100%** of Roadmap gate approvals succeed regardless of how many proposals against the approved version are still pending; **0** pending proposals are auto-accepted, auto-rejected, or discarded by an approval, across a suite covering zero, one, and several simultaneously pending proposals.

## Assumptions

- **No new interactive/conversational task kind is built this row (decided, see Clarifications).** A shaping session is a sequence of r18's existing one-shot planner steps, recorded together; the planner reacting live, mid-turn, to a half-typed thought is out of scope, and no part of DIR-7's own text or this row's acceptance line requires it.
- **Wiring a "split" draft into r14's `split+revise` Implementation-gate move is out of scope (decided, see Clarifications).** r18's own hedge ("plausibly alongside r22") is resolved here as a different row's job; this row wires only the roadmap-proposal draft kind into the Roadmap gate's own brief.
- **The roadmap brief is a file under `kiln.config/`, validated like every other configuration file (decided, see Clarifications)** — r17's own convention extended to a new file, never a bespoke format or a second validation path.
- **"Pin" is new, and distinct from both the existing person/planner row-attribution `checkDraft` already uses and the unrelated gate-applicability `Pins` type (`contracts/src/flow/engine.ts`)**: confirmed directly by reading both — the flow-engine `Pins` type tracks which gates a given feature's own flow marks not-applicable/skipped (r14), nothing to do with roadmap rows; this row's "pin" is a new marker a person puts on a roadmap row, order, or constraint, independent of who authored it.
- **`checkDraft` (`director/src/checks.ts`) and the `Draft`/`DraftProposal`/accept-reject mechanism (r18) are reused unmodified.** This row adds a versioning wrapper around repeated use of that existing, already-tested machinery — it does not re-decide, duplicate, or extend the check rules themselves beyond treating a pinned target the same way a person-owned one is already treated.
- **The knowledge index stays empty (continuing r18's own decision, unchanged).** A roadmap-proposal draft's citations and a shaping session's answers draw only on the roadmap brief, the record, and the experience charter — never a knowledge-base lookup, since none exists.
- **Journey coverage (EXP-5) reads the experience charter directly, not a knowledge index** — the charter's own journey/step-id structure (`.specify/memory/experience-charter.md`, e.g. J3.1…J3.5) already exists and is this row's ground truth; this row does not change the charter format.
- **S7 "Roadmap" (`.specify/memory/experience-charter.md`'s screen map: regions R1 Page header, R2 Your inputs, R3 The planner asks, R4 The roadmap shaped together, R5 Journey coverage, R6 Flow per feature, R7 How the factory runs, R8 Moves) is this row's own screen, confirmed unbuilt** — `packages/web/public/index.html` and `packages/server/src/read-model.ts` have zero existing reference to "roadmap" today; this row is a blank slate for both the browser and the CLI (`kiln roadmap …`), built behind the same channel-op pattern r19/r20/r21 already established (constitution IX, CLI/browser parity) — never a second, divergent intake for either surface. R6 "Flow per feature" and R7 "How the factory runs" are read-only projections of state this row's dependency (r20) already computes; this row surfaces them on S7, it does not recompute them.
- **Team roadmap and quorum (r38), and anything from the bench (r35), are out of scope**, per the roadmap row's own explainer. The concept doc's own narrative mentions of claims/protected paths in a team, and "time ahead estimated against the factory's host," belong to rows this row does not depend on (r25/r37/r38) and are not built here.
- **CLI/browser parity (constitution IX)**: the roadmap brief, shaping-session commands, direct edits, pins, version checks, and the gate0 brief extension are each built once, behind the same channel-op pattern r19-r21 established, reaching both the browser and the `kiln` CLI through that one path.
