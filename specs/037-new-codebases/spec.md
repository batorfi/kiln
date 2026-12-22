# Feature Specification: New codebases

**Feature Branch**: `037-new-codebases`

**Created**: 2026-12-22

**Status**: Draft

**Input**: User description: "Roadmap row r29 — New codebases: start empty with Spec Kit, a product brief, a constitution and (where there is an interface) an experience charter and design system written from it, technology decisions recorded by a person, and a walking skeleton built from the first design system's tokens and core components, on the foundation flow, verified from a clean clone."

## Clarifications

### Session 2026-12-22

- Q: Should approving a new codebase's experience charter or design system require the approver to hold the workshop's own `decider` role, rather than letting any workshop member approve? → A: Require the `decider` role (Option A) — brings this row's own new drafting work into compliance with the constitution's own already-ratified "Experience Charter" section, reusing the `decider` role every workshop already has in its roles list, with no new owner-naming mechanism to build.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Framing a new product before any code exists (Priority: P1)

A person starts a brand-new, empty repository. KILN creates it (or points at an empty one already created), adds Spec Kit, and keeps it local-only and inside its own managed worktree — all already built. The person then writes, or drafts in conversation with the planner, a short product brief (problem, users, outcomes, non-goals, constraints, quality attributes, success measures); once approved, it becomes a knowledge page labelled *from a person* and feeds the roadmap brief. From that brief, the planner drafts a constitution — each principle citing the brief, a quality attribute, or a workshop preference it came from — which the person edits and approves before any feature is admitted. Where the brief itself says the product has an interface, the planner also drafts an experience charter from the brief, and then a design system from the charter and a short brand input; both are edited and approved beside the constitution. A product with no interface in its brief skips both.

**Why this priority**: This is greenfield.md's own principle G1 ("intent before code") made real — without an approved brief and constitution, nothing else in this row has anything to measure against, and no feature at all may be admitted. It is independently valuable and testable the moment it exists, before any technology decision or skeleton feature is built.

**Independent Test**: Can be fully tested by starting a brand-new empty repository, writing a product brief that does name an interface, confirming the constitution, experience charter and design system are each drafted citing the brief, and that each becomes an approved, readable knowledge page before a single feature is admitted; separately, confirming a brief that does NOT name an interface results in no charter or design system being offered at all.

**Acceptance Scenarios**:

1. **Given** a brand-new, empty repository with Spec Kit added, **When** a person writes or drafts a product brief with the planner, **Then** it can be approved and becomes a knowledge page labelled *from a person*, readable afterwards.
2. **Given** an approved product brief, **When** the constitution is drafted, **Then** each of its principles cites the part of the brief, the quality attribute, or the workshop preference it came from, and nothing is committed until the person has edited and approved it.
3. **Given** a product brief whose users and outcomes describe a product with an interface, **When** framing continues, **Then** an experience charter is drafted from the brief and offered for the person's edit and approval, followed by a design system drafted from the charter and a short brand input.
4. **Given** a product brief that names no interface at all (for example, a library or a backend service with no screens), **When** framing continues, **Then** neither an experience charter nor a design system is offered — the offer is skipped, not left pending.
5. **Given** the roadmap brief is assembled after the product brief is approved, **When** a person reads it, **Then** its goals and constraints draw from the approved product brief.
6. **Given** a workshop member who does not hold the workshop's own `decider` role, **When** they attempt to approve the experience charter or design system, **Then** the approval is refused and they are told a decider's approval is needed.

---

### User Story 2 - Deciding the technology a new product will be built on (Priority: P1)

