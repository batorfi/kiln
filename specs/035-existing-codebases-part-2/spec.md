# Feature Specification: Existing codebases, part 2

**Feature Branch**: `035-existing-codebases-part-2`

**Created**: 2026-12-22

**Status**: Draft

**Input**: User description: "Roadmap row r31 — Existing codebases, part 2: the baseline of failing and flaky tests, the factory's territory, fitting the team's process (conventions, CI as evidence, code owners, the Merge gate opening a pull request) and base drift shown in briefs."

## Clarifications

### Session 2026-12-22

- Q: Should the Merge gate's new "always open a pull request" behavior (FR-023) apply even to a factory with no real git remote or code host configured at all, or only once a real code host is actually configured? → A: Gate it on a real git remote/code host being configured — a remote-less local factory keeps today's direct-commit behavior at Merge, unchanged by this row.
- Q: How many repeated runs should the baseline use at the base commit to tell a flaky test apart from a failing one? → A: 3 runs — a test that fails on all 3 is failing; one that fails on some but not all of 3 is flaky.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Knowing what was already broken before anything changes (Priority: P1)

Before the first feature starts, KILN runs the existing repository's own build and tests at the base commit — 3 times, so a test that fails every time (failing) is told apart from one that only sometimes fails (flaky) — and records passing/failing/flaky counts, build warnings, and lint findings already present, plus which areas have no tests at all. From then on, every feature's own Code review and Verification compare against this baseline: a failure the feature's own change caused is new; a failure that was already there is shown as pre-existing and never blocks on its own; a requirement in an area with no existing tests is marked *not provable by existing tests* rather than silently passed. The baseline itself is refreshed at every Roadmap gate, and a person can see failing or flaky tests offered as candidate features to fix, decided by a person, never started on their own.

**Why this priority**: This is brownfield.md's own principle B4 ("know the baseline... so nothing old is blamed on new work and nothing new hides behind old failures") — without it, every later Code review and Verification brief in this program is working blind, unable to tell the team's own pre-existing problems from anything a feature just introduced. It stands on its own: a baseline is useful the moment it exists, even before territory or PR-opening exist.

**Independent Test**: Can be fully tested by running the baseline against a real repository seeded with one deterministically-failing test, one intermittently-failing (flaky) test, and one module with no tests at all; confirming the baseline reports all three correctly classified with run counts; then running a feature's own Verification and confirming it reports the seeded failing test as pre-existing (never blocking on its own), the untested module's own requirement as not provable, and any genuinely new failure the feature itself introduces as new.

**Acceptance Scenarios**:

1. **Given** a repository with a test that fails on every run and one that fails only intermittently, **When** the baseline runs, **Then** it reports the first as failing and the second as flaky, each with the number of runs and the number of failures observed.
2. **Given** the baseline has been recorded, **When** a feature's own Verification gate runs, **Then** its brief separates new failures (caused by the feature), pre-existing failures (already in the baseline), and not-provable requirements (in an area the baseline found untested) into three distinct sections, never folded together.
3. **Given** a pre-existing failure the baseline already recorded, **When** a feature's own Verification sees that same test still fail, **Then** the feature is never blocked by it alone.
4. **Given** a Roadmap gate reopens for the next feature, **When** the gate opens, **Then** the baseline is refreshed against the current base commit before that feature's own work starts, so a test fixed or newly broken by someone else's merge is reflected.
5. **Given** the baseline has recorded failing and flaky tests, **When** a person looks at candidate features, **Then** each failing or flaky test is offered as a candidate feature to fix, and none is started without a person deciding to.

---

### User Story 2 - A factory only writes inside its own territory (Priority: P1)

At the Roadmap gate, a person decides the paths this factory may change — its territory (for example `services/billing/**`, `docs/billing/**`) — and may name shared paths (lock files, build configuration, CI files) a particular feature needs even though they sit outside every territory by default. From then on, a write to any path outside the territory is refused at the tool level before it happens: the attempt pauses for a person, who may allow it once (recorded, never silently repeated for a later call), or refuse it. Independently of that hard refusal, a feature's own diff that touches anything outside its territory is also flagged at Code review, so a person reviewing the feature sees it even if the risky write was itself allowed.

