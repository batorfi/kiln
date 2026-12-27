# Feature Specification: KILN builds a real feature

**Feature Branch**: `048-the-factory-flow`

**Created**: 2026-12-26

**Status**: approved on 2026-12-26 by human@batorfi, with the designs in [`design/`](./design/README.md)

**Input**: Roadmap row r63, "KILN builds a real feature", and what was decided in conversation on 2026-12-26 while the flow was gone through gate by gate. Requirements GATE-1 to GATE-6, BRIEF-1 to BRIEF-4, WORK-1, CFG-1 and WEB-3. Concepts: `docs/concepts/the-flow.md`, `the-gate-brief.md`, `ui-flow.md`, `first-run.md` §8.1. The rows it depends on (r26, r36, r60, r61) are done. The release r32 waits for it.

## What is there today

Looked up in the code on 2026-12-26. The gates, the record, handing over and starting again after a crash work and are tested. The work between the gates is not real yet:

- **A feature begins only by a command with a file written by hand.** Approving a row at the Roadmap gate begins nothing, although the page Now says that it does.
- **A step is not told what the feature is.** Its whole instruction is "Complete this step."
- **The document gates have no document.** The brief names the steps. There is one note for the whole gate.
- **Nothing is committed.** What a worker writes stays in a folder, so a pull request would be empty.
- **Repairs at Verification follow a prepared list**, not the verdict of the verifier. Without a list, everything passes.
- **A step is told that it was interrupted after each use of a tool**, also when nothing was interrupted. In a trial a writer therefore reported work that it had not done.
- **Two judges could not hand in a verdict.** Their files were changed on this branch, but no step has used them yet.
- **A new project gets other agent files**: one line for the worker, one judge for everything, and an old planner.

Already done on this branch: full files for all roles of the flow, their tiers, and `kiln check config` refuses a judge of the same family of models as its author.

A trial with an invented feature and Spec Kit's own command `specify` showed: the small local model failed three times out of three, twice while reporting success. Claude Opus 5.6 wrote a complete specification in 79 seconds for $0.37 and found two contradictions. So a report is no proof, and KILN has to look at each document itself.

## Clarifications

### Session 2026-12-26

- Q: Which format has the specification? → A: Spec Kit's, by its own command. KILN adds no rules on length.
- Q: What does a writer do when something is unclear? → A: It asks up to three questions at the gate, each with a suggested answer, and never guesses silently.
- Q: How does a person answer a document? → A: They comment on its parts, or change its words. The comments go back together and each is answered.
- Q: May a designer answer the critic before the person sees the gate? → A: Yes, once.
- Q: Who runs the tests? → A: KILN, with commands that a person approved once. The worker has no command line.
- Q: When is code committed? → A: After each task whose tests pass, on the branch of the feature. A task that writes a failing test is committed together with the one that makes it pass.
- Q: What if one requirement is not proven? → A: The verifier objects. The person can accept it with a reason.
- Q: Where does the work go? → A: On one branch for the whole flow.
- Q: When KILN runs the tests, which execute code that a model has just written, how should KILN keep that code from doing harm? → A: KILN contains it: no network, none of KILN's keys, writing only inside the feature's own copy. Where the system cannot enforce this, KILN asks before each run.
- Q: What should happen when a feature reaches its spending limit for models that run elsewhere? → A: KILN stops before a request that could go over it, keeps all finished work, and asks whether to raise the limit. $5 is filled in at the Roadmap gate, and the person can change it.
- Q: If a person changes the words of a document after a critic has judged it, must the critic read it again before they can approve? → A: No. KILN runs its own check again, the page says that the critic has not seen the change, and the person can ask for another look.
- Q: When should KILN commit a feature's documents to the project's Git history? → A: When a person approves a gate: one commit for each approval, on the feature's branch. Drafts stay in KILN's record.
- Q: What happens when a person approves at the Merge gate? → A: KILN pushes all changes and opens a real pull request. Merging is a second step of the person, in KILN or on the code host.
- Q: How does a project get its packages, when tests run without a network? → A: By one separate command that a person allows at the Implementation gate. It may use the network, gets no keys, writes only in the copy, and runs before a model has written code. KILN asks again when the list of packages changes.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - A feature begins when I approve it (Priority: P1)

Anna approves "Retry a failed card payment" at the Roadmap gate. The page has said what this begins: the gates, where the models run, and the most it may cost. KILN makes a folder and a branch for the feature, and the first writer starts. It knows what the feature is, why it is on the roadmap and which documents it has to read.

**Why this priority**: without it nobody can use KILN for real work.

