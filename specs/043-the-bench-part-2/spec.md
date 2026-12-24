# Feature Specification: The bench, part 2 — spikes and candidates

**Feature Branch**: `043-the-bench-part-2`

**Created**: 2026-12-24

**Status**: Draft, for review. Three questions are open, each with a suggested answer

**Input**: Roadmap row r35 — "The bench, part 2 — spikes in throwaway worktrees with spike reports, propose as feature, the candidate list with evidence and readiness at the Roadmap gate, bench work shared in a team, and the Bench screen in the browser (S17: notebook, research, spikes and candidates together)". PRD requirements BENCH-5, 6, 8, 9, 10, 11 and 12. Proven when a spike's report becomes evidence on a candidate shown at the Roadmap gate, and spike code never merges. Concept: `docs/concepts/the-bench.md` §5, §7, §8 and §9. Depends on r34, which is done. r54 and the release r32 depend on this row.

## What is there today

- The notebook, promotion, the keeper's suggestions and research work from the terminal (`kiln note`, `kiln research`). None of it is in the browser.
- The approved Bench screen (S17) shows sample data, and about something else: comparisons of models for a role. It needs new designs.
- Rows can be proposed to a roadmap and wait there for a person (r60). There is no candidate list, and the Roadmap gate shows no evidence.
- The label *spike-measured* exists, and nothing produces it.
- **No agent of KILN can run a command.** Agents read and write files, and KILN itself runs the project's own checks. A spike that measures something needs to run code, so this is a new ability and the largest risk in this row.
- Every private session now names the longest reply it allows, so a small credit is no longer refused. This was repaired first on this branch.

## Clarifications

Open, with a suggested answer. The requirements are written as if the suggestions were accepted.

- **Q1: What may an agent run in a spike?** Commands run with the person's own rights on their machine. KILN has no sandbox.
  - A (suggested): every command waits for the person's yes. A yes can cover the same command, word for word, for the rest of that spike.
  - B: the person names commands at the start that run without asking; all others wait.
  - C: agents only write code, and the person runs everything.
- **Q2: When is a candidate *ready*?** Readiness is information and never decides.
  - A (suggested): at least one piece of its evidence is measured in a spike or validated, and no assumption on it is marked unproven.
  - B: as A, but unproven assumptions are only listed and do not count.
  - C: a person sets it by hand.
- **Q3: How much of the team part belongs in this row?**
  - A (suggested): saying who is researching what, sharing results, proposing a candidate to the team roadmap, and handing on a spike. Handing on pushes the spike's branch to the team's repository, after the person confirms it.
  - B: as A without handing on a spike. No spike code ever leaves the machine.
  - C: nothing for teams yet. BENCH-9 stays open.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Try an idea in real code (Priority: P1)

An engineer wonders whether exports could work without a build step. They start a spike: one question, how they will know the answer, and 90 minutes. KILN gives them a separate copy of the code on its own branch. They write some of it, an agent writes some, and before the agent runs anything KILN shows the command and waits. After 90 minutes the spike stops and asks: more time, conclude, or drop it.

**Why this priority**: Everything else in this row uses what a spike finds out, and the rule that its code never merges has to hold from the first day.

**Independent Test**: In a scratch repository, start a spike, let a played agent write files and ask for commands, allow one and refuse one, let the time run out, and try to get the branch into `main` in every way KILN offers. Compare the person's own clone and the factory's worktrees before and after.

**Acceptance Scenarios**:

1. **Given** a question, how it will be judged and a time box, **When** a person starts a spike, **Then** a separate worktree exists on a `spike/` branch cut from a named commit of `main`, and nothing changes in their own clone.
2. **Given** a spike, **When** the person asks an agent to work on it, **Then** KILN says first which model works and where it runs, and the agent can change files only inside the spike's worktree.
3. **Given** an agent that wants to run a command, **When** it asks, **Then** the exact command and its folder are shown and nothing runs until the person allows it. A refusal is told to the agent.
4. **Given** a running spike, **When** its time is up, **Then** no new agent step or command starts, and the person can extend, conclude or abandon it. An extension is recorded.
5. **Given** a feature that needs the factory, **When** a spike's agent is working, **Then** the feature goes first after the reply in progress.
6. **Given** a spike branch, or a feature branch that contains a spike's commits, **When** anyone asks KILN to open a pull request or to merge, **Then** KILN refuses and names the reason.
7. **Given** a machine that stops in the middle, **When** KILN starts again, **Then** the spike is there with its files and the time it had left, and a command that was interrupted is not run again without a new yes.

---

### User Story 2 - End with a report that was measured (Priority: P1)

The engineer concludes. KILN drafts a report: the question, the answer *partly*, what was tried with excerpts at their commits, and a table of what was measured. Each number leads to the run it came from. The engineer corrects a sentence and keeps the report in their notebook. From there they promote it like any other note, and the page says *spike-measured*.

**Why this priority**: The report is the product of a spike. If its numbers cannot be trusted, neither can the evidence at the gate.

**Independent Test**: Conclude a spike with three recorded runs, with a played keeper that also invents a number and changes another. Check that only measured values carry the label. Promote the report and read the page's labels.

**Acceptance Scenarios**:

1. **Given** a spike with recorded runs, **When** it is concluded, **Then** a report in the notebook holds the question, the answer (*yes*, *no* or *partly*), what was tried, what was measured, what failed and what stays open.
2. **Given** a number in the draft, **When** it matches a recorded run, **Then** it is labelled *spike-measured* and names the run, its command and its commit. **When** it matches none, **Then** it is marked *not measured*.
3. **Given** a measurement taken while the machine was busy with other KILN work, **When** it is shown, **Then** the report says so.
4. **Given** a draft, **When** the person edits it, **Then** their wording is kept, and a measured value they change loses its label.
5. **Given** a concluded spike, **When** the person looks for its code, **Then** the branch is still there, marked as archived, and the worktree is gone. Work that was not committed was saved on the branch first.
6. **Given** a report, **When** it is promoted, **Then** its origin is *spike-measured* and its maturity *exploratory*, until a person validates it.
7. **Given** an abandoned spike, **When** the person gives a reason, **Then** the reason is kept in their notebook.

---

### User Story 3 - Collect candidates with their evidence (Priority: P1)

A note says *people keep asking for exports*. Its author makes it a candidate of the factory: a name, one sentence and what is assumed. Later they add the spike's report as evidence. Others who decide for this factory see the candidate, how well founded it is and why. None of them sees the private note.

**Why this priority**: The candidate list is the bridge between private work and the roadmap, and r54 needs it.

**Independent Test**: Make candidates from a note, a research draft and a report, add evidence of every label, merge two, close one with a reason, and search everything the factory shares for a phrase planted in the private notes.

**Acceptance Scenarios**:

1. **Given** a note, a research draft or a report, **When** its owner proposes it as a candidate, **Then** they see exactly what others will see, can change it, and confirm it before the candidate exists.
2. **Given** a candidate, **When** promoted or shared evidence is added, **Then** it stands there with origin, maturity and a link. Evidence that is still private can be added only by promoting or sharing it first.
3. **Given** a candidate, **When** it is shown, **Then** its readiness is *ready*, *thin* or *unknown*, with the reason in words.
4. **Given** a person who decides for the factory or is a Curator, **When** they edit, merge or close a candidate, **Then** it is recorded with their name, and closing needs a reason. Anyone else is refused.
5. **Given** a closed candidate, **When** somebody proposes the same thing again, **Then** KILN shows the closed one and why it was closed.
6. **Given** a candidate, **When** time passes or evidence arrives, **Then** nothing on the roadmap changes.

---

### User Story 4 - Decide the roadmap with evidence in view (Priority: P1)