**Why this priority**: This is principle B5 ("Bounded — a factory changes only its territory; everything else is read-only to it"), the safety guarantee that makes it possible to trust a factory working in a real, shared repository at all. It stands on its own, independent of any PR-opening or process-fitting work — a factory with no territory boundary set defaults to the same unrestricted read/write behavior r30 already has.

**Independent Test**: Can be fully tested by setting a narrow territory for a factory, then attempting a write both inside and outside it: the inside write proceeds normally with no pause; the outside write pauses for a person, is refused by default, and only proceeds if a person explicitly allows that one call; a second, later outside-territory call pauses again rather than reusing the earlier allowance. Separately, a feature whose diff touches a path outside its territory is confirmed to appear as a flagged finding at Code review.

**Acceptance Scenarios**:

1. **Given** a factory's territory is set to a specific set of paths, **When** a step attempts to write inside that territory, **Then** the write proceeds with no pause, exactly as it does today.
2. **Given** the same factory, **When** a step attempts to write to a path outside its territory, **Then** the write pauses for a person's decision before it executes, and the model is told plainly that it has not yet run.
3. **Given** an outside-territory write is paused, **When** a person allows it once, **Then** that one call executes and is recorded as allowed, by whom, and when — but a later, different call to the same or another out-of-territory path pauses again rather than being auto-allowed.
4. **Given** an outside-territory write is paused, **When** a person refuses it, **Then** the call never executes and the model is told it was refused by a person.
5. **Given** a feature's own work plan names a shared path (for example a lock file) it needs, **When** the Merge gate's own brief is shown, **Then** that shared path is shown separately from the feature's own territory, not folded into it.
6. **Given** a feature's diff touches a file outside its own territory (whether or not the underlying write was allowed), **When** Code review runs, **Then** it is flagged as a finding naming the out-of-territory path, distinct from any ordinary code-quality finding.
7. **Given** no territory has been set for a factory, **When** a write happens anywhere in the repository, **Then** behavior is unchanged from today — nothing in this row narrows a factory that has not yet had a territory decided for it.

---

### User Story 3 - The Merge gate opens a real pull request, fitting the team's own process (Priority: P2)