Once the brief and constitution exist, the planner lists the open technology choices the first feature will depend on (language and runtime, framework, data store, testing approach, packaging, how and where it runs), each with candidate options; the person adds, removes, or narrows them. For each choice, a person decides — with the planner's recommendation and whatever evidence exists (research notes, prior workshop experience, a bench research step or spike report where the bench is available) — and the decision is recorded as a decision page: context, options, evidence, choice, consequences, who decided and when. A later decision that changes an earlier one supersedes it rather than silently overwriting it; a decision whose consequences bind the whole project is folded into the next approved version of the constitution. There is no separate Decisions gate — every recorded decision page simply appears in the Architecture gate's own brief, for every feature built afterward.

**Why this priority**: This is greenfield.md's own principle G2 ("decisions are explicit... never an agent's default"). It is independently valuable and testable on its own — a decision page can be recorded and read back before the skeleton that depends on it is even built — and depends only on User Story 1's brief and constitution already existing, which is why it sits at the same priority.

**Independent Test**: Can be fully tested by listing open technology choices from an approved brief and constitution, recording a decision for one of them with its own evidence and consequences, confirming it appears in a later Architecture gate's brief, then recording a second decision that supersedes the first and confirming both are visible — the original never silently vanishes.

**Acceptance Scenarios**:

1. **Given** an approved product brief and constitution, **When** the planner lists open technology choices, **Then** each has candidate options the person can add to, remove from, or narrow.
2. **Given** an open choice, **When** a person decides it, **Then** a decision page is recorded with its context, options, the evidence available (freeform notes and links when no bench research step or spike report exists yet, or a cited bench artifact when one does), the choice itself, its consequences, and who decided it and when.
3. **Given** a feature reaches its Architecture gate, **When** its brief is assembled, **Then** every decision page recorded so far is shown in it — there is no separate, standalone Decisions gate a person must pass through first.
4. **Given** a decision whose own consequences bind the whole project (not just one feature), **When** it is recorded, **Then** the constitution is re-approved at an incremented version reflecting it, rather than the two drifting apart silently.
5. **Given** an earlier decision, **When** a person later decides differently on the same open choice, **Then** the new decision page is recorded as superseding the earlier one, and both remain visible — the earlier one is never deleted or hidden.
6. **Given** some open choices are still undecided, **When** the Roadmap gate's own readiness is shown for the skeleton feature, **Then** it shows plainly which choices are decided and which are not, without blocking the person from admitting the skeleton anyway if they choose to.

---

### User Story 3 - The first feature is a walking skeleton, proven from a clean clone (Priority: P2)

The first feature ever admitted for a new codebase is always a walking skeleton — the thinnest possible path through every layer, with its own build, a test runner, CI, formatter and linter, a quickstart, and a conventions page, built under the foundation flow (the standard flow, but Concept and Architecture always run and Specification also covers how the team builds: test strategy, CI, conventions, and quality-attribute checks). Where the product has an interface, the skeleton's first screens are built from the already-approved design system's own tokens and core components. Verification for this one feature does something no other feature's Verification does: it clones the repository fresh from its own committed history, builds it, runs its tests, and walks the thin end-to-end path there — not just in the factory's own worktree — so nothing is accepted that only happens to work in a state nobody else could reproduce. For a library with no interface, the same proof is build, test, CI, packaging, and one public function exercised end to end through the public API.

**Why this priority**: This is the row's own whole point — greenfield.md's own principle G4 ("skeleton first") and the roadmap row's own stated success criterion ("an empty repository reaches a merged walking skeleton that builds and passes from a clean clone"). It depends conceptually on both P1 stories already existing — there is nothing to measure the skeleton's own design or interface against without an approved constitution and, where relevant, a design system — so it naturally ships last, and is the largest slice of this row's own work.

**Independent Test**: Can be fully tested by admitting the walking-skeleton feature for a new codebase under the foundation flow, confirming Concept and Architecture both run even for a feature small enough that another flow might have skipped them, confirming its own Specification covers test strategy/CI/conventions, building its first screens (where there is an interface) from the approved design system's own tokens, and confirming its Verification clones the repository fresh, builds, tests, and walks the thin path there before the feature is allowed to merge — with a deliberately broken clean-clone case (for example, an uncommitted dependency) confirmed to block Verification rather than pass.