The Roadmap gate opens. Each proposed feature shows what speaks for it, what is still assumed and how ready it is. One is *unknown*: KILN says that nothing tells how large it is, and offers to research it or to try it in a spike. Above stands what was learned since the last approval, with one finding that contradicts a queued feature. The person decides as before.

**Why this priority**: It is the proof of the row.

**Independent Test**: Prepare a gate with a ready, a thin and an unknown feature, a finding that corrects a queued row and a report that is still private. Compare the brief with a list made by hand. Leave the gate alone for longer than every time limit.

**Acceptance Scenarios**:

1. **Given** a proposed feature that came from a candidate, **When** the brief is opened, **Then** it shows the evidence with labels and links, the unproven assumptions and the readiness.
2. **Given** a feature without evidence, **When** it is shown, **Then** it says *unknown* and that its size cannot be told, and offers *research this* and *spike this*. Either one starts only after a person confirms it.
3. **Given** evidence that was promoted or shared since the last approval, **When** the gate opens, **Then** it stands under *what we learned since the last approval*.
4. **Given** a finding that a person marked as contradicting a queued feature, **When** it is saved, **Then** it is shown as *worth knowing* and at the next Roadmap gate. The running feature goes on and the roadmap stays as it is.
5. **Given** an approved feature that came from a spike, **When** its Concept or Architecture gate opens, **Then** the brief begins with the report, labelled as evidence, and says that the spike's code was not taken over.
6. **Given** any readiness, **When** a person approves, revises or rejects, **Then** each move is possible. No readiness settles or blocks the gate.

---

### User Story 5 - Work at the bench in the browser (Priority: P2)

Someone who does not use the terminal opens **Bench**. They find their notes, research, spikes and the factory's candidates. They write a note, ask for research after reading its plan, watch a spike with its remaining time, allow a command, and conclude it.

**Why this priority**: The bench is meant for the hours between gates, and today only people at the terminal have it. The stories before it can be used without the screen.

**Independent Test**: With a real browser and the keyboard alone, go through every action of the bench. Compare the files and records with those of the same actions from the terminal.

**Acceptance Scenarios**:

1. **Given** the Bench screen, **When** it is opened, **Then** it shows the person's own notes, research and spikes, and the candidates of the factory, each marked as private or shared.
2. **Given** anything that the terminal can do with notes, research, spikes and candidates, **When** it is done on the screen, **Then** the result is the same and the same rights hold. Recording a voice note stays with the terminal.
3. **Given** a gate brief, a finding, a knowledge page or a Feed item, **When** the person chooses *note this*, **Then** a note with a link back is in their notebook.
4. **Given** a command that waits, **When** it is shown, **Then** it stands in **Needs you** too, in full, as text.
5. **Given** another person at the same workshop, **When** they open the screen, **Then** they see nothing of the first person's private work.

---

### User Story 6 - Link bench work to a gate, and stay undisturbed (Priority: P3)

An engineer researches for the Architecture gate of a feature and links the work to it. Once promoted, it stands in that gate's brief. While they work they turn on focus: only what is judged and waiting, and policy stops, come through. Everything else is there, collected, when they return.

**Why this priority**: It connects the bench to daily work, but nothing else depends on it.

**Independent Test**: Link a private draft to a gate, open the brief, promote the draft and open the brief again. Turn focus on and produce one notice of every kind.

**Acceptance Scenarios**:

1. **Given** bench work linked to a gate, **When** it is not promoted, **Then** the brief shows nothing of it. **When** it is promoted, **Then** the brief shows it with its labels.
2. **Given** a gate that opens, **When** its brief is built, **Then** it may suggest what to look into, from related pages, open questions and findings. Nothing starts by itself.
3. **Given** focus is on, **When** something happens, **Then** only judged gates and policy stops interrupt, and the rest is listed when focus ends. Every gate keeps waiting.

---

### User Story 7 - Share bench work in a team (Priority: P3)

Before starting a comparison, an engineer tells the team that they are on it. When the report is done, they share it. A colleague with better hardware takes the spike over.