A factory reads its own branch naming, commit message style, and PR template from the codebase profile (or an override set in the factory's own file), and uses them for every commit and pull request it makes. The Merge gate's brief shows the feature's CI results as evidence (KILN never marks a required check as passed on its own say-so), and who the real `CODEOWNERS`-based code owners and required reviewers are — both at the Work plan gate (who will be asked) and the Merge gate (who has approved) — never bypassed. Where the factory has a real git remote/code host configured, an approved "ship it" at the Merge gate opens a real pull request against that code host, using the team's own template, with a short gate summary and a link to the feature's own record (redacted to what the team may see); the code host's own merge queue decides when it actually merges. If a teammate edits that pull request directly, the edit is recorded with its author, shown in the next Merge gate brief, and re-verified before the feature is allowed to merge. A factory with no real remote configured at all keeps today's direct-commit behavior at Merge — this row's own pull-request mechanism never activates for it.

**Why this priority**: This is principle B3 ("The team's process stays in charge... KILN adds gates, it does not bypass any") made real — without it, territory and the baseline exist but a feature still has no way to actually reach the team's own repository through the team's own review. It depends on User Story 2 conceptually (a pull request only makes sense once there is a territory for it to stay inside), which is why it sits at P2.

**Independent Test**: Can be fully tested by running a feature through to an approved Merge gate against a real (or realistic test) code-host repository and confirming a real pull request is opened using the team's own branch/commit/PR-template conventions, carrying CI status and code-owner/required-reviewer information in its brief, and that a direct edit a teammate makes to that open pull request is picked up, attributed, and shown before the feature is allowed to merge.

**Acceptance Scenarios**:

1. **Given** a repository profile that reports a specific branch-naming and commit-message convention, **When** a feature's work begins, **Then** its branch and commits follow that same convention rather than a generic default.
2. **Given** a repository with a CI configuration and a `CODEOWNERS` file, **When** the Work plan gate's brief is shown, **Then** it names the real people or teams `CODEOWNERS` assigns to the paths this feature's own work plan touches.
3. **Given** CI has run against the feature's own branch, **When** the Merge gate's brief is shown, **Then** it shows the real CI result as evidence and never states or implies that KILN itself marked a required check as passed.
4. **Given** a factory with a real git remote/code host configured, **When** the Merge gate move is approved ("ship it"), **Then** a real pull request opens against that code host, using the team's own PR template, with a gate summary and a link to the feature's own record (redacted to what the team may see) — and the feature is never merged directly.
5. **Given** a factory with no real git remote/code host configured, **When** the Merge gate move is approved ("ship it"), **Then** the feature commits directly, exactly as it does today — this row's own pull-request mechanism does not activate.
6. **Given** an open KILN pull request, **When** a teammate pushes a direct edit to it, **Then** the edit is recorded with its author and shown in the next Merge gate brief, and the feature's own Verification re-runs before merge is allowed to proceed.
7. **Given** a required reviewer `CODEOWNERS` names for a touched path has not yet approved, **When** the Merge gate is reached, **Then** the brief shows that outstanding requirement plainly and it is never bypassed by KILN's own approval alone.

---

### User Story 4 - Drift from the rest of the team is shown before it becomes a conflict (Priority: P2)

While a feature is being built, other people keep changing the same repository. The factory rebases the feature's own branch against the current base at defined points — before the Implementation gate and again before opening the pull request — and if any file the feature itself touches has also changed upstream since the feature started, that drift is named in the next brief rather than discovered only at merge time. A real conflict from that rebase is never resolved by a worker on its own — it is shown as a decision for a person.

**Why this priority**: The smallest of the four stories, and the one that most depends on the others already existing (it needs a territory to know which files are "the feature's own," and shares the same real git-remote plumbing User Story 3 establishes) — but it closes a real gap: without it, a feature could reach the Merge gate having silently drifted out of sync with everyone else's own work.

**Independent Test**: Can be fully tested by starting a feature, then — from outside the factory — changing one of the files the feature's own work plan names, and confirming the next brief after the feature's own rebase point names that file as drifted; separately, by making a change that actually conflicts with the feature's own edits and confirming the rebase stops and surfaces the conflict as a decision for a person rather than resolving it silently.

**Acceptance Scenarios**:

1. **Given** a feature is mid-flight and another change merges to the base branch touching a file the feature's own work plan also names, **When** the feature reaches its next rebase point (before the Implementation gate, or before opening the pull request), **Then** the rebase runs and the resulting brief names that file as drifted.
2. **Given** the same situation but the upstream change touches a file the feature's own work plan never named, **When** the feature rebases, **Then** that file is not reported as drift — only files the feature itself touches are in scope.
3. **Given** an upstream change and the feature's own change conflict on the same lines, **When** the rebase runs, **Then** it stops without resolving the conflict itself, and the conflict is shown as a decision for a person before the feature's own work continues.
4. **Given** no upstream change has touched any file the feature's own work plan names, **When** the feature rebases, **Then** the brief shows no drift, and the rebase otherwise proceeds silently.

---

### Edge Cases

- What happens when a factory has no territory set at all (User Story 2)? Every write behaves exactly as it does today — this row narrows nothing until a person has actually set a territory for that factory.
- What happens when the baseline's own multi-run measurement itself produces a different result each time it is refreshed (the base commit's tests are simply very flaky)? The baseline records the run counts honestly each time it refreshes; it does not average away or hide instability — a test flaky enough to be unreliable is exactly the kind of candidate feature User Story 1 already offers to a person.
- What happens when an outside-territory write is requested by a step that has no person available to decide (for example, a fully unattended run)? It pauses and waits — the SAME behavior any other risky action already has today (r21); this row adds no new unattended-approval path.
- What happens when a shared path (outside every territory by default) is written to without having been named in the feature's own work plan? It is refused at the tool level exactly like any other outside-territory write — naming a shared path in the work plan is what makes it an allowed exception, not an automatic one.
- What happens when the team's code host has no PR template, or no `CODEOWNERS` file? The Merge gate's own pull request is still opened, using a plain default description; the Work plan/Merge gate briefs show "no code owners found for this path" honestly rather than inventing a requirement.
- What happens when a factory has no real git remote/code host configured at all? The Merge gate behaves exactly as it does today — a direct commit, no pull request — per the 2026-12-22 clarification; this is the expected, normal case for a purely local factory, not a failure.
- What happens when a factory DOES have a real remote/code host configured but opening the pull request fails (network unreachable, authentication missing, the factory's own egress policy refuses it)? The Merge gate's own approve move is recorded as approved, but the pull request itself is shown as not yet opened, with the reason, rather than the feature silently appearing merged or abandoned.
- What happens when a teammate's direct edit to an open KILN pull request conflicts with the feature's own territory (edits a path the feature itself is not allowed to touch)? The edit is still recorded and shown, since it is the team's own action on their own code host, not KILN's — only KILN's own writes are refused at the tool level.
- What happens when a rebase conflict is left undecided for a long time? The feature's own work plan simply waits at that step — the same "a conflict is a decision for a person, never a worker" rule that applies to any other paused gate step.

## Requirements *(mandatory)*

### Functional Requirements

**The baseline (BROWN-2)**

- **FR-001**: KILN MUST run the existing repository's own build and test commands (as inventoried, deterministically, by r30's own pass 4) **3 times** at the base commit, and MUST record each test as passing (passes all 3 runs), failing (fails all 3 runs), or flaky (fails on some but not all of the 3 runs), together with the run counts behind that classification (per the 2026-12-22 clarification above).
- **FR-002**: The baseline MUST also record build warnings and lint findings already present at the base commit, and areas of the codebase with no tests at all.
- **FR-003**: The baseline MUST be a durable, recorded artifact, refreshed at every Roadmap gate (gate0) against the current base commit — never a one-time measurement taken only before the very first feature.
- **FR-004**: Every feature's own Verification and Code review MUST compare their own results against the current baseline and report three distinct categories, never folded together: new failures (caused by the feature itself), pre-existing failures (already in the baseline), and requirements in an area the baseline found untested, marked not provable by existing tests.
- **FR-005**: A pre-existing failure already recorded in the baseline MUST NOT, on its own, block a feature's own Verification or Code review.
- **FR-006**: Every failing and flaky test the baseline records MUST be offered as a candidate feature (to fix it), decided by a person — none MUST be started automatically.