**Acceptance Scenarios**:

1. **Given** a new codebase's first roadmap, **When** the walking-skeleton feature is admitted, **Then** it runs under the foundation flow — the standard flow with triage-skipping forbidden, so Concept and Architecture both run regardless of the feature's own apparent size.
2. **Given** the skeleton feature's own Specification, **When** it is written, **Then** it additionally covers test strategy, CI, conventions, and quality-attribute checks that can run from day one, alongside the skeleton's own functional requirements.
3. **Given** an approved design system, **When** the skeleton's own first screens are built, **Then** they are built from that design system's own tokens and core components, and the UI review and Experience design gates measure them against this new product's own real charter and design system, not against KILN's own.
4. **Given** the skeleton feature reaches Verification, **When** Verification runs, **Then** it clones the repository fresh from its own committed git history (no remote required), builds it, runs its tests, and walks the thin end-to-end path in that fresh clone, recording the result.
5. **Given** the skeleton builds and passes everywhere in the factory's own worktree but fails from a truly clean clone (for example, a file that was never actually committed), **When** Verification runs its clean-clone check, **Then** it fails and the skeleton is not accepted, even though the factory's own worktree looked fine.
6. **Given** the product is a library with no interface, **When** its own walking skeleton is verified, **Then** build, test, CI, packaging, and one public function exercised end to end through the public API together are accepted as a complete skeleton — no UI path is required.
7. **Given** the skeleton merges and is verified from a clean clone, **When** it completes, **Then** the event recording this is distinct from an ordinary feature's own Verification outcome.

---

### Edge Cases

- What happens when a person writes the product brief entirely themselves, without the planner's help at all? It is still approved and committed the same way — the brief's own knowledge page is labelled *from a person* regardless of how much of it the planner helped draft.
- What happens when the repository already has an interface signal (for example, the person adds a folder of design mockups) before the brief is even approved? It makes no difference — for a brand-new codebase, whether the product has an interface is read from the approved brief's own stated intent, decided by the person approving it, never from a file scan (there is usually nothing yet to scan).
- What happens when the design system is offered but the person has no real brand input yet? The design system is still drafted from the charter alone, with a placeholder noting no brand input was given — never blocked on one, and never fabricated as though a real brand existed.
- What happens when an open technology choice is left undecided and the person admits the skeleton anyway? The skeleton proceeds; the Roadmap gate's own readiness showed the open choice honestly, but nothing in this row forces every choice to be decided before the first feature starts.
- What happens when a decision's own "evidence" is just a person's own note, with no bench research step or spike report behind it at all (the bench does not exist yet)? The decision page records that freeform note as its evidence exactly as given — a bench-backed research step or spike report is never required, only ever an option once the bench exists.
- What happens if the same technology choice is decided twice without one explicitly superseding the other? The second decision page is treated as superseding the first by default (same open choice, later `when`) — a person never has to remember to mark it explicitly for the system to keep both visible and the latest one authoritative.
- What happens when the walking skeleton's own clean-clone verification cannot find a remote to clone from at all? It clones from the repository's own local git history instead — a remote is never required, since the point is proving the committed state alone is enough, not proving a network round-trip.
- What happens when the clean-clone verification's own build or test commands are themselves the thing the skeleton feature is adding (there was nothing to discover before this feature)? The skeleton feature's own work plan is exactly what defines them for the first time; the clean-clone check simply runs whatever the skeleton itself just added, in the fresh clone, rather than something inventoried beforehand.
- What happens to a product whose brief says it has an interface, but the walking skeleton row is built by a workshop that is part of a team (r38/r39 already exist)? Starting as a team (GREEN-9) is explicitly out of this row's own scope; a solo workshop's own framing, decisions, and skeleton are unaffected by whether a team space exists.
- What happens when no one else in a solo workshop holds the `decider` role needed to approve the experience charter or design system? Every workshop already carries `decider` in its own roles list from the moment it is created, held by its one owner for a solo workshop — so a single-operator new codebase is never blocked by this requirement.

