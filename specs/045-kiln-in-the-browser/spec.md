# Feature Specification: The whole of KILN in the browser

**Feature Branch**: `045-kiln-in-the-browser`

**Created**: 2026-12-25

**Status**: Draft, for review

**Input**: Roadmap row r61 — "The whole of KILN in the browser". It comes from a review on 2026-12-25 that compared every `kiln` command with the web screens. PRD requirements WEB-3 (rest), WEB-6, WEB-7, HOST-1 and SETUP-1 (browser). Proven when no screen of a real factory shows invented data, every waiting gate can be opened and decided in the browser, also after a restart, and every `kiln` command has its place there or a stated reason why not. The rows it depends on are done. The release r32 depends on this row.

## What is there today

Looked up in the code on 2026-12-25, and in part in a running factory.

**It works**: Knowledge, Bench, Feed and Concepts show real data, and nearly all that the terminal can do there can be done on the screen.

**The rest does not hold what the menu promises**:

- **13 of 21 screens show invented data, also in a real factory**: Needs you, Coming back, Factory live, Feature record, Gate brief, Roadmap, First run, Agents, Flows, Hosts, Health, Insights and Records. Three of them are in the menu.
- **Three real screens have an invented frame.** Models & policy, Team space and People list factories that do not exist and a memory reading that nobody took. They can only be read, and two buttons on Team space do nothing.
- **A waiting gate can be impossible to open.** The front page opens only the gate that opened last since KILN was started. Others are listed without a way to decide.
- **After a restart the counts and the feature record are empty**, although the record holds everything.
- **The gate form lacks choices**: where a reject sends the work, and what an approval at the Roadmap gate may set. Most parts of the brief are shown as raw data.
- **Decisions are recorded as `human@web`** at gates and on the roadmap, and not under the person's name.
- **Forms ask for internals**: the path of a workspace, the id of a model, of a draft, a key.
- **15 of 33 groups of commands have no place in the browser**: `health`, `workshop`, `explore`, `scan`, `roster`, `brief`, `constitution`, `charter`, `design-system`, `decision`, `skeleton`, `init`, `doctor`, `check` and `owner`. Eight more have it in part: `gate`, `roadmap`, `concept`, `feature`, `record`, `director`, `factory` and `team`.

**The approved designs show more than KILN can do.** They have buttons to pause and to abort a step. KILN can do neither, in the terminal or elsewhere.

## Clarifications

### Session 2026-12-25

- Q: What stays in the terminal only? → A: Starting KILN, the commands for scripts (`gate open`, `feature admit`, `feature next`), and repair of the record (`record rebuild-log`, `record archive-show`). Everything else gets a place in the browser (FR-070).
- Q: One roadmap item or several? → A: One, in six parts. Each part has its designs, is usable by itself and has its own pull request.
- Q: Must all six parts be in the release? → A: Yes.
- Q: May sensitive changes be made in the browser: roles, trusting a team, what may leave the machine? → A: Yes. The person sees exactly what changes and confirms it (FR-007).
- Q: Who approves the designs? → A: The person at the centre. New designs are made wherever the approved ones do not fit or show nothing, and nothing is built on a screen before its design is approved (Assumption 2).
- Q: What comes when? → A: r61, then r44, r36 and the release. Flows and Insights stay with r36, and Hosts with r37.

### Still open

- **Q1 — One address for the whole workshop, or one for each factory as today?** Suggested: one for the workshop, as the concept describes. The menu then lists all factories, and *Needs you* shows what waits in any of them. It is more work, in part 1 and part 4. The alternative keeps one address for each factory, with links between them (FR-003, FR-030).
- **Q2 — What about the buttons to pause and to abort a step?** Suggested: leave them out here, as this row brings to the browser what KILN can do and adds no new abilities to its engine. They would be a row of their own (FR-080).
- **Q3 — How does a new person begin?** Suggested: they type `kiln init`, the browser opens, and every further step is done there. The same steps stay possible in the terminal (FR-050).

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Pages that say what is true (Priority: P1, part 1)

An engineer opens KILN and goes through the menu. Every number, name and state on every page is about their own factories. A page that is not built yet is not in the menu, and says so when its address is opened.