**The factory's territory (BROWN-3)**

- **FR-010**: A factory's territory (the paths it may change) MUST be decided and recorded at the Roadmap gate (gate0), using the same roadmap-row-editing mechanism that already records a row's own `short` text and `deps`.
- **FR-011**: A feature's own work plan MUST be able to name shared paths (outside every territory by default — lock files, build configuration, CI files) that this one feature needs; the Merge gate's own brief MUST show any named shared path separately from the feature's own territory.
- **FR-012**: A tool call that would write to a path outside the factory's own territory MUST be refused at the tool level before it executes — it MUST pause for a person's explicit allow-or-refuse decision, exactly like any other risky action, and MUST NOT execute on an unattended default.
- **FR-013**: A person's decision to allow one outside-territory write MUST apply to that one call only, MUST be recorded (who decided, and when), and MUST NOT be silently reused for a later, different outside-territory call.
- **FR-014**: Independently of FR-012's hard refusal, a feature's own diff that touches any path outside its own territory MUST also be flagged at Code review, naming the out-of-territory path, whether or not the underlying write was itself allowed.
- **FR-015**: A factory with no territory set MUST behave exactly as it does before this row — this row MUST NOT narrow or restrict any factory that has not had a territory explicitly decided for it.

**Fitting the team's process (BROWN-5)**

