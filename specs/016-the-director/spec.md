# Feature Specification: The director (row r18)

**Feature Branch**: `016-the-director`

**Created**: 2026-12-03

**Status**: Draft

**Input**: the row **`r18`** — *"The director — deterministic orchestration of a feature's flow (what step runs next, in what order, on which model, what a move means, when a fix round starts), with a **planner** role for the parts that need judgment: drafting roadmap proposals, work plans and splits, each checked by deterministic rules before any person sees it, and decided by people, never the planner itself. The director never decides a gate."* Depends on **r14** (done, PR #7) and **r17** (done, PR #10). Requirements: **DIR-1, DIR-2, DIR-3, DIR-4 (Should), DIR-5**. Concept: [`docs/concepts/the-director.md`](../../docs/concepts/the-director.md) (§1–4.1, §7). Explainer: [`specs/explainers/r18-the-director.md`](../explainers/r18-the-director.md).

**Provenance (what r18 builds on, and does not re-open).**

- **r14** already built the deterministic core this row's own explainer calls "the director": the flow-as-data engine in `contracts/src/flow/` (step order, next gate, `applies_when`, the consequence of every move kind, the fix-round cap, `validateFlow`), and `durable`'s walk form (`kiln.row`) that opens each gate in turn, applies revise/reject/restart/split-revise, and runs Verification's bounded fix rounds. Constitution III already names "the director" as the scheduler that holds the lane and yields it to a unit. Constitution IV's affinity ordering (`lane/src/affinity.ts`'s `switchCount`/`bindAll`) has held since the legacy scheduler (r1) and is unchanged by r17's file-backed roster. **None of this is rebuilt here.** DIR-1's "deterministic code," most of DIR-2 ("orders them by affinity, applies moves, runs fix rounds"), and the gate-level half of DIR-3 ("start a row", "move a factory" — `kiln feature admit`/`move`, `kiln gate open`/`move`) already exist and are exercised, unchanged, by this row's own acceptance walks.
- **r17** gave every role — including, by design, a `planner` kind `record/src/config/schema.ts`'s `ROLE_KINDS` already reserves — a file-backed definition (`agents/<role>.md`), a tier binding (`tiers.yaml`), and the judge-tier guarantee. r17's own Assumptions section deliberately wrote no `agents/planner.md`, leaving the planner role itself for this row. This row is where that reservation is finally used.
- **This row's actual net-new work** is concentrated in three places the explainer's own acceptance line names: (1) the **planner** role itself, configured and bound exactly like any other role; (2) the **deterministic checks** that a planner's draft must pass before any person sees it — the mechanism that makes "planner drafts that fail checks never reach a person" true, not aspirational; (3) a bounded, record-answered **conversational interface** (DIR-4, a "Should") that answers factual questions with citations and never touches a gate.
- **Carried forward from r17's own gate-close entry, decided here:** "`roleVersion` is only as accurate as whoever constructs a task — nothing today cross-checks a static walk file's claimed role version against `config-roster.ts`'s own live resolution." This row closes that gap **by construction**, not by adding a new check: nothing this row adds — a planner draft, a work plan, a unit the director plans from one — may itself carry or assume a role version. A role's version is resolved only once, live, at the moment a step actually starts (`workers/src/config-roster.ts`'s `bindConversationRole`, unchanged since r16/r17), exactly as today; a draft may name a role, never a version.
- **Not this row**: wiring a planner's roadmap proposal into the Roadmap gate's own brief, or any shaping conversation, pins, or versioned drafts around it — that is r22's **DIR-7** ("Shaping the roadmap together," depends on r20), not this row's **DIR-1…5**. Likewise, wiring a planner's split draft into r14's existing `split+revise` gate move is left unbuilt here, for the same reason (Clarifications). A browser surface for any of this — **Needs you**, gate briefs in a web front door, risky-action approvals — is r20's **DIR-6**, not this row's. "Arm delegation" (constitution V/VI, `delegation.armed`) is r21's own row, already reserved as an event by name since before this row and left unbuilt here. This row is the planner, its checked drafts, and a record-answered Q&A surface — reached through the `kiln` CLI, the same way r17 was "files plus the CLI only."

## Clarifications

### Session 2026-12-03

- Q: PRD DIR-3 lists "start a row, arm delegation, pause after step, abort step, accept/reject a proposal, move a factory" as idempotent commands the director exposes — does this row build all six as new commands? → A: **No.** "Start a row" (`kiln feature admit`) and "move a factory" (`kiln gate move`, `kiln feature move`) already exist, unchanged, since r14 — this row's job is only to confirm they still hold under the same exactly-once discipline with a planner-authored draft in the mix, not rebuild them. "Arm delegation" is reserved for r21 (`delegation.armed` already exists in the event catalog, explicitly commented "behaviour belongs to r21"); this row adds no delegation behavior. "Pause after step" and "abort step" are genuinely unbuilt anywhere in the codebase today, but neither is needed to prove this row's own acceptance line (determinism; checked planner drafts) and neither appears in the roadmap row's own "What it delivers" — they are left unbuilt, a gap for whichever row first needs per-step steering (r20's steering interactions, `the-director.md` §4). The one genuinely new command this row adds is **accept/reject a proposal** — the only one of the six DIR-3 names with no existing mechanism and no later row claiming it.
- Q: DIR-2 says the director "proposes roadmaps (citing knowledge)" — does this row wire a planner's roadmap proposal into the live Roadmap gate's brief (`kiln.roadmap`'s `openGate` call, `durable/src/tasks/roadmap.ts`)? → A: **No.** The roadmap row table assigns "shaping the roadmap together" — the roadmap brief, a shaping conversation, pins, versioned drafts, and the Roadmap gate reading a specific shaped version — to **r22** (`DIR-7`), which itself depends on r20. This row proves the planner **can** draft a roadmap proposal, in the same checked/labelled/person-decided shape as its other two draft kinds (a work plan, a split), without changing what `kiln.roadmap` passes as `brief` today. Wiring a draft into the live gate is r22's.
- Q: DIR-4 describes two answer paths — instant record-citation answers, and a "needs a step" explain path that runs an LLM step for synthesis questions (*what would make this ready?*) — does this row build both? → A: **Only the record-citation path.** It is the only one of the two that is genuinely deterministic, instant and model-free (`the-director.md` §4.1's own table), matching DIR-1's determinism-first framing and this row's acceptance line; it needs no new role, no new check, and no UI. The "explain step" path needs a role, a check on its own output, and a person-facing cost-confirmation flow (§4.1: "the director shows a small plan... and runs an explain step only when you confirm") that is squarely `the-director.md` §4.4's "worth knowing"/Needs-you territory — r20's. This row answers a small, fixed set of factual question templates (state, order, history, cause — the four examples the concept doc itself gives) from the record and current task state; anything else is refused by name as "needs a step," not guessed at or silently answered by a model.
- Q: Does accepting a planner's "split" draft feed directly into r14's existing `split+revise` gate move (`contracts/flow/v2.ts`, `walk.split`), or stay a separate, unwired artifact this row? → A: **Unwired, like the roadmap proposal.** The planner can draft a "split" — checked, labelled, accept/reject-able — as a standalone artifact, exactly as the roadmap-proposal draft was scoped above. Accepting it does not itself commit anything at the Implementation gate; wiring a split draft into a real `split+revise` move is left for a later row (plausibly alongside r22's own gate-brief integration work), since this row is CLI-only and never touches the Implementation gate's own brief assembly. This keeps all three draft kinds (roadmap proposal, work plan, split) consistent: this row proves the planner can produce and a person can decide each kind; wiring any of them into a specific gate's live brief is later rows' work, not this one's.
- Q: DIR-2's "proposes roadmaps (citing knowledge)" and DIR-4's record-answered questions both cite a "knowledge index" as a source — does this row build one? → A: **No, treated as always-empty this row.** A direct check of the codebase (`grep -rl knowledge packages/*/src` across all of `kiln/`) found no knowledge-base or knowledge-index mechanism anywhere — it exists only as a concept-doc idea (`the-director.md`, `insights.md`), never built. Building a real one is a large, separate concern (ingestion, storage, querying) that no roadmap row has claimed yet; stubbing a partial one here risks committing to the wrong shape before a dedicated row designs it properly. This row's planner drafts and record-answered questions cite only the record and current task state; a citation "from knowledge" is an empty set until a later row builds the mechanism — never a blocking dependency on a feature this row does not build.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - A planner's draft that fails a check never reaches a person (Priority: P1)

The planner role drafts a work plan for a feature (or a split, or a roadmap proposal) — citing the knowledge it drew on and a reason for each choice. Before anyone sees it, a deterministic check runs against it: do its dependencies resolve, does it name real roles and real rows, does it respect every claim and protected path it should. A draft that fails is sent back labelled as failed, and never shown as if it were valid.

**Why this priority**: this is the row's own first acceptance line verbatim ("planner drafts that fail checks never reach a person") — the entire reason a planner is safe to introduce into a deterministic factory at all.

**Independent Test**: have the planner draft a work plan that names a role with no `agents/<role>.md` file, or a dependency cycle, or a row that does not exist; run the deterministic check against it; show the check fails by name, naming the specific defect, and the draft is never surfaced to the `kiln` CLI's own "show me the draft" command as anything but a failed check.

**Acceptance Scenarios**:

1. **Given** a planner draft naming a role, row, or dependency that does not exist, **When** the deterministic check runs, **Then** it fails by name, naming the specific defect, and the draft is recorded but never shown as valid.
2. **Given** a planner draft that resolves cleanly (every named role, row and dependency real, no cycle), **When** the deterministic check runs, **Then** it passes and the draft becomes visible, still labelled as a draft, never as decided.
3. **Given** a draft that failed its check, **When** a person asks to see it, **Then** it is shown labelled **failed check**, with the specific reason, never silently omitted or presented as though it had passed.
4. **Given** the same planner input run twice (same feature, same knowledge state), **When** both drafts are checked, **Then** both reach the same pass/fail outcome — the check's own result is deterministic, independent of anything about the planner's own run.

---

### User Story 2 - The planner never silently changes a row the engineer wrote; it only proposes (Priority: P1)

The planner, drafting a work plan, would reorder a step the engineer explicitly pinned, or change a row's own text. It cannot: the planner's draft may only **propose** such a change, shown as a labelled suggestion with its reason, alongside the engineer's original, unchanged. Only the engineer's own accept makes the change real.

**Why this priority**: this is DIR-5's own second guarantee and constitution I's producer/judge boundary applied to the planner specifically — a planner that could silently rewrite a person's own work would be a producer approving its own change.

**Independent Test**: give the planner an input containing a row or step the engineer wrote; have the planner draft a change to it; show the draft records the change as a **proposal naming what it would replace**, that the engineer's original is unaffected until a decision is recorded, and that accepting or rejecting the proposal is the only way it ever takes effect.

**Acceptance Scenarios**:

1. **Given** a row or step attributed to the engineer, **When** the planner's draft would change it, **Then** the draft records the change as a proposal — original and proposed value both visible, reason attached — never as an applied edit.
2. **Given** an unresolved proposal, **When** nothing else happens, **Then** the engineer's original value is still the one in effect; a proposal alone changes nothing live.
3. **Given** a person's accept of a specific proposal, **When** the accept is committed, **Then** exactly that proposal's change takes effect, and no other pending proposal is affected by it.
4. **Given** a person's reject of a specific proposal, **When** the reject is committed, **Then** the engineer's original value stays in effect and the rejected proposal is recorded as declined, not retried automatically.

---

### User Story 3 - The planner is a role like any other, strongest tier by default (Priority: P1)

An engineer looks at `kiln.config/agents/planner.md` and `tiers.yaml` the same way they'd look at any other role: instructions, tools, a tier binding. By default the planner binds to the **strongest** tier — its drafts shape expensive decisions — but an Operator may bind it lower in `tiers.yaml`, same as any producer, and that choice is recorded, not hidden. Because the planner only ever proposes, it is a producer for every purpose constitution II cares about, not a judge: binding it below `strongest` is a recorded choice, never a refused configuration the way a judge's weak binding is.

**Why this priority**: reusing r17's own configuration mechanism verbatim is what makes the planner safe to add at all — a second, bespoke way to configure one role would be exactly the kind of parallel path r16/r17 spent two rows eliminating.

**Independent Test**: add `agents/planner.md` (kind `planner`, no `judges_gate`) and a `tiers.yaml` entry binding it to `strongest`; run `kiln check config`; show it resolves through the same `record/src/config/` validation every other role uses, with no planner-specific code path. Rebind it to a cheaper tier and show the check still passes (unlike a judge's weak binding, which r17 already proved is refused) and the chosen tier is what a planner step actually records.

**Acceptance Scenarios**:

1. **Given** `agents/planner.md` with `kind: planner` and a `version`, **When** `kiln check config` runs, **Then** it validates through the exact same shape rules every role file already uses (r17, `record/src/config/schema.ts`'s `checkRole`) — no planner-specific validation path.
2. **Given** `tiers.yaml` binds `planner` to `strongest` with no explicit entry, **When** a planner step runs, **Then** it resolves to the strongest tier's model, matching every other unbound-defaults-to-strongest expectation this row documents.
3. **Given** `tiers.yaml` explicitly binds `planner` to a cheaper tier, **When** `kiln check config` runs, **Then** it passes (the planner is a producer, not a judge — constitution II's refusal does not apply to it) and the step that runs under it records the tier actually bound, not `strongest`.
4. **Given** a planner step's model resolution, **When** it is compared against `config-roster.ts`'s live resolution for any other producer role, **Then** the mechanism is identical — same cache, same next-step timing (r17 FR-041), same recorded `roleVersion` discipline.

---

### User Story 4 - The deterministic core still holds with a planner step in the mix (Priority: P2)

A feature's flow runs exactly as r14 built it to — the same step order, the same fix-round cap, the same "the director never decides a gate" — except that somewhere in it, a planner step now runs, drafts something, and that draft is checked before anyone sees it. Nothing about step ordering, affinity, or gate mechanics changes because a planner step exists.

**Why this priority**: this is the row's own other acceptance line ("the same situation yields the same next step every time") — proving the deterministic core is untouched by the planner's addition, not merely assumed to be.

**Independent Test**: run the same feature twice — once with no planner step, once with a planner step inserted at some point in its flow — and show every deterministic decision the engine makes (next gate, fix-round count, affinity-driven model swap count) is identical in both runs except for the planner step's own presence; confirm no gate in either run settles without a person's committed move.

**Acceptance Scenarios**:

1. **Given** a flow with a planner step added, **When** the walk runs, **Then** every other step's order, every gate's `applies_when` evaluation, and the fix-round cap behave exactly as r14's own tests already prove for a flow with no planner step.
2. **Given** a planner step that drafts something and is checked, **When** the walk reaches the planner step's own completion, **Then** the walk proceeds exactly like any other producer step completing — no new gate kind, no new move kind, no exception to constitution VI.
3. **Given** the planner step killed mid-draft and resumed, **When** it resumes, **Then** it resumes from its own checkpoint exactly as any other unit does (r13's kill-point guarantee, unchanged) — the planner introduces no new recovery path.
4. **Given** a unit the director plans that would run a role, **When** that unit actually starts, **Then** its role version is resolved live by `config-roster.ts` at that moment, never carried over from whatever version existed when the planner (or any director logic) drafted or planned the unit (closing the carried-forward roleVersion gap, see Provenance).

---

### User Story 5 - A factual question about the factory is answered from the record, with citations, never a model (Priority: P3)

An engineer asks, through the `kiln` CLI, a question like *why is this gate next?* or *what changed since this commit?* — one of a small, fixed set of question shapes. The answer comes back instantly, computed from the record and the queue, each claim traceable to the event or document it came from. No model is called. A question outside the fixed set is refused by name as unanswerable this way, never guessed at.

**Why this priority**: DIR-4 is a "Should," not a "Must," and its only in-scope half this row (the record-answered path, per Clarifications) needs no new role or check — it is the smallest, safest slice of "ask the director" worth shipping now, with the LLM "explain step" half explicitly deferred.

**Independent Test**: ask one question from each supported template (state, order, history, cause) against a real feature's record; show each answer cites the specific event(s) or document(s) it is computed from, and that asking the same question twice with no change to the record returns the same answer. Ask an unsupported question shape; show it is refused by name, naming that it needs a step this row does not build, rather than answered incorrectly or left to a model to guess.

**Acceptance Scenarios**:

1. **Given** a question matching a supported template (*what is the factory doing?*, *why is step X next?*, *what changed since Y?*, *why did Z happen?*), **When** it is asked, **Then** the answer is computed from the record and current task state alone, with every claim naming its source, and no model call is made.
2. **Given** the same question asked twice with nothing changed in between, **When** both are answered, **Then** both answers are identical — the answer is a pure function of the record's current state, not of anything stateful in the asking.
3. **Given** a question that does not match any supported template, **When** it is asked, **Then** it is refused by name, naming that it needs a step not built this row — never silently answered by guessing or by calling a model anyway.
4. **Given** any answer returned, **When** it names a gate, a move, or a decision as settled, **Then** asking the question itself is confirmed to have caused no event and settled no gate (constitution VI's guarantee, unaffected by a conversational surface existing at all).

---

### Edge Cases

- A planner draft names a role that exists but has no `tiers.yaml` entry (unresolved role): refused by the deterministic check, by name — never silently treated as a no-op or resolved to a guessed tier.
- Two planner drafts for the same feature are in flight when a person accepts one: the exactly-once command ledger (same discipline as r13/r15/r17's `runCommand`) refuses a second accept against a draft already decided, never silently applying both.
- A planner is asked to draft while its own bound model is unavailable (the readiness probe, r16, fails): the planner step waits and says why, exactly like any other producer role bound to an unavailable model — no special-cased fallback for the planner.
- A proposal naming a change to an engineer-written row is accepted, then the same row is separately edited directly by the engineer before the accept is committed: the accept is keyed to the proposal's own content (same key+requestHash discipline as r17's revert-safe keys, R26); a stale proposal whose target has since changed underneath it is refused by name, never silently applied over a different, newer value.
- A factual question's answer would need to read an event type the record catalog does not yet define (for example, a kind this row introduces that an older record predates): the answer accounts for its absence by name rather than reporting a false negative ("no such event" vs. "nothing happened").
- A planner draft would cite a knowledge-base page (constitution X: knowledge informs, never settles): since no knowledge index exists yet (Clarifications), this is moot this row — a draft's knowledge citations are an empty set; the day a later row builds a real index, a citation recording what it pointed to at draft time (never re-validated by a later check) is that future row's own design question, not this one's.
- The planner is bound below `strongest` by an Operator (User Story 3): every draft it produces is labelled with the tier it actually ran on, so a reviewer can tell a cost-saving choice from the default without reading `tiers.yaml` separately.

## Requirements *(mandatory)*

### Functional Requirements

**The planner role (DIR-5)**

- **FR-001**: KILN MUST support a role of kind `planner`, configured through `kiln.config/agents/planner.md` and bound in `tiers.yaml`, validated through the same shape rules (`record/src/config/schema.ts`) every other role already uses — no planner-specific validation path.
- **FR-002**: The planner's tier MUST default to `strongest` when `tiers.yaml` names no explicit binding for it. An explicit binding to a cheaper tier MUST be accepted (never refused the way a judge's weak binding is, constitution II) and MUST be recorded on every draft the planner produces under it.
- **FR-003**: A planner step MUST run as an ordinary unit on the lane — reusing the existing step/unit mechanism (r13's `kiln.row`/`kiln.unit`), never a separate scheduling path, consistent with constitution III naming the director as the sole scheduler.
- **FR-004**: A planner MUST produce exactly one of three labelled draft kinds per step: a **roadmap proposal**, a **work plan**, or a **split**. Every draft MUST carry a reason for each of its choices and, for every claim it draws from knowledge (constitution X), a citation — this row's knowledge index is always empty (Clarifications), so this set of citations is empty in practice until a later row builds one; the requirement exists so a later row's knowledge index needs no change to how a draft carries citations. None of the three draft kinds is wired into a specific gate's live brief this row (Clarifications) — a roadmap proposal does not alter `kiln.roadmap`'s brief, and a split draft does not itself produce r14's existing `split+revise` move; each is a standalone, checked, accept/reject-able artifact.
- **FR-005**: A planner MUST NOT change code, settle a gate, or create a conversation for another role (matching `the-director.md` §2.1's own boundary on the planner).

**Deterministic checks on a draft (DIR-5)**

- **FR-010**: Every planner draft MUST be checked by deterministic rules before it is shown to any person: every role, row, or dependency it names MUST resolve to something real; no cycle; any change to a row or step attributed to a person other than the planner MUST be recorded as a proposal, never applied.
- **FR-011**: A draft that fails its check MUST be recorded but MUST NOT be presented as though it had passed; it MUST be shown, when asked for, labelled **failed check** with the specific defect named.
- **FR-012**: The check's outcome MUST be a pure function of the draft's own content and the factory's current committed state — the same draft, checked twice with nothing else changed, MUST reach the same pass/fail outcome both times (User Story 1, Acceptance Scenario 4).

**The planner only proposes; people decide (DIR-2, DIR-5)**

- **FR-020**: A planner draft's change to anything attributed to a person (an engineer-written row, a pinned step) MUST be recorded as a **proposal** — the original value, the proposed value, and the reason all visible together — and MUST NOT take effect until a person's own accept.
- **FR-021**: `kiln` MUST expose an idempotent **accept** and **reject** command for a specific, named proposal, committed through the same exactly-once ledger discipline (key + request hash) already proven in `durable/src/commands.ts` across r13/r15/r17. A repeated accept/reject of the same proposal with the same request MUST be a `"repeat"`, never a second effect; an accept of a proposal whose target has changed underneath it since the draft MUST be refused by name (Edge Cases).
- **FR-022**: Accepting a proposal MUST change exactly the thing it names and nothing else; rejecting one MUST leave the original value in effect and record the decline — never an automatic retry.
- **FR-023**: No planner draft, proposal, or acceptance of one MUST ever itself commit a gate's deciding move (constitution I, VI) — a proposal accepted at a gate's own brief is still that gate's own person-decided move, never settled by the acceptance alone.

**The deterministic core, unchanged (DIR-1, DIR-2, DIR-3)**

- **FR-030**: Step ordering, affinity-driven model swaps (constitution IV), the fix-round cap, and every move kind's consequence (r14's `validateFlow`/engine) MUST behave identically whether or not a planner step exists anywhere in a flow — this row adds no new gate kind, no new move kind, and no exception to any existing one.
- **FR-031**: A unit the director plans or a planner drafts MUST name a role, never a role **version** — the version actually used MUST always be resolved live, at the moment the step starts, by the existing `config-roster.ts` mechanism (unchanged since r16/r17), never carried over from whatever version existed when the unit was planned or drafted (closing the carried-forward roleVersion gap; User Story 4, Acceptance Scenario 4).
- **FR-032**: The existing idempotent commands this row's acceptance depends on (`kiln feature admit`, `kiln feature move`, `kiln gate open`, `kiln gate move`) MUST continue to hold their existing exactly-once guarantees, unmodified, with a planner-authored draft or an accepted proposal anywhere in the surrounding state.

**Record-answered questions (DIR-4, Should)**

- **FR-040**: `kiln` MUST support asking a question against a fixed, named set of templates (at minimum: what is the factory doing now; why is a given step or gate next; what changed since a given point; why did a given outcome happen) and answering each one computed from the record and current task state alone — no model call. (Per Clarifications, no knowledge index exists yet; an answer cites only the record and task state until a later row builds one.)
- **FR-041**: Every claim in an answer MUST name the specific event, document, or decision it is computed from; an answer with no traceable source for one of its claims MUST NOT be returned.
- **FR-042**: A question not matching any supported template MUST be refused by name, naming that it needs a mechanism this row does not build, rather than approximated or passed to a model.
- **FR-043**: Asking a question MUST commit no event and settle no gate — confirmed for every supported template, not merely assumed (constitution VI, IX).

### Key Entities

- **Planner role**: a `kind: planner` entry in `kiln.config/agents/planner.md`, configured, bound and validated exactly like any other role (r17's own mechanism) — a producer, never a judge, defaulting to the strongest tier.
- **Draft**: a planner step's labelled output — a roadmap proposal, a work plan, or a split — each with a reason per choice and a citation per knowledge claim, checked before display, never auto-applied.
- **Draft check result**: the deterministic, idempotent-to-recompute outcome of checking one draft against the factory's current committed state — pass, or a named failure.
- **Proposal**: the part of a draft that would change something attributed to a person; exists only as a proposal until a person's own accept or reject is committed.
- **Proposal decision**: a person's accept or reject of a specific, named proposal — an idempotent commit, keyed to that proposal's own content.
- **Question**: a factual query matching one of a small, fixed set of templates, answered from the record and current task state with per-claim citations, committing nothing.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: **100%** of planner drafts that fail the deterministic check are recorded as failed and are never shown to a person as though they had passed, across a negative suite covering every check rule this row defines (unresolved role/row/dependency, a cycle, an unattributed change to a person's own row).
- **SC-002**: **100%** of proposals accepted change exactly the value they name and nothing else; **100%** of proposals rejected leave the original value in effect with no automatic retry.
- **SC-003**: Every deterministic decision r14's own test suite already proves (step order, fix-round cap, move-kind consequence, affinity swap count) continues to pass, byte-for-byte unchanged, with a planner step added anywhere in the flows under test.
- **SC-004**: **100%** of accept/reject commands, repeated with the same request against an already-decided proposal, return `"repeat"` with no second effect; **100%** of accepts against a proposal whose target changed underneath it since the draft are refused by name.
- **SC-005**: **100%** of answers returned by the record-answered question surface cite a traceable source for every claim; **0** questions outside the supported template set are answered by approximation rather than refused by name.
- **SC-006**: **0** gates settle, and **0** domain events commit, as a side effect of asking a question through the conversational surface, across every supported template.
- **SC-007**: A role's recorded version at every step this row's own test flows exercise matches `config-roster.ts`'s live resolution at that step's actual start time in **100%** of cases — never the version that existed when a unit was planned or a draft was written, if the two differ.

## Assumptions

- **Only the planner's three draft kinds and the record-answered question path are built this row (decided, see Clarifications).** The explain-step half of DIR-4 (an LLM step for synthesis questions), delegation arming (r21), per-step pause/abort (unbuilt anywhere, no later row yet names it), and wiring a planner's roadmap proposal into the live Roadmap gate's brief or any shaping conversation (DIR-7, r22) are all out of scope.
- **The planner is reached through the `kiln` CLI only**, matching r17's own "files plus the CLI" convention — no web front door screen is built or assumed (that is r19–r22's own territory).
- **A draft's checks are a fixed, this-row-defined rule set**, not an extensible plugin mechanism — a later row that needs a new kind of check (for instance, one tied to a team's protected paths, r38/r39) adds it as a later row's own work, not something this row's design must anticipate.
- **The planner produces at most one draft per step** — a planner wanting to offer several alternatives (`the-director.md` §4.3, "one at a time, cost shown") runs several separate steps; that shaping-session UX is r22's, this row only needs the one-draft-per-step mechanism to hold.
- **None of the three draft kinds wires into a specific gate's own brief this row (decided, see Clarifications).** A roadmap proposal does not alter the Roadmap gate's brief (r22's job); a split draft does not itself produce or pre-fill r14's existing `split+revise` move (a later row's job, likely alongside r22). All three draft kinds are standalone, checked, accept/reject-able artifacts this row, proven through the `kiln` CLI, not through any specific gate's live brief.
- **No knowledge index exists or is built this row (decided, see Clarifications).** "Citing knowledge" (DIR-2, FR-004, FR-040) is a requirement this row's drafts and answers satisfy vacuously, with an empty citation set, until a later row builds the mechanism.
- **Single person, no permissions system (continuing r17's own assumption, unchanged).** "An Operator may bind it lower" (DIR-5) is recorded the same way r17 records any configuration change's actor — it does not require an actual Operator/person-role distinction to exist yet.