## Requirements *(mandatory)*

### Functional Requirements

**Starting empty (GREEN-1 — already built by r28)**

- **FR-001**: This row MUST reuse r28's own already-built mechanisms for creating a brand-new empty repository, adding Spec Kit with every file shown before the first commit, keeping it local-only by default, and working only inside a KILN-managed worktree — it MUST NOT rebuild or duplicate any of this.

**Framing: the product brief and the constitution (GREEN-2, GREEN-3)**

- **FR-002**: A person MUST be able to write, or draft in conversation with the planner, a product brief covering problem, users, outcomes, non-goals, constraints, quality attributes, and success measures; once approved, it MUST become a knowledge page labelled *from a person*.
- **FR-003**: The approved product brief MUST feed the roadmap brief's own goals and constraints for this codebase.
- **FR-004**: The planner MUST be able to draft a constitution from the approved product brief, its quality attributes, and the workshop's own standing preferences, with each principle citing exactly which of those it came from; nothing MUST be committed before a person edits and approves it, and it MUST be approved before the first feature (the walking skeleton) is admitted.
- **FR-005**: A later change to the constitution (including one a recorded decision's own consequences require, per FR-012) MUST be recorded as a new, incremented version of the same constitution artifact — never a silent, unversioned edit.
- **FR-006**: Whether a brand-new product has an interface at all (gating FR-007/FR-008) MUST be read from the approved product brief's own stated intent, as judged by the person approving it — never inferred from a file-system scan, since a brand-new codebase has no files yet to scan.
- **FR-007**: Where the brief says the product has an interface, the planner MUST draft an experience charter from the brief — users and situations, experience principles, top journeys, a screen map with high-level wireframes, content voice, and an accessibility floor — for a person holding the workshop's own `decider` role to edit and approve beside the constitution, per the 2026-12-22 clarification above; a later amendment MUST be taken at the Roadmap gate, by the same role.
- **FR-008**: Where the brief says the product has an interface, the planner MUST, after the charter is approved, draft a design system from the charter and a short brand input — foundations, tokens in three tiers, a core set of components, and a specimen page — for a person holding the workshop's own `decider` role to edit and approve beside the charter, per the 2026-12-22 clarification above; a later addition to it MUST be decided at the walking-skeleton feature's own Experience design gate, and a rename, removal, or change of meaning only at the Roadmap gate, by the same role.
- **FR-009**: The Experience design and UI review gates' own yardstick (the charter's and design system's own committed id and version) MUST be read from the active factory's own worktree, not from a fixed, shared location — so a new product's own real charter and design system are what every later feature in that codebase is actually measured against.

**Technology decisions (GREEN-4)**

- **FR-010**: Once the constitution exists, the planner MUST list the open technology choices the walking skeleton depends on, each with candidate options, for the person to add to, remove from, or narrow.
- **FR-011**: Each decided choice MUST be recorded as a decision page — context, options, the evidence actually available (a freeform note or link is sufficient; a bench research step's or spike's own report may also be cited once the bench exists, but is never required), the choice, its consequences, and who decided it and when — approved by a person.
- **FR-012**: Where a decision's own consequences bind the whole project rather than one feature, it MUST be reflected in the constitution's own next approved version (FR-005), never left as an unrecorded drift between what was decided and what the constitution still says.
- **FR-013**: A later decision on the same open choice MUST supersede the earlier one rather than silently replacing it; both MUST remain visible, with the superseding one shown as authoritative.
- **FR-014**: Recorded decision pages MUST appear in every later feature's own Architecture gate brief; this row MUST NOT add a separate, standalone Decisions gate.
- **FR-015**: The Roadmap gate's own readiness for the walking-skeleton feature MUST show which open technology choices are decided and which are not, but MUST NOT block a person from admitting the skeleton with some choices still open.

**The walking skeleton (GREEN-5)**

- **FR-020**: The walking-skeleton feature MUST be admitted on the foundation flow — the standard flow with triage-skipping forbidden, so Concept and Architecture always run for it regardless of its own apparent size — reusing the flow-choice mechanism already built for adding and choosing a flow for one feature at its Roadmap gate.
- **FR-021**: The walking skeleton's own Specification MUST additionally cover test strategy, CI, conventions, and quality-attribute checks that can run from day one, alongside its functional path.
- **FR-022**: The walking skeleton MUST include the repository's own layout, a build, a test runner with real tests, CI running them on every pull request, a configured and passing formatter/linter/type-check, one thin path end to end through every layer, a quickstart, and a conventions page — written by the skeleton itself.
- **FR-023**: Where the brief named an interface, the walking skeleton's own first screens MUST be built from the already-approved design system's own tokens and core components.
- **FR-024**: For a product with no interface (for example, a library), build, test, CI, packaging, and one public function exercised end to end through the public API together MUST be accepted as a complete walking skeleton — no UI path MUST be required.
- **FR-025**: The walking-skeleton feature's own Verification MUST clone the repository fresh from its own committed local git history (a remote MUST NOT be required), build it, run its tests, and walk the thin end-to-end path in that fresh clone.
- **FR-026**: A failure in the clean-clone build, test run, or thin-path walk MUST block the walking skeleton's own Verification from passing, even when the same checks already passed in the factory's own worktree.

**What this row records**

- **FR-030**: Approving the product brief, recording a decision, a decision superseding an earlier one, and verifying the walking skeleton from a clean clone MUST each be recorded as a distinct, named event.
- **FR-031**: This row MUST reuse r28's own already-built `constitution.approved`, `charter.approved`, and `design-system.approved` events unchanged, including for a later amendment (recorded as the same event type at an incremented version, per FR-005) — it MUST NOT add a second, overlapping event type for an amendment.
- **FR-032**: This row MUST NOT emit, reuse, or repurpose any event belonging to r28's own setup scope, or to conventions enforcement, vertical-slice roadmap shaping, growing-into-brownfield triggers, or starting as a team (GREEN-6 through GREEN-9, r41's own later scope).