- **FR-020**: A factory's commits and branches MUST follow the branch-naming and commit-message conventions the codebase profile (r30) reports, or an explicit override set in the factory's own configuration file when one exists.
- **FR-021**: The Work plan gate's own brief MUST show the real code owners and required reviewers (parsed from the repository's own `CODEOWNERS` file and path-pattern rules, not a history-derived heuristic) for every path the feature's own work plan names; the Merge gate's own brief MUST show who has actually approved, and MUST NOT state or imply that any required reviewer or required check was satisfied when it was not.
- **FR-022**: The Merge gate's own brief MUST show the feature's real CI result as evidence; KILN MUST NOT mark, or cause to appear marked, any required CI check as passed on its own authority.
- **FR-023**: Where the factory has a real git remote/code host configured, an approved "ship it" move at the Merge gate MUST open a real pull request against that code host, using the team's own PR template when one exists, with a description carrying a short gate summary and a link to the feature's own record (redacted to what the team may see) — for the entirety of this row's own scope, such a factory's Merge gate MUST always open a pull request and MUST NEVER merge directly (see Assumptions on adoption stages). A factory with no real remote configured MUST keep today's direct-commit behavior at Merge, unchanged by this row (per the 2026-12-22 clarification above).
- **FR-024**: The pull request's own merge timing MUST be left entirely to the code host's own merge queue; KILN MUST NOT attempt to force or bypass it.
- **FR-025**: A teammate's direct edit to an open KILN pull request MUST be detected, recorded with its own author, shown in the next Merge gate brief, and MUST trigger a re-verification of the feature before merge is allowed to proceed.

**Base drift (BROWN-8)**

- **FR-030**: The factory MUST rebase a feature's own branch against the current base at two defined points: before the Implementation gate, and before opening the pull request (FR-023).
- **FR-031**: Where a rebase finds that a file the feature's own work plan names has also changed upstream since the feature started, that drift MUST be named in the next brief; a file the feature does not touch MUST NOT be reported as drift even if it changed upstream.
- **FR-032**: A genuine conflict surfaced by a rebase MUST NOT be resolved automatically by a worker — it MUST be shown as a decision for a person, and the feature's own work MUST wait at that point until a person decides.

**What this row records**

- **FR-040**: Refreshing the baseline, setting or editing a factory's territory, a write refused (or allowed once) for being outside the territory, opening a pull request, and detecting base drift MUST each be recorded as a named event in the workshop's own record, distinct from one another.
- **FR-041**: This row MUST NOT emit, reuse, or repurpose any event that belongs to the codebase profile or full scan (r30's own scope) or to adoption stages, rehearsal, preserved behaviour, brownfield knowledge, or incremental re-scans (r40's own later scope).

