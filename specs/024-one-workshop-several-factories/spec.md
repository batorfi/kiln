# Feature Specification: One workshop, several factories

**Feature Branch**: `024-one-workshop-several-factories`

**Created**: 2026-12-12

**Status**: Draft

**Input**: User description: "r25 — One workshop, several factories (kiln-v1 program, row r25). The factory registry, the model pool shared across factories with the host scheduler, people and roles for a single user, and Needs you across factories. Scope: PRD HOST-1, LANE-4, PPL-1 (single-user tier) and WORK-6, plus DIR-6's own cross-factory half on top of r20/r21's single-factory Needs You. Physical hosts beyond this one machine, host join/identity/the host channel, placement, moving a factory, sleeping hosts, the Agents screen, role try-runs, added gates/flows, and team space are each a later row's job (r37, r37, r37, r37, r37, r26, r26, r26, and r38/r39 respectively), not this one's."

## Clarifications

### Session 2026-12-12

- Q: PPL-1 asks for "identity on every decision," but every row so far (r13 through r24) has only ever recorded a `--by` actor string with no check behind it — `specs/ROADMAP.md`'s own gate log has carried forward, unresolved since r13, that "nothing distinguishes a person from a program as the decider of a move." Does this row finally check an actor's claimed role against a real roster before letting a move through, or does it just extend attribution-only recording to the four new role names? → A: **Real, checked identity, for a single user.** A workshop configured for one person keeps a roster naming that person against each of the five roles (Decider, Operator, Curator, Observer, Auditor) they hold. A move, delegation arm, or wiki edit that requires a given role is refused when its actor is not named in the roster for that role at that factory — closing the carried-forward gap by name, not merely renaming attribution. This stays well short of PPL-1's own "Should (team)" tier: no login, no password, no network-reachable identity provider — the roster is a configuration file a single person edits themselves, and the per-launch secret already protecting the workshop stays the only authentication there is, exactly as `factories-anywhere.md` §10 already says is enough "on a single machine."
- Q: WORK-6 (a KILN-managed worktree and branch per factory, with cleanup and overlap detection) is named in the PRD's own M8 "Workshop" milestone alongside this row's other three requirement ids, but nothing in the codebase builds any part of it yet — every row so far has assumed a unit's own working directory "is already provided." Does this row build WORK-6's worktree-per-factory lifecycle, or defer it (leaving today's single, undifferentiated workspace in place) to a later row? → A: **Built now, in this row.** Once a second factory process genuinely exists, two factories' units sharing one undifferentiated workspace directory stops being a documented gap nobody has hit and becomes a real, structural hazard the very first time two factories run at once — the exact failure mode this row's own existence is supposed to make safe. Building the worktree lifecycle is this row's own prerequisite for "several factories" to mean anything at all, not a separate concern to defer.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - The workshop knows every factory it has (Priority: P1)

Today a workshop is, in practice, whatever one factory process happens to be running — nothing lists factories, because there has only ever been one. This row gives the workshop its own registry: every factory it starts is known to it, by name, for as long as that factory exists, surviving a restart of the workshop itself. Adding a second factory does not change how the first one works; it simply becomes a second entry the workshop already knows how to find.

**Why this priority**: every other story in this row — a shared model pool, a shared people roster, a shared inbox — presupposes the workshop already knows which factories exist. Without a registry, "several factories" is not yet a real thing to build on.

**Independent Test**: start a workshop with one factory, add a second, restart the workshop's own process, and confirm both factories are still listed afterward with no re-registration step.

**Acceptance Scenarios**:

1. **Given** a new factory is started, **When** it comes up, **Then** the workshop's registry lists it automatically, with no separate registration step by a person.
2. **Given** a workshop with two or more registered factories, **When** the workshop's own process restarts, **Then** every factory is still listed afterward, exactly as before the restart.
3. **Given** a factory that is retired, **When** its retirement is recorded, **Then** it no longer appears among the workshop's active factories, and nothing about any other factory changes.
4. **Given** a workshop with exactly one factory, **When** the registry is read, **Then** it behaves exactly as today's single-factory workshop — one entry, nothing extra to configure.

---

### User Story 2 - A model loaded once serves every factory that needs it (Priority: P1)

Two factories on the same machine no longer each load their own copy of a model and quietly fight over the one real GPU or unified-memory pool underneath them. The workshop owns one model pool: a model resident for one factory is shared, not duplicated, by another factory that needs the same tier; a request that would blow the configured memory budget waits, visibly, rather than failing; no factory is ever starved indefinitely, and a model mid-generation is never interrupted to make room for someone else's turn.

**Why this priority**: named first in the row's own text, and the row's whole reason to exist — without a shared, arbitrated model pool, running a second factory on the same machine either silently corrupts the first factory's own residency guarantee or simply does not work at all.

**Independent Test**: run two factories configured to the same model tier side by side, have both request a generation at nearly the same moment, and confirm the model is loaded once, both factories' units eventually complete, and neither factory's own lane ever reports a model it did not itself ask for.

**Acceptance Scenarios**:

1. **Given** two factories both needing the same resident model, **When** both request it, **Then** the model is loaded once, and each factory's own generation uses its own slot of that one loaded copy.
2. **Given** a lease request that would exceed the host's configured memory budget, **When** it is made, **Then** the requesting unit is left queued — a visible, explained state — never failed outright.
3. **Given** several factories with waiting units, **When** the scheduler admits the next lease, **Then** it prefers whichever waiting unit's model is already resident, swapping only when the budget forces an eviction.
4. **Given** factories configured with different priorities, **When** leases are contended, **Then** a lower-priority factory's wait is bounded by policy and never starves indefinitely, while a higher-priority factory's queued lease is served first.
5. **Given** a model mid-generation for one factory, **When** another factory's lease would otherwise take its slot, **Then** the running generation is never interrupted — the other factory's lease waits for the next opening instead.
6. **Given** a workshop with exactly one factory, **When** it requests a model, **Then** residency behaves exactly as today's single-factory lane — unchanged.

---

### User Story 3 - A move finally names who is really allowed to make it (Priority: P2)

For as long as KILN has existed, any process could claim to be any actor and settle any gate — nothing ever checked whether the name behind `--by` actually held standing to decide. This row closes that gap for the first time: a single person configures a roster naming themselves against whichever of the five roles they hold — Decider, Operator, Curator, Observer, Auditor — and a move, a delegation arm, or a wiki edit that needs a given role is refused outright when its actor is not named in the roster for it. One person may hold several roles at once; every decision still records which person made it and which role they made it as.

**Why this priority**: valuable and overdue on its own, but it does not block the model-pool or registry work above it — a workshop can share a model pool and list its factories before identity is ever checked for real.

**Independent Test**: configure a roster naming one person as Decider only, attempt a gate move under that person's name, confirm it succeeds; attempt the same move under a name the roster does not recognise, and confirm it is refused by name, not merely logged.

**Acceptance Scenarios**:

1. **Given** a roster naming a person against one or more of the five roles, **When** a move, delegation arm, or role-gated wiki action is attempted under their name, **Then** it succeeds only if the roster names them for the role that action requires.
2. **Given** an actor name the roster does not recognise for the role an action requires, **When** that action is attempted, **Then** it is refused by name, exactly as a stale-move or already-decided refusal already is today.
3. **Given** one person holding several roles, **When** they act under each in turn, **Then** every decision records both their name and which role it was exercised as.
4. **Given** a workshop with no roster configured at all, **When** a role-gated action is attempted, **Then** the system behaves exactly as every prior row's own attribution-only default — nothing is silently stricter than before this row is actually configured to use it.

---

### User Story 4 - One inbox, every factory (Priority: P2)

Needs You stops being one factory's own list and becomes what its own name always promised: everything waiting on one person, across every factory the workshop knows. A gate waiting in one factory and a gate waiting in another both show up in the same place, each still decided entirely under its own factory's own rules — the inbox only gathers and orders, it never itself decides anything.

**Why this priority**: directly useful once two factories exist, but it is read-only aggregation on top of the registry (P1) — nothing about how a gate is decided changes because of it.

**Independent Test**: with two factories each holding one waiting gate, read the Needs You inbox and confirm both gates appear, each correctly attributed to its own factory, with the existing ordering rules (stakes, blocking, waiting time) applied across the combined list rather than per factory.

**Acceptance Scenarios**:

1. **Given** two or more registered factories each with items waiting on a person, **When** that person's Needs You inbox is read, **Then** every factory's own waiting items appear together, each labelled with the factory it belongs to.
2. **Given** the inbox's existing ordering options, **When** applied to a multi-factory inbox, **Then** they order across every factory's items together, never silently scoping to just one factory.
3. **Given** a factory newly added to the registry, **When** it has its own waiting item, **Then** that item appears in the inbox without any change to how the inbox itself is read.
4. **Given** any item in the cross-factory inbox, **When** it is acted on, **Then** the action is carried out, and recorded, entirely under the rules of the one factory that item belongs to — the inbox itself decides nothing.

---

### User Story 5 - Two factories never trip over each other's files (Priority: P3)

Each factory gets its own KILN-managed worktree and, inside it, its own branch per feature — never a person's own working copy, never shared with another factory. A feature's branch is cut the moment its Roadmap gate admits it and removed once it merges (or tagged if abandoned); a factory's own worktree is removed only when the factory itself is retired. If two factories ever happen to touch the same files, that overlap is surfaced as a visible signal at the earliest gate where it can be seen — never resolved by guessing.

**Why this priority**: the smallest-blast-radius piece of this row, and the one most other stories can proceed without — but with two real factories now possible for the first time, it is what keeps a second factory from being an active hazard to the first the moment both touch the same repository.

**Independent Test**: start two factories against the same repository, have each admit a feature touching an overlapping set of files, and confirm each factory works in its own worktree and branch with no file ever written to the other's, while an overlap signal appears at the earliest gate where both features are visible together.

**Acceptance Scenarios**:

1. **Given** a factory is started, **When** it is ready to work, **Then** it has its own KILN-managed worktree, never a person's own clone.
2. **Given** a feature admitted at a factory's Roadmap gate, **When** the feature begins, **Then** its own branch is cut from the base, named for its factory and row.
3. **Given** a feature that merges, **When** its row's own last step runs, **Then** its branch is removed; **given** a feature abandoned instead, **when** that happens, **then** its branch is tagged rather than deleted.
4. **Given** a factory that is retired, **When** that happens, **Then** its own worktree is removed; no other factory's worktree is touched.
5. **Given** two factories whose features touch the same files, **When** that overlap becomes visible, **Then** a signal is raised at the earliest gate where it can be seen, and a person — never a machine — decides how to proceed.

### Edge Cases

- What happens when exactly one factory is registered? Every mechanism in this row — the registry, the model pool, the roster, the inbox, worktree isolation — reads and behaves exactly as today's single-factory workshop; nothing needs a second factory to exist to work correctly for the first.
- What happens when the workshop's own supervisor process crashes mid-lease? Each factory keeps working on whatever it already held; a lease in flight is re-requested once the supervisor is back, the same durable-resume guarantee every other KILN task already carries.
- What happens when two factories request the same tier model at the exact same moment and the budget can only hold one more? One lease is granted and the other's unit is left queued, visibly, never silently delayed or failed.
- What happens when a person acts under a name the roster has never heard of, for an action that needs no particular role? Nothing changes — only role-gated actions are checked; an unconfigured roster behaves exactly as attribution-only always has.
- What happens when a factory is retired while a gate is still waiting on it? Retirement is a recorded command like any other; a factory is not retired out from under a feature that is still open — the same "finish or explicitly abandon first" discipline every other closing action already uses.
- What happens when two factories' worktrees are asked to touch the exact same file in the exact same week, before either reaches a gate where the overlap would normally be shown? The signal is raised at the earliest gate either feature reaches that makes the overlap visible — never retroactively, and never by refusing either factory's work outright.
- What happens when the host's memory budget is lowered while leases are already held? Existing leases are honoured until they are released; the lower budget applies to the next lease granted, never by evicting a model out from under a unit already running.

## Requirements *(mandatory)*

### Functional Requirements

**The factory registry (HOST-1)**

- **FR-001**: The workshop MUST keep one registry naming every factory it knows, surviving a restart of the workshop's own supervisor process.
- **FR-002**: Starting a factory MUST add it to the registry automatically, with no separate registration step by a person.
- **FR-003**: Retiring a factory MUST remove it from the registry's active listing while its own record, worktree, and wiki are handled per their own closing rules — never leaving an orphaned entry behind.
- **FR-004**: Every registry change (a factory started or retired) MUST commit an event to the workshop's own event stream, distinct from any one factory's own record.
- **FR-005**: On a workshop with exactly one factory, the registry MUST behave exactly as today's single-factory workshop, with nothing extra to configure for that case to work.

**The model pool and host scheduler (LANE-4)**

- **FR-010**: The host's model pool MUST decide which models are resident, bounded by one configured memory budget shared across every registered factory.
- **FR-011**: Two factories requesting the same resident model at once MUST share one loaded copy, using their own separate slots of it, rather than loading it twice.
- **FR-012**: A lease request that would exceed the memory budget MUST leave its requesting unit queued — a visible, explained state — and MUST NOT fail the unit outright.
- **FR-013**: The scheduler MUST prefer admitting a waiting unit whose model is already resident, swapping only when no waiting unit fits the resident set and the budget forces an eviction.
- **FR-014**: The scheduler MUST cap concurrent generations per model and per host, with the cap configured from measured throughput rather than an unexamined constant.
- **FR-015**: Each factory MUST have a configured priority and fair share; a lease contended between factories MUST be resolved by that priority, with no factory's wait left unbounded.
- **FR-016**: A model mid-generation MUST never be preempted to free its slot for another factory's lease; priority MUST apply only at the next lease granted.
- **FR-017**: On a workshop with exactly one factory, residency and scheduling MUST behave exactly as today's single-factory lane.

**People and roles for a single user (PPL-1)**

- **FR-020**: The workshop MUST support a roster, configured by a single person, naming that person against each of the five roles (Decider, Operator, Curator, Observer, Auditor) they hold, per factory.
- **FR-021**: A gate move MUST be refused unless its actor is named in the roster as holding the Decider role for that move's own factory (Clarifications).
- **FR-022**: Arming or disarming a delegation MUST be refused unless its actor is named in the roster as holding the Operator role for that action's own factory.
- **FR-023**: A wiki action that r23/r24 already reserve to a Curator (reverting a change, resolving a finding) MUST now be refused unless its actor is named in the roster as holding the Curator role — upgrading those rows' own attribution-only check to a real one, with no change to either row's own event shapes.
- **FR-024**: A person holding more than one of the five roles MUST be able to act under each; every decision MUST record both the person's name and the role it was exercised as.
- **FR-025**: On a workshop with no roster configured at all, every action this row would otherwise role-check MUST behave exactly as before this row — attribution-only, matching every prior row's own default.

**Needs you across factories (DIR-6)**

- **FR-030**: A person's Needs You inbox MUST include every item waiting on them across every factory the workshop's registry currently lists.
- **FR-031**: Every item in the cross-factory inbox MUST be labelled with the factory it belongs to.
- **FR-032**: The inbox's existing ordering options (stakes, blocking others, waiting time, oldest-first, teammates-first, by factory) MUST apply across the combined, multi-factory list, never scoped silently to one factory.
- **FR-033**: Acting on an item in the cross-factory inbox MUST be carried out, recorded, and decided entirely under the rules of the one factory that item belongs to; the inbox itself MUST decide nothing.

**Workspace isolation per factory (WORK-6, Clarifications)**

- **FR-040**: Each factory MUST work in its own KILN-managed worktree, never a person's own working copy.
- **FR-041**: Each feature MUST get its own branch, cut from the base at its Roadmap gate's own admission, named for its factory and row.
- **FR-042**: A merged feature's branch MUST be removed by its row's own last step; an abandoned feature's branch MUST be tagged rather than deleted.
- **FR-043**: A factory's own worktree MUST be removed only when that factory is retired, never while it still holds an open feature.
- **FR-044**: When two factories' features touch the same files, that overlap MUST be surfaced as a visible signal at the earliest gate where it is visible, and MUST NOT be resolved automatically.

**Reusing existing mechanism, never a gate's own cause (constitution III, IV, V, VI, VII, IX)**

- **FR-050**: Introducing the workshop's own registry, model pool, scheduler, and roster MUST require no change to any factory's own deterministic walk engine, gate contract, or move semantics — each factory process stays the sole owner of its own durable store, exactly as before this row.
- **FR-051**: A workshop with exactly one factory MUST behave, in every externally observable way, identically to today's single-factory workshop — the one-factory case MUST need no special-casing anywhere this row touches.
- **FR-052**: Every registry change, lease decision, and role-check refusal MUST commit at least one event to the record — the workshop's own stream for host-level events, the affected factory's own for a refused move or action — through the same backbone every other event already commits through.
- **FR-053**: No registry listing, lease state, or roster entry MUST ever itself settle, skip, or reopen a gate; only a person's own committed move, exactly as constitution V and VI already require, does that.
- **FR-054**: Delegation MUST continue to never cross factories; arming the unattended tail in one factory MUST authorise nothing in another, regardless of the roster or registry this row adds.

### Key Entities

- **Factory registry entry**: one known factory, named, reachable, and tracked as active or retired, independent of any one factory's own durable state.
- **Model-pool lease**: a factory's own hold on a resident model, shared with any other factory using the same model, released when the unit holding it settles.
- **Host-scheduler admission decision**: the record of why a lease was granted, left queued, or (for a swap) made someone else's model non-resident.
- **Roster entry**: one person, at one factory, against one of the five roles — Decider, Operator, Curator, Observer, Auditor — checked before a role-gated action is allowed to proceed.
- **Cross-factory Needs You item**: one thing waiting on a person, labelled with the factory it belongs to, decided only under that factory's own rules.
- **Factory workspace**: one KILN-managed worktree per factory, holding one branch per open feature, removed only when its factory retires.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: A second factory added to a running workshop appears in the registry and in that person's Needs You inbox with **0** manual aggregation steps.
- **SC-002**: A model needed by two factories at once is loaded exactly **1** time, never twice, **100%** of the time.
- **SC-003**: A lease request that would exceed the configured memory budget leaves its unit queued rather than failed, **100%** of the time.
- **SC-004**: A gate move, delegation arm, or Curator-reserved wiki action attempted by an actor the roster does not name for the role it requires is refused, **100%** of the time, once a roster is configured.
- **SC-005**: Two factories whose features touch the same files are shown an overlap signal at the earliest gate where it is visible, **100%** of the time, with **0** automatic resolution.
- **SC-006**: A workshop with exactly one factory shows **0** behavioural difference, anywhere this row touches, from today's single-factory workshop.
- **SC-007**: A running model request is never interrupted by another factory's lease request, **100%** of the time — **0** mid-generation preemptions.

## Assumptions

- **This row is scoped to several factory *processes* sharing one machine, never to several physical hosts (decided, grounded in `docs/concepts/web-front-door.md` §12, "Many kilns on one machine," which this row is built from).** `docs/concepts/factories-anywhere.md` — host join and identity, the host channel's mutual authentication, placement at the Roadmap gate, moving a factory between hosts, sleeping hosts, network-partition handling — is a different, later, bigger concept, assigned to **r37** ("Factories anywhere (kiln-v1.x)", `deps: ["r32"]`). This row introduces no new physical host, no host-join ceremony, and moves nothing anywhere; "the host scheduler" here arbitrates between factory processes on the one machine already running them.
- **A new, durable "workshop supervisor" process owns the registry, the model pool, and the scheduler; each factory process stays the sole owner of its own store, unchanged (decided, grounded in `web-front-door.md` §12.3's own process model and `durable/src/factory.ts`'s own "one store, one owner" header).** This is a genuinely new top-level component — nothing named "workshop", "registry", or "supervisor" exists anywhere in the codebase today — not an extension of any one factory's own owner process. A one-factory workshop is this new layer's own explicitly-named degenerate case (`docs/concepts/open-decisions.md`), so the existing single-factory design needs no change to admit it.
- **Constitution Principles III and IV already describe this row's own end state and need no amendment; a new provision for role-checked identity (PPL-1) is the one genuinely new constitutional ground this row covers.** Principle III ("One lane per factory") already reads "a per-host memory budget enforced by the host's model pool... on a one-factory host this reads exactly as one lane, one resident model"; Principle IV already reads "Affinity applies host-wide, across the factories sharing a model pool." Principles V, VI, VII, and IX already read correctly for several factories with no change needed (confirmed by re-reading each directly). Principles XI ("A factory is portable") and XII ("Workshops are sovereign") are, on direct re-reading, r37's and the team-space rows' own territory — moving a factory between *hosts*, and one workshop's sovereignty against *another* workshop — neither of which this row touches.
- **The factory-to-workshop channel reuses the existing Unix-socket pattern already built for the CLI-to-owner channel (`durable/src/channel/*.ts`), rather than inventing a new transport.** The exact protocol and how a lease survives a supervisor restart are named as genuinely open in `docs/concepts/open-decisions.md` and are this row's own research question, not a settled fact asserted here.
- **No new browser screen is added for the factory registry or the people/roster this row (this author's own call, following r23's and r24's own identical precedent, not a user-confirmed decision — flagged for review).** `.specify/memory/experience-charter.md`'s own Screen map lists **S14 "Hosts"** and **S18 "People"** with no numbered row claiming either yet; this row configures the roster as a file (`kiln.config/people.yaml`, following r17's own "configuration as files" precedent) and exposes the registry through the CLI/channel, the same conservative default r23's Clarification 4 and r24's own equivalent Assumption already chose. **S1 "Workshop overview" and S2 "Needs you" are the exception**: both already exist (built single-factory by r19/r20/r21/r55) and are already described in the charter's own words as cross-factory ("where every factory stands"; "across factories") — this row extends their existing underlying data to genuinely include more than one factory, never building a third screen to do it.
- **Identity stays single-launch-secret, never a network-reachable login, exactly as `factories-anywhere.md` §10 already states is sufficient "on a single machine" (decided, PPL-1's own "Must (single user)" tier).** The "Should (team)" tier of PPL-1 — a real identity provider, several real people reaching one workshop over a network — is out of scope, assigned to the team-space rows.
- **The Agents screen, role-version try-runs, added gates/flows from files, per-feature flow choice, and gate try-runs are out of scope.** These are named in the PRD's own M8 "Workshop" milestone alongside this row's own requirement ids, but belong by their own row text to **r26** ("Agents and flows", `deps: ["r18", "r25"]` — depends on this row, must not be anticipated by it).
- **Team space — the team-space repository, subscribe/publish, signed acts, team roadmap quorum, claims, cross-workshop reviews — is out of scope.** **r38** (`deps: ["r24", "r25"]`) and **r39** both depend on this row; neither is this row's job.
- **Remote models, egress policy, and a model catalog beyond this one local host are out of scope.** That territory belongs to `docs/prd/kiln-prd.md` §6.10 and rows **r33**/**r45**, unrelated to this row's local, single-host scope.
- **Lowering memory pressure by suspending an idle factory process ("sleeping," HOST-6) is out of scope.** The registry tracks which factories are known and currently running; deliberately suspending one to free memory is `factories-anywhere.md`'s own "sleeping hosts" mechanic, assigned to r37.
