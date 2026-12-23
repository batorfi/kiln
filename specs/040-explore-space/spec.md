# Feature Specification: Explore space

**Feature Branch**: `040-explore-space`

**Created**: 2026-12-23

**Status**: Draft

**Input**: Roadmap row r43 — "Explore space — explore an existing codebase before adopting the factory". PRD requirements EXPL-1, EXPL-2 (core) and EXPL-3 (ask and trace). Proven when an explore space answers a new joiner's questions with citations, draws the architecture map, and writes nothing to the repository. Concept: `docs/concepts/code-exploration.md`. Depends on r30, which is done. r44 and r60 build on this row.

## Clarifications

### Session 2026-12-23

- Q: Which languages should the architecture map read dependencies from? → A: Python, Rust, C#, Go, TypeScript and JavaScript.
- Q: Do questions stay private until someone keeps the answer? → A: Yes.
- Q: Is running the repository's own tests optional and off by default? → A: Yes.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Open a space on a codebase and see how it is built (Priority: P1)

An engineer points KILN at a repository they have on their machine. They do not set up a factory, write a constitution or agree to a process. KILN shows a quick profile, then what a full scan would read and how long it should take. The engineer starts it. Pages appear as the scan goes on: a page to start from, a drawn map of the modules and how they depend on each other, the places where change and complexity meet, and what the tests cover. The repository is exactly as it was.

**Why this priority**: This is the on-ramp itself. A team that is not ready for a factory gets something useful on the first day, at no risk to its code.

**Independent Test**: Take a fingerprint of a repository, including its branches and git settings. Open a space, run the scan and read the map. Check that the pages are there, that the map matches a count made by hand on a small sample, and that the fingerprint has not changed.

**Acceptance Scenarios**:

1. **Given** a repository and no factory, **When** an engineer opens an explore space on it, **Then** they get a profile without being asked for a constitution, a roadmap, a territory or a model.
2. **Given** a new space, **When** the engineer looks at the full scan, **Then** they see its scope and estimated time, and nothing starts until they start it.
3. **Given** a running scan, **When** a part finishes, **Then** its pages can be read at once, and a crash or restart loses no finished part.
4. **Given** a finished scan, **When** the engineer opens the architecture map, **Then** they see the modules and their dependencies drawn as a diagram, with entry points, data stores and external systems, and can go from the system to a module and from there to its files.
5. **Given** a finished scan, **When** they open the hot spots, **Then** each one shows how often it changed and how complex it is, and why it is on the list.
6. **Given** a codebase partly written in a language KILN cannot parse, **When** they read the map, **Then** it says which files were not parsed and does not present the map as complete.
7. **Given** any use of the space, **When** the repository is compared with its state before, **Then** no file, branch, tag, setting or CI run has been added or changed.

---

### User Story 2 - Ask a question and check the answer (Priority: P1)

A new joiner asks where the discount is decided. KILN answers in a few sentences. Each claim names the file, line and commit it rests on, and says whether it was measured or inferred. The joiner opens the line and sees it for themselves. Where KILN does not know, it says so and names what it looked at. The joiner keeps a good answer, and it becomes a page that the next person finds.

**Why this priority**: Answers that can be checked are the row's own proof, and what engineers will use every day.

**Independent Test**: On a prepared repository, ask ten questions with known answers and two that the code cannot answer. Check every citation against the code, check that the two get no invented answer, keep one answer and find it again with a related question.

**Acceptance Scenarios**:

1. **Given** a scanned codebase, **When** a person asks a question, **Then** every claim in the answer cites a file, line and commit, a commit in the history, or a page, and is labelled *measured* or *inferred*.
2. **Given** a claim whose citation does not exist or does not contain what is quoted, **When** the answer is checked, **Then** the claim is not shown as cited, and the person sees that it was removed or could not be confirmed.
3. **Given** a question the code does not answer, **When** it is asked, **Then** KILN says that it does not know and what it read.
4. **Given** an answer the person finds useful, **When** they keep it, **Then** it becomes a page in the knowledge base with its question, citations, labels and the person's name.
5. **Given** an answer that is wrong, **When** a person corrects it, **Then** the correction is labelled *from a person* and wins in later answers.
6. **Given** a question asked before the scan has finished, **When** it is answered, **Then** the answer says which parts have not been scanned yet.