**Scope boundaries (this row's own text)**

- **FR-050**: This row MUST NOT build preserved-behaviour tracking or characterization tests (BROWN-4), adoption-stage tracking or rehearsal of a past change (BROWN-6), interview-based brownfield knowledge or docs-versus-code lint (BROWN-7), the brownfield "Add Spec Kit" pull request on entering Contribute (BROWN-9 — the non-brownfield, setup-time case is already built by r28), issues imported as bench candidates (BROWN-10), or incremental re-scans after a merge (BROWN-12) — all are r40's own later scope ("Existing codebases, the rest").
- **FR-051**: This row MUST NOT build the team-aware extensions to the Merge gate (required reviews conditioning approve, mirrored reviews between workshops, overlapping claims across several factories in one monorepo) — these are r39's own scope ("Team space, part 2"), building on top of the single-workshop territory and process-fit this row provides.
- **FR-052**: This row MUST NOT re-measure or duplicate anything r30 already built (the codebase profile, the full scan, or its own conventions/code-owner/history findings) — it reads r30's own output as input.

### Key Entities

- **Baseline**: the durable, repeatedly-measured record of passing, failing, and flaky tests, build warnings, lint findings, and untested areas at a base commit, refreshed at every Roadmap gate; every later Verification and Code review compares against it.
- **Territory**: the set of paths a factory may change, decided at the Roadmap gate; everything else is read-only to the factory by default.
- **Shared path**: a path outside every territory by default (lock files, build configuration, CI files) that a specific feature may name in its own work plan as an exception it needs.
- **Territory refusal**: the paused, per-call decision ("allow once" or "refuse") a person makes when a tool call would write outside the factory's own territory — recorded, never silently reused for a later call.
- **Code owners (real)**: the structured, path-pattern-to-owner-list rules parsed from the repository's own `CODEOWNERS` file, distinct from r30's own history-derived "who commits here most" heuristic.
- **Pull request (KILN-opened)**: the real pull request the Merge gate's own approved "ship it" move opens against the team's code host, using the team's own template, left to the code host's own merge queue to actually merge.
- **Teammate edit**: a direct push a teammate makes to an open KILN pull request, recorded with its own author and re-verified before merge.
- **Rebase point**: one of the two defined moments (before the Implementation gate, before opening the pull request) at which a feature's own branch is rebased against the current base.
- **Drift**: a file the feature's own work plan names that has also changed upstream since the feature started, surfaced in the next brief; a genuine conflict from the same rebase is a decision for a person, never resolved automatically.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: Across a representative sweep of repositories seeded with one always-failing, one intermittently-failing, and one untested area, **100%** of baselines classify all three correctly (failing, flaky, untested) with run counts shown.
- **SC-002**: **100%** of a representative sweep of feature Verification/Code review briefs, run against a repository with a known pre-existing failure, separate new, pre-existing, and not-provable findings into three distinct sections, with **0** pre-existing failures blocking a feature on their own.
- **SC-003**: **100%** of a representative sweep of writes attempted outside a set territory pause for a person before executing; **0** of those same attempts execute without an explicit person decision; a later, different out-of-territory call pauses again in **100%** of cases rather than reusing an earlier allowance.
- **SC-004**: **100%** of a representative sweep of feature diffs that touch a path outside the feature's own territory are flagged at Code review, naming the specific out-of-territory path.
- **SC-005**: Across a representative sweep of factories with a real or realistic test code host configured, **100%** of approved Merge-gate "ship it" moves result in a real pull request opened with the team's own branch/commit/template conventions, and **0** result in a direct merge; across a representative sweep of factories with no remote configured, **100%** of approved Merge-gate moves commit directly, unchanged from today.
- **SC-006**: **100%** of a representative sweep of direct teammate edits to an open KILN pull request are recorded with their author, shown in the next Merge gate brief, and trigger a re-verification before merge.
- **SC-007**: **100%** of a representative sweep of upstream changes touching a file a feature's own work plan names are shown as drift in the feature's next brief after its own rebase point; **0** of upstream changes to files the feature does not touch are reported as drift.
- **SC-008**: **100%** of a representative sweep of genuine rebase conflicts stop and surface as a decision for a person, with **0** resolved automatically by a worker.

## Assumptions

- **The Merge gate's "ship it" move always opens a pull request and never merges directly, for the entirety of this row's own scope — the per-factory adoption-`stage` field (Observe/Rehearse/Contribute/Own) that would one day let a trusted factory merge on its own is explicitly not built by this row (this author's own call).** Brownfield.md §8 frames this as "in stages 1–3," but adoption-stage tracking itself is BROWN-6, confirmed r40's own scope — and no stage concept (`Rehearse`, `Contribute`, `Own`, or any `adoptionStage` field) exists anywhere in the codebase today. Stating the Merge gate's behavior unconditionally, rather than gated by a `stage` field this row would otherwise have to invent and immediately hardcode to one value, is simpler and avoids a flag nothing yet reads. FR-023 reflects this.
- **An outside-territory write becomes risky per call, as a second, orthogonal check layered alongside — never replacing — r21's existing, deliberately static per-tool `risky` declaration (this author's own call, grounding point 2).** `contracts/src/tools.ts`'s own comment is explicit that a tool's risky-ness is "declared once per TOOL, never per call"; territory is inherently per-call (the same `write-file` call is safe inside the territory and risky outside it), so this row adds a second risky-trigger at the same dispatch site (`workers/src/conversation.ts`'s `executeOrPause`) rather than reopening r21's own settled contract. The existing `waitForDecision`/`decideRisky`/`kiln.risky-decision` plumbing (`durable/src/tasks/risky-slots.ts`) is reused as-is for the "allow once, recorded" behavior FR-012/FR-013 need — this row adds a new reason a call becomes risky, not a new approval mechanism.
- **"Code owners... shown" (FR-021) is built on a new, real `CODEOWNERS` path-pattern parser, distinct from both r30's own raw-lines profile field and r30's own history-derived per-module heuristic (this author's own call, grounding point 6).** Neither existing field already parses `CODEOWNERS`' own gitignore-like path-pattern-to-owner-list syntax into structured, queryable rules; this row is the first to need that, and builds it once, used by both the Work plan and Merge gate briefs.
- **Opening a real pull request shells out to the system's own `gh` CLI, following the same "no npm dependency, caller-supplied remote, shell to a system binary" discipline `team/src/git.ts`'s own `commitAndPush` already established, rather than adding an HTTP/octokit-based GitHub API client (this author's own call, grounding point 5).** No host-API client of any kind exists anywhere in the codebase today; `gh` is the same tool this very development program's own workflow already relies on to open its own pull requests, and keeps this row's own new network-reaching code to a single, auditable shell-out rather than an SDK with its own token-handling surface. This needs a new `checks/network-allowlist.json` entry (the first entry that is not `loopbackOnly`, since opening a pull request genuinely must reach the team's own code host) and is gated by the factory's own already-built egress policy (r33/r45), reused as-is rather than given a second, parallel policy mechanism.
- **"Review comments on KILN pull requests returned to the factory as notes" (brownfield.md §8's own wording, closely echoing BROWN-10) is explicitly NOT this row's scope — only a teammate's direct edit to the pull request's own content is this row's concern (FR-025) (this author's own call).** BROWN-10 (issues/review-comments as bench candidates) is confirmed r40's own scope by its roadmap ownership; this row satisfies BROWN-5's own narrower, explicit Must text ("a teammate's edit... is recorded with its author, shown in the Merge gate brief, and re-verified before Merge") without building the fuller review-comment-to-bench-note pipeline.
- **The baseline's own repeated test-running reuses r30's own pass-4 inventory (which test commands/suites exist) as its starting input, and is triggered at each Roadmap gate's own commit path rather than re-running as part of the full-scan task's own seven-phase machine (this author's own call, grounding point 4).** r30's own `build-ci.ts` already states in its own header comment that "the actual baseline is r31's own scope" — confirming r30 deliberately left execution out. Refreshing at the Roadmap gate (rather than piggy-backing on a full re-scan, which is r40's own later, separate "incremental re-scan" concept) matches BROWN-2's own explicit text ("refreshed at each Roadmap gate") exactly, and keeps the baseline's own cadence independent of whether or when a full re-scan happens.
- **This row adds no new CLI subcommand of its own; territory is set and edited through the Roadmap gate's own existing row-editing mechanism (the same one `short`/`deps` already use), and the baseline, code-owner/required-reviewer, and drift information are shown only inside the gate briefs that already exist (Work plan, Code review, Verification, Merge) rather than through a separate, standalone viewing command (this author's own call, grounding point 8).** Nothing in BROWN-2/3/5/8's own text asks a person to inspect the baseline or territory outside the context of a gate's own decision; adding a parallel CLI surface before any real need for one appears would be scope this row's own PRD text does not call for.
- **This row's own minimum event list is five events, one per thing a person or a later brief needs to know happened: a baseline refresh, a territory being set or edited, an outside-territory write being refused (or allowed once), a pull request being opened, and drift being detected (this author's own call, grounding point 9).** No event is added for "code owners shown" or "CI shown as evidence," since both are read-only information surfaced inside an existing gate brief rather than a durable state change of their own — the same reasoning r30 already applied when it emitted no separate event for displaying a profile field.
- **This row depends only on r30 and r21 (both already done), with no other undone row between them and this one (this author's own call).** r31 was picked directly, continuing the same "actual next unblocked row in the chain" reasoning used for r28 and r30 — it is the sole remaining row standing between the program's current state and r39 ("Team space, part 2").