**Scope boundaries (this row's own text)**

- **FR-040**: This row MUST NOT build conventions enforcement from the second feature on (GREEN-6), vertical-slice/riskiest-first roadmap shaping beyond admitting the skeleton itself (GREEN-7), growing-into-brownfield triggers (GREEN-8), or starting as a team (GREEN-9) — all are r41's own later scope ("New codebases, the rest").
- **FR-041**: This row MUST NOT build the bench's own research-step or spike-report mechanism (r34/r35) — a decision page's own evidence field MUST stay generic and freeform, so a bench-backed artifact can be cited once the bench exists without this row depending on it existing now.
- **FR-042**: This row MUST NOT add a built-in Decisions gate, and MUST NOT offer starter templates of any kind — technology choices always start open, decided by a person, with any prior decision in workshop knowledge cited only as evidence, never as a pre-filled default.

### Key Entities

- **Product brief**: a knowledge page recording problem, users, outcomes, non-goals, constraints, quality attributes, and success measures for a new codebase, approved by a person, feeding the roadmap brief.
- **Constitution**: the project's own foundational principles, each citing where it came from (the brief, a quality attribute, or a workshop preference), approved before the first feature, versioned on every later amendment.
- **Experience charter**: offered only where the brief names an interface — users and situations, principles, top journeys, a screen map, content voice, and an accessibility floor, drafted from the brief and approved beside the constitution.
- **Design system**: offered only where the brief names an interface — foundations, three tiers of tokens, a core component set, and a specimen page, drafted from the charter and a brand input, approved beside the charter.
- **Open technology choice**: a foundational decision the walking skeleton depends on (language, framework, data store, testing approach, packaging, where it runs), listed by the planner with candidate options for a person to narrow.
- **Decision page**: the recorded choice for one open technology choice — context, options, evidence, choice, consequences, who decided it and when — shown in every later Architecture gate brief; a later decision on the same choice supersedes rather than replaces it.
- **Foundation flow**: the standard flow with triage-skipping forbidden, used for the walking-skeleton feature specifically, so Concept and Architecture always run for it.
- **Walking skeleton**: the first feature in a new codebase — the thinnest end-to-end path through every layer, with its own build, tests, CI, conventions, and (where there is an interface) first screens built from the approved design system.
- **Clean-clone verification**: the walking skeleton's own proof, run against a freshly cloned copy of the repository's committed history rather than the factory's own worktree, that the build, tests, and thin path all genuinely work from what was actually committed.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: Across a representative sweep of brand-new codebases, **100%** reach an approved product brief and an approved constitution, each citing where its own content came from, before any feature besides the walking skeleton is admitted.
- **SC-002**: Across a representative sweep of briefs that name an interface, **100%** result in an approved experience charter and design system drafted from that brief, with **0** offered for a brief naming no interface at all.
- **SC-003**: Across a representative sweep of open technology choices, **100%** result in a recorded decision page a person can read back, each showing its own evidence and consequences; **100%** of cases where a choice is decided twice show both decision pages, with the later one marked authoritative.
- **SC-004**: **100%** of a representative sweep of later features' Architecture gate briefs show every decision page recorded up to that point, with **0** instances of a built-in Decisions gate appearing anywhere in the flow.
- **SC-005**: **100%** of a representative sweep of walking-skeleton features are admitted on the foundation flow, with Concept and Architecture both run in every case regardless of the feature's own apparent size.
- **SC-006**: **100%** of a representative sweep of walking-skeleton Verifications include a real clean-clone build, test run, and thin-path walk; of a sweep where the clean clone is deliberately made to fail (for example, an uncommitted file the worktree otherwise has), **100%** are correctly blocked rather than accepted.
- **SC-007**: Across a representative sweep of new codebases with an approved design system, **100%** of the walking skeleton's own first screens pass the same token and contrast checks the UI review gate already applies, measured against that codebase's own real design system rather than any other.
- **SC-008**: **100%** of a representative sweep of experience-charter and design-system approval attempts made by someone not holding the workshop's own `decider` role are refused; **0** of those attempts take effect.

## Assumptions

- **GREEN-1 ("start empty") needed no new work from this row at all beyond confirming it — r28 already built the new-empty repository source, the Spec-Kit "added" case showing every file before the first commit, and the local-only/KILN-managed-worktree defaults (this author's own call, grounding point 1).** `packages/server/src/setup/registry.ts`'s `RepoSourceKind` already includes `"new-empty"`, and `packages/server/src/setup/speckit.ts`'s `"added"` outcome already runs the real `specify` binary and commits only on approval. Nothing about the greenfield path specifically needed building here; FR-001 states this as a reuse requirement rather than inventing a parallel mechanism.
- **This row adds the real, planner-driven "drafted from a product brief" path for the constitution, experience charter, and design system, reusing r28's own existing read/write/approve/commit shape (`draftConstitution`/`settleConstitution`/`settleCharter`/`settleDesignSystem`/`commitConstitutionApproved`/`commitCharterApproved`/`commitDesignSystemApproved`) unchanged (this author's own call, grounding points 2 and 3).** Both `draftConstitution`'s and `ArtifactOrigin`'s own header comments in `artifacts.ts` explicitly name this exact gap as deliberately left for "a later row" to add "without changing this file's own read/write/approve/commit shape at all" — this row is that later row. The existing `origin: "adopted" | "drafted"` (and `"discovered-confirmed"` for charter/design-system) fields need no new value; a brief-drafted constitution/charter/design-system is still `"drafted"`, simply citing the brief instead of a scraped file.
- **Whether a brand-new product "has an interface" (gating the charter/design-system offer) is read from the approved product brief's own stated intent, not from r28's own existing file-scan heuristic (`hasInterface`) (this author's own call, grounding point 3).** `hasInterface`'s own comment already confirms it never fires for a brand-new empty repository, since there is nothing yet to scan — this row's own FR-006 supplies the missing signal for exactly that case, leaving r28's own scan-based detection untouched for every other (existing-codebase) case.
- **This row finally threads the active factory's own worktree path through to `charterVersion`/`designSystemVersion`/`experienceCharterText` (`packages/durable/src/walk/charter-version.ts`), rather than deferring the gap again (this author's own call, grounding point 4).** These three functions currently read a path hardcoded to this very meta-repository's own `.specify/memory/` files — meaning every factory's Experience design and UI review gates have always measured against KILN's own charter and design system, never a managed codebase's own. `artifacts.ts`'s own comment already named this as "well beyond [r28's] own scope," explicitly leaving it open. Since this row's own stated success criterion is a walking skeleton "built from the first design system's tokens," verified at the gates that exist to check exactly that, leaving the gap in place would make the row's own outcome unverifiable where it matters — so FR-009 fixes it here rather than deferring a third time.
- **A decision page's own evidence field stays generic and freeform — a bench research step's or spike's own report is citable once the bench exists, but never required now (this author's own call, grounding point 6).** GREEN-4's own Must text is explicitly hedged for this ("evidence from research steps and spikes where the bench is available"), and this row's own roadmap dependencies are r26/r28 only, not the bench rows (r34/r35, both still unbuilt) — building any hard dependency on the bench now would contradict the row's own declared dependency set.
- **The foundation flow reuses r26's own existing added/customized-flow mechanism unchanged — the standard v2 flow with `no_triage_skip: true`, chosen for the walking-skeleton feature specifically at its own Roadmap gate — rather than a new, named flow-preset system (this author's own call, grounding point 7).** `no_triage_skip` already exists as a real, enforced flag at the flow-engine level (`contracts/src/flow/types.ts`, `engine.ts`, `record/src/config/flow-files.ts`); r26 already built choosing a flow variant for one specific feature at admission. Nothing here needs a second mechanism.
- **Clean-clone verification clones from the repository's own local git history, never requiring a real remote, and reuses `scan`'s own existing build/CI command discovery rather than a second command-discovery mechanism (this author's own call, grounding point 8).** The point of a clean clone is proving committed state alone is sufficient, independent of the factory's own worktree — a network round-trip to a real remote proves nothing more than that, and would make this row's own success criterion depend on network availability it has no reason to need. The new git-shelling module this adds gets its own `checks/network-allowlist.json` entry as part of this row's own work, following the same "shell to the system's own `git` binary, no npm dependency" discipline every prior git-shelling module in this program already established.
- **This row's own minimum new event list is four: `brief.approved`, `decision.recorded`, `decision.superseded`, and `skeleton.verified-from-clean-clone`; no new `constitution.amended` event type is added (this author's own call, grounding point 9).** `constitution.approved` (r28) already carries a `version` field for exactly this purpose — a later amendment is simply the same event, called again at an incremented version, not a second event type with overlapping meaning. `practice.enabled` (greenfield.md §15's own forward-looking hook for growing into brownfield) is r41's own GREEN-8 event to emit, not this row's.
- **This row depends only on r26 and r28 (both already done); it does not depend on r34/r35 (the bench) even though greenfield.md's own text references research steps and spikes, per the PRD's own explicit hedge for GREEN-4 (this author's own call).** r29 was picked as the next unblocked row in the committed ordering once r39 ("Team space, part 2") closed; nothing in its own roadmap-row dependency list names the bench, and this spec's own Assumptions above keep it that way by construction.