---

### User Story 3 - Follow something from end to end (Priority: P2)

An on-call engineer wants to know what happens when an order is placed. They name the endpoint, job or event. KILN follows it from where it enters to where it ends: what handles it, which rules apply, what it reads and writes, what else it sets off, and what happens when something fails. Each step links to its line. Steps that KILN read from the code are told apart from steps it inferred, and a place where the trail is lost is shown as a gap.

**Why this priority**: A trace answers the question that takes longest by hand, but it needs the map and the answers first.

**Independent Test**: In a prepared repository, trace one request, one job and one event with known paths, one of them through a call that cannot be resolved from the code. Compare each step with the known path and check that the unresolved call shows as a gap.

**Acceptance Scenarios**:

1. **Given** a known entry point, **When** a person traces it, **Then** they see the steps in order, each with its file and line, what it reads or writes, and its label.
2. **Given** a call whose target cannot be determined from the code, **When** the trace reaches it, **Then** the step is shown as inferred with its reason, or as a gap, and never as measured.
3. **Given** a name that matches several entry points, **When** a trace is asked for, **Then** the matches are listed and the person chooses.
4. **Given** a finished trace, **When** the person keeps it, **Then** it becomes a page like any kept answer.

---

### User Story 4 - Start a factory from what was learned (Priority: P2)

Months later the team decides to adopt the factory. They set it up on the same repository and name the space. The factory starts with the pages, corrections, scan and, if there is one, the baseline. Nothing is scanned again unless the code has moved on, and then the factory says what is out of date. The factory still asks for everything that a person has to decide.

**Why this priority**: It makes exploring worthwhile for a team that adopts, but the space must be useful to one that never does.

**Independent Test**: Correct a page and keep an answer in a space, then create a factory from it. Check that both arrived with their labels and authors, that no scan ran again, and that every setup decision was still asked.

**Acceptance Scenarios**:

1. **Given** a scanned space, **When** a factory is created from it, **Then** the factory's knowledge base has every shared page, correction, kept answer and scan fact, with labels, citations and authors intact.
2. **Given** a repository that has changed since the scan, **When** the factory starts, **Then** pages whose cited code changed are marked as drifted, and nothing is presented as current that is not.
3. **Given** a factory created from a space, **When** setup runs, **Then** the constitution, territory and Roadmap gate are decided by a person exactly as without the space.
4. **Given** a factory was created from a space, **When** the space is opened again, **Then** it still works and is unchanged.
5. **Given** a team that never adopts the factory, **When** it stops using KILN, **Then** it keeps the knowledge base as ordinary files it can read without KILN.

### Edge Cases

- **The person has uncommitted changes.** The scan reads the commit, not the unsaved work, and says so. The changes are left alone.
- **The repository has no commits, or is not a git repository.** The space is refused with the reason, because nothing could be cited.
- **The history is shallow or was imported.** History is read as far as it goes. Hot spots say which period they cover.
- **The chosen location for the space is inside the repository.** It is refused, and a location outside is proposed.
- **A space already exists for this repository.** KILN offers to open it and does not make a second one by accident.
- **No model is available.** The profile, map, hot spots and test overview still work. Questions and traces say that they need a model, and what can be read without one.
- **The code contains text aimed at a model.** Comments, documents and commit messages are material to read, never instructions.
- **An answer would quote a secret.** The location is named and the value is withheld.
- **The code moves on after the scan.** Pages and kept answers whose cited lines changed are marked as drifted. New questions say which commit they were answered at.
- **The repository was moved or deleted.** The knowledge base can still be read. Asking and scanning say what is missing.
- **The repository is very large.** The estimate says so before the scan starts, and the person can limit it to some folders. Everything left out is listed.
- **Two people keep different answers to the same question.** Both are kept with their names, and the disagreement is reported.
- **A person asks who is the best or slowest engineer.** KILN does not rank or count people, and says so.

## Requirements *(mandatory)*

### Functional Requirements

**The space (EXPL-1)**