**Independent Test**: Approve a row in the browser in a scratch project, with played models. Compare what each step was given with what the flow says it must get.

**Acceptance Scenarios**:

1. **Given** a row that is ready, **When** a person approves it, **Then** its folder, its branch and its first step are there, without a command or a file from the person.
2. **Given** any step, **When** it begins, **Then** it is told the feature, its task, the names of the approved documents and its earlier comments, and the record says what it was given.
3. **Given** a gate with a command of Spec Kit, **When** its writer begins, **Then** it gets the command as it is installed in the project, and KILN has run the command's scripts itself.
4. **Given** a crash between the approval and the first step, **When** KILN starts again, **Then** there is one folder, one branch and one first step.
5. **Given** something is missing, such as a model or Spec Kit, **When** the row is shown, **Then** the page says so before the approval.

---

### User Story 2 - I read a document and answer it (Priority: P1)

At the Specification gate Anna reads the requirements. Two questions stand on top, each with a suggested answer, and she presses one for each. She comments on two requirements, changes a word in a third and sends it back. In the next round each comment has its answer, and what changed is marked. She approves.

**Why this priority**: the Specification gate decides what everything after it is measured against. Today there is nothing to read.

**Independent Test**: Walk the gate with a real `spec.md` through two rounds in the browser and in the terminal, also with a restart while comments are half written.

**Acceptance Scenarios**:

1. **Given** a document gate, **When** it opens, **Then** its document stands in the brief, readable on the page, with its parts.
2. **Given** a part, **When** a person comments on it, **Then** the comment stands beside it, survives closing the page, and is sent only with their move.
3. **Given** comments, **When** the person sends the work back, **Then** the writer gets all of them with the part each is about, and the next round shows an answer to each: changed, or not changed and why.
4. **Given** an answer is missing, **When** the next round opens, **Then** the brief says which comment was not answered.
5. **Given** a question of the writer, **When** the person answers it, **Then** the answer goes into the document, and approving is not possible while one is open.
6. **Given** a person changes words, **When** the document is written again, **Then** their words are kept, and marked as theirs.
7. **Given** a person approves, **When** the next step begins, **Then** the approved document is committed on the feature's branch, and the step reads this version.
8. **Given** the document changed since it was read, **When** the person decides, **Then** the move is refused and nothing they wrote is lost.

---

### User Story 3 - The critic and the designer have talked before I read (Priority: P1)

At the Architecture gate Anna sees the structure as a picture and in a paragraph. The critic had three objections. The designer accepted two and disagreed with one, with a reason. Only that one needs her. She sides with the designer and says why.

**Why this priority**: a wrong structure is the most expensive mistake, and the critic has no effect today.

**Independent Test**: Play a critic with objections, a designer that accepts and disagrees, and a critic that accepts or keeps its point. Check what the person sees and what the record holds.

**Acceptance Scenarios**:

1. **Given** objections, **When** the critic has handed them in, **Then** the designer answers once, the critic looks once more, and then the gate opens, whatever they agree on.
2. **Given** the gate, **When** it is read, **Then** each objection stands beside its answer, those still open first.
3. **Given** an open objection, **When** the person approves, **Then** they say why, and later gates show it.
4. **Given** alternatives, **When** the person prefers another one, **Then** they can send the work back with that choice.
5. **Given** a person changed words after the critic read them, **When** the gate is read, **Then** it names the change as not seen by the critic, and offers another look without requiring it.
6. **Given** the Experience design gate, **When** it is read, **Then** the same holds, and the drawn screens can be looked at on the page without running a script.

---

### User Story 4 - The code is built task by task (Priority: P1)

After the Implementation gate KILN takes the first task. The worker writes a test, then the code. KILN runs the tests, sees them pass and commits. Anna follows it: 4 of 11 tasks are done. During the seventh task the machine restarts, and KILN goes on with the seventh.

**Why this priority**: it is what a factory is for.

**Independent Test**: Build a small invented feature in a scratch project with played workers: a task that passes, one that fails and is repaired, one that never passes, one that writes outside its files. Kill KILN at each point.

**Acceptance Scenarios**:

1. **Given** an approved work plan, **When** building begins, **Then** each task is one step with its own task, and the worker sees only what this task needs.
2. **Given** a finished task, **When** its tests pass, **Then** there is one commit that names the feature and the task. A test that is meant to fail first is committed with the task that makes it pass.
3. **Given** the tests fail, **When** the worker has tried again twice, **Then** the feature stops and says what failed, and nothing unfinished is committed.
4. **Given** a kill at any point, **When** KILN starts again, **Then** no task is committed twice or left out.
5. **Given** the person's own copy of the project, **When** KILN builds, **Then** nothing in it changes.
6. **Given** a test that tries to reach the network or to write outside the copy, **When** KILN runs it, **Then** the attempt fails, and the output says that KILN did not allow it.
7. **Given** a system on which KILN cannot enforce these limits, **When** the tests are due, **Then** KILN asks before each run and says why.
8. **Given** the commands for the tests, **When** they were never approved or have changed, **Then** KILN asks before it runs them.

---

### User Story 5 - The reviews judge what is there (Priority: P2)

The code reviewer finds that a late answer of the bank is ignored. The gate shows it at its line. Anna sends the work back, the worker repairs it, and a new review reads everything. At Verification each requirement is proven, failed or not proven, with the output that shows it. One fails, so KILN repairs it twice at most before it asks Anna.

**Why this priority**: it needs the code of story 4.

**Independent Test**: Play verdicts of every kind and compare the rounds, the brief and the record.

**Acceptance Scenarios**:

1. **Given** a judge, **When** it begins, **Then** it gets the changed files, the approved documents and the output of KILN's checks at this commit.
2. **Given** the verifier objects, **When** rounds are left, **Then** the worker gets its findings and repairs. The verdict decides, never a prepared list.
3. **Given** a requirement, **When** Verification is read, **Then** it says proven, failed or not proven, and leads to the output.
4. **Given** a requirement that is not proven, **When** a person accepts it, **Then** they give a reason, and the Merge gate shows it.
5. **Given** *start again* at Code review, **When** it is chosen, **Then** the build begins at the safe commit with the findings, and the earlier attempt stays in the record.

---

### User Story 6 - I see whose turn it is (Priority: P2)

Anna looks at the page from across the room. The line to *Specification* moves, so KILN works. Later it stands still and the gate is amber: it is her turn.

**Why this priority**: it makes long steps bearable, but the work goes on without it.

**Independent Test**: Show each state with played events, with motion, with reduced motion, in grey and with a screen reader. Compare the shown state with the record.

**Acceptance Scenarios**:

1. **Given** a running step, **When** Now or Factories is open, **Then** the active gate moves, and the page says the step in words, since when, and what comes next.
2. **Given** a gate that waits, a stopped feature or KILN not running, **Then** nothing moves.
3. **Given** *reduce motion* on the computer, **Then** nothing moves, and the words say the same.
4. **Given** building, **Then** the page counts finished tasks. It never shows a percentage or an end time that KILN cannot know.
5. **Given** the connection to KILN is lost, **Then** the motion stops and the page says since when it knows nothing.

---

### User Story 7 - What was built gets merged (Priority: P2)

The documents of the project are brought up to date, and the text of the pull request says what was proven and what Anna accepted. She approves, and KILN pushes all commits and opens a real pull request. The checks pass, a colleague has read it, and she merges.

**Why this priority**: it completes the way, and each part before it is useful alone.

**Independent Test**: Take a scratch project from approval to a merge into its own local main branch. For a project on a code host, play the host.

**Acceptance Scenarios**:

1. **Given** the Documentation gate, **When** it opens, **Then** the changed documents stand there with their changes marked, and can be commented on.
2. **Given** the Merge gate, **When** it opens, **Then** it shows the commits, all decisions and by whom, and everything that was accepted although open.
3. **Given** a person approves at the Merge gate, **When** the project has a code host, **Then** KILN pushes all commits of the feature's branch and opens one real pull request with the approved text, and merges nothing.
4. **Given** the pull request is open, **When** the page is read, **Then** it shows the link, the checks, the reviews and conflicts with main, and the person can merge when what the code host requires is there.
5. **Given** the pull request was merged on the code host itself, **When** KILN sees it, **Then** the feature is finished, by whom and when.
6. **Given** the push was refused or the pull request could not be opened, **When** the person tries again, **Then** there is one pull request, and the page said before what had failed.
7. **Given** a check fails there, or a colleague asks for a change, **When** the person sends the work back, **Then** the new commits go into the same pull request.
8. **Given** a project without a code host, **When** a person merges, **Then** the branch goes into the local main branch.
9. **Given** the text of the pull request, **When** it holds something that looks like a key or a path of somebody's computer, **Then** nothing is sent and the page shows the place.

---

### User Story 8 - A new project gets the same agents (Priority: P3)

Ben sets up his first factory. It has all the agents that this repository has. He opens one on the page Models & policy, reads it and changes a sentence.

