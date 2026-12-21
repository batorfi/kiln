# Feature Specification: First run

**Feature Branch**: `033-first-run`

**Created**: 2026-12-19

**Status**: Draft

**Input**: User description: "Roadmap row r28 — First run: the First run screen in the browser (S11) and kiln doctor: machine check, models recommended and checked, workshop and storage, a first factory from a repository with Spec Kit adopted or added and the constitution confirmed, the experience charter and design system set up and approved by a person, knowledge bootstrap, and the first roadmap shaped together; kiln doctor checks that Ollama's cloud features are off on local-only hosts."

## Clarifications

### Session 2026-12-19

- Q: When the engineer picks the remote-capable path, how does setup actually collect the provider's credential (API key or token)? → A: Setup collects the credential live during the models step itself, writes it through the existing `providers/*.yaml` keychain-pointer convention, and checks the remote model immediately — same as it already does for a local model.
- Q: During first run, who actually gives the "named owner" approval FR-080/FR-081 require for the experience charter and the design system? → A: The workshop owner approves both directly, acting as the Decider — no separate "named owner" exists until a team later assigns one.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - The machine is measured and local models are ready (Priority: P1)

A new engineer, having just installed the KILN CLI, runs `kiln init`. Before anything else happens, KILN measures what this machine can do — hardware, Ollama, git, Node, Spec Kit's own `specify` CLI, and network reachability — and shows the result plainly, naming anything missing and how to fix it. Once the machine passes its blocking checks, the engineer picks at least one work model and one judge model from a hardware-based recommendation (installed models offered first), models download in the background while setup continues, and each is measured for the capabilities its role needs before `tiers.yaml` is written.

**Why this priority**: Nothing else in setup can happen on a machine that cannot run KILN at all, or with no model bound to carry out a role. This is the floor every other story stands on.

**Independent Test**: Can be fully tested by running `kiln doctor` and `kiln init`'s own first two steps against a real (or deliberately under-provisioned) machine and confirming the measured report, the blocking behavior, and a written, checked `tiers.yaml` naming at least one work and one judge binding.

**Acceptance Scenarios**:

1. **Given** a machine with Ollama absent, **When** `kiln doctor` runs, **Then** it reports Ollama missing, links to it, and setup cannot continue past the blocking check until Ollama is present.
2. **Given** a `local-only` host with Ollama's cloud features on, **When** `kiln doctor` runs, **Then** it reports the cloud features as a failed check and explains the fix, without disabling them itself.
3. **Given** a machine with 16 GB of memory, **When** `kiln doctor` measures it, **Then** it reports plainly that local-only will be slow or limited, below the 32 GB minimum, and suggests a smaller judge — setup is not blocked outright, but the honest gap is shown.
4. **Given** two models already installed in Ollama, **When** setup reaches the models step, **Then** both are offered first, ahead of any download recommendation.
5. **Given** a model that fails a capability its bound role needs (for example no tool calling for a judge), **When** `kiln check model` runs on it, **Then** setup refuses to bind it to that role and says why.
6. **Given** no judge has yet been bound to the strongest checked model, **When** the engineer tries to finish the models step, **Then** setup does not let it finish.
7. **Given** the engineer picks the local-only path, **When** the models step completes, **Then** no remote provider is configured and nothing has left the machine.
8. **Given** the engineer instead picks the remote-capable path, presented with equal visual weight to the local-only path, **When** they choose a provider, **Then** setup states plainly what that provider means (what leaves the machine, any cost) before the choice is confirmed, and the resulting factory profile reflects it (FR-041).
9. **Given** the engineer has picked the remote-capable path, **When** they enter that provider's credential during the models step, **Then** setup checks the resulting model and binds it exactly as it would a local model (FR-026), storing the credential only as a keychain pointer, never as a raw value in git-tracked configuration.

---

### User Story 2 - A first factory exists, with Spec Kit adopted or added and a settled constitution (Priority: P1)

The engineer names the workshop and its storage location, then points setup at a repository — an existing local clone (most common), a remote to clone, or a new empty one. KILN creates its own managed worktree and never touches the person's own clone. Setup detects whether the repository already has Spec Kit: if so, it adopts the existing `.specify/` (version, integration, feature numbering, constitution); if not, it prepares exactly what adding Spec Kit would write and shows every file, committing only once the engineer approves. Either way, the project's constitution is settled — adopted as-is, or drafted from the repository's own docs and conventions — before the first roadmap can open.