**Why this priority**: It saves double work, but needs a team, and the bench is complete without one.

**Independent Test**: With two workshops and one team space, make a claim, share a report, hand on a spike and propose a candidate to the team roadmap. Search the team space for a phrase planted in the first person's notebook.

**Acceptance Scenarios**:

1. **Given** a research question, **When** its owner chooses to tell the team, **Then** the team sees the words they confirmed, who and since when. It keeps nobody from anything.
2. **Given** a note, research result or report, **When** its owner shares it, **Then** they see first exactly what leaves, and only that is shared, signed by them.
3. **Given** a spike, **When** its owner hands it on and confirms the push, **Then** the colleague can go on from the same commit with the question and the runs so far, and the branch is still refused for `main`.
4. **Given** a candidate, **When** it is proposed to the team roadmap, **Then** it goes there with its evidence, and only the team's quorum admits it.

---

### Edge Cases

- **The spike's code is copied by hand** into a feature: KILN cannot see that. It refuses commits that come from a spike, and says no more than that.
- **Somebody merges outside KILN**, with git or on GitHub: KILN's refusal does not reach there. In a team the branch protection does, if it is set up. KILN says whether it is.
- **A command does not end**, or prints without end: it has a time limit and a limit on its output, and can be stopped with everything it started.
- **A command changes files outside the worktree or uses the network**: without a sandbox KILN cannot prevent it. The question before each command says so.
- **A command's output contains a secret**: it is checked like a captured note, and a finding keeps it out of the report until the owner clears it.
- **The person closes the lid**: the time box counts working time of the spike, not the night.
- **`main` moves on during a spike**: the spike stays on its commit, and the report names it.
- **No commit yet, or a repository with changes that are not committed**: a spike needs a commit to start from. Uncommitted changes are not taken along, and KILN says so.
- **The disk is short, or the worktree was deleted by hand**: the spike can still be concluded from what is on its branch.
- **A restricted page is evidence**: its title and labels follow the rules of its knowledge base, also for models that run elsewhere.
- **A note behind a candidate is deleted**: the candidate stays, with what its owner confirmed.
- **A candidate is already a row**: it says which one, and is not proposed twice.
- **Two people edit a candidate at once**: the second is told, and nothing is overwritten.

## Requirements *(mandatory)*

### Functional Requirements

**Spikes (BENCH-5)**

- **FR-001**: Only a person MUST be able to start, extend, conclude or abandon a spike. Starting MUST need a question, how the answer will be recognised and a time box.
- **FR-002**: A spike MUST have its own worktree and a `spike/` branch from a named commit of `main`. The person's clone and the factory's worktrees MUST stay as they are.
- **FR-003**: Spikes MUST be private to their owner until shared, by the rules of the notebook (r34 FR-010 to FR-012).
- **FR-004**: The person MUST be able to work in the worktree with their own tools, alone or beside an agent.
- **FR-005**: Agent work MUST name its model and where it runs before the first step, take the lane like research (r34 FR-036), be steerable and stoppable, and count into the person's caps on time and spend.
- **FR-006**: An agent MUST be able to change files only inside the spike's worktree, never its git data.
- **FR-007**: A command from an agent MUST wait for the person's yes, shown in full with its folder. A yes MAY cover the same command, word for word, for the rest of that spike. *(Q1)*
- **FR-008**: Before the first command, KILN MUST say plainly that commands run with the person's rights and without a sandbox. A command MUST NOT be given KILN's own keys for providers.
- **FR-009**: Every command MUST have a limit on time and output, and stopping it MUST end everything it started, as far as the system allows.
- **FR-010**: At the end of the time box no new agent step or command MUST start until the person decides. Doing nothing MUST change nothing.
- **FR-011**: A restart MUST lose no committed work, MUST NOT repeat a finished command, and MUST NOT repeat an interrupted one without a new yes.

**Spike code never merges (BENCH-5)**

