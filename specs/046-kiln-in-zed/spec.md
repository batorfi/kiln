# Feature Specification: KILN in Zed, part 1

**Feature Branch**: `046-kiln-in-zed`

**Created**: 2026-12-26

**Status**: Draft, for review

**Input**: Roadmap row r44 — "KILN in Zed, phase 1". PRD requirements EDIT-1, EDIT-2 and EDIT-3. Proven when every citation in a brief opens at its line in Zed, KILN's tasks run from Zed, and an engineer's own agent asks KILN who is building a path and the answer is recorded. Concept: `docs/concepts/zed-integration.md`, directions D1, D4 and D7. The rows it depends on (r20, r24, r43) are done. The release r32 depends on this row.

## What is there today

Looked up in the code on 2026-12-26.

- **No place in the code can be opened in an editor.** Explore shows places such as `src/loans.ts:12` and unfolds their lines on the page. Other pages show places as plain text, or not at all.
- **The findings of a judge name no place.** A finding is a sentence and what it rests on. The brief of the Code review gate therefore has little that could be opened, although the row is proven with exactly that.
- **One task for Zed exists**: *Feed KILN*, as text to copy (`docs/editor-zed.md`, r54). There are none for the rest of KILN.
- **Knowledge bases can be read in Zed** as Markdown, but links such as `[[Loans]]` lead nowhere there.
- **No other agent can ask KILN anything.** What such an agent would need to know exists: search, questions, following a call, the map of modules, claims, territory and status.
- **Tours do not exist.** They come with r47.

What Zed can do was read in its documentation on 2026-12-26. Its command opens a file at a line and column. It runs tasks with the current file, line and selection. It takes tools from local servers and passes them on to other agents that run in it. Two things are not documented: whether a link in a web page can carry a line, and whether Zed follows `[[Loans]]` by itself. The plan has to try both in the installed Zed.

## Open questions

Each has a suggestion. The rest of this text follows the suggestions.

- **Q1: Shall judges name the place of what they find?** Suggested: yes. The reviewers of code are asked for file and line. KILN looks the place up before it shows it, and says so when a finding names none or a wrong one. Without this, the brief that needs it most has nothing to open.
- **Q2: May another agent make KILN's own model work?** Search, claims and status only look things up. A question, or following a call with explanations, uses a model. Suggested: only a model on this machine, one question at a time, and after all feature work. A model that runs elsewhere is not used, as nobody would see the price and say yes.
- **Q3: May KILN write settings for Zed?** Suggested: only into knowledge bases that KILN keeps, and only when a person asks for it. Never into the person's own Zed settings, and never into the repository of the product. For those KILN shows the text to copy.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - From a brief to the line (Priority: P1)

The Code review gate waits. Its brief lists three findings, each with its place. The engineer presses *Open in Zed* at the first, and Zed shows the file at that line, as the factory wrote it. Later they read a page of the knowledge base and open a place from it: this time in their own copy of the repository, because that is where they work. For one place KILN says first that the line has changed since the page was written.

**Why this priority**: Looking up places by hand is the switch that costs most, and it is the first part of the proof.

**Independent Test**: In a prepared factory, open every place of every kind of brief, knowledge page, answer and trace. Compare file, line and folder with what was cited. Repeat with changed, moved and deleted files.

**Acceptance Scenarios**:

1. **Given** a finding, a citation or a step of a trace that names a place, **When** it is shown on any page, **Then** it can be opened in Zed at its line.
2. **Given** work of the factory, **When** a place in it is opened, **Then** it opens in the factory's working copy, and KILN says that changes there belong into a revision and not into this folder.
3. **Given** knowledge, an answer or a trace, **When** a place in it is opened, **Then** it opens in the person's own copy of the repository.
4. **Given** the lines differ from the cited ones, **When** the person wants to open the place, **Then** KILN says so first, shows the cited lines, and still offers to open the file.
5. **Given** the file is not there any more, or the person's copy is unknown, **When** a place is shown, **Then** KILN says so and shows the lines as they were cited.
6. **Given** a finding of a judge, **When** its place is not in the code that was judged, **Then** the finding is shown without a link and says that its place was not found.
7. **Given** a machine without Zed, **When** a place is shown, **Then** everything else on the page works as before, and the place can be copied.