**Why this priority**: A factory cannot exist, and no Spec Kit command or gate brief can run, without a repository, Spec Kit, and a settled constitution. This is the row's own namesake act — the "first factory."

**Independent Test**: Can be fully tested by pointing setup at (a) a repository with Spec Kit already initialized, (b) one with none, and (c) a new empty repository, and confirming in each case that a factory now exists, with Spec Kit in the right state and a constitution committed, before the first roadmap step is reachable.

**Acceptance Scenarios**:

1. **Given** a repository with `.specify/` already present at a supported Spec Kit version, **When** setup inspects it, **Then** it adopts the existing scaffolding (version, integration, feature numbering, constitution) and lists existing `specs/` features as history, writing nothing new to `.specify/` itself.
2. **Given** a repository with `.specify/` at an unsupported version, **When** setup inspects it, **Then** it shows the gap and the exact upgrade Spec Kit would make, file by file, and creates the factory read-only until the engineer approves the upgrade.
3. **Given** a repository with no Spec Kit at all, **When** the engineer approves adding it, **Then** setup commits exactly what `specify init --here --ai pi --script sh` would write, on the factory's own branch, and installs KILN's Pi integration without touching any other agent's own command files.
4. **Given** the same no-Spec-Kit repository is a team codebase (an existing team space is already configured for this workshop), **When** the engineer approves adding Spec Kit, **Then** setup proposes it as a pull request instead of committing it directly.
5. **Given** no constitution exists in the repository, **When** setup reaches that point, **Then** a draft is produced from the repository's own docs and conventions, each principle citing where it came from, and nothing is committed until the engineer edits and approves it.
6. **Given** an existing constitution, **When** setup reaches that point, **Then** it is shown with its principles and version and the engineer confirms it as-is (or edits it) — never silently replaced.
7. **Given** setup has pointed at a repository, **When** any step in this story runs, **Then** the repository itself is read locally only and never changed outside the factory's own managed worktree.

---

### User Story 3 - Knowledge is bootstrapped from what the repository already knows (Priority: P2)

Once a factory exists, setup proposes knowledge sources already in the repository — README, `docs/`, ADRs, CHANGELOG, architecture notes, `CONTRIBUTING`, the constitution, and any existing `specs/` features — and the engineer picks which to ingest. A starter wiki schema is written, ingest runs in the background while setup continues, and the workshop's own knowledge is seeded with what KILN already measured about the machine and its models. An empty, private notebook is created.

**Why this priority**: Useful, but setup's own later steps (the first roadmap) can start before this finishes, and first-run.md itself marks this requirement "Should," not "Must" — a real first run is still valuable with it skipped or left running.

**Independent Test**: Can be fully tested by ticking a subset of the proposed sources, confirming ingest starts on the lane without blocking the rest of setup, and confirming a readable wiki (openable in Obsidian or Zed from its first commit) exists once ingest completes.

**Acceptance Scenarios**:

1. **Given** a repository with a README and a `docs/` directory, **When** setup reaches the knowledge step, **Then** both are proposed as sources with their sizes shown, and the engineer can tick or skip each independently.
2. **Given** the engineer ticks a subset of sources, **When** ingest runs, **Then** it proceeds one source at a time on the lane, producing a first `index.md` and overview/concept pages, each citing its own source.
3. **Given** ingest is still running, **When** the engineer moves on to the first-roadmap step, **Then** setup lets them proceed, citing only what is ready so far.
4. **Given** ingest has just finished, **When** the engineer opens the wiki in Obsidian or Zed, **Then** it reads as an ordinary vault from its first commit — no KILN-specific tool required to read it.

---

### User Story 4 - The first roadmap is shaped together and its gate opens (Priority: P2)