**Why this priority**: An invented gate among real ones makes a person doubt every other page. It is also the smallest part.

**Independent Test**: Open every page of a new factory and of one with work in it. Look for every name and number of the sample data, and compare the frame with what the terminal says.

**Acceptance Scenarios**:

1. **Given** a real factory, **When** any page is opened, **Then** nothing of the sample data is on it.
2. **Given** any page, **When** its frame is read, **Then** the factories, their state, what waits and the memory in use are real, and they are the same on every page.
3. **Given** a page that is not built, **When** its address is opened, **Then** it says so in one sentence and leads back.
4. **Given** a page without data, **When** it is opened, **Then** it says that there is nothing yet and what would fill it.
5. **Given** the designs with sample data, **When** a person wants to look at them, **Then** they can, outside of a real factory.

---

### User Story 2 - Decide everything that waits (Priority: P1, part 2)

After a weekend an engineer opens KILN. *Coming back* says what happened and that nothing was decided for them. Two gates wait. They open the older one, read the brief, reject it with a note and send the work back to the Specification gate. They open the next, and later look up the finished feature in *Records*.

**Why this priority**: Deciding at gates is what KILN is for.

**Independent Test**: With several waiting gates of every kind, restart KILN, open each from *Needs you* and make every move that the terminal allows. Compare the record of both ways.

**Acceptance Scenarios**:

1. **Given** several waiting gates, **When** *Needs you* is opened, also after a restart, **Then** each can be opened and decided.
2. **Given** a brief, **When** it is read, **Then** all ten parts are in words, tables and links, and none is raw data.
3. **Given** a reject, **When** the person makes it, **Then** they can say where the work goes, among the places that this gate allows.
4. **Given** the Roadmap gate, **When** the person approves, **Then** they can require a gate, override a shortcut, and set fix rounds, profile, egress and budget, as in the terminal.
5. **Given** a move that was made on a brief which has changed since, **When** it is sent, **Then** it is refused, and the new brief is shown.
6. **Given** any decision in the browser, **When** the record is read, **Then** it stands under the person's name.
7. **Given** a time away or a crash, **When** the person comes back, **Then** *Coming back* lists what happened, what was recovered and what waits, each with its place in the record.
8. **Given** a finished feature, **When** it is looked up, **Then** every gate, decider, step and model is shown, however often KILN was restarted.

---

### User Story 3 - Shape the roadmap without ids (Priority: P2, part 3)

An engineer opens *Roadmap*, moves nothing by accident, reads what the planner proposes and accepts one change. They compare today's version with last week's and ask what would come first if invoices mattered more.

**Why this priority**: It decides what is built. Today it works for people who know ids and models by heart.

**Independent Test**: Do every act of `kiln roadmap` and `kiln director` on the page, and compare rows, versions and events with the terminal's.

**Acceptance Scenarios**:

1. **Given** proposed changes, **When** the page is opened, **Then** each shows what would change, where it is from, and can be accepted or declined.
2. **Given** two versions, **When** they are compared, **Then** what was added, removed, moved and reworded is shown.
3. **Given** a question or a wish for an alternative, **When** the person asks, **Then** KILN says first which model answers, where it runs and what it may cost, and asks for no id and no path.
4. **Given** the director, **When** a person asks why something runs or waits, **Then** the answer names the events behind it.
5. **Given** a row, **When** it is changed or pinned, **Then** the change is checked as in the terminal, and a refusal is shown at the field.

---

### User Story 4 - Look after the workshop (Priority: P2, part 4)

A model server has gone. *Health* names it and what it holds up. The engineer acknowledges it, starts the server, and sees the entry close. In *Models & policy* they lower a budget and see before saving what will change.

**Why this priority**: Without it a person with trouble has to know commands.

**Independent Test**: Bring about every kind of problem that `kiln health` knows, and change every setting that the terminal can change. Compare with the terminal, and with the files and events.

**Acceptance Scenarios**:

1. **Given** several factories, **When** the overview is opened, **Then** each is shown with its state, what it does and what waits, and leads to its own page.
2. **Given** a problem, **When** *Health* is opened, **Then** it shows what is broken, since when and what it affects. It can be acknowledged, or left for a time, and a bundle for support can be made after seeing what is in it.
3. **Given** a check that has not reported, **When** *Health* is opened, **Then** it says *unknown*, never *healthy*.
4. **Given** profile, egress, budget or routing, **When** the person changes one, **Then** they see before and after, confirm, and it applies from the next step and stands under *Changes*.
5. **Given** a model, **When** the person asks for a check, **Then** it is tried for real and the result is shown.
6. **Given** *Agents*, **When** it is opened, **Then** each role shows its instructions, its model, the version in use and what changed. It cannot be edited there.
7. **Given** a factory, **When** it is registered or retired, **Then** its files stay, and KILN says so.

---

### User Story 5 - Work with the team (Priority: P2, part 5)

A colleague proposes a change of the team roadmap. The engineer sees it in *Needs you*, reads what a signature would mean, and signs. They claim a feature and answer a request for a review.

**Why this priority**: A small team is KILN's main user since October. Half of the team's acts are in the terminal only.

**Independent Test**: With two workshops and a team repository on one machine, do every act of `kiln team` and `kiln roster` on the page, one side in the browser and the other in the terminal, and the other way round.

**Acceptance Scenarios**:

1. **Given** no team, **When** the page is opened, **Then** a person can found one or join one.
2. **Given** a team that this workshop does not trust yet, or whose rules changed, **When** the page is opened, **Then** it shows who and what would be trusted and the code to compare with a colleague, and nothing of the team counts before the person confirms.
3. **Given** a proposal, **When** it is opened, **Then** it shows the change, who signed and how many are missing. The person can sign it, and signs exactly what was shown.
4. **Given** claims and requests, **When** the page is used, **Then** they can be made, narrowed, answered, released and taken back.
5. **Given** a conflict when publishing or fetching, **When** it appears, **Then** both sides are shown, and the person chooses.
6. **Given** a role, **When** it is given or taken back, **Then** the page says what the person may do from then on, and asks once more. The last person who can decide cannot be removed.

---

### User Story 6 - Begin in the browser (Priority: P3, part 6)

A new user types `kiln init`. The browser opens. It checks the machine, proposes models, makes a first factory from a repository and starts the scan. They read the constitution KILN drafted, change a sentence and approve it. A second person only wants to understand an old codebase: they open it in *Explore*, look at the map and ask a question.

**Why this priority**: It is needed once for each person or product, and it can be done in the terminal until then. The release needs it.

**Independent Test**: On a fresh home, go from `kiln init` to the first Roadmap gate in the browser, for an existing repository and for an empty one, and interrupt every step once. Do every act of `kiln explore` on a prepared repository.

**Acceptance Scenarios**:

1. **Given** a new machine, **When** setup runs, **Then** every step says what it found and what it will write, can be interrupted, and goes on where it was.
2. **Given** a model that is missing, **When** setup proposes it, **Then** it is downloaded only after the person agreed to its name, source and size.
3. **Given** an existing repository, **When** a scan is started, **Then** its estimate is shown first, then how far it is, and at the end what was read, what was not, and what KILN could not answer.
4. **Given** a new product, **When** the person goes on, **Then** constitution, charter, design system, technology decisions and walking skeleton can each be drafted, read, changed and approved.
5. **Given** *Explore*, **When** a repository is opened, **Then** map, hot spots, tests, questions, traces and entries can be used, each statement leads to its place in the code, and nothing is written into the repository.
6. **Given** tests that a repository brings, **When** they are to be run, **Then** the commands are shown first and run only after a yes.

---

### Edge Cases

- **Two windows, or a window and the terminal, act on the same thing**: the second is told what changed, and nothing happens twice.
- **KILN is ended while a page is open**: the page says so, keeps what was typed, and goes on when KILN is back.
- **A factory is not running**: it is listed as such, and its record can still be read.
- **A factory is from an older version, or its store cannot be read**: the page says so for that one, and the others work.
- **Hundreds of features, rows or events**: lists stay quick and can be searched.
- **Text that a model, a colleague or a repository wrote** is on nearly every page: it is shown as text and never run.
- **A person without the right to do something** sees why, and the server refuses it as well.
- **The workshop has several people in its roster**: an act stands under the person who owns this workshop, as on Bench and Feed.
- **An act takes minutes**, such as a scan or a draft: the page says so, can be left, and shows how it went later.
- **A model writes a command or a setting into a draft**: it is not carried out by being shown.
- **Old decisions under `human@web`**: they stay as recorded.