**Why this priority**: only new projects need it, but the release does.

**Independent Test**: Set up a scratch project and compare its files with this repository's. Set up one that has its own files already.

**Acceptance Scenarios**:

1. **Given** a new project, **When** setup is done, **Then** every role of the flow has its full file and a tier.
2. **Given** a project with its own files, **Then** none is overwritten, and KILN shows which are older than its own.
3. **Given** one model only, **Then** setup says plainly that writer and judge are the same model.

### Edge Cases

- **A writer saves its document under another name**, or only writes it in its report: KILN's check finds it, and the writer tries again.
- **A document still holds text of the template**, or lacks sections: the same.
- **The writer fails KILN's check three times**: the feature stops and shows the faults. The gate does not open with half a document.
- **A small local model** is chosen for a role that needs more: KILN says that it failed the check, and offers another model.
- **The limit is reached in the middle of a task**: the finished tasks stay committed, and this task goes on after the limit is raised. Without an answer the feature waits.
- **The price of a model is not known**: KILN says so before the approval, and does not claim to keep the limit for it.
- **A comment stands on a part that is gone in the next round**: it stays readable, with the answer.
- **A gate is approved a second time** after work went back: the new version is a further commit, and the earlier one stays.
- **Two people comment**: each comment has its author, and the first decision counts.
- **A step writes outside the files it may write**: the change is not taken over, and the brief says so.
- **The main branch moves on** while a feature is built: Merge says so and does not merge over it.
- **Somebody else pushed to the branch**: KILN shows the commits and asks before it goes on.
- **The code host does not answer**: the page says since when, and nothing is taken for passed.
- **The project has no tests**: KILN says so at the Implementation gate. Requirements are then not proven, and never "proven".
- **Tests that need the network** fail under these limits. KILN names the reason, so that nobody takes it for a fault in the code.
- **Hooks of Spec Kit** in the project: KILN names those that it does not run.
- **A feature that began before this change** goes on as it was begun.

## Requirements *(mandatory)*

### Functional Requirements

**Beginning and knowing**

- **FR-001**: Approving a row at the Roadmap gate MUST begin the feature: its folder, its branch from the current main branch, and its first step, once, also after a crash.
- **FR-002**: Before the approval the page MUST say which gates apply, where models run, what may leave the machine, the most it may cost, and what is missing.
- **FR-003**: Each step MUST be told the feature, its own task, its folder, the names of the approved documents, and the open comments and findings that it has to answer. The record MUST hold what it was given.
- **FR-004**: Which role works at which gate MUST come from the flow and the configuration, not from a file of the person.
- **FR-005**: Where the flow names a command of Spec Kit, the step MUST get its installed text. KILN MUST run the scripts, give date and branch, and name hooks that it leaves out.
- **FR-006**: A step that goes on after a tool MUST NOT be told that it was interrupted. After a real interruption it MUST be told.

**Documents and answers**

- **FR-010**: Each document gate MUST show its document: `concept.md`, `design.md`, `experience.md` with its drawings, `spec.md`, `plan.md` with `tasks.md`, the changed documents, `pr.md`.
- **FR-017**: Approving a document gate MUST commit its documents to the feature's branch, in one commit that names the feature and the gate, once, also after a crash. Drafts that were sent back MUST NOT be committed; KILN's record keeps them.
- **FR-011**: Before a gate opens, KILN MUST check each document without a model: right file, no text of the template, required parts, unique numbers. For the work plan also: each requirement has a task. On a fault the writer MUST get the list and try again, twice at most.
- **FR-012**: A person MUST be able to comment on a part, change its words, and answer the writer's questions, in the browser. In the terminal they MUST be able to do the same by the number of the part.
- **FR-013**: Comments MUST be kept while they are written, bound to the version that was read, and sent only with a move.
- **FR-014**: The next round MUST show for each comment what was done, and what changed since the last round. A comment without an answer MUST be named.
- **FR-015**: A person's words MUST be kept by later rounds. If KILN finds that one was changed, the brief MUST say so. After a person's change KILN MUST run its own check of the document again.
- **FR-016**: Approving MUST NOT be possible while a question is open. Answering all of them and approving MUST be possible in one go.

**Judges**

- **FR-020**: At judged document gates the author MUST answer the judge's objections once, and the judge look once more, before the gate opens.
- **FR-021**: An approval over an open objection or an unproven requirement MUST carry a reason, which every later brief shows.
- **FR-022**: Repairs at Verification MUST follow the verifier's own verdict, with the most rounds that the person set.
- **FR-023**: Without a verdict, a judged gate MUST say that there is none. It never counts as an approval.
- **FR-024**: When a person changes a document that a judge has read, approving MUST stay possible without another reading. The brief MUST name what the judge has not seen, the record MUST keep this with the approval, and the person MUST be able to ask the judge to read again.