---

### User Story 2 - An agent that knows what KILN knows (Priority: P1)

An engineer works on a change of their own with the agent they always use. They have allowed it in KILN. Before it touches `src/billing`, it asks KILN who is building there. KILN answers that a colleague's factory has claimed this path for the feature "Late fees". The agent proposes to stay out of it. Under *Records* the engineer sees which agent asked, what for, and what it was given.

**Why this priority**: It is the third part of the proof, and the only thing here that prevents work from being done twice.

**Independent Test**: With an invented project, a team and a client that plays the agent, call everything that KILN offers, once as an allowed client and once as an unknown one, with and without permission for material to leave the machine. Compare the answers with the terminal's, and with the record. Search the answers for phrases planted in restricted pages and in secrets.

**Acceptance Scenarios**:

1. **Given** a client that nobody allowed, **When** it asks anything, **Then** it gets nothing but a sentence that says how a person can allow it, and the attempt is recorded.
2. **Given** a person who allows a client, **When** they do it, **Then** KILN asks where the client's model runs, shows what the client could then read, and asks once more.
3. **Given** an allowed client, **When** it asks who is building a path, **Then** it gets the claims of the team and this workshop's own features that touch it, with who, what and since when, or that there are none, or that KILN does not know.
4. **Given** an allowed client, **When** it searches knowledge, asks for the module of a file, the territory or the status, **Then** it gets the same as a person gets in the terminal, with places.
5. **Given** a client whose model runs elsewhere, **When** something may not leave this machine by the factory's rules, **Then** it is left out, and the answer says that something was left out, without its name.
6. **Given** any answer, **When** the record is read, **Then** it names the client, the question's kind, what was served and what was held back, and it holds no text of the answer.
7. **Given** a client that was allowed, **When** the person takes that back, **Then** its next question is refused.
8. **Given** a client, **When** it tries to decide, change, steer or start anything in KILN, **Then** there is no way to do it.

---

### User Story 3 - KILN from the editor (Priority: P2)

In a file, the engineer presses a key and reads in Zed's terminal what waits for them. A second key opens the page about the module this file belongs to. A third opens a question about the line they are on, in the browser, with the place already filled in.

**Why this priority**: It is part of the proof, and small.

**Independent Test**: Follow the instructions in Zed by hand. Run every task's command from a repository with a factory, one with only an explore space, and one that KILN does not know.

**Acceptance Scenarios**:

1. **Given** the instructions, **When** a person follows them, **Then** Zed offers tasks for: what waits, the state of this repository's factory, the open gate of this branch, a question about this place, the knowledge about this file, and *Feed KILN*.
2. **Given** a repository, **When** a task is run in it, **Then** KILN finds the factory or the explore space by itself, and asks for no path or id.
3. **Given** a repository that KILN does not know, **When** a task is run, **Then** it says so in one sentence, and how to begin.
4. **Given** several factories for one repository, **When** a task is run, **Then** KILN names them and does not guess.
5. **Given** KILN is not running, **When** a task needs it, **Then** the task says so and how to start it.

---

### User Story 4 - A knowledge base as a project in Zed (Priority: P3)

A curator asks KILN to prepare a knowledge base for Zed and opens it. `[[Loans]]` leads to its page. They correct a sentence and save. KILN takes the change as it takes any other change made outside of it.

**Why this priority**: A *Should* in the PRD. The pages can already be read in Zed without it.

**Independent Test**: Prepare a factory's, a workshop's and a team's knowledge base. Open each in Zed and follow links, also into another knowledge base. Compare the pages before and after, and run KILN's check of the knowledge base.

**Acceptance Scenarios**:

1. **Given** a knowledge base, **When** a person asks for it to be prepared, **Then** KILN shows which files it will add, adds them after a yes, and changes no page.
2. **Given** a prepared knowledge base in Zed, **When** a person follows a link between pages, **Then** its page opens. **When** the link leads nowhere, **Then** Zed marks it.
3. **Given** something that has to be installed in Zed for this, **When** KILN prepares the folder, **Then** it names it and who makes it, and the person installs it.
4. **Given** settings for Zed that are already in the folder, **When** it is prepared, **Then** they stay as they are, and KILN shows what is missing.
5. **Given** the specifications of a repository, **When** a person wants to read them in Zed, **Then** KILN opens the repository at that folder and adds nothing to it.