- **FR-001**: A person MUST be able to open an explore space on a repository on their machine without a factory, and without deciding a constitution, roadmap, territory, experience charter or design system.
- **FR-002**: An explore space MUST be a kind of its own. It MUST have a durable store, a record, a lane and a knowledge base. It MUST NOT have a roadmap, features or gates, and commands that need them MUST be refused with a sentence that says why.
- **FR-003**: KILN MUST NOT write to the explored repository: no file, branch, tag, commit, hook, git setting or worktree entry. It MUST NOT push, open a pull request or start CI. A space MUST NOT be placed inside the repository.
- **FR-004**: Every page, fact and citation MUST be tied to a commit. Uncommitted changes MUST NOT be read as if they were committed, and the person MUST be told that they were left out.
- **FR-005**: A space MUST survive a crash or restart without losing a finished part of a scan, a kept answer or a correction.
- **FR-006**: A machine MUST be able to hold several spaces beside factories. Work in a space MUST wait behind feature and gate work on the same machine and MUST respect the host's model budget.
- **FR-007**: A person MUST be able to list spaces, see what each covers and when it was scanned, and remove one. Removal MUST list what will be deleted, MUST ask first, and MUST offer to keep the knowledge base.
- **FR-008**: Nothing in a space MUST settle or influence a gate by itself. Its findings are knowledge for people to judge.

**Scan and maps (EXPL-2, core)**

- **FR-010**: Opening a space MUST produce the existing codebase profile, which a person can correct. The full scan MUST keep its existing rules: an estimate first, a person's start, resuming where it stopped, and pages that can be read as they are finished.
- **FR-011**: The space MUST have a *start here* page that can be read in fifteen minutes: what the system does, its main parts, how to build and run it, where to look first and what looks fragile. Parts written by a model MUST be labelled *inferred*.
- **FR-012**: The architecture map MUST be drawn as a diagram that an ordinary knowledge-base editor displays without KILN. It MUST show modules, their dependencies, entry points, data stores and external systems, and MUST lead from the system to each module and from there to its files.
- **FR-013**: Modules MUST follow the codebase's own packages where it declares them, and its folders only where it does not. The map MUST say which was used. A map too large to read MUST be grouped, with nothing left out silently.
- **FR-014**: Dependencies on the map MUST come from the code, not from a model. KILN MUST read modules, dependencies, entry points and third-party packages from Python, Rust, C#, Go, TypeScript and JavaScript, including codebases that mix them. A dependency that the code names but KILN cannot resolve MUST be counted and shown as *not resolved*. Files in any other language MUST be counted and named on the map as *not parsed*. Anything a model adds about them MUST be labelled *inferred*.
- **FR-015**: Hot spots MUST combine how often code changed with how complex it is. Each MUST show both values, the period covered and its citations, and MUST be called a signal, not a verdict. Generated and vendored files MUST NOT be listed.
- **FR-016**: The test overview MUST show, for each module, the tests that belong to it and how they were matched, and MUST name the modules with none. Having tests MUST NOT be presented as being well tested.
- **FR-017**: A person MUST be able to run the existing baseline in a space, to tell failing tests from flaky ones. It MUST be off by default. Before it runs, KILN MUST show the commands and say that they execute the repository's own code. It MUST run in a separate copy, without KILN's provider keys, and its results MUST appear in the test overview.
- **FR-018**: Where the scan finds screens, routes, flows, tokens or components, the space MUST produce the existing discovered drafts of the experience charter and design system as drafts only. Nothing in a space approves them.
- **FR-019**: No page or answer MUST rank, count or score people. Ownership is shown for each module only, as the scan does today.

**Ask (EXPL-3)**