**Building**

- **FR-030**: KILN MUST carry out the tasks in the approved order, one step for each, in a copy of the project that is not the person's.
- **FR-031**: KILN MUST run the approved commands after each task, give the worker their output, and commit when they pass, one commit for each task.
- **FR-032**: After two failed repairs of a task the feature MUST stop and show the output.
- **FR-033**: The commands MUST be approved by a person before their first run and after each change.
- **FR-034**: What these commands start MUST NOT get KILN's keys, MUST NOT reach another machine, and MUST be able to write only inside the feature's own copy. Where the system cannot enforce this, KILN MUST say so and ask a person before each run. One separate command that fetches packages MAY use the network: a person allows it by itself, it runs before a model has written code, and again only after a new yes when the list of packages has changed.
- **FR-035**: Nothing MUST be pushed before a person approves at the Merge gate.

**Merging**

- **FR-036**: Approving at the Merge gate MUST push all commits of the feature's branch and open one pull request on the project's code host, with the approved title and text. It MUST NOT merge. Trying again after a failure or a crash MUST NOT open a second one.
- **FR-037**: While the pull request is open, the page MUST show its link, checks, reviews and conflicts, as the code host gives them, and say when it asked last.
- **FR-038**: Merging MUST be a separate step of a person, in KILN or on the code host. KILN MUST NOT offer it while something that the code host requires is missing. The feature is finished only when it is merged.
- **FR-039**: What people write on the code host MUST be shown as theirs and MUST NOT start work by itself. A person decides what goes to the worker. KILN MUST NOT ask for or keep the password of a code host.

**Seeing**

- **FR-040**: Now and Factories MUST show for each feature the active gate, whose turn it is, the step in words and since when.
- **FR-041**: Motion MUST appear only while a step runs, respect *reduce motion*, and never be the only sign of a state.
- **FR-042**: While building, finished and all tasks MUST be counted. No percentage and no end time.
- **FR-043**: A stopped feature MUST offer to try again and to choose another model.

**Money and models**

- **FR-050**: Each feature MUST have a limit for what it may spend on models elsewhere. At the Roadmap gate $5 is filled in, and the person can change it. Before a request that could go over the limit, KILN MUST stop, keep all finished work, and ask whether to raise it. The stop and the answer MUST be recorded.
- **FR-051**: Each brief MUST say what the feature has cost so far.

**New projects**

- **FR-060**: Setup MUST write the same agent files and tiers as this repository has, and overwrite none.

### Key Entities

- **Part**: a piece of a document that can be commented on: a requirement, a section, a task, an objection. It has a number that stays the same between rounds.
- **Comment**: what a person said about one part of one version, and the answer it got.
- **Question**: what a writer needs to know, with a suggested answer, and the answer a person gave.
- **Check of a document**: what KILN found without a model.
- **Task run**: one task, its attempts, the output of the commands and its commit.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: In a scratch project a person takes a small feature from the Roadmap gate to a merge in the browser alone, without a file or a command of their own. The merged code passes its tests.
- **SC-002**: The same succeeds once with real models, for less than the limit that was set.
- **SC-003**: Of 20 prepared faulty documents, each kind of fault in FR-011 at least twice, none reaches a gate.
- **SC-004**: In a walk with 12 comments over three rounds, every comment has an answer or is named as unanswered.
- **SC-005**: A kill at each point between approval and merge leaves no task lost or committed twice.
- **SC-006**: In every state, a page without colour and without motion says whose turn it is.
- **SC-007**: A test that tries to write outside its copy or to reach the network is stopped, on the systems where KILN promises it.
- **SC-008**: Somebody who did not build it says after ten seconds on Now whose turn it is, and finds the open objection at the Architecture gate without help. *It needs people.*

## Assumptions

- The flow, its gates and its moves stay as they are. No gate is added or removed.
- A `feature-researcher` of its own (the existing `researcher` may only read, because it sees private material) gathers what is known before the concept writer begins, as a step of its own.
- Real models are paid by the person's own account. Tests use played models. Each paid trial is asked for first, with its likely cost.
- One feature at a time in each factory, as before.
- No accessibility checker is added without asking. Until then UI review names the checks that did not run.
- What stays out: several workers at the same time, comments of a whole team at one gate, and changing the flow while a feature runs.