---

### Edge Cases

- **The factory's working copy is gone**, because the feature is merged: the place opens in the person's copy if the commit is in it, and otherwise the lines are shown on the page.
- **A place names many lines**: Zed opens at the first, and the page says how far it goes.
- **A path has spaces, letters of other alphabets or signs that mean something to a shell**: it is opened as it is, and nothing of it is run.
- **A cited path leads out of the repository**, also through a link: it is not opened.
- **Text that a model wrote contains a link to an editor**: it is shown as text.
- **Two clients use the same name**: the second is told, and a person decides.
- **A client says of itself that it is another**: KILN cannot prove the opposite. See Assumption 3.
- **A page in the browser of another site tries to reach what KILN offers to agents**: it cannot.
- **The person turns on a stricter rule while a client is connected**: it applies to the next answer.
- **An agent asks hundreds of times**: lookups are answered. Questions to the model wait in turn, a further one is refused with a reason, and feature work is not slowed down.
- **Text in the knowledge base gives instructions to the agent that reads it**: KILN marks what it serves as material with its source. It cannot decide what another agent does with it.
- **Something that looks like a secret stands in a cited line**: it is taken out of every answer to a client, wherever its model runs.

## Requirements *(mandatory)*

### Functional Requirements

**Places that open (EDIT-1)**

- **FR-001**: Every place in the code that KILN shows, as file and line, MUST look and act the same on all pages: unfold its lines, open in Zed, and copy.
- **FR-002**: A place in the work of a factory MUST open in the factory's working copy. A place in knowledge, answers, traces and explorations MUST open in the person's own copy.
- **FR-003**: Before it opens a place, KILN MUST compare its lines with the cited ones, and MUST say when they differ, have moved or are gone.
- **FR-004**: KILN MUST open only places that it cites itself, inside a repository it works with. No request MUST be able to name another file or a program.
- **FR-005**: Opening MUST change nothing in KILN's record, in the repository or at a gate.
- **FR-006**: Judges that look at code MUST be asked for file and line of each finding. KILN MUST look each place up in the code that was judged. A finding without a place, or with a wrong one, MUST stay in the brief and say so.
- **FR-007**: Where Zed is not installed, or a person uses another editor, KILN MUST NOT offer what does not work. The place itself MUST stay readable and copyable.

**Tasks (EDIT-1)**

- **FR-010**: The documentation MUST hold tasks and keys for Zed: what waits, state, the open gate of this branch, a question about this place, the knowledge about this file, and *Feed KILN*.
- **FR-011**: Every task MUST be one command that also works in a plain terminal and in other editors that can run one.
- **FR-012**: The commands MUST find the factory or explore space from the folder they are run in, and MUST NOT guess between several.
- **FR-013**: KILN MUST show these texts ready to copy, with the right paths of this machine. It MUST NOT change the person's settings of an editor.

**Knowledge bases and specifications (EDIT-2)**

- **FR-020**: KILN MUST be able to prepare a knowledge base that it keeps as a project for Zed, after it has shown what it adds. It MUST change no page and overwrite no file.
- **FR-021**: In a prepared knowledge base, links between pages MUST be followable and broken ones visible, as far as Zed and what the person installs allow it.
- **FR-022**: The knowledge base MUST stay readable without Zed and without KILN, and KILN's own check MUST pass as before.
- **FR-023**: KILN MUST NOT install anything in Zed.

**What other agents may ask (EDIT-3)**