- **FR-020**: A person MUST be able to ask a question in ordinary words and get an answer drawn from the knowledge base, the code and its history at a named commit.
- **FR-021**: Every claim MUST cite a file with line and commit, a commit, a document or a person's correction, and MUST be labelled *measured* or *inferred*. *Measured* MUST be given only by KILN, when the claim follows from the code without a model's judgement. A model MUST NOT be able to give that label.
- **FR-022**: Before an answer is shown, KILN MUST check without a model that each cited place exists at that commit and contains what is quoted. A claim that fails MUST NOT be shown as cited, and the person MUST be told.
- **FR-023**: When there is not enough evidence, the answer MUST say so and name what was read. It MUST also name any relevant part that was not scanned or not parsed.
- **FR-024**: The answering role MUST have read-only access to the code of this repository and to this space's knowledge, and to nothing else. It MUST NOT run the repository's code.
- **FR-025**: Questions and answers MUST be private to the person who asked, on their machine, until they keep one. They MUST be able to delete them.
- **FR-026**: Keeping an answer MUST make it a page with its question, citations, labels, commit, date and the person who kept it, listed in the index and used in later answers. Keeping it MUST NOT turn *inferred* into *measured*.
- **FR-027**: A person MUST be able to correct a page or a kept answer. The correction MUST be labelled *from a person* with their name, MUST win over what KILN measured or inferred, and MUST NOT be overwritten by a later scan. A disagreement MUST be reported.
- **FR-028**: Kept answers and pages MUST be marked as drifted when the code they cite has changed.

**Trace (EXPL-3)**

- **FR-030**: A person MUST be able to trace a request, a job or an event from its entry point. KILN MUST list the entry points it knows, and ask when a name matches several.
- **FR-031**: A trace MUST show its steps in order, with the handler, the rules applied, the data read and written, the side effects and the error paths, each with its citation and label. It MUST also be drawn as a diagram.
- **FR-032**: A step that cannot be established from the code MUST be shown as *inferred* with its reason, or as a gap. A trace MUST say where it stopped and why.
- **FR-033**: A trace MUST follow every rule for answers in FR-021 to FR-028.

**Privacy and safety**

- **FR-040**: A space MUST be `local-only` when it is created. A remote model MUST be used only after a person allows it for that space, under the existing policy, budgets and record of what left. Public web research is not part of a space.
- **FR-041**: Secrets found in the code MUST be reported by location only. Their values MUST NOT appear in pages, answers, traces, events or anything sent to a model.
- **FR-042**: Everything read from the repository MUST be treated as material, never as instructions.
- **FR-043**: A person MUST be able to exclude folders from a space without writing to the repository. Exclusions MUST be listed in the scan report.

**Becoming a factory (EXPL-1)**

- **FR-050**: Setting up a factory on a repository that has a space MUST offer to start from it. If accepted, the factory MUST receive its shared knowledge, corrections, scan facts and any baseline, with labels, citations and authors unchanged.
- **FR-051**: No finished part of a scan MUST be repeated only because a factory was created. Whatever the code has outdated MUST be marked, and the baseline MUST be refreshed when its existing rules require it.
- **FR-052**: Private questions and answers MUST NOT go into the factory.
- **FR-053**: Starting from a space MUST NOT skip, answer or shorten any decision that setup or a gate asks of a person.
- **FR-054**: The space MUST stay as it was after a factory is created from it.

**Command line and record**

- **FR-060**: `kiln explore` MUST let a person open, list and remove spaces, run and follow the scan, read the maps, ask, trace, keep, correct and delete their own questions. Every citation MUST be printed in a form that common editors can open at its line.
- **FR-061**: The knowledge base MUST be readable and navigable with ordinary tools without KILN, as existing knowledge bases are.
- **FR-062**: Opening and removing a space, each scan part, a baseline run, a kept answer or trace, a correction and a factory's start from a space MUST each be recorded as a distinct event with the person's name where a person acted. That a question was asked MAY be recorded, but events MUST NOT contain its text or the answer.

**Scope boundaries**

- **FR-070**: This row MUST NOT build change coupling as a feature of its own, dead-code candidates, vulnerability data or data lineage (the *Should* parts of EXPL-2 and EXPL-3). What the scan already shows stays.
- **FR-071**: This row MUST NOT build tours, archaeology, recovered decisions, as-is specifications, a discovered constitution, a readiness report, adoption stages, legacy-language parsing or change sizing (r46 to r49).
- **FR-072**: This row MUST NOT build an MCP server or editor integration (r44), an as-is concept set (r60), re-scanning of only what changed (r40), or a browser screen.

### Key Entities