## Requirements *(mandatory)*

### Functional Requirements

**True pages (part 1)**

- **FR-001**: No page that a real KILN serves MUST contain sample data. A check MUST fail when one does.
- **FR-002**: The designs with sample data MUST stay available for work on designs, and MUST NOT be reachable in a real factory.
- **FR-003**: All pages MUST share one frame with real factories, counts, state and memory. It MUST follow events and MUST NOT ask at intervals.
- **FR-004**: A page that is not built MUST NOT be in the menu, and MUST say so at its address.
- **FR-005**: Every page MUST have its own address that can be opened again and sent to oneself, and every built page MUST be reachable from the menu or from the page it belongs to.

**Rules for every act (all parts)**

- **FR-006**: An act in the browser MUST take the same way through KILN as in the terminal, with the same checks, rights, events and result.
- **FR-007**: What cannot be taken back, leaves the machine, costs money, or changes rights or policy MUST show exactly what will happen and MUST be confirmed once more. What was confirmed MUST be what is done; if it changed in between, KILN MUST show it again.
- **FR-008**: Every act MUST be recorded under the name of the person. The browser MUST NOT be able to choose that name.
- **FR-009**: A page MUST NOT ask for a workspace path, a key or an internal id. Where there is a choice, it MUST offer what exists.
- **FR-010**: No option of a decision MUST be selected beforehand, and none recommended, as today.
- **FR-011**: Text from people, models and repositories MUST be shown as text. Every page MUST have the protection that Knowledge, Bench, Feed and Concepts have.
- **FR-012**: A page MUST NOT show or accept the value of a key or password. It MAY say whether one is set, and how to set it.

**Deciding (part 2)**

- **FR-020**: *Needs you* MUST list everything that waits on the person, and each item MUST lead to the page where it is settled.
- **FR-021**: Every waiting gate MUST be possible to open at its own address, regardless of restarts and of other gates.
- **FR-022**: The brief MUST show its ten parts in readable form. Moves MUST appear only with the whole brief.
- **FR-023**: Every move with every option that the terminal has MUST be possible: note, target, and the settings of an approval at the Roadmap gate. So MUST more evidence, KILN's opinion, delegation and its end.
- **FR-024**: *Factory live* MUST show the running step, what comes next and an armed delegation, and MUST offer steering and the decision about risky calls.
- **FR-025**: *Records* MUST list the features of all factories that this workshop can read. A feature's record MUST be complete after any restart, and MUST show what left the machine and what it cost. Its integrity check MUST be possible.
- **FR-026**: *Coming back* MUST say what happened since the person was last there, what was recovered, and what was decided under a delegation. It MUST say plainly when nothing was decided for them.
- **FR-027**: Sending a feature back outside of its gate MUST be possible, as `kiln feature move` does.

**Roadmap and director (part 3)**

- **FR-028**: Everything that `kiln roadmap` can do MUST be possible on the Roadmap page, with proposals that wait, a comparison of two versions, and alternatives.
- **FR-029**: The planner's drafts and the director's questions MUST be usable from the pages they are about.

**Workshop (part 4)**

- **FR-030**: The overview MUST show all factories of the workshop. A factory MUST be possible to register and to retire.
- **FR-031**: *Health* MUST show the same signals as `kiln health`, with acknowledging, leaving for a time, and the support bundle.
- **FR-032**: Profile, egress, budget and routing MUST be changeable in *Models & policy*. A change that the terminal refuses, such as a weaker model for a judge, MUST be refused with the reason.
- **FR-033**: Checking a model, checking the settings, applying them, and what may leave the machine for concepts MUST be possible there. Files that a person edits MUST stay the source of the settings.
- **FR-034**: *Agents* MUST show roles, instructions, models and versions, for reading only.