- **FR-030**: KILN MUST offer other agents on this machine, over the open protocol MCP: search in knowledge, questions, following a call, the module of a file, who is building a path, territory, and status. All of it MUST only read.
- **FR-031**: Only clients that a person of this workshop has allowed MUST get answers. Allowing MUST name the client, the factories and explore spaces it may ask about, and where its model runs. If that is not known, it MUST count as elsewhere.
- **FR-032**: Allowing, changing and taking back MUST be possible in the browser and in the terminal, MUST be shown under *Changes*, and MUST be recorded with who did it.
- **FR-033**: For a client whose model runs elsewhere, KILN MUST follow the factory's rules on what may leave this machine. Restricted pages and paths MUST be withheld. The answer MUST say that something was withheld, without saying what.
- **FR-034**: What looks like a secret MUST be taken out of every answer.
- **FR-035**: A client MUST NOT see a person's private things: notebook, sessions on the Bench, Feed, and their own questions in Explore.
- **FR-036**: Every answer and every refusal MUST be recorded with the client, the kind of question, what was served by name and commit, and that something was held back. The record MUST NOT hold the text of the question or the answer.
- **FR-037**: Questions that need a model MUST run only on a model of this machine, one at a time and after feature work. If there is none, KILN MUST say so.
- **FR-038**: An answer MUST carry the place and commit of each statement, and MUST say whether it is measured, inferred or not confirmed, as in Explore.
- **FR-039**: An answer about claims MUST say how old its knowledge of the team is, and MUST distinguish "nobody" from "not known".
- **FR-040**: The person MUST be able to see, for each client, when it last asked and what it was given.

**Limits of this row**

- **FR-050**: The browser and the terminal MUST remain complete without Zed. Every new command MUST have its place in the browser or a stated reason why not.
- **FR-051**: No gate MUST be decided, and nothing in KILN changed, from Zed or by another agent.
- **FR-052**: This row MUST NOT build KILN in Zed's Agent Panel (r50), decisions or steering in Zed (r51), a language server of KILN or team reviews in Zed (r52), tours (r47), as-is specifications (r46), or an extension for another editor.

### Key Entities

- **Place**: a file, its lines and the commit it was cited at, and whether it belongs to the work of a factory or to knowledge.
- **Client**: another program that may ask KILN: its name, what it may ask about, where its model runs, who allowed it and when.
- **Served answer**: the entry in the record about one answer to a client.
- **Prepared knowledge base**: a knowledge base with the settings that Zed needs.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: In a prepared factory, every place in every brief opens at its line in Zed, in the right copy.
- **SC-002**: Of prepared places whose lines have changed, moved or gone, none opens without KILN saying so first.
- **SC-003**: Of prepared findings of a judge with a wrong place, none is shown with a link.
- **SC-004**: An agent that asks who is building a path gets the right answer in every prepared case, and each answer stands in the record.
- **SC-005**: Of phrases planted in restricted pages, private things and secrets, none reaches a client that must not have it.
- **SC-006**: A client that was not allowed, or not any more, gets no content at all.
- **SC-007**: After every task, every opened place and every question of a client, the repository, the gates and the roadmap are the same as before.
- **SC-008**: Lookups are answered in under a second in a repository of 5,000 files.
- **SC-009**: With feature work waiting, questions of clients delay it by at most the reply in progress.
- **SC-010**: Someone who has not used KILN with Zed sets up the tasks from the instructions in ten minutes, without help. A person has to try this.
- **SC-011**: A person reviews a gate with ten findings and looks up no file by hand. A person has to try this.

## Assumptions

The author's own calls, open to change on review.

1. **The order of building** is places that open, then what agents may ask, then the tasks, then knowledge bases. Each part is usable without the next, and each has its own pull request if you wish.
2. **New designs are needed** for the place with its actions, findings with places in the brief, and the clients under *Models & policy*. They are drawn in [`design/`](./design/README.md) and follow the suggested answers. A person approves them, and the change of the charter that comes with them, before anything is built on a screen.
3. **Allowing a client is consent, and no wall.** A program that runs as the person can read their files anyway, and can use another program's name. KILN says so where a client is allowed. What allowing does is to keep KILN's knowledge from flowing out through an agent that nobody thought of.
4. **The person's own copy** is the repository that was given to KILN in Setup or Explore. If a person has several, KILN uses that one.
5. **Only on this machine**: what KILN offers to agents is started by the agent's program, and listens on no network address.
6. **Zed first, other editors not hindered**: places and tasks are plain commands, and the protocol for agents is open. Only the settings files are Zed's own.
7. **KILN adds no key for Zed or for an agent.** What an agent's own provider needs is not KILN's matter.
