# Feature Specification: Agents and flows

**Feature Branch**: `025-agents-and-flows`

**Created**: 2026-12-14

**Status**: Draft

**Input**: User description: "r26 — Agents and flows (kiln-v1 program, row r26). The Agents screen with role versions and try-runs on past features; added gates and flows from files, per-feature flow choice at the Roadmap gate, team-required gates, gate try-runs, kiln check flow for added gates. Scope: PRD CFG-7 (the try-run half only — roles themselves shipped in r17), FLOW-4 through FLOW-9. Physical hosts, team space proper, and new move kinds are each a later row's job (r37, r38/r39, and a constitutional amendment respectively), not this one's."

## Clarifications

### Session 2026-12-14

- Q: The experience charter lists S12 "Agents" and S13 "Flows" as screens with no row claiming either yet; S13's own wording says "read-only for built-ins," which leaves open whether added, file-defined gates and flows get a read-write screen here or stay CLI/file-only like r23's and r24's own configuration surfaces. Does this row build either screen? → A: **S12 only, and read-only.** The row's own text says "the Agents screen" by name, almost verbatim against S12's charter entry ("roles, prompts and models per role... configuration list"), so S12 is claimed: a table of roles with their current version, a detail view per role showing its version history, and the control to run a try-run against a past feature and see its result. It is **read-only configuration display plus a try-run action** — the role *file* itself is still edited by hand, exactly as r17 already established for `kiln.config/agents/*.md`, with no in-browser editor added here. S13 "Flows" stays **unclaimed**: gates and flows are configured as files and inspected through `kiln check flow` and the CLI, following r23's Clarification 4 and r24's own Assumption (build CLI/channel-only, claim no new screen until a row's own text clearly forces one) — this row's own text says "added gates and flows from files," which calls for the files and the check, not a browser screen to browse them.
- Q: FLOW-5's "team-required gates by path or label" and FLOW-9's "team-shared gates and flows by the team quorum" both depend on a team space that does not exist in this codebase yet (team space is r38/r39's own job, neither a dependency of this row). Does this row build the team-required-gates mechanism now, with the cross-workshop quorum left for later, or defer the whole feature? → A: **The mechanism now, the quorum later.** A flow file may mark a gate `required`, and `kiln check flow` refuses a feature's chosen flow that drops a required gate for a matching path or label — enforced today within one workshop, exactly as `applies_when`'s "required" outcome already works for the built-in interface gates (confirmed directly in `packages/contracts/src/flow/applies.ts`, where a gate a person **requires** applies regardless of its rule, with the reason recorded either way). What this row does **not** build is the actual cross-workshop *team quorum decision process* that FLOW-9 names — there is no team space to reach a quorum within. Until r38/r39 deliver team space, "team-required" means "required within this one workshop's own configured flows," which is the row's own text's literal scope and a strict subset of the team-wide mechanic FLOW-5/FLOW-9 ultimately describe.
- Q: CFG-2 ("layering: team floor → workshop → factory, each stricter only") is named in the PRD's own M8 bundle alongside this row's other requirement ids, but r25's implementation never touched it and this row's own text never names it. Does this row need to build anything for CFG-2 beyond what the team-required-gates mechanism above already covers? → A: **No further work; it reads as already satisfied for the tiers that exist today.** `kiln.config/` has lived strictly per workshop since r17 (confirmed in `docs/concepts/configuration.md` §13's own settled decision, and in `docs/concepts/open-decisions.md` entry 17, which cites CFG-2 by name among the decisions already closed for r17/r26), and with no team floor above it yet — team space does not exist — there is no second layer for the workshop tier to be stricter *than*; the "Must (workshop/factory)" tier of CFG-2 is vacuously true today, the same way r25's own single-factory case needed no special-casing. The "Should (team)" tier — a team floor actually constraining a workshop's own flows — is exactly what the team-required-gates mechanism above builds the ENFORCEMENT half of (a workshop's flow cannot drop a required gate); the missing half, a team floor that *sets* those requirements across several workshops, stays r38/r39's job, unreachable before team space exists.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - A gate that matches how this team actually works (Priority: P1)

A team writes its own gate — a threat model, an accessibility review, a licence check — as a file, gives it a question, an author role, a judge if it needs one, and the moves it offers, and includes it in a flow file that extends KILN's standard twelve. `kiln check flow` refuses the file outright if it tries to remove a built-in gate, arm the unattended tail, use a move kind outside the closed set, or create a cycle in where gates sit — the same all-or-nothing discipline every other KILN check already applies. A gate that passes becomes a durable task exactly like a built-in one: the same ten-part brief, the same gate contract, the same record.

**Why this priority**: named first in the row's own text and the thing every other story in this row depends on — a per-feature flow choice, a team-required gate, and a try-run are all meaningless until an added gate is a real, checked thing a flow can include.

**Independent Test**: write a gate file that adds a licence check before Merge and a flow file that includes it, run `kiln check flow` against it, confirm it passes; then write a second gate file that tries to remove the Code review gate, confirm `kiln check flow` refuses it by name.

**Acceptance Scenarios**:

1. **Given** a gate file naming a question, a phase and placement between two built-in gates, an author role, and moves from the closed set, **When** `kiln check flow` runs against a flow that includes it, **Then** the check passes and the gate is usable exactly as a built-in one.
2. **Given** a flow file that extends the standard flow and adds one or more gates, **When** it is checked, **Then** `kiln check flow` confirms every built-in gate is still present, in order, with nothing added after Merge.
3. **Given** an added gate marked as an arming point for the unattended tail, **When** it is checked, **Then** the check refuses it by name: only the Specification gate may arm the tail.
4. **Given** an added gate whose moves include a kind outside the closed set (approve, revise, reject, restart, split+revise, mitigate), **When** it is checked, **Then** the check refuses it by name.
5. **Given** a flow with two unrelated mistakes in it, **When** it is checked, **Then** both are reported together, never just the first one found.
6. **Given** a feature running the standard flow with no added gates at all, **When** it crosses every gate, **Then** nothing about its walk differs from today's behaviour.

---

### User Story 2 - A feature's flow is chosen once, and stays chosen (Priority: P1)

At the Roadmap gate, the director proposes a flow for the feature about to be admitted: the factory's own default, or a variant the feature's own paths or labels call for, each with its reason. The person deciding the Roadmap gate picks the flow along with everything else that gate already decides. From that moment the feature's flow — which gates, at which versions — is pinned: changing a gate or flow file afterward never alters a feature already under way. If the feature's work later turns out to touch a path an added gate watches for, the next gate's brief says so and offers to add that gate; adding one is a recorded decision, and a gate is never removed from a feature once pinned.

**Why this priority**: the row's own text names this second, right after the gates themselves — without a per-feature choice, every added gate from Story 1 could only ever apply to every feature in the factory, which defeats the point of a team choosing its own flow for its own work.

**Independent Test**: configure two flow files (the default, and one with an added gate matching a specific path), admit two features at the Roadmap gate — one touching that path, one not — and confirm each is proposed and pinned to the flow its own paths call for, with the choice visible in the Roadmap gate's own record.

**Acceptance Scenarios**:

1. **Given** a factory with more than one flow file configured, **When** a feature is proposed at the Roadmap gate, **Then** the proposed flow is the factory's default, a variant its own paths or labels match, or the default with gates whose `applies_when` matches — each with a stated reason.
2. **Given** a flow proposed at the Roadmap gate, **When** the person decides the gate, **Then** they may accept the proposed flow or choose a different configured one, and the choice is recorded with the feature's admission.
3. **Given** a feature already admitted and pinned to a flow, **When** that flow's file or a gate it uses is later changed, **Then** the feature in progress is unaffected — it keeps the gates and versions it was pinned with.
4. **Given** a feature whose work changes to touch a path an added gate watches for, **When** the feature reaches its next gate, **Then** the brief says so and offers to add that gate as a recorded decision; the feature is never retroactively walked through a gate it already passed.
5. **Given** a feature pinned to a flow, **When** any of its gates are crossed, **Then** every gate event records the flow's own version and the gate's own version, not just which gate it was.

---

### User Story 3 - A judge's instructions earn their keep before they apply (Priority: P2)

Changing a judge role's instructions is the one agent change this row makes genuinely stricter: before the new instructions take effect, someone runs them against a past feature as an ungated replay — the same author and judge conversation the feature actually had, replayed with the new instructions, showing the brief a decider would have seen. Nothing about the past feature's own record changes; the try-run is purely informational. Only after a try-run exists for the new version can it actually apply to a feature going forward. A producer role's instructions may change without one, same as before this row.

**Why this priority**: this is the row's own enforcement of a carried-forward PRD requirement (CFG-7: "enforced from r26"), valuable on its own, but it governs a change to an EXISTING role file (shipped by r17) rather than anything Story 1 or 2 introduces — it can be built and tested independently of added gates and flows.

**Independent Test**: bump a judge role's version with new instructions, attempt to use it on a new feature before any try-run exists for that version, confirm it is refused; run a try-run against a past feature, confirm the replay's brief is shown and nothing about the past feature's own record changes; attempt the same role version again, confirm it now applies.

**Acceptance Scenarios**:

1. **Given** a judge role whose instructions change to a new version, **When** that version is used on a feature before any try-run exists for it, **Then** the attempt is refused, naming the missing try-run.
2. **Given** a try-run of a gate against a past feature, **When** it runs, **Then** the author and judge conversation replays against that feature's own state at that point, and the brief a decider would have seen is shown — ungated, deciding nothing.
3. **Given** a try-run already completed, **When** the feature it ran against is inspected afterward, **Then** nothing about its own record, gates, or decisions has changed.
4. **Given** a judge role version with a completed try-run, **When** it is used on a feature going forward, **Then** it applies normally, with the try-run's own record kept alongside the role's version history, forever.
5. **Given** a producer role's instructions changing version, **When** that happens, **Then** no try-run is required — only judge and team-shared role changes carry this requirement.
6. **Given** any gate — built-in or added — and a feature that has already passed it, **When** `kiln gates try <gate> --on <feature>` is run against that pairing, **Then** the replay runs the same way regardless of whether the gate is built-in or added.

---

### User Story 4 - The Agents screen shows what a role is, and lets a person try a change (Priority: P3)

A person opens the Agents screen and sees every configured role — its kind, its current version, which model tier it is bound to — and can open one to see its instructions and its full version history, every prior version kept, never deleted. From a judge role's detail view, a person can launch a try-run against a chosen past feature and see the result in the same place, without touching a terminal.

**Why this priority**: the smallest-blast-radius story in this row and the one every other story can proceed without — Story 3's try-run requirement is already enforced and usable from the CLI before this screen exists; this story is a browser convenience on top of it.

**Independent Test**: with at least one producer and one judge role configured, open the Agents screen, confirm both appear with their current version, open the judge role's detail view, confirm every prior version is listed, and launch a try-run from there against a past feature, confirming the same result a CLI try-run would show.

**Acceptance Scenarios**:

1. **Given** one or more roles configured in `kiln.config/agents/`, **When** the Agents screen is opened, **Then** every role is listed with its kind, its current version, and its bound model tier.
2. **Given** a role with more than one version in its history, **When** its detail view is opened, **Then** every version is listed, oldest to newest, with none ever removed from the list.
3. **Given** a judge role's detail view, **When** a try-run is launched against a chosen past feature, **Then** the replay's brief is shown in the same screen, identical in substance to what the CLI's own try-run would produce.
4. **Given** the Agents screen, **When** it is opened on a workshop with no roles configured at all, **Then** it shows an empty, explained state — never an error — exactly as every other configuration screen already does for an unconfigured factory.

### Edge Cases

- What happens when a flow file's added gate references a placement (`after:`) that does not exist in that flow? `kiln check flow` refuses it by name, the same as a cycle or a missing built-in gate.
- What happens when two added gates both claim the same `after:` placement? Both are placed in the order the flow file lists them; neither displaces the other, and nothing about a built-in gate's own position changes.
- What happens when a feature is pinned to a flow whose file is later deleted entirely? The feature's own pinned copy — gates, versions, and all — is unaffected; only a NEW feature's proposal at the Roadmap gate can no longer offer that flow.
- What happens when a try-run is launched against a feature that never reached the gate being tried? The replay still runs — it is not scoped to "the feature actually used this gate," since the whole point is seeing what a gate NOT yet in use would have said.
- What happens when a judge role's version changes twice before anyone runs a try-run on the first change? Only the latest version needs its own try-run to apply; a try-run never done for an intermediate version is simply never used, and the version history still keeps every version, tried or not.
- What happens when a team-required gate (within one workshop, per Clarifications) would apply to a feature already pinned to a flow that lacks it? Nothing retroactive happens — the same "offer to add it at the next gate" mechanic Story 2 already describes covers this exactly as it covers any other newly-applicable gate.
- What happens when `kiln check flow` is run against the factory's own unmodified standard flow, with no added gates at all? It passes exactly as it does today — this row extends the check, it does not change what the default flow needs to pass.

## Requirements *(mandatory)*

### Functional Requirements

**Gate and flow definitions as files (FLOW-4, FLOW-5)**

- **FR-001**: The system MUST support a gate defined as a file in the workshop's configuration, naming its question, phase and placement between two existing gates, artifact, author role, optional judges, the moves it offers, whether the unattended tail may cross it, whether it holds the lane, its `applies_when` rule if any, who may decide it, and its version.
- **FR-002**: The system MUST support a flow defined as a file that extends the standard flow and adds one or more gates, without removing or reordering any built-in gate.
- **FR-003**: A flow file MUST be able to mark an added gate as required for paths or labels it names, enforced within the workshop that configures it (Clarifications).
- **FR-004**: An added gate's moves MUST come only from the closed set of move kinds (approve, revise, reject, restart, split+revise, mitigate); no flow or gate file may introduce a new kind.
- **FR-005**: An added gate MUST keep the full gate contract — a durable task, settled only by a committed move in the same atomic commit as its completion, recorded exactly as a built-in gate's own gate events are.

**`kiln check flow` for added gates (FLOW-7)**

- **FR-010**: `kiln check flow` MUST validate, for a flow that includes added gates, everything it already validates for the default flow: the Roadmap gate first, the Merge gate last, every built-in gate present in order, no cycles, no gate after Merge.
- **FR-011**: `kiln check flow` MUST refuse any added gate marked as an arming point for the unattended tail; only the built-in Specification gate may ever arm it.
- **FR-012**: `kiln check flow` MUST refuse an added gate whose author and judge roles do not exist, whose judge is not a strongest-model, line-of-defense role, or whose judge is also its own author.
- **FR-013**: `kiln check flow` MUST refuse an added gate's `reject` move unless it names an earlier gate, and its `restart` move unless a restore point precedes it in the flow.
- **FR-014**: `kiln check flow` MUST refuse a flow in which a required gate (FR-003) is missing for a feature's matching paths or labels.
- **FR-015**: `kiln check flow` MUST collect every fault it finds in one pass and report all of them together, never stopping at the first.
- **FR-016**: A failing `kiln check flow` MUST apply nothing — the flow or gate file under check takes effect only once every fault is resolved.

**Per-feature flow (FLOW-6)**

- **FR-020**: At the Roadmap gate, the system MUST propose a flow for the feature being admitted — the factory's default, or a configured variant the feature's own paths or labels call for — each proposal carrying a stated reason.
- **FR-021**: The person deciding the Roadmap gate MUST be able to accept the proposed flow or choose a different configured flow; the choice MUST be recorded as part of that feature's admission.
- **FR-022**: Once a feature is admitted, its flow and every gate's version within it MUST be pinned; a later change to any flow or gate file MUST NOT alter a feature already admitted.
- **FR-023**: Every gate event for a feature MUST record the flow version and the individual gate version the feature was pinned with.
- **FR-024**: When a feature's own work comes to match an added gate's `applies_when` rule after admission, the next gate's brief MUST say so and offer to add that gate as a recorded decision; a gate MUST NOT be added without that decision, and no gate already pinned to a feature MUST ever be removed from it.

**Judge try-runs (CFG-7's try-run half, FLOW-8)**

- **FR-030**: Changing a judge role's instructions to a new version MUST NOT take effect for that role until at least one try-run exists for that version.
- **FR-031**: `kiln gates try <gate> --on <feature>` MUST replay the named gate's author and judge conversation against the named past feature's own recorded state at that point, and MUST show the brief a decider would have seen.
- **FR-032**: A try-run MUST change nothing about the feature it runs against — no gate state, no event on that feature's own record beyond the try-run's own, separate record.
- **FR-033**: A try-run MUST work identically whether the gate being tried is built-in or added.
- **FR-034**: A try-run's own occurrence MUST be recorded (an `agent.try_run` event), kept alongside the role's version history, forever, same as every prior version already is.
- **FR-035**: Changing a producer role's instructions to a new version MUST NOT require a try-run — this requirement applies to judge and team-shared role changes only.

**The Agents screen (CFG-7's own screen half)**

- **FR-040**: The system MUST provide a view listing every configured role with its kind, its current version, and its bound model tier.
- **FR-041**: Opening one role MUST show its full version history, oldest to newest, with every prior version still listed, never removed.
- **FR-042**: From a judge role's detail view, a person MUST be able to launch a try-run against a chosen past feature and see its result without using the CLI directly.
- **FR-043**: The Agents screen MUST show an explained empty state, never an error, on a workshop with no roles configured.
- **FR-044**: The Agents screen MUST NOT provide in-browser editing of a role's instructions or configuration; a role file is still edited by hand, exactly as r17 already established.

**Operator and team-required changes (FLOW-9)**

- **FR-050**: Changing a gate or flow file MUST require an Operator; the change MUST be recorded as a decision, not applied silently.
- **FR-051**: A team-shared gate or flow — once team space exists to share it — is out of this row's own scope beyond the workshop-local required-gate mechanism of FR-003/FR-014 (Clarifications); this row MUST NOT build a cross-workshop quorum process.

**Reusing existing mechanism, never a gate's own cause (constitution: The Flow & The Roadmap)**

- **FR-060**: Every rule this row adds MUST be enforced by the same deterministic `kiln check` discipline every other check already uses — failing closed, naming the problem, applying nothing.
- **FR-061**: No added gate, flow choice, or try-run MUST ever itself settle, skip, or reopen a gate; only a person's own committed move does that, exactly as the constitution already requires.
- **FR-062**: A factory running only the standard flow, with no added gates and no flow files configured at all, MUST behave in every externally observable way exactly as it does today — this row needs nothing extra to be configured for that case to keep working.

### Key Entities

- **Gate definition file**: one added gate — its question, placement, roles, moves, `applies_when` rule, and version — checked before it can be used, and durable exactly like a built-in gate once it is.
- **Flow definition file**: one named flow extending the standard twelve gates with zero or more added gates, some possibly marked required for matching paths or labels.
- **Feature's pinned flow**: the specific flow, and the specific version of every gate within it, a feature was admitted with — fixed for that feature's whole walk regardless of later file changes.
- **Try-run**: one ungated replay of a gate's author and judge conversation against a past feature's own state, recorded on its own, changing nothing about the feature it ran against.
- **Role version history**: every version a role's instructions have ever had, kept forever, each either carrying a completed try-run (judge and team-shared roles) or not (producer roles, which need none).

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: An added gate that violates any rule this row enforces (arming point, move kind, missing role, cycle, dropped required gate) is refused by `kiln check flow`, **100%** of the time, with every violation in a single flow reported together.
- **SC-002**: A feature's flow, once pinned at admission, shows **0** change in its own gates or gate versions regardless of how many times the underlying flow or gate files change afterward.
- **SC-003**: A judge role's new version is usable on a real feature only after a try-run exists for it, **100%** of the time — **0** uses of an untried judge version.
- **SC-004**: A try-run leaves the feature it runs against with **0** changes to that feature's own gates, state, or record.
- **SC-005**: A factory with no added gates or flow files configured shows **0** behavioural difference, anywhere this row touches, from today's standard-flow-only behaviour.
- **SC-006**: A person can see every configured role's current version and its full version history from the Agents screen in **1** navigation step from the workshop overview.

## Assumptions

- **This row's scope is the roles-TRY-RUN half of CFG-7 only; the role-FILE half (kind, line of defense, tools, replay, gate, version) was already delivered by r17 (PRD milestone M3) and is reused unchanged.** Confirmed directly: `kiln.config/agents/*.md` and the `agent.version-changed` event already exist and are already exercised by r17's, r23's, and r24's own version-bump discipline; only `agent.try_run` (named in `docs/concepts/configuration.md` §10's own event list) is new, and genuinely missing from the events catalog today.
- **Gates-as-data and `kiln check flow`'s all-or-nothing validation for the DEFAULT flow already exist and need no rework — this row extends the same machinery to gates and flows read from files, rather than building either from scratch.** Confirmed directly in `kiln/packages/contracts/src/flow/{validate,types,applies,engine}.ts`: `validateFlow` already branches on `gate.origin === "added"` for arming-point and built-in-order checks and already follows an `after:` pointer for cycle detection, with both fields' own code comments naming this explicitly as "r26's"; `applicability()` already returns a `"required"` outcome for a gate a person forces to apply regardless of its rule — the exact mechanic the team-required-gates Clarification above reuses. What is genuinely new: the FILE LOADER that turns `kiln.config/gates/*.md` and `kiln.config/flows/*.yaml` into these existing data shapes (no such loader exists anywhere today); extending `applies_when`'s diff predicates beyond the three UI-review-specific ones (`ui_files_changed`, `tokens_changed`, `routes_changed`) to the broader, generic set FLOW-4 names (new dependency or lockfile change, file types, size); the "required gate missing" check FLOW-7 names (not yet present in `validateFlow`); and the per-feature flow CHOICE itself — today's engine only ever selects between the two built-in flow versions ("v1"/"v2"), never a custom, file-defined one, confirmed directly in `durable/src/gate/flow.ts`'s own hardcoded `v1`/`v2` check.
- **The constitution's "The Flow & The Roadmap" section already states this row's own end-state and needs no amendment.** Confirmed by direct re-reading (`.specify/memory/constitution.md` lines 149-186): "A flow may only add gates, by a recorded decision of an Operator (or the team quorum for team-shared flows); every added gate keeps the full gate contract" and "A flow is chosen per feature at the Roadmap gate, from the factory's default" are already written as invariants, matching FLOW-5/FLOW-6 almost verbatim. The judge try-run requirement (CFG-7, Story 3) is new ENFORCEMENT discipline, not a new constitutional principle — the same pattern r17 already used to add role versioning without a constitutional amendment, since "Roles & Model Tiers" already fixes the judge tier rule this row's try-run requirement sits on top of without altering.
- **The Agents screen (S12) is built, read-only, with a try-run action; the Flows screen (S13) is not built this row (this author's own call — see Clarifications).** Both calls follow r23's Clarification 4 and r24's own equivalent Assumption: build what the row's own text clearly names, stay CLI/file-only for configuration that is not clearly named, and do not invent a screen the charter lists but no row has yet claimed.
- **Team-required gates get their enforcement mechanism now, scoped to one workshop; the cross-workshop team quorum they describe at full strength stays r38/r39's job (this author's own call — see Clarifications).** FLOW-5's and FLOW-9's own text both presuppose a team space this codebase does not yet have; building the enforcement half now (a flow cannot drop a gate marked required) without the cross-workshop decision process is the same "build the mechanism, defer what depends on a not-yet-built layer" pattern r25 itself used for PPL-1's single-user roster.
- **CFG-2's layering requirement needs no further work from this row beyond the team-required-gates mechanism above (this author's own call — see Clarifications).** `kiln.config/` has lived strictly per workshop since r17, with no team floor above it yet to be stricter than; CFG-2's "Must (workshop/factory)" tier reads as already, vacuously satisfied, and its "Should (team)" tier is exactly the enforcement-now/quorum-later split already made for team-required gates.
- **Gates after Merge, new move kinds, physical hosts, and team space proper are all out of scope.** Gates after Merge are explicitly out of scope per `extensible-flow.md`'s own decision #2, with open question #3 (how they would relate to Merge's authority) left genuinely unresolved rather than answered here. New move kinds would need a constitutional amendment, not a row. Physical hosts beyond this one machine are r37's territory (`deps: ["r32"]`). Team space itself — the repository, publish/subscribe, signed acts, the real team roadmap quorum, claims, cross-workshop reviews — is r38's (`deps: ["r24", "r25"]`) and r39's, neither of which this row anticipates beyond the narrow, workshop-local mechanism named above.