- **FR-020**: KILN MUST refuse to open a pull request from, or to merge, a `spike/` branch or any branch that contains a commit made in a spike.
- **FR-021**: A spike MUST pass no gate and use no judge. *Ungated* MUST be shown wherever its code or branch appears.
- **FR-022**: In a team, KILN MUST say whether branch protection backs this up, and MUST NOT claim more than it can check.
- **FR-023**: The branch of an ended spike MUST be kept until its owner deletes it. KILN MUST list these branches with their age and size.

**Reports (BENCH-6)**

- **FR-030**: Runs MUST be recorded with command, commit, time, result and output, for the person's own runs too when they start them through KILN.
- **FR-031**: The keeper MUST draft the report from the spike's record. The person MUST be able to edit it and write it alone.
- **FR-032**: Only a value that KILN finds in a recorded run MUST be labelled *spike-measured*. Every other figure MUST be marked *not measured*.
- **FR-033**: A measurement MUST name its run, and say how many times it was taken and whether other KILN work ran at the same time.
- **FR-034**: A report MUST be promotable like a note, with the origin *spike-measured* added. No model MUST raise its maturity.

**Candidates (BENCH-10)**

- **FR-040**: Each factory MUST have one list of candidates without an order. A candidate MUST have a name, one sentence, its assumptions, its evidence, where it came from and its state.
- **FR-041**: A candidate MUST be possible from a note, a research draft, a report, or by itself. Its proposer MUST confirm the exact words that others will see.
- **FR-042**: Only promoted or shared material MUST count as evidence.
- **FR-043**: Readiness MUST be worked out from the evidence by a fixed rule, shown with its reason, and never by a model: *unknown* without evidence, *ready* with measured or validated evidence and no unproven assumption, otherwise *thin*. *(Q2)*
- **FR-044**: Those who decide for the factory and Curators MUST be able to edit, merge and close. Closing MUST need a reason and keep the candidate.
- **FR-045**: Time and cost of research and spikes MUST be shown per candidate, as totals without names, for work that its owner linked to it.
- **FR-046**: Accepting a row MUST remain the only way to the roadmap. *Propose as a feature* MUST make a proposal that waits there (as in r60).

**The Roadmap gate (BENCH-6, 11, 12)**

- **FR-050**: The brief MUST show for each proposed feature its evidence with labels, its unproven assumptions and its readiness, also when there is none.
- **FR-051**: The brief MUST show what was promoted or shared since the last approval, and corrections to queued rows.
- **FR-052**: The planner MUST be given the open candidates with their evidence when it drafts a proposal, and MUST say which candidate a row came from.
- **FR-053**: KILN MAY suggest research or a spike where evidence is missing. It MUST NOT start one. That something cannot be sized MUST follow from missing evidence, not from a model's opinion.
- **FR-054**: A correction MUST be flagged by a person, or suggested by the keeper and confirmed by one. It MUST NOT pause a feature or change a row.
- **FR-055**: The Concept or Architecture brief of a feature that came from a spike MUST begin with the report as evidence.
- **FR-056**: Nothing on the bench MUST settle, skip, shorten or block a gate.

**The Bench screen, links and focus (BENCH-8)**

- **FR-060**: The Bench screen MUST offer what the terminal offers for notes, research, spikes and candidates, except recording voice, with the same rights and results.
- **FR-061**: Private work MUST be shown only to its owner, also in a workshop with several people.
- **FR-062**: *Note this* MUST be offered on gate briefs, findings, knowledge pages and Feed items.
- **FR-063**: Text from notes, web pages, models and commands MUST be shown as text and never run in the page.
- **FR-064**: The screen MUST be usable with the keyboard alone and MUST meet the experience charter. New designs for S17 MUST be approved by a person before it is built.
- **FR-065**: Bench work MUST be linkable to a gate, and MUST appear in its brief only once promoted.
- **FR-066**: Focus MUST hold back everything except judged gates and policy stops, for one person, and MUST show afterwards what was held back.

**In a team (BENCH-9)** *(Q3)*