**Team and people (part 5)**

- **FR-040**: Everything that `kiln team` can do MUST be possible on *Team space*, or on the page it belongs to.
- **FR-041**: Founding, joining and trusting MUST show who and what is trusted, and the code to compare. Nothing MUST be trusted by opening a page.
- **FR-042**: A signature MUST hold for exactly the text that was shown.
- **FR-043**: Giving and taking back a role MUST be possible on *People*, by the same rights as in the terminal.

**Beginning (part 6)**

- **FR-050**: Every step of `kiln init` and every check of `kiln doctor` MUST be possible in the browser, resumable and with the same files as a result.
- **FR-051**: Drafting, changing and approving constitution, charter, design system, product brief and technology decisions, and the walking skeleton, MUST be possible in the browser. Where concepts replaced the product brief, the page MUST lead there.
- **FR-052**: A scan MUST be possible to estimate, start, follow and correct.
- **FR-053**: A new screen, *Explore*, MUST offer everything that `kiln explore` can do. It MUST NOT write into the explored repository.
- **FR-054**: Nothing MUST be downloaded, and no command of a repository run, before the person agreed to exactly that.

**Kept complete**

- **FR-070**: One list MUST name every command and either its place in the browser or the reason why it has none. Only starting KILN, commands for scripts and repair of the record MAY have none.
- **FR-071**: A test MUST compare that list with the commands and pages that exist, and MUST fail when one is missing or leads nowhere.
- **FR-072**: What the terminal can do today MUST stay possible there.
- **FR-073**: Every page MUST be usable with the keyboard alone, on a narrow window, and in light and dark.

**Limits of this row**

- **FR-080**: This row MUST NOT add abilities to KILN's engine that the terminal does not have, among them pausing and aborting a step. It MUST NOT build Flows and Insights (r36), Hosts (r37), access from another machine (r37), or an editor for roles and flows.

### Key Entities

- **Place of a command**: one command, its page and act, or the reason why it has none.
- **Frame**: what every page shares: the factories, what waits, the state of the machine.
- **Visit**: when the person was last there, so that *Coming back* knows where to begin.
- **Confirmation**: what was shown, and that the person agreed to exactly that.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: On every page of a real factory, none of the names and numbers of the sample data is found.
- **SC-002**: All of the 33 groups of commands have a place in the browser or a stated reason, and each act of the list has a test that does it in the browser.
- **SC-003**: With ten waiting gates and a restart, all ten can be opened and decided in the browser.
- **SC-004**: For every act that both can do, browser and terminal leave the same files and events, apart from time and way.
- **SC-005**: No new decision is recorded as `human@web`.
- **SC-006**: A person goes from `kiln init` to the first Roadmap gate in under an hour, without typing another command.
- **SC-007**: No page asks for a path of a workspace, a key or an id.
- **SC-008**: Every act in the list of FR-007 is refused when what was confirmed is no longer what would be done.
- **SC-009**: Every page can be used with the keyboard alone, at 390 and at 1280 pixels.
- **SC-010**: With 1,000 features and 100,000 events every list opens in under two seconds.
- **SC-011**: Someone who has never used the terminal decides a gate, changes a budget and answers a colleague's request without help. A person has to try this.

## Assumptions

The author's own calls, open to change on review.

1. **The order of building** is part 1 to part 6, as written. Each part is a pull request of its own that a person merges.
2. **Designs come first in each part**, shown and approved before building, with the change to the charter that goes with them. The approved designs of r57 are the starting point. What they do not show, such as errors, empty pages, long lists, several gates and *Explore*, is new.
3. **The front page becomes the overview.** What stands on it today moves to pages of its own.
4. **The person's name** is the owner of the workshop, as on Bench, Concepts and Feed. Signing in with several people on one machine is not part of this row.
5. **No framework is added.** The pages of Knowledge, Bench, Feed and Concepts are the pattern.
6. **Commands that check KILN itself** (`kiln check` for its own source) are commands for scripts. `check model` and `check config` are not, and get a place.
7. **What a person sees in raw form today**, such as the full stream of the record, stays in the terminal's form there, and is readable in the browser.
