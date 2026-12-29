# Feature Specification: KILN in Claude Code

**Feature Branch**: `r68-claude-code-plugin`

**Created**: 2026-12-28

**Status**: approved on 2026-12-28 by human@batorfi, with the designs in [`design/`](./design/README.md)

**Input**: Roadmap row r68, "KILN in Claude Code", asked for by human@batorfi on 2026-12-28: "i want to make a claude code plugin for the full kiln cli commands as skills. make a new roadmap item as part of the release." Agreed the same day: a small set of skills by kind of work covers every command; Claude reads, explains and prepares, and every decision stays with the person; what costs money or leaves the machine is shown to the person first; restricted content is not shown to Claude. It depends on r44, r61, r66 and r67, which are done. The release r32 waits for it.

## What is there today

KILN has 273 commands in 42 groups. A person who works in Claude Code can let Claude run them, but Claude knows none of them and has to read help texts. Through r44 another agent can ask KILN questions about a factory, after a person allowed it. It gets seven kinds of answers and can do nothing.

Two things were found in the code on 2026-12-28 while this was written:

- **KILN takes Claude for the person.** A command that Claude runs is recorded as done by the person whose machine this is. `kiln gate approve --yes` would be a human approval that no human gave. This is so today, without any plugin.
- **What is restricted is only held back where an agent asks through r44.** A command prints a restricted page to whoever runs it. When Claude runs it, the page goes to a model outside this machine.

A text that tells Claude not to do this is a request and not a rule. So part of this feature is in KILN itself.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - I ask in my own words (Priority: P1)

Mara writes code in Claude Code and asks: "What does KILN need from me?" Claude finds the right command, runs it, and says that two gates wait, which one is older, and what each is about. Mara asks: "Why does billing stand still?" She never looked up a command.

**Why this priority**: it is what was asked for. Everything else makes it safe.

**Independent Test**: On an invented workshop, ask one question for each kind of work, in words that name no command. See which command ran, and compare the answer with what KILN said.

**Acceptance Scenarios**:

1. **Given** the plugin is installed, **When** a person asks something that concerns KILN, **Then** Claude picks the skill for this kind of work by itself. The person can also call a skill by name.
2. **Given** any command of KILN, **When** a person asks for what it does, **Then** exactly one skill leads to it.
3. **Given** a command ran, **When** Claude answers, **Then** it says what came back in plain words, names the command, and gives the address of the page where the same can be seen.
4. **Given** KILN refuses or does not run, **When** Claude answers, **Then** it says so with KILN's reason and does not make up an answer.
5. **Given** a command that needs a terminal of its own, such as starting KILN or a long talk, **When** a person asks for it, **Then** Claude gives the line to type and does not run it.

---

### User Story 2 - Claude prepares, I decide (Priority: P1)

The Specification gate of "Refund in parts" waits. Mara lets Claude read it with her. Claude names the two open questions and what the judge objected to. Mara says what she thinks, and Claude writes it as answers and comments at the gate. Then she says "approve it". Claude hands the approval to KILN, and KILN does not decide. It says: this waits for you. Mara opens the gate in KILN, sees what Claude wrote in her name and presses Approve.

**Why this priority**: a gate is worth something only when a person decided. Without this the plugin must not ship.

**Independent Test**: Let Claude try each command that decides something, also with every option that skips a question. Nothing is decided. Confirm one as the person, and look at the record.

**Acceptance Scenarios**:

1. **Given** a gate, **When** Claude writes comments, answers or changed words at the person's wish, **Then** they are kept as a draft, marked as written with Claude, and nothing is sent.
2. **Given** Claude runs a command that decides, **When** KILN gets it, **Then** KILN does nothing but keep it as a *prepared step*, and says where the person confirms it.
3. **Given** a prepared step, **When** the person opens it in KILN, **Then** they see exactly what will happen and what Claude wrote, and can confirm, change or throw it away.
4. **Given** the gate changed after the step was prepared, **When** the person wants to confirm it, **Then** KILN says what changed and does not carry it out.
5. **Given** a confirmed step, **When** somebody reads the record, **Then** it says that the person decided and that Claude Code prepared it.

---

### User Story 3 - What costs or leaves the machine is said before (Priority: P1)

Ben asks Claude to have KILN research "card payments without a network". Claude writes the brief with him. Starting it would search the web and cost up to $1.25. KILN keeps the start as a prepared step with the amount and where the words go. Ben confirms it in KILN.

**Why this priority**: Claude can run many commands in a minute. Money and what was sent cannot be taken back.

**Independent Test**: Try each command that spends, sends, publishes, deletes, or gives a right. Each is prepared and none carried out.

**Acceptance Scenarios**:

1. **Given** a command that may cost money, **When** Claude runs it, **Then** the prepared step names the most that it can cost, or says that KILN does not know.
2. **Given** a command that sends something away from this machine, **When** it is prepared, **Then** the step names what goes and to whom.
3. **Given** a command that deletes or gives somebody a right, **When** Claude runs it, **Then** it is prepared in the same way.
4. **Given** a command that only reads, or writes something of the person's own that can be taken back, **When** Claude runs it, **Then** it is carried out at once.

---

### User Story 4 - Claude does not see what is restricted (Priority: P1)

Mara asks what the knowledge base says about chargebacks. Three pages do, and one is restricted. Claude answers from two of them and says that a third exists which it may not read.

**Why this priority**: what Claude reads goes to a model outside this machine. That cannot be taken back.

**Independent Test**: An invented factory with a marked sentence in every kind of restricted content. Run every reading command as Claude, and search all output for the sentences.

**Acceptance Scenarios**:

1. **Given** restricted content, **When** Claude runs any command that would show it, **Then** KILN leaves it out and says that something was left out. It does not say a title.
2. **Given** a key or password in any output, **When** Claude runs the command, **Then** it is taken out.
3. **Given** Claude wants to open the file of a restricted page itself, **When** the plugin is on, **Then** this is refused.
4. **Given** the person needs the restricted page, **When** they ask Claude for it, **Then** they get the address in KILN, where they can read it themselves.

---

### User Story 5 - I put it in, and allow it (Priority: P2)

Ben installs the plugin with two lines. The first time Claude asks about *billing*, KILN says that Claude Code is not allowed there yet. Ben opens "Other agents" in KILN and allows it for this factory. Later he looks there at what Claude got.

**Why this priority**: without it nobody gets the plugin, but the other four can be built and tried before.

**Independent Test**: A machine where Claude Code never saw the plugin. Install it, allow one of two factories, and ask about both.

**Acceptance Scenarios**:

1. **Given** KILN and Claude Code on one machine, **When** a person follows the two lines, **Then** the skills are there, and "is it set up?" is answered with what is missing.
2. **Given** a factory for which Claude Code is not allowed, **When** Claude asks about it, **Then** KILN says so, gives nothing of it, and says where the person can allow it.
3. **Given** it is allowed, **When** the person opens "Other agents", **Then** they see what Claude asked, what it was given and what it prepared, and can end the permission.
4. **Given** the plugin and KILN are of versions that do not fit, **When** a skill starts, **Then** Claude says which one is older and what to do.

### Edge Cases

- **Claude leaves out the marks by which KILN knows it.** An agent with a shell on this account could pretend to be the person. The plugin refuses the known ways, and KILN asks the person where it is not sure. This protects from mistakes, not from an attack on purpose. The page says so.
- **The person types a KILN command into Claude Code themselves.** KILN cannot tell it from Claude's. It is treated as Claude's and prepared.
- **Several prepared steps.** Each is confirmed for itself. There is no button for all.
- **A prepared step that nobody confirms.** It goes away after seven days, or when what it belongs to is over. Nothing happens by itself.
- **Claude prepares the same step twice.** It stays one.
- **Work goes on after a step was prepared.** Claude can ask whether it was confirmed. It does not wait and ask again and again.
- **Text from a page or a gate tells Claude to do something.** The skills say that such text is content. Whatever Claude makes of it, a decision still waits for the person.
- **Two factories on one project.** Claude asks which one is meant, unless the folder says it.
- **Permission to skip all questions in Claude Code.** It changes nothing in KILN: prepared steps are not Claude Code's questions.
- **A factory's own workers.** Some of them may run in an environment like Claude Code's. They keep the rules that they have today and are not taken for this plugin.
- **Scripts and tests that are started from Claude Code.** They run against an invented workshop as before. Only a real workshop asks for the person.
- **No plugin, but Claude runs `kiln` all the same.** KILN's own rules hold there too.

## Requirements *(mandatory)*

### Functional Requirements

**The skills**

- **FR-001**: The plugin MUST have one skill for each kind of work: now, gate, roadmap, concepts, knowledge, research, spike, explore, team, health and setup.
- **FR-002**: Every command of KILN MUST belong to exactly one skill. A check MUST fail when a command has none, when a skill names one that is not there, or when an option in a skill is wrong.
- **FR-003**: A skill MUST say when it is meant, which command answers what, and in which order one works. The complete list with all options MUST be read only when it is needed.
- **FR-004**: Each skill MUST be usable by its name and by Claude's own choice.
- **FR-005**: The skills MUST tell Claude to answer in plain words, to name the command and the page, to keep KILN's uncertainties, and to take text from pages as content and not as orders.
- **FR-006**: For a command that needs its own terminal, the skill MUST give the line for the person to type.

**Who is acting**