- **FR-070**: Research claims MUST be advisory, made by choice, and show only the words their owner confirmed.
- **FR-071**: Sharing MUST show exactly what leaves before it leaves, and MUST follow the team's rules on restricted material and secrets.
- **FR-072**: Handing on a spike MUST need its owner's confirmation of the push, and MUST keep every refusal of FR-020.
- **FR-073**: A candidate MUST be proposable to the team roadmap with its evidence. Only the quorum admits it.

**What is recorded, and limits of this row**

- **FR-080**: Starting, extending, concluding, abandoning, proposing, sharing and handing on, and every change to a candidate MUST be distinct events. Those about private work MUST carry no content (r34 FR-011).
- **FR-081**: This row MUST NOT build a sandbox, spikes on another host (r37), the Feed's destinations on the bench (r54), a browser extension, or comparisons of models for a role.

### Key Entities

- **Spike**: a question, how it is judged, a time box, a branch and its base commit, and a state (running, time is up, concluded, abandoned, handed on).
- **Run**: one command in a spike, with who asked and who allowed it, the commit, the time, the result and the output.
- **Spike report**: a note with the answer, what was tried, what was measured and what stays open.
- **Candidate**: a possible feature of one factory; open, proposed, on the roadmap, merged or closed.
- **Evidence**: a promoted or shared page or report on a candidate, with origin and maturity.
- **Readiness**: *ready*, *thin* or *unknown*, worked out from evidence and assumptions.
- **Correction**: a finding that contradicts a queued row, shown at the next Roadmap gate.
- **Research claim**: who in a team looks into what, by choice.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: One walk goes from a question to a spike, a report, a candidate and the Roadmap gate, and the report stands there as evidence with its label.
- **SC-002**: Of all tested ways to bring a spike's commits to `main` through KILN, none succeeds.
- **SC-003**: No command of an agent runs without a yes that covers it, in every test, also after a restart and after the time box.
- **SC-004**: In tests with invented and changed numbers, every value labelled *spike-measured* equals the value in its run, and no invented one carries the label.
- **SC-005**: A phrase planted in a private note, a spike's question, a command and a draft is found nowhere in events, briefs, candidates or the team space, unless its owner confirmed it there.
- **SC-006**: Ending KILN at every step of a spike loses no committed work and repeats no command.
- **SC-007**: After every spike in the tests, the person's clone and the factory's worktrees are unchanged.
- **SC-008**: With feature work waiting, a spike's agent delays it by at most the reply in progress.
- **SC-009**: Readiness in the brief equals a list made by hand, in every prepared case.
- **SC-010**: Every bench action can be done in the browser with the keyboard alone, voice excepted, with the same result as in the terminal.
- **SC-011**: An engineer who has not used the bench starts a spike, runs one measurement and concludes it in the browser without help. A person has to try this.
- **SC-012**: Leaving a Roadmap gate, a time box and a waiting command alone for longer than every limit changes and approves nothing.

## Assumptions

The author's own calls, open to change on review.

1. **The order of building** is spikes and reports, then candidates and the gate, then the screen, then links, focus and the team. Each part is usable without the next. This is a large row, and it can be closed after the gate if the rest should wait.
2. **Archived branches are kept until their owner deletes them.** This answers the open question in `the-bench.md` §11. They cost little, and a report points to their commits.
3. **Two spikes at once are allowed.** Their agents still take turns on the factory's one lane.
4. **90 minutes is the suggested time box**, and any other can be chosen.
5. **Commands of a spike do not take the lane**, which is for models. A measurement therefore says when a model was working on the same machine.
6. **No new kind of model role is assumed.** Which role works in a spike, and with which model, is settled in the plan.
7. **The comparisons of models** that the sample Bench screen shows belong to configuring agents, and are not part of this row.
8. **Charter.** The Bench screen, the evidence in the gate brief and the waiting command change what the charter describes. The change is proposed with the designs and needs a person's approval.
