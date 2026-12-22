# Feature Specification: Existing codebases, part 1

**Feature Branch**: `034-existing-codebases-part-1`

**Created**: 2026-12-21

**Status**: Draft

**Input**: User description: "Roadmap row r30 — Existing codebases, part 1: the codebase profile and the full scan of code and repository history into the knowledge base: raw scan facts, codebase and module pages cited at the scanned commit, a discovered experience-charter and design-system draft, open questions, a scan report with coverage; durable, local, deep in the territory."

## Clarifications

### Session 2026-12-21

- Q: When a factory has no territory boundary yet (r31 hasn't shipped one), should the full scan's understanding pass (pass 5) run against the whole repository with no cap beyond the pre-start time estimate the person already approves, or should it have its own separate cap? → A: No separate cap — rely on the existing pre-start estimate (FR-010) and the understanding pass's own pausability (FR-031) alone; a large estimate is itself the signal a person acts on before starting.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - A quick, correctable profile of the codebase (Priority: P1)

An engineer points a factory at an existing repository (built by r28's own first-factory step). Before anything deep runs, KILN reads the repository locally and shows, within minutes, its shape (languages, size, modules, entry points, generated/vendored code), its build and test commands, how CI runs them, its conventions (formatter, linter, commit style, branch naming, PR template, code owners), its existing guidance (CONTRIBUTING, ADRs, architecture notes, any `AGENTS.md`/`CLAUDE.md`/editor rule files), a first read of its history (active and stale areas, who maintains what), and risk areas (untested code, frequently-fixed files, secrets-like strings — reported, never sent anywhere). The engineer can correct anything in this profile, and the correction wins over whatever KILN inferred.

**Why this priority**: Nothing else in this row can be trusted without this first, fast, correctable read — it is the "first page of the knowledge base and the plan for the full scan" (brownfield.md §5.1). An engineer must be able to see and fix the profile before the much longer full scan starts from it.

**Independent Test**: Can be fully tested by pointing the profile step at a real, existing repository and confirming it returns within minutes with every named category populated (or honestly marked unavailable), that a person's correction to any field persists and is never silently overwritten by a later inference, and that nothing in the repository itself changes.

**Acceptance Scenarios**:

1. **Given** an existing repository with a CI configuration, a formatter config, and a CODEOWNERS file, **When** the profile runs, **Then** it reports build/test commands read from CI, formatter/linter settings, commit and branch conventions, and code ownership, each attributed to the file it was read from.
2. **Given** a repository containing an `AGENTS.md` and a `CLAUDE.md`, **When** the profile runs, **Then** both are surfaced as existing guidance, with their own source shown, not merged into KILN's own role context silently.
3. **Given** a file that looks like it contains a secret (a token-shaped string), **When** the profile's risk pass runs, **Then** it is reported as a risk finding with its location, and is never transmitted anywhere, logged in full, or included in any model prompt.
4. **Given** a profile finding the engineer disagrees with (for example, a module it called "stale" that is actively maintained), **When** the engineer corrects it, **Then** the corrected value is shown thereafter, and a later full scan does not silently overwrite it — it is treated as a contradiction to flag, not grounds for discarding the correction (per brownfield.md §5.3 "Keeping it true: people's corrections win").
5. **Given** the profile has run, **When** the engineer inspects the repository itself, **Then** nothing in it has changed — the profile is read-only, exactly as BROWN-1 requires.

---

### User Story 2 - The full scan's structural passes write a knowledge base the team can read (Priority: P1)

Once the profile exists, the engineer starts the full scan — estimated first (scope, passes, expected machine time, any budget) and then run as a durable, resumable background task. Its structural passes (inventory of every file in scope; code structure — modules, entry points, symbols, dependency graph, public interfaces; repository history — commits, churn, code owners, 2 years of detail with older history summarised; reconciliation of docs/ADRs/agent files against the code; and synthesis of the overview, architecture map, and scan report) write directly into the factory's knowledge base: machine facts under `wiki/raw/scan/<commit>/`, and readable pages under `wiki/pages/codebase/` — a codebase overview, architecture map, data model, build-and-CI inventory, test landscape, dependencies and licences, interfaces, conventions, history and evolution, ownership, hot spots and risks, a glossary, open questions, and a scan report. Every page cites the commit it was built from and says whether each claim is measured or inferred. If the machine restarts mid-scan, it resumes exactly where it stopped.

**Why this priority**: This is the structural backbone BROWN-11 asks for and the one that needs no model and no lane time — it can, and should, land before anything model-driven runs, and is valuable even on its own (a team can read what KILN found about shape, history, and structure before any model-driven understanding exists at all).

**Independent Test**: Can be fully tested by starting the scan against a real repository, killing the process mid-pass, restarting it, and confirming it resumes without re-running a completed pass; and by confirming every page it wrote cites the scanned commit, the scan report names what was read, what was skipped and why, and how long it took.

**Acceptance Scenarios**:

1. **Given** the engineer starts the scan, **When** it begins, **Then** KILN first shows the scope, the seven passes, and an estimate of machine time on this host, and the scan does not start running until the engineer confirms.
2. **Given** the scan is running its structural passes, **When** a pass completes, **Then** its own pages appear in the knowledge base immediately — the knowledge base is usable before the whole scan finishes.
3. **Given** the scan process is killed mid-pass (simulating a crash), **When** it is restarted, **Then** it resumes from the last completed pass rather than starting over, and no page already written is duplicated or lost.
4. **Given** a generated file, a vendored directory, and a binary file in the repository, **When** pass 1 runs, **Then** all three are excluded from deep reading and named, with their reason, in the scan report.
5. **Given** the repository's full git history spans more than 2 years, **When** pass 3 runs, **Then** the most recent 2 years are read in commit-level detail and everything older is summarised per module (authors, churn, major changes, reverts) rather than read commit-by-commit.
6. **Given** a module page and the architecture map, **When** either is opened in Obsidian or Zed, **Then** they read as ordinary linked markdown — wikilinks between module pages, the dependency graph, and the history that shaped them all resolve without any KILN-specific tool.
7. **Given** the scan completes its structural passes, **When** the scan report is read, **Then** it states what was read, what was skipped and why, how long it took, which models (if any) were used, and that nothing left the machine (the default).

---

### User Story 3 - Module-by-module understanding, cited and labelled (Priority: P2)

With the structural passes done, KILN reads each module in turn — what it does, how data flows through it, the domain terms it uses, why the code looks the way it does — using the models already bound to this factory, working module by module rather than holding the whole codebase in context. This work runs on the lane, behind any waiting gate work, exactly like a research step, and can be paused at any time; if interrupted, it resumes with already-finished modules intact. Each resulting claim on a module page is labelled measured or inferred and cites the file, lines, and commit it rests on.

**Why this priority**: This is the full scan's own most valuable but most expensive pass — it depends entirely on User Story 2's own structural output (the module list, the dependency graph) already existing, and first-run.md's own "checked before it counts" discipline means it should never compete with real gate work for the lane.

**Independent Test**: Can be fully tested by letting the understanding pass run against a handful of modules, confirming each resulting module page cites real file/line/commit locations, that pausing it and resuming later continues from the next unfinished module rather than re-summarizing a finished one, and that it only runs when no gate work is waiting on the lane.

**Acceptance Scenarios**:

1. **Given** the structural passes have produced a module list, **When** the understanding pass starts, **Then** it processes modules one at a time, each using only the files, the dependency graph, and the knowledge pages that module's own task needs — never the whole repository at once.
2. **Given** gate work becomes ready on the lane while the understanding pass is running, **When** the lane schedules work, **Then** the gate work runs first and the understanding pass waits, resuming automatically once the lane is free again.
3. **Given** three of ten modules have been summarised, **When** the task is paused and resumed later, **Then** it continues with the fourth module, not the first.
4. **Given** a module's own behavior could not be fully understood from code and history alone, **When** its page is written, **Then** the uncertain claim is labelled inferred rather than stated as fact, and an open question is added naming what remains unclear.
5. **Given** a finished module page, **When** it is read, **Then** every claim on it cites the file, the line range, and the commit it came from, exactly as the structural passes' own pages already do.

---

### User Story 4 - A real discovered draft feeds the experience charter and design system (Priority: P3)

Where the repository has an interface, the profile and scan's own findings (screens, routes, flows, and whatever conventions the code already shows — CSS variables, a theme file, a component library, or none of those) replace the placeholder, shallow signal KILN's own first-factory step (r28) used until now. The resulting draft experience charter and design system are labelled measured or inferred, same as any other scan output, and still go through r28's own existing, unchanged approval mechanism (the workshop owner, acting as Decider, approves before anything commits) — this row only makes the draft itself real.

**Why this priority**: Both the charter and the design system are explicitly "never forced" (first-run.md, experience-charter.md §4, design-system.md §7); this row's own real signal only matters once a repository actually has an interface, and the approval mechanism it feeds already exists and works — there is nothing new to build there.

**Independent Test**: Can be fully tested by running the profile and scan against a repository with a real frontend and confirming the resulting discovered-charter and discovered-design-system drafts name real screens/routes or real tokens/components instead of the placeholder's bare marker-directory list, and by running the same flow against a repository with no interface and confirming both drafts stay honestly empty rather than fabricated.

**Acceptance Scenarios**:

1. **Given** a repository with real screens and routes, **When** the profile and scan run, **Then** the discovered experience-charter draft names actual screens, routes, and flows (labelled measured where read directly, inferred where reasoned from code and history), not just the marker-directory list the placeholder mechanism produced before this row.
2. **Given** a repository whose CSS already defines design tokens, **When** the scan's structural passes complete, **Then** the discovered design-system draft lists the real tokens and components found, labelled measured, with near-duplicate tokens or unnamed literals surfaced as findings, not silently fixed.
3. **Given** a repository with no interface at all, **When** the profile and scan run, **Then** both drafts stay empty and say so plainly, and r28's own existing approval step is never forced to produce one.
4. **Given** a real discovered draft exists, **When** the workshop owner reviews and approves it, **Then** approval and commit happen exactly through r28's own already-built mechanism, unchanged by this row.

---

### Edge Cases

- What happens when the scan is interrupted mid-pass, or mid-module during the understanding pass? It resumes from the last completed checkpoint (a whole pass for passes 1-4/6-7, a single module for pass 5) — nothing already written is redone or lost.
- What happens when a file is too large, binary, unreadable, or explicitly excluded (`.gitignore`, a new `.kilnignore`, or built-in generated/vendored detection)? It is skipped and named, with its reason, in the scan report — never silently dropped.
- What happens when a `.kilnignore` pattern and `.gitignore` disagree? Exclusions are additive — `.kilnignore` can exclude more than `.gitignore` already does, but never re-includes something `.gitignore` already excludes.
- What happens when a person's profile correction and a later scan finding disagree? The person's correction stays in force; the disagreement is recorded as a contradiction for a person to resolve, never silently overwritten (brownfield.md §5.3, §6).
- What happens when the repository has no interface at all? The profile and scan find no screens or routes; the discovered charter/design-system drafts (User Story 4) stay empty and say so, rather than inventing one.
- What happens when the repository is a shallow clone with limited history? Pass 3 reads what it can and the scan report names the limit honestly rather than failing or pretending to have read more.
- What happens when the understanding pass (User Story 3) has no lane capacity because gate work is waiting? It waits, exactly like a research step, and resumes automatically once the lane is free.
- What happens when no territory boundary exists yet and the repository is very large? The full scan's default full-repository scope (FR-013) carries no additional cap of its own — the pre-start estimate (FR-010) and the understanding pass's own pausability (FR-031) are the only safety valves, confirmed via clarification rather than left as an open risk.
- What happens when the full scan is run a second time against the same repository (this row builds no incremental re-scan — that is r40's own later addition)? A full second run is a new scan at a new commit; it does not overwrite a person's own correction from an earlier scan or from the profile — any disagreement becomes a contradiction, same as above.

## Requirements *(mandatory)*

### Functional Requirements

**The codebase profile (BROWN-1)**

- **FR-001**: KILN MUST build a codebase profile that is read-only (no file in the repository changes) and reports, within minutes for a typical repository: shape (languages, size, modules/packages, entry points, generated and vendored code), build and test commands and how CI runs them, conventions (formatter, linter, commit style, branch naming, PR template, code owners), existing guidance (CONTRIBUTING, ADRs, architecture notes, and any agent instruction files such as `AGENTS.md`/`CLAUDE.md`/editor rule files, each with its own source shown), a first read of history (active/stale areas, who maintains what), and risk areas (untested areas, frequently-fixed files, secrets-like strings).
- **FR-002**: A secrets-like string the profile finds MUST be reported with its location only — it MUST NOT be sent to any model, logged in full, or transmitted anywhere.
- **FR-003**: Every profile finding MUST be correctable by a person, and a correction MUST win over whatever KILN inferred, including against any later full-scan finding that disagrees — a disagreement becomes a recorded contradiction, never a silent overwrite.
- **FR-004**: The profile MUST be the first page written into the factory's knowledge base and MUST double as the plan the full scan (FR-010 onward) starts from.

**The full scan — estimation, durability, and scope (BROWN-11)**

- **FR-010**: Before the full scan starts, KILN MUST show its scope, its seven passes, and an estimate of machine time on the current host, and MUST NOT start running until a person starts it.
- **FR-011**: The full scan MUST run as a durable, checkpointed background task: each of its seven passes is a checkpointed step, and the understanding pass (pass 5) is additionally checkpointed per module; a crash or restart MUST resume from the last completed checkpoint, never from the beginning.
- **FR-012**: The full scan MUST run local by default — its structural passes (1-4, 6-7) require no model; its understanding pass (pass 5) runs only on the factory's own bound models, under the factory's own egress policy.
- **FR-013**: The full scan MUST be scoped deep inside the factory's own territory (or, until a real territory boundary exists per r31, the whole repository by default) and its direct dependencies, and MUST map — rather than deep-read — everything else (inventory, structure, history, interfaces only). This default scope carries no additional cap of its own (per the 2026-12-21 clarification above) — the pre-start estimate (FR-010) and the understanding pass's own pausability (FR-031) are the only safety valves until r31 narrows the territory.
- **FR-014**: The full scan's repository-history pass MUST read the most recent 2 years of history in commit-level detail (configurable) and MUST summarise everything older per module (authors, churn, major changes, reverts) rather than reading it commit-by-commit.
- **FR-015**: Pull request and issue discussions from a connected code host MUST be read only as titles, labels, states, and links by default; full discussion content MUST require a separate, recorded opt-in and MUST still honor the egress policy when the code host is remote.
- **FR-016**: The full scan's own pages MUST appear in the knowledge base as each pass (and, within pass 5, each module) finishes — the knowledge base MUST be usable before the whole scan completes.

**The full scan — structural passes (inventory, structure, repository, build/CI/test inventory, reconciliation, synthesis)**

- **FR-020**: Pass 1 (Inventory) MUST deterministically enumerate every file in scope, recording language, size, and whether it is generated, vendored, or binary, honoring both `.gitignore` and a new `.kilnignore` file (gitignore-style syntax, additive only — it may exclude more than `.gitignore` already does, never less).
- **FR-021**: Pass 2 (Structure) MUST deterministically map modules and packages, entry points, symbols, imports and the dependency graph, public interfaces (APIs, CLIs, events), configuration, schemas and migrations, and third-party dependencies with their licences.
- **FR-022**: Pass 3 (Repository) MUST deterministically read the full git history in scope per FR-014, churn and co-change (files that change together), code owners, tags, releases, and branches.
- **FR-023**: Pass 4 (Build, CI and tests) MUST deterministically inventory build and CI configuration and the test suite — what commands exist and what each suite covers — with zero test execution and zero flaky-versus-failing measurement; the actual baseline (passing/failing/flaky counts from running the build and tests) is explicitly out of this row's own scope (see Assumptions).
- **FR-024**: Pass 6 (Reconciliation) MUST check existing docs, ADRs, existing Spec Kit specs, and agent instruction files against what passes 1-5 found, recording a lint-style contradiction (both sides shown) wherever they disagree, rather than silently preferring one side.
- **FR-025**: Pass 7 (Synthesis) MUST produce the codebase overview, the architecture map, the glossary, an open-questions page (naming what pass 5 could not infer, as questions for a person), and a scan report.
- **FR-026**: The scan report MUST state what was read, what was skipped and why (generated, vendored, binary, too large, or excluded), what could not be understood, how long the scan took, which models (if any) were used, and what left the machine (nothing, by default).
- **FR-027**: No page the scan writes MUST rank or count individual people — ownership is reported per module from code owners and history taken together, never as a per-person score.

**The full scan — understanding pass (model-driven)**

- **FR-030**: Pass 5 (Understanding) MUST read each module identified by pass 2, using only the files, dependency-graph neighbors, and knowledge pages that module's own task needs, and produce a module page describing what it does, how data flows, the domain terms it uses, and why the code looks as it does.
- **FR-031**: Pass 5 MUST run on the factory's lane behind any waiting gate work — it MUST yield to gate work exactly as a research step already does, and MUST be pausable and resumable at any time without losing work already completed on a finished module.
- **FR-032**: A module-5 worker role MUST be defined and bound the same way every other factory role is already bound (a model tier resolved against the role, not hardcoded to one model).

**Citation and labelling**

- **FR-040**: Every page the full scan writes MUST cite the commit it was built from.
- **FR-041**: Every claim on a scan-written page MUST be labelled either measured (read directly from code, history, or a deterministic pass) or inferred (reasoned by a model in pass 5); a page or claim built only by inference MUST say so plainly.
- **FR-042**: Every module page MUST link, as wikilinks, to the modules it depends on along the dependency graph, to the interfaces it exposes, and to the history that shaped it — all readable in Obsidian or Zed like any other page, with no KILN-specific tool required.
- **FR-043**: When the scanned commit moves on, a page's own citations MUST be flagged as drifted rather than silently treated as still current (this row flags drift; re-scanning to clear it is r40's own later addition).

**Discovered experience-charter and design-system draft**

- **FR-050**: Where the profile or scan finds an interface (screens, routes, flows), the resulting discovered experience-charter draft MUST name the real screens, routes, and flows found, each labelled measured or inferred, superseding the placeholder marker-directory signal r28's own first-factory step used until this row existed.
- **FR-051**: Where the profile or scan finds existing design tokens or components in the code (or an external design system pointer), the resulting discovered design-system draft MUST list them labelled measured or inferred, with near-duplicate tokens or unnamed literals surfaced as findings, never silently fixed; where none exists, the draft MUST say so rather than fabricate one.
- **FR-052**: Both discovered drafts MUST still be approved through r28's own existing, unchanged mechanism (the workshop owner, acting as Decider, approves before either commits) — this row supplies better signal only, never a second approval path.

**What this row records**

- **FR-060**: Completing the profile, and a person's correction to it, MUST each be recorded as a named event in the workshop's record.
- **FR-061**: Starting the full scan (with its estimate), completing each pass, writing each module page, and completing the whole scan MUST each be recorded as a named event, distinct from one another.
- **FR-062**: This row MUST NOT emit, reuse, or repurpose any event that belongs to the baseline, territory, team-process-fit, adoption-stage, rehearsal, or incremental-re-scan mechanisms (r31's and r40's own scope) — only the profile and full-scan events this row itself owns.

**Scope boundaries (this row's own text)**

- **FR-070**: This row MUST NOT build the baseline (BROWN-2: passing/failing/flaky test counts from actually running the build and tests), the factory's territory (BROWN-3: which paths a factory may change), or fitting the team's process (BROWN-5) — all three are r31's own scope; pass 4 (FR-023) inventories build/CI/test configuration only, deterministically, with no execution.
- **FR-071**: This row MUST NOT build preserved-behaviour/characterization tests, adoption stages or rehearsal, interview-based brownfield knowledge, the "Add Spec Kit" pull request for an existing team codebase entering Contribute, issues-as-candidates, or incremental re-scans — all are r40's own later scope ("Existing codebases, the rest").

### Key Entities

- **Codebase profile**: the first, read-only, minutes-long read of a repository — shape, build/test commands, conventions, existing guidance, a first read of history, and risk areas — correctable by a person, with corrections always winning.
- **Full scan**: the durable, resumable, seven-pass task that reads the whole codebase and repository history into the factory's knowledge base, scoped deep inside the factory's territory and mapped beyond it.
- **Scan pass**: one of the seven named stages (inventory, structure, repository, build/CI/tests, understanding, reconciliation, synthesis); each is a checkpointed step of the full scan task.
- **Raw scan facts**: the machine-readable, immutable output of the deterministic passes, written under `wiki/raw/scan/<commit>/`.
- **Codebase page**: a readable markdown page under `wiki/pages/codebase/` (overview, architecture map, data model, build and CI, test landscape, dependencies and licences, interfaces, conventions, history and evolution, ownership, hot spots and risks, glossary, open questions, scan report) or a per-module page under `wiki/pages/codebase/modules/`.
- **Label**: measured (read directly) or inferred (reasoned by a model), carried by every page and, where claims differ within a page, by the individual claim.
- **Scan report**: the synthesis pass's own account of what was read, what was skipped and why, what could not be understood, how long it took, which models were used, and what left the machine.
- **Open question**: a thing the understanding pass could not infer, recorded for a person to answer; answering it is not required for the scan to be considered complete.
- **Discovered experience-charter draft** and **discovered design-system draft**: the real, labelled signal this row produces when an interface exists, consumed unchanged by r28's own existing approval mechanism.
- **`.kilnignore`**: a new, gitignore-style, additive-only exclusion file read by the full scan's inventory pass, alongside `.gitignore`.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: The codebase profile returns within minutes (not hours) for a repository under roughly 200,000 lines, with every named profile category (shape, build/test, conventions, guidance, history, risk) populated or honestly marked unavailable.
- **SC-002**: **0** occurrences, across a representative sweep of interrupt-then-resume walkthroughs (one per pass, plus one mid-module during the understanding pass), of a completed pass or module being re-run or its output lost after a restart.
- **SC-003**: **100%** of pages written by the full scan cite the commit they were built from and carry a measured-or-inferred label, across a representative sweep of a scanned repository's own knowledge base.
- **SC-004**: **0** occurrences of a secrets-like string the profile or scan finds being sent to any model, logged in full, or transmitted anywhere, across a representative sweep of repositories seeded with token-shaped test strings.
- **SC-005**: **100%** of a representative sweep of person-corrected profile findings still show the person's own correction after a subsequent full scan runs, with any disagreement surfaced as a named contradiction rather than a silent overwrite.
- **SC-006**: The scan report names, with a reason, **100%** of a representative sweep of deliberately-excluded files (one generated, one vendored, one binary, one `.kilnignore`-excluded).
- **SC-007**: Across a representative sweep of repositories with a real frontend, **100%** of discovered experience-charter and design-system drafts name real, found screens/routes or tokens/components rather than an empty or placeholder signal; across a representative sweep of repositories with no interface, **100%** of those drafts say plainly that nothing was found.
- **SC-008**: **0** occurrences, across a representative sweep of understanding-pass runs started while gate work is also waiting on the lane, of the understanding pass running ahead of that gate work.

## Assumptions

- **Full-scan pass 4 ("Build, CI and tests") inventories build/CI/test configuration and what each suite covers deterministically, with zero test execution and zero flaky-versus-failing measurement; the baseline itself (BROWN-2 — passing/failing/flaky counts, build warnings, lint findings already present, "not provable" marking) is r31's own later addition built on top of this same inventory (this author's own call).** Brownfield.md §5.3 describes pass 4 as where "the baseline (§5.2) runs," but the roadmap's own row split (r30 vs. r31, confirmed by each row's own text) makes the baseline artifact itself r31's scope, not r30's — this spec follows the roadmap's own split over brownfield.md's own more compressed wording. FR-023/FR-070 reflect this.
- **The full scan's own code lives in a new package, `packages/scan`, importing only `contracts`, `record`, `durable`, and `workers` — the same import set `packages/knowledge` already has, and explicitly NOT `lane` or `director` (this author's own call, grounding point 7).** `checks/boundaries.json` blocks `server` from importing `knowledge` today (which is why `server/src/setup/knowledge.ts` stays a pure repository-reading module rather than importing `knowledge`'s own `vault.ts`) — the same structural rule would, by the same layering logic, block `server` from importing a new `scan` package positioned at the same layer. Scheduling the understanding pass (pass 5) onto the lane, and binding its role to a model tier, is therefore done by a `cli`-layer caller (a new `scan-commands.ts`, following the exact dispatch convention grounding point 9 confirms), which already has the required import set (`durable`, `lane`, `workers`, `director`, `knowledge`) — mirroring exactly how `cli/src/knowledge-ingest.ts` already drives the keeper role for r28's own knowledge bootstrap, rather than `server` doing so directly.
- **The full scan runs as one `defineKilnTask`-defined task kind with one phase per pass (seven phases total); the understanding pass's own phase additionally carries a `completedModules` progress field in its committed state, since `defineKilnTask`'s own `phase` field alone is too coarse to checkpoint per module (this author's own call, grounding point 4).** This reuses the exact checkpointing primitive `durable/src/store.ts` already provides rather than inventing a second one; only the understanding pass's own work is scheduled onto the lane proper (via a `kiln.unit` task spec with `needsLane: true` and a `role` tag, exactly as `director/src/planner.ts` already does for the planner role) — the structural passes (1-4, 6-7) run inline, synchronously checkpointed, needing no lane time and no model.
- **A new, concrete `label: "measured" | "inferred"` field is introduced on every scan-written page and, where claims differ within one page, per claim — threaded through a new page-writing wrapper this row adds around `knowledge/src/vault.ts`'s existing `writeVaultFile`/`addRawSource` primitives (this author's own call, grounding point 3).** No typed label exists anywhere in the codebase today (only free-text prose in unrelated doc templates); this row is the first to need the distinction as a real, checkable property rather than a comment, since briefs citing a scan page (brownfield.md §6) need to show the label mechanically, not by re-reading prose.
- **A new, gitignore-style, additive-only `.kilnignore` file is introduced at the repository root, read by the full scan's own inventory pass (pass 1) alongside `.gitignore`, combined with built-in heuristics for generated/vendored/binary detection (header-comment markers, common vendor directory names and lockfiles, null-byte sniffing) — explicitly separate from, and not a replacement for, `server/src/setup/artifacts.ts`'s own narrow, hardcoded `SKIP_DIRS` list that r28 already built for its own different, shallower purpose (this author's own call, grounding point 8).** No such mechanism exists anywhere in the codebase today; this row is the first to need real exclusion beyond a handful of hardcoded directory names.
- **This row's own real discovered-charter/design-system signal reaches r28's existing `settleCharter`/`settleDesignSystem` functions (in `server/src/setup/artifacts.ts`) as a plain parameter computed by a `cli`-layer caller from the new `scan` package's own output, rather than `artifacts.ts` importing the `scan` package directly — which the same boundary rule cited above would block (this author's own call, grounding point 2).** If `discoverCharterSignals()` is currently called from inside `artifacts.ts` itself rather than passed in from its own caller, completing this row requires the small refactor of making it accept pre-computed signals as an argument instead; `settleCharter`/`settleDesignSystem` themselves — the approval and commit mechanism — stay unchanged, exactly as r28 already built them.
- **The new event-catalog file for this row's own events is a single file, `codebase.ts`, covering both the `codebase.*` and `scan.*` prefixes (`codebase.profiled`, `codebase.profile-corrected`, `scan.estimated`, `scan.started`, `scan.pass-completed`, `scan.module-written`, `scan.completed`), following the exact hyphenated-name convention `setup.ts` already established, with a committed example in `record/tests/support/examples.ts` and an entry in `contracts/src/events/factory-log-map.ts` for each (this author's own call, grounding point 5).** Bundling two related event prefixes into one catalog file by feature area, rather than one file per prefix, already has precedent in `experience.ts` (which bundles `charter.*` and `design-system.*` together). This row explicitly does not add `scan.incremental`, `baseline.recorded`, `territory.changed`, `adoption.stage_changed`, `rehearsal.*`, or `pr.*` — all r31's or r40's own scope, per FR-062.
- **Where no real factory "territory" boundary exists yet (BROWN-3, r31's own later addition), the full scan treats the whole repository as its own default full-depth scope, with its own scoping logic structured so a real territory boundary can later narrow it without rework (this author's own call, per the roadmap boundary and brownfield.md §9's own "deep inside the territory, a map outside" language).** Confirmed no territory concept is committed in code anywhere today; this spec does not invent one, since that remains r31's own task. The 2026-12-21 clarification confirms this default scope takes no separate cap of its own — the pre-start estimate and the understanding pass's own pausability are the only safety valves, not merely this author's own call.
- **This row depends only on r24 and r28 (both already done), with no other undone row between them and this one (this author's own call).** r30 was picked over its own sibling-unblocked rows (r29, r34, r36, r37, r56) specifically because it is the one that itself unblocks r31, which in turn unblocks r39 — the same "actual next unblocked row in the chain" reasoning r28 was picked for previously.