With a factory, its knowledge, and its constitution in place, the engineer gives setup a short goal (or asks KILN to propose from the repository's own open issues and TODOs). A draft first roadmap of two to four features comes back, with readiness noted per feature and which inputs each one answers; the engineer edits, reorders, pins rows, or asks for alternatives. The first Roadmap gate then opens — the first real decision of this workshop's life — with a short guide to what a gate brief is. An engineer who wants to see the whole flow first can instead download a read-only demo factory and walk through a committed replay before deciding anything real.

**Why this priority**: This is the actual destination first-run.md itself names ("a first factory waiting at its Roadmap gate") and the moment setup hands control to the ordinary KILN flow every later row already builds on. It depends on User Story 2 (a factory must exist) and benefits from, but does not require, User Story 3 (knowledge may still be ingesting).

**Independent Test**: Can be fully tested by giving setup a one-sentence goal and confirming a checked, two-to-four-feature draft roadmap comes back, that edits to it stay checked, and that the first Roadmap gate opens showing that draft.

**Acceptance Scenarios**:

1. **Given** a one-sentence goal, **When** the first-roadmap step runs, **Then** a draft of two to four features comes back, each with its own readiness note, and the version is checked exactly as any other roadmap version already is.
2. **Given** no goal is given at all, **When** the engineer instead asks KILN to propose from open issues and TODOs, **Then** a draft is produced from those instead, with the same readiness and checked-version guarantees.
3. **Given** a draft roadmap, **When** the engineer edits, reorders, or pins a row, **Then** the edited version is checked again before it becomes the one the gate opens against.
4. **Given** the draft is accepted, **When** setup finishes, **Then** the first Roadmap gate is open and showing that draft, with a short explanation of what a gate brief is for an engineer who has never seen one.
5. **Given** the engineer instead asks to see a whole feature first, **When** they request the demo, **Then** a demo factory is downloaded (a recorded, one-off download) and replays a committed walk through every gate, brief, and record entry, read-only, changing nothing real.

---

### User Story 5 - The experience charter and design system are set up, never forced (Priority: P3)

If the repository has an interface, setup offers the experience charter alongside the constitution: drafted from the product brief for a new codebase, or discovered from the scan and confirmed for an existing one. The workshop owner, acting as Decider, approves it before it is committed. The design system follows the same pattern, built from the charter plus a short brand input (or discovered/adopted from the code or an external source), approved the same way. Neither is ever required — skipping either leaves briefs saying so plainly, and interface gates measure against whatever already exists instead.

**Why this priority**: Both are explicitly "never forced" in the concept this row builds from, and the first Roadmap gate (User Story 4) does not depend on either existing. They round out setup for a repository with a real interface but are not on the critical path to a first decision.

**Independent Test**: Can be fully tested once with each offer accepted and once with each skipped, confirming a skipped offer still lets setup (and later, a brief) proceed honestly, naming the absence rather than failing or inventing one.

**Acceptance Scenarios**:

1. **Given** a repository with an interface and no existing charter, **When** the engineer accepts the offer, **Then** a draft is produced, the workshop owner approves it as Decider, and it is committed before anything else reads it as settled.
2. **Given** the engineer declines the charter offer, **When** setup continues, **Then** nothing is committed for it, and a later brief says plainly "no experience charter" rather than treating the absence as a failure.
3. **Given** a charter now exists (accepted or adopted), **When** setup offers the design system next, **Then** it proposes core components and a specimen page from that charter, approved the same way.
4. **Given** the design system offer is declined, **When** an interface gate later measures a change, **Then** it measures against the existing screens and tokens instead of a design system that was never forced into existence.

---

### Edge Cases

- What happens when the engineer closes the browser (or kills the terminal) mid-step? Setup must be resumable: nothing already written is lost, and the next `kiln init` (or `kiln init --step <name>`) picks up from the last completed step, per first-run.md's own F5 principle.
- What happens when a chosen repository path is already a KILN-managed worktree from an earlier, abandoned setup attempt? Setup must detect and reuse (or cleanly offer to replace) that worktree rather than creating a second, conflicting one.
- What happens when `specify` (Spec Kit's own CLI) is present but outside the pinned supported range? `kiln doctor` reports it as a failed, named check — the same treatment as a missing Ollama — rather than silently proceeding against an unverified version.
- What happens when the chosen KILN home path already contains a workshop from a prior, completed setup? Setup must not silently overwrite it; it shows what already exists and requires an explicit choice (reuse, or choose a different path).
- What happens when a model download fails partway through? The failure is named, retryable, and does not block the rest of setup from continuing with whatever models have already downloaded and checked successfully.
- What happens when the repository the engineer points at is already a team codebase this workshop has joined? Adding Spec Kit (User Story 2, Scenario 4) is proposed as a pull request rather than committed directly; this spec does not otherwise change team-space behavior, which r38 already built in full.
- What happens when setup is interrupted between creating the KILN-managed worktree and completing the first commit (Spec Kit scaffolding, or the constitution)? Re-running setup must detect the partial worktree and resume cleanly rather than creating a second one or leaving an orphaned, half-written factory.

## Requirements *(mandatory)*

### Functional Requirements

**Entry and resumability (SETUP-1)**

- **FR-001**: Setup MUST be reachable as `kiln init`, running a guided flow in the browser by default (a loopback-only listener with a one-time session secret) or fully in the terminal with `kiln init --no-browser`; both MUST write the exact same files, with no step reachable in one mode and not the other.
- **FR-002**: Setup MUST be resumable after any interruption — closing the browser, killing the terminal, a crash — without losing any step already completed; a later `kiln init` run MUST continue from the last completed step.
- **FR-003**: Any individual step MUST be rerunnable on demand (`kiln init --step <name>`) after setup has otherwise finished, to change an earlier choice.

**The machine (SETUP-2)**

- **FR-010**: `kiln doctor` MUST measure hardware (at minimum total memory and a description of the chief compute resource), Ollama's presence and version, git's presence and version, Node's version, Spec Kit's own `specify` CLI version and its `uv`/Python prerequisites, and basic network reachability, and MUST report each as passed, failed, or informational, naming what is missing and how to fix it for every failure.
- **FR-011**: On a `local-only` host, `kiln doctor` MUST check that Ollama's cloud features are off, and MUST treat them being on as a failed, named check.
- **FR-012**: `kiln doctor` MUST produce a measured recommendation (how many factories this machine can reasonably run, model sizes, a memory budget, and concurrency) from what it measured, never a fixed or hardcoded suggestion.
- **FR-013**: `kiln doctor` MUST NOT install any system software itself under any circumstance; a missing dependency is always reported with instructions, never silently installed.
- **FR-014**: Setup MUST NOT proceed past a check `kiln doctor` marks as blocking (at minimum: git and Node absent or below the required version) until that check passes; a non-blocking gap (for example, memory below the recommended but above the stated minimum) MUST be shown plainly without stopping setup.

**Models (SETUP-3)**

- **FR-020**: Setup MUST recommend at least one work model and one judge model from the measured hardware, offering any already-installed model first, ahead of any new download.
- **FR-021**: A recommended model not yet installed MUST download in the background, with setup able to continue with other steps while the download proceeds.
- **FR-022**: Every model setup intends to bind to a role MUST be checked (tool calling, streaming, context size, tokens per second, as applicable) before the binding is written; a model failing a capability its bound role needs MUST be refused for that role, by name.
- **FR-023**: Setup MUST NOT finish the models step without a judge bound to the strongest model that has been checked to this point.
- **FR-024**: Setup MUST write the resulting role-to-model bindings to the workshop's own configuration in the same checked, validated shape every other row's own configuration write already uses — never a second, parallel model-configuration mechanism.
- **FR-025**: Setup MUST present a local-only path and a remote-capable path as two equally-weighted choices at the models step — neither collapsed, hidden, nor visually subordinate to the other — each stated plainly with what it means (local-only: nothing leaves the machine; remote-capable: which provider, what leaves the machine, and any cost implication) before the engineer picks either.
- **FR-026**: When the engineer picks the remote-capable path, setup MUST collect that provider's credential during the models step itself, write it through the existing provider-credential storage convention (a keychain pointer, never a raw value in git-tracked configuration), and check the resulting model before the models step can finish — the same "checked before it counts" guarantee FR-022/FR-023 already apply to a local model.

**The workshop and its storage (SETUP-4)**

- **FR-030**: Setup MUST let the engineer name the workshop and confirm its owner (the person running setup), and MUST generate a personal signing key for that owner on this machine if one does not already exist, kept only on this machine.
- **FR-031**: The workshop's owner MUST hold every role (Operator, Decider, Curator) until a team adds more people; setup MUST NOT require a team to exist for the workshop to be usable.
- **FR-032**: Setup MUST show the full KILN home directory layout it intends to create — the configuration repository, factory storage, workshop storage, the private notebook, and the archive — before creating anything, with a confirmable default location.
- **FR-033**: Setup MUST let the engineer set a disk-budget warning threshold, choose whether to enable backups (off by default) and where they go, and confirm retention defaults, before anything is written.
- **FR-034**: Setup MUST NOT delete anything automatically at any point, regardless of the disk-budget or retention settings chosen.

**The first factory, Spec Kit, and the constitution (SETUP-5, SETUP-10, SETUP-11)**

- **FR-040**: Setup MUST let the engineer point at an existing local clone, a remote to clone, or a new empty repository, and MUST create its own KILN-managed worktree for the resulting factory rather than ever checking out a branch or writing a file in the person's own clone.
- **FR-041**: The first factory's own profile MUST be chosen, not defaulted — `local-only` and a remote-capable profile MUST be presented as two equally-weighted options, each with a one-line explanation of what it guarantees, consistent with whichever path the engineer already chose at the models step (FR-025); the standard flow applies either way.
- **FR-042**: Setup MUST read the chosen repository locally only, to detect its existing Spec Kit state, existing documents, and existing `specs/` features; it MUST NOT change anything in the repository outside its own managed worktree while doing so.
- **FR-043**: If the repository already has `.specify/` at a version Spec Kit itself supports, setup MUST adopt it as-is — reading its version, integration, feature numbering, and constitution, checking its templates against Spec Kit's own manifest, and showing (never silently overwriting) any local template changes it finds.
- **FR-044**: If the repository has `.specify/` at a version outside Spec Kit's supported range, setup MUST show the gap and the exact file-by-file upgrade Spec Kit would make, and MUST NOT apply that upgrade without the engineer's explicit approval; the factory MAY still be created read-only in the meantime.
- **FR-045**: If the repository has no Spec Kit at all, setup MUST prepare exactly what `specify init --here --ai pi --script sh` would write, show every file it would add, and commit it on the factory's own branch only once the engineer approves — as an ordinary commit in a repository this workshop has not joined as a team, or as a pull request instead if it has (per r38's already-built team mechanism).
- **FR-046**: Adding Spec Kit MUST install KILN's own Pi integration and MUST NOT touch, remove, or alter any other coding agent's own command files already present in the repository.
- **FR-047**: Setup MUST settle the repository's constitution before the first Roadmap gate can open — adopting an existing one as-is with the engineer's confirmation, or drafting one from the repository's own documents and conventions (each principle citing where it came from) when none exists, with nothing committed before the engineer edits and approves it.
- **FR-048**: Every gate brief and Spec Kit command from this factory onward MUST measure against the settled constitution; this row MUST NOT introduce any gate or command path that bypasses it.

**Knowledge bootstrap (SETUP-6)**

- **FR-060**: Setup MUST propose knowledge sources already present in the repository (at minimum README, `docs/`, ADRs, CHANGELOG, architecture notes, `CONTRIBUTING`, the constitution, and existing `specs/` features), with each source's size shown, letting the engineer choose which to ingest; source code itself MUST NOT be offered as an ingestible source.
- **FR-061**: Setup MUST write a starter wiki schema (page types and conventions) before ingest begins, and ingest MUST run in the background, one source at a time, without blocking any later step.
- **FR-062**: The workshop's own knowledge MUST be seeded with what setup itself has already measured to be true — the checked models and the measured machine — and an empty, private notebook MUST be created.
- **FR-063**: The resulting wiki MUST be readable as an ordinary file-based vault from its first commit, with no KILN-specific tool required to read it.

**The first roadmap (SETUP-7)**

- **FR-070**: Setup MUST accept either a short goal from the engineer (with optional must-haves, constraints, order preferences, or features already in mind) or a request to propose from the repository's own open issues and TODOs, as the input to a first draft roadmap.
- **FR-071**: The resulting draft MUST contain two to four features, each with its own readiness note and a record of which inputs it answers, and MUST be produced as a checked roadmap version through the same mechanism every later roadmap version already uses.
- **FR-072**: The engineer MUST be able to edit, reorder, write, or pin a row in the draft, and ask for an alternative, with every resulting version re-checked before it becomes current.
- **FR-073**: Setup MUST open the first Roadmap gate against the accepted draft, presented with a short explanation of what a gate brief is, as the first real decision this workshop ever makes.
- **FR-074**: Setup MUST offer a read-only demo factory, downloaded only on explicit request as a single recorded download, that replays a committed walk through every gate, brief, and record entry without changing anything real; this option MUST be available before the engineer makes their own first real decision.

**Experience charter and design system (row's own text, never forced)**

- **FR-080**: Setup MUST offer the experience charter only when the repository has an interface, drafting it from the product brief for a new codebase or discovering and confirming it from the scan for an existing one, requiring the workshop owner's approval (acting as Decider — no separate "named experience owner" exists until a team later assigns one, per FR-031) before it is committed.
- **FR-081**: Setup MUST offer the design system only after the charter step, drafting core components and a specimen page from the charter and a short brand input (or discovering/adopting an existing one), requiring the same workshop-owner-as-Decider approval before it is committed.
- **FR-082**: Declining either offer MUST leave the factory fully usable; a later gate brief or Spec Kit command MUST say plainly that no charter (or no design system) exists rather than failing or fabricating one.

**What setup records (SETUP-9)**

- **FR-090**: Every completed setup step MUST be recorded as a named event in the workshop's own record, beginning with the very first step; this record MUST begin the workshop's own history, not be backfilled after the fact.
- **FR-091**: Every artifact-approval act this row performs (constitution, experience charter, design system) MUST be recorded as its own named event, distinct from the generic step-completion event, each naming what was approved and by whom.
- **FR-092**: Adding or adopting Spec Kit MUST be recorded as a named event distinguishing the two cases (adopting an existing installation versus adding a new one), naming the Spec Kit version and what changed in its templates, if anything.

**Scope boundaries (this row's own text)**

- **FR-099**: This row MUST NOT build "team at setup" (SETUP-8) as part of its own sequence — a team is reachable at any time via `kiln team` (already built in full by r38), never re-triggered by this row's own steps.
- **FR-100**: This row MUST NOT build the deep codebase profile or baseline scan (BROWN-1, BROWN-2) — setup's own repository read is limited to what Spec Kit detection, constitution settling, and knowledge-source discovery need; the deep scan is r30's and r31's own later addition, built on top of a factory this row already created.

### Key Entities

- **Setup step**: one of the seven named points in the first-run sequence (machine, models, workshop and storage, first factory, knowledge, first roadmap, team — the last reachable but not re-triggered by this row); each is independently completable, resumable, and rerunnable.
- **Machine report**: `kiln doctor`'s own measured finding for one machine — hardware, Ollama, git, Node, Spec Kit's own prerequisites, network — each a pass, fail, or informational result naming a fix where relevant, plus a measured recommendation.
- **KILN home**: the one root directory setup creates, holding the configuration repository, every factory's own storage, the workshop's own storage, the private notebook, and the archive.
- **Workshop owner's signing key**: a personal key pair generated on the owner's own machine during setup, kept outside any git-tracked configuration, usable immediately and reusable later as the same identity a team space would recognize.
- **First factory**: the KILN-managed worktree, durable store, and configuration this row creates from a chosen repository — its profile (local-only or remote-capable) chosen by the engineer, standard-flow either way — distinct from the repository itself, which setup never writes to outside that worktree.
- **Spec Kit adoption record**: the outcome of setup's own inspection of a repository's `.specify/` directory — adopted, upgrade-pending, or newly added — naming the Spec Kit version and what, if anything, differs from its own template manifest.
- **Constitution**: the project's own governing principles, settled (adopted or drafted) before the first Roadmap gate, approved by the engineer, each principle in a drafted constitution citing where it came from.
- **Experience charter** and **design system**: the two optional, interface-only artifacts setup may offer alongside the constitution, each approved by the workshop owner acting as Decider (no separate named owner exists at first run) and never required for a factory to be usable.
- **Knowledge source**: a document already in the repository setup proposes for ingest into the factory's own wiki (README, `docs/`, ADRs, CHANGELOG, architecture notes, `CONTRIBUTING`, the constitution, existing `specs/` features) — never source code itself.
- **First roadmap draft**: the two-to-four-feature checked roadmap version setup produces from the engineer's own goal (or a proposal from open issues and TODOs), carrying readiness and answered-input notes per feature, open to edits before the first Roadmap gate opens against it.
- **Demo factory**: a read-only factory built from a committed replay, downloaded once on explicit request, that lets an engineer walk every gate and brief before making any real decision of their own.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: An engineer with a machine meeting the recommended minimum, an existing Spec Kit-initialized repository, and an existing constitution can go from `kiln init` to a first Roadmap gate open in under an hour, with no step requiring a manual read of any documentation outside what setup itself shows.
- **SC-002**: **0** occurrences of KILN writing to, or checking out a branch in, the engineer's own original repository clone across a representative sweep of every setup path (existing Spec Kit, no Spec Kit, new empty repository) — every write happens only in KILN's own managed worktree.
- **SC-003**: **100%** of a representative sweep of machines below the stated minimum shows the honest gap and a usable recommendation, never a silent failure or a block that gives no reason.
- **SC-004**: Setup never finishes with zero checked judge bindings — **0** occurrences across a representative sweep of model-step walkthroughs, including ones where every recommended download is skipped in favor of an already-installed, weaker model.
- **SC-005**: Interrupting setup at any step and resuming it loses nothing already completed — **100%** of a representative sweep of interrupt-then-resume walkthroughs, one per step, shows the same resulting state as an uninterrupted run.
- **SC-006**: **0** occurrences of a private signing key appearing anywhere outside the owner's own machine, across a representative sweep of the resulting KILN home, the record, and setup's own logs.
- **SC-007**: Declining the experience charter or design system offer never blocks any other step — **100%** of a representative sweep of "declined" walkthroughs reaches the first Roadmap gate exactly as a representative "accepted" walkthrough does, differing only in which artifacts exist.
- **SC-008**: The first roadmap draft names two to four features with a readiness note per feature in **100%** of a representative sweep of goal-given and goal-omitted (open-issues-proposed) walkthroughs.

## Assumptions

- **Remote models are presented as a co-equal path alongside local-only at both the models step and the first-factory profile step, not collapsed behind a secondary option (explicit user direction, not this author's own call — this supersedes first-run.md §6's own "collapsed behind an explicit 'add a private or cloud provider' option" wording).** FR-025 and FR-041 reflect this; what leaves the machine and any cost implication is still stated plainly before either path is chosen, and local-only is no longer framed or visually weighted as the default — only as one of two equal choices. This is a real divergence from first-run.md's own current text, not a reading of it; whoever later implements this row should either amend `docs/concepts/first-run.md` §6/§8 to match (the same "diverge and sync the doc" discipline r38 used for `web-front-door.md`) or treat this spec as the superseding source for that one point.
- **This row owns SETUP-1 through SETUP-7, SETUP-9, SETUP-10, and SETUP-11 in full; SETUP-8 ("team at setup") is explicitly out of scope, since the row's own text names no team step at all and `kiln team` (built in full by r38) is already reachable at any time, per first-run.md §11's own "at the end of setup, or any time after" (this author's own call, grounding from the roadmap row's own text and the PRD's own Must/Should/Could markings).** Nothing in this spec re-triggers or duplicates any part of r38's own mechanism.
- **This row does not build the deep codebase profile or baseline scan (BROWN-1, BROWN-2) — only the light, local read first-run.md §8.2 itself describes ("reads the repository locally... to prepare the next two steps; it changes nothing in it") (this author's own call, per the row-ordering note above and first-run.md's own explicit onward pointers to brownfield.md §12 and greenfield.md §14, each a later row's own scope).** Confirmed by `specs/ROADMAP.md`'s own row text: r30 ("Existing codebases, part 1") and r31 ("part 2") are the rows that build the full scan and baseline; this row's own dependencies (r17, r22, r23) name none of that work.
- **The web half of S11 already exists as a static, mock-data mockup (`kiln/packages/web/public/s11-first-run.html`, built and merged by rows r57/r58) showing exactly one of the seven setup steps — "First factory," step 4 of 6 countable steps — with its own established visual and interaction pattern (a setup-steps nav rail, a page header with breadcrumb, a two-column card layout, a "What KILN found" status list, a "What stays local" running counter, and a wizard footer with Back/Continue) (confirmed by reading the file directly, grounding point 7/8).** This row's own task is to (a) wire that existing markup to real setup state instead of its current fixture (`data/s11-first-run.js`), reusing r57's own markup/CSS as its starting commit exactly as the roadmap's own 2026-12-16 amendment names, and (b) design and build the other six steps' own real views (machine, models, workshop and storage, knowledge, first roadmap, team's own "reachable, not re-triggered" landing) following that SAME established pattern, since no mockup exists for any of them. Where the existing mockup's own simplified three-way choice ("Start from the template" / "Adopt what the repository already has" / "Start empty") does not match first-run.md's own more precise per-artifact Adopt-or-Draft mechanics (constitution, charter, and design system each decided separately, not as one bundled choice), this row follows first-run.md's own precision — the concept doc, not a charter-review mockup's own illustrative sketch — and adapts the mockup's copy accordingly while keeping its visual pattern.
- **`kiln init`'s own browser listener is a separate, short-lived, loopback-only HTTP server distinct from `kiln owner`'s own long-running web server (this author's own call, grounding points 7/8).** No factory exists yet when setup begins, so there is nothing for `kiln owner` to serve; setup's own listener reuses the exact same authenticated-session mechanism `kiln owner`'s web server already established (`packages/server/src/http.ts`'s loopback/Host/Origin check, one-time secret, and the cookie-based session r58 added so a page's own declarative asset requests authenticate) rather than inventing a second one, and exits (or hands off to a freshly started `kiln owner` for the new factory, at the engineer's choice) once setup completes.
- **Setup's own workshop-owner signing key reuses `packages/team/src/keys.ts`'s existing Ed25519 mechanism as-is — the same `generateKeyPair`/`writePrivateKey`/`defaultPrivateKeyPath` functions r38 already built and tested, not a parallel or duplicated key mechanism (this author's own call, grounding point 5).** First-run.md's own wording ("registering it with a team's identity provider comes later, if ever") describes exactly the same key a later `kiln team join` would use; `checks/boundaries.json` already permits `cli`-layer code to import `#team/keys.ts` (confirmed this session, added for r38's own `team-commands.ts`), so no boundary change is needed for setup code to do the same before any team space is ever joined.
- **Creating the first factory and registering it with the workshop reuses `durable`'s own `openFactory` (which lazily creates a store on first open) together with `packages/workshop/src/worktree.ts`'s `createFactoryWorktree` and `packages/workshop/src/registry.ts`'s `registerFactory` directly, in-process — not the socket-RPC path `kiln workshop register` uses today, which requires an already-running `kiln workshop start` supervisor (this author's own call, grounding points 4/6).** A one-shot setup wizard should not need a background supervisor process already running just to create its own first factory; `registerFactory`'s own signature (`hostDir, store: WorkshopStore, factoryId, factoryStore, name, now`) already takes a `WorkshopStore` instance directly, confirming a direct, in-process call is the intended shape, not merely a convenience the socket wrapper happens to offer.
- **`kiln check model` and `kiln check config --apply` both already require a `--store <dir>` argument to run at all (confirmed by reading `packages/cli/src/model-commands.ts` and `config-commands.ts` directly, grounding point 3) — so, despite the concept doc's own person-facing step order placing "models" before "workshop and storage," this row's own technical sequence creates the workshop's own storage (at minimum, a real store path to validate against) before the models step's own checks can run.** This is purely an implementation-order detail resolving a real mechanism dependency; it does not change the step order the engineer actually experiences, which stays exactly as first-run.md's own path describes.
- **This row finally wires the four event-catalog entries `charter.approved`, `charter.amended`, `design-system.approved`, `design-system.amended` — already registered `emitted: false` by an earlier row with zero commit sites anywhere in the codebase today (confirmed by grep, grounding point 2) — treating this as completing an already-agreed catalog entry, not inventing a new one.** This row additionally creates a wholly new event group for `setup.step_completed`, `speckit.adopted`, `speckit.initialized`, and `constitution.approved` (none of which exist in any form today, confirmed by grep), following the exact catalog conventions r38's own `team.ts` just established: hyphenated multi-word verb names, no field that collides with `FORBIDDEN_KEYS`, a committed example in `record/tests/support/examples.ts`, and an entry in `contracts/src/events/factory-log-map.ts` for every new type.
- **The two still-open questions first-run.md itself lists (§15) are resolved as follows: importing an existing Obsidian vault as the notebook is explicitly OUT of this row's own scope (this author's own call) — the notebook is created empty, exactly as first-run.md's own §9 step 5 already states, and vault import is left for a later row to consider if ever wanted; workshop-version migration is explicitly MOOT for this row (this author's own call) — `kiln init` is the very first mechanism in this codebase able to create a workshop at all, so no earlier-version workshop can exist for it to migrate from.**
- **This row depends only on r17, r22, and r23 (all already done), with no other undone row between them and this one (this author's own call).** r28 was picked ahead of its own nominal successors in roadmap order (r30, r31, r39) specifically because, on inspection, each of those depends — directly or transitively — on this row, and none of r28/r30/r31 had been started; r28 is the actual next unblocked row in that chain.