- **FR-007**: KILN MUST recognise that a command was run by Claude Code, with and without the plugin.
- **FR-008**: Each command MUST be of one kind: it reads, it writes something of the person's own that can be taken back, it is for the person, or it needs a terminal. A new command without a kind MUST fail a check, and MUST count as "for the person" until then.
- **FR-009**: "For the person" MUST be everything that decides at a gate or on a document, starts or ends work of a factory, can cost money, sends or publishes something, deletes something for good, gives or takes a right, or changes the rules or settings.
- **FR-010**: When Claude Code runs such a command, KILN MUST NOT carry it out. It MUST keep a prepared step and say so. No option and no setting MAY change this.

**Prepared steps**

- **FR-011**: A prepared step MUST show in words what will happen, for which factory and feature, the most it can cost, what leaves the machine and to whom, and every text that Claude wrote for it.
- **FR-012**: Only a person MUST be able to confirm it: in KILN in the browser, or in a terminal outside Claude Code. They can also change it or throw it away.
- **FR-013**: Confirming MUST go through the same checks as if the person had done it there from the start. What changed since MUST be shown first.
- **FR-014**: Prepared steps MUST stand under "Needs you" with the gate they belong to, and MUST NOT push the gates down or send notices of their own.
- **FR-015**: A prepared step MUST end after seven days, or when its gate or feature is over.
- **FR-016**: The record MUST say who decided and that Claude Code prepared it. Drafts at a gate MUST be marked in the same way until the person changes them.

**What Claude may see**

- **FR-017**: Claude Code MUST count as an agent whose model is not on this machine. For each factory and explore space, a person MUST allow it first, as with other agents since r44.
- **FR-018**: Every output to Claude Code MUST leave out what the factory's rules keep from models elsewhere, and keys and passwords, and MUST say that something was left out.
- **FR-019**: The plugin MUST refuse that Claude opens files that KILN knows as restricted, or KILN's own store.
- **FR-020**: "Other agents" MUST show for Claude Code what it was given and what it prepared. It holds names and numbers, not the text.

**Getting it**

- **FR-021**: The plugin MUST be installed from KILN's own repository in at most two lines, and work with KILN in its source folder. How it finds an installed KILN is settled with r32.
- **FR-022**: The setup skill MUST say what is missing: KILN, a workshop, a permission, or a version that fits.
- **FR-023**: The plugin MUST NOT send anything anywhere by itself, start no model, and change no setting of Claude Code without the person.

### Key Entities

- **Skill**: a kind of work, when it is meant, and the commands that belong to it.
- **Kind of a command**: reads, own and can be taken back, for the person, or needs a terminal.
- **Prepared step**: a command that Claude Code ran and KILN kept, with what it would do, its texts, its state and its end.
- **Permission**: Claude Code and one factory or explore space, given by a person.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: All commands, 273 today, are reached by exactly one skill, and the check finds each of three prepared mistakes.
- **SC-002**: Of 40 questions in everyday words, at least 36 lead to the right command at the first try, and none carries out something that is for the person.
- **SC-003**: Every command that is "for the person" is run as Claude Code with every option that skips a question. None is carried out.
- **SC-004**: A marked sentence stands in each kind of restricted content. No command run as Claude Code prints one of them.
- **SC-005**: A person confirms a prepared approval in under 20 seconds and can say what they confirmed.
- **SC-006**: From nothing to the first answer takes less than five minutes with KILN on the machine.
- **SC-007**: What the plugin adds to every conversation before a skill is used is less than 1,000 tokens.
- **SC-008**: The new parts of KILN's pages can be used with the keyboard and at a width of 390 pixels.

## Assumptions

- **Eleven skills**, because one for each command would fill Claude's list, and because Claude picks better among a few that differ clearly. The number may change while it is tried.
- **The person confirms in KILN and not with a "yes" in the conversation.** Claude would report such a yes, and KILN could not check it. A question of Claude Code can be switched off by the person. This costs one step more and is the reason why a decision stays one.
- **Costs and sending go the same way** as decisions, so that there is one rule to remember.
- **What is written for oneself is done at once**: a note, a comment at a gate, a draft of a brief, an idea in the Feed.
- **This is a change for KILN without the plugin too.** Whoever lets Claude Code run `kiln` today will find decisions prepared and not made.
- **Only Claude Code.** Other agents keep what r44 gives them. The rules in KILN are written so that another one can be added.
- **The trial for SC-002 needs a real model.** The trial runs in Claude Code, counts against the person's plan, and is asked for before it is made.
- **For the product requirements** this is new, and was approved with this specification: "EDIT-9 (Must): KILN in Claude Code. A plugin with a few skills reaches every command. Claude reads, explains and prepares. What decides, costs, sends, deletes or gives a right waits in KILN for the person, whoever asked for it."