- **Explore space**: one person's or team's place for understanding one repository, with its store, record, lane and knowledge base, and no roadmap or gates.
- **Explored repository**: the team's code, which KILN only reads, at a named commit.
- **Architecture map**: modules and their dependencies, drawn, with what was not parsed.
- **Hot spot**: a part of the code that changes often and is complex, with both values.
- **Test overview**: the tests of each module, with baseline results if a person ran them.
- **Question and answer**: private to its author until kept, with claims, citations and labels.
- **Claim**: one statement with its citation and one label: *measured*, *inferred* or *from a person*.
- **Trace**: the ordered steps of a request, job or event, with its gaps.
- **Correction**: what a person says is true, which wins over what KILN found.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: After every operation in the test suite, including interrupted ones, the explored repository's files, branches, tags, settings and worktree list are identical to before in 100% of cases.
- **SC-002**: A person who has never used KILN gets from a repository to a readable profile with one command, and is asked for 0 decisions about a factory.
- **SC-003**: On prepared repositories whose structure is known, one for each of Python, Rust, C#, Go, TypeScript and JavaScript and one that mixes them, the map shows 100% of the module dependencies of parsed files and 0 that do not exist.
- **SC-004**: In 100% of shown answers and traces, every citation opens at an existing place that contains what is quoted.
- **SC-005**: On a real repository, a new joiner's 20 questions are asked with a local model. At least 16 answers are judged correct by someone who knows the code, and 0 wrong answers are labelled *measured*.
- **SC-006**: Of ten questions that the code cannot answer, at least nine get a plain "I do not know", and none gets a citation that does not support it.
- **SC-007**: Across tests where a model claims a statement is measured, 0 are shown as *measured* because of that claim.
- **SC-008**: Planted secrets and planted phrases from private questions are found 0 times in pages, events or anything sent to a model or a factory, except that a private question is sent to the model that answers it.
- **SC-009**: With default settings, 0 requests leave the machine.
- **SC-010**: A factory created from a space repeats 0 finished scan parts, keeps 100% of corrections and kept answers, and asks exactly the same decisions as one created without it.
- **SC-011**: Killing KILN at any point in a scan, a kept answer or the start of a factory loses no finished work and creates 0 duplicate pages.
- **SC-012**: A reader who does not know the codebase can say after fifteen minutes with the *start here* page and the map what the system does and name its main parts.

## Assumptions

The first three were settled by the answers under Clarifications. The rest are the author's own calls, open to change on review.

1. **Six languages are parsed: Python, Rust, C#, Go, TypeScript and JavaScript.** The current scan follows imports only in the last two. Codebases in other languages still get a profile, history, hot spots, answers and an inferred description, but no measured dependencies. Legacy languages are EXPL-9 (r49).
2. **Questions are private until kept.** Today's knowledge questions cite pages only, not code, and put the question's text in the record. The plan must say what is reused and keep questions in a space out of the record.
3. **The baseline is optional and off.** It is the only part that runs the team's code, which can have side effects such as reaching a database. Running it in a separate copy protects the repository but not outside systems, so the person sees the commands and decides.
4. **Today's maps are not enough for this row.** The architecture map is a list by top-level folder, and hot spots count changes only. The scan also reads the files as they are on disk, with any unsaved work, but cites the commit. This row improves the scan itself, so factories get the better pages too.
5. **An explore space is its own kind, not a factory without a roadmap.** This was decided on 2026-10-22. Principle III speaks of factories. I read a space's lane as following the same rule: one unit at a time.
6. **Scan, baseline, policy, record and page labels come from earlier rows.** This row adds no second way to do any of them.
7. **Complexity is measured by a simple, repeatable method that works for any language.** The plan chooses it. It must be explained on the page.
8. **A codebase is one repository** that is already on the machine. KILN does not fetch or clone it. A space across several repositories is not part of this row.
9. **Sharing a space in a team** happens by sharing the knowledge base as files. Publishing it to the team space uses what exists there; this row adds nothing to it.
10. **Provider keys are withheld from the baseline here.** Factory builds and tests still receive them, an older fault noted in r59 that needs its own fix.
11. **The judged criteria (SC-005, SC-006 and SC-012) need people and a live model.** Their results are reported, not assumed. A small local model may do worse, and then the report says so.
