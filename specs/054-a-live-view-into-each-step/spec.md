# Feature Specification: A live view into each step

**Feature Branch**: `r69-live-view`

**Created**: 2026-12-29

**Status**: approved by human@batorfi on 2026-12-29, with the designs in [`design/`](./design/README.md)

**Input**: Roadmap row r69, "A live view into each step", asked for by human@batorfi on 2026-12-29 during the first real feature: "it would be nice to peek into what is going on insite each gate's internal activitis like a live view", and "make it part of the release". It depends on r36 and r63, which are done. The release r32 waits for it.

## What is there today

While KILN works, the page Now says one sentence: "writes the requirements, for 2 min 10", with the role, the model and where it runs. While a feature is built, it lists the tasks. A person can write a word to the step. After a feature, r36 shows a trace: which step used which tool, when, and for how long, and never what was asked or answered.

Three things were seen in the rehearsal of 2026-12-29 or in the code while this was written:

- **Nobody can see inside.** A step of eight minutes looks the same whether it goes well or has gone the wrong way in its first minute. The person finds out at the gate, after it was paid for.
- **Limits come without a warning.** A plan was lost because the reply grew too long, and the next try ran into the limit of time. A worker stopped after its 60 replies although its tests were complete.
- **A word to a step gets no answer.** The page says "The step will read it", and never whether it did.

KILN asks a model and waits for the whole reply. What is written on the way is there, and is thrown away unseen. To show it, no model has to be asked anything more.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - I watch a step at work (Priority: P1)

The specification of "Retry a failed card payment" is being written. Mara presses "Watch it" on the page Now. She sees what the step was given, that it read the approved concept and searched the code for "payment", and the third requirement growing word by word. After a minute she closes the page. The step never noticed.

**Why this priority**: it is what was asked for. Everything else stands on it.

**Independent Test**: Run a feature with played models. Open each kind of step, and compare what the view shows with what the step really read, wrote and ran.

**Acceptance Scenarios**:

1. **Given** a step runs, **When** a person opens it from Now, from the gate it works for or from the terminal, **Then** they see from its beginning what it was given, what it read, searched and changed, and what it writes at this moment, each with its time.
2. **Given** a step writes a document, **When** the next words come, **Then** they stand in the view within two seconds, as text in the document's form.
3. **Given** a worker changes a file, **When** the change is made, **Then** the view shows which lines went and which came.
4. **Given** KILN runs a command for the step, **When** it ends, **Then** the view shows the command, whether it passed, and the end of its output.
5. **Given** the model gives a short account of its thinking, **When** the step thinks, **Then** the view shows the account, marked as such. **Given** it gives none, **Then** the view says that the model is thinking, for how long, and that this model does not say about what.
6. **Given** the person scrolled back to read, **When** something new comes, **Then** the text under their eyes stays where it is, and a button says how much is new.

---

### User Story 2 - I am warned before it runs into a limit (Priority: P1)

The worker is at reply 48 of 60 in task 7. The view says so, and the page Now carries a warning. Ben opens it, sees that the tests pass and that the worker polishes names, and writes: "This is good enough, finish." The worker finishes at reply 51.

**Why this priority**: in the rehearsal, limits that nobody saw coming cost the most money and time.

**Independent Test**: Bring a played step near each limit: replies, time, money, and the length of a reply. See the warning before the limit, and what the step was told.

**Acceptance Scenarios**:

1. **Given** a running step, **When** a person watches it, **Then** they see how many of its replies, how much of its time and how much of the feature's money it has used, and how much there is.
2. **Given** four fifths of a limit are used, **When** the step goes on, **Then** the view and the page Now say which limit it is and what happens when it is reached.
3. **Given** a worker or writer has used four fifths of its replies, **When** its next reply is asked for, **Then** the step itself is told how many are left, so that it can finish.
4. **Given** the limit is that of the feature's money, **When** the warning stands, **Then** the person can raise it there, before anything stops.
5. **Given** a step ended at a limit, **When** the person opens it, **Then** the view shows what it did last and which limit ended it.

---

### User Story 3 - I say a word, or stop it (Priority: P1)

Mara sees the worker build a second way to ask the bank, though there is one in `src/bank.ts`. She writes: "Use the one in src/bank.ts." The view says "waits for its next reply", and 20 seconds later "read at 14:32". She sees what the worker does with it.

**Why this priority**: seeing a mistake without being able to do something about it is no help. Saying a word is possible today, but blind.

**Independent Test**: Say a word to a played writer and worker, at each moment of a reply. See when it was read. Stop each, and look at what is kept.

**Acceptance Scenarios**:

1. **Given** a step that is no judge, **When** a person says a word, **Then** the view shows it as waiting, and as read with the time once the step got it.
2. **Given** the step ended before it could read the word, **When** it ends, **Then** the view says that the word was not read, and offers to take it along to the gate as a comment.
3. **Given** a running step, **When** a person stops it and confirms, **Then** nothing more is asked of the model, what was written and committed is kept, and the feature stands still with the same ways on as after any stop.
4. **Given** a reply was under way when it was stopped, **When** KILN counts the money, **Then** it says that this reply may still be paid for.

---

### User Story 4 - I watch a judge without disturbing it (Priority: P1)

The code reviewer reads. Ben sees which files it has read and which rules it was given. There is no field to write in, and the view says why. When it has decided, he reads how it came to its two findings.

**Why this priority**: a judge is worth something only when nobody leans on it. The view must not make that weaker.

**Independent Test**: Watch each judge with played models. Look for any way to say something to it, and for its words before it has decided.

**Acceptance Scenarios**:

1. **Given** a judge works, **When** a person watches it, **Then** they see what it was given, what it reads and what KILN ran for it, and not what it writes or thinks.
2. **Given** a judge has decided, **When** the person opens it, **Then** its words, its account of its thinking where there is one, and its verdict stand there.
3. **Given** a judge works, **When** anybody tries to say something to it, in any way, **Then** KILN refuses.
4. **Given** a person stops a judge, **When** it is asked again, **Then** it begins from nothing, and the record says that it was stopped and by whom.

---

### User Story 5 - I look at it again afterwards (Priority: P2)

At the Work plan gate Mara wonders why the plan leaves out the refund. She opens the step that wrote it and goes through it: it read the concept, and never opened `src/refund.ts`. She sends the plan back with that in her comment.

**Why this priority**: most people are not there while KILN works. But a view that only plays live already helps.

**Independent Test**: Finish a feature with played models. Open each step from its gate and from the record, and compare it with what was shown live.

**Acceptance Scenarios**:

1. **Given** a finished step, **When** a person opens it from a gate, the record or the trace, **Then** the same view shows it from beginning to end, and they can go to any moment of it.
2. **Given** a step was tried more than once, **When** it is opened, **Then** each try can be chosen, with the reason why it ended.
3. **Given** the time to keep it is over, **When** the step is opened, **Then** the view shows the names, times and numbers that r36 keeps, and says since when the text is gone.
4. **Given** a person sets how long the text is kept, **When** they shorten it, **Then** KILN says what will be deleted, and deletes it after they confirm.

---

### User Story 6 - It gives nothing away (Priority: P1)

The researcher reads a restricted page on this machine. The view says "read a restricted page" without its name or text. A test prints something that looks like a key, and the view shows that it was left out.

**Why this priority**: the view shows more than KILN ever showed, and it keeps it for a while. It must not become the place where secrets lie open.

**Independent Test**: Put a marked sentence into each kind of restricted content and a made-up key into a file, an output and a reply. Search the view, the terminal and the files on the disk for them.

**Acceptance Scenarios**:

1. **Given** a step reads something restricted, **When** a person watches, **Then** they see that it happened, and neither the name nor the text.
2. **Given** a step that has read something restricted, **When** it writes, **Then** its words are not shown live. The document is read at the gate, under the rules that hold there.
3. **Given** something that looks like a key or password, **When** it would be shown or kept, **Then** it is left out first, also when it arrives in two halves.
4. **Given** the text of a step is kept, **When** somebody looks for it, **Then** it lies only on this machine, readable only for this account, and in no backup, trace export or team space.

### Edge Cases

- **The view is opened in the middle.** It shows the step from its beginning, not from now.
- **The connection breaks, or the computer sleeps.** The view says so, and goes on where it was. Nothing is missing in between.
- **KILN stops in the middle of a step.** The step begins its last reply again, as today. The view shows the broken reply as broken, and the new one under it.
- **Several people or windows watch.** Each sees the same. The step is asked nothing for any of them.
- **A model that does not give its words before the reply is complete.** The view says "the reply comes as a whole", and shows it then.
- **Very much text.** A long output or file is shown in part, with its length and a way to all of it.
- **Text that looks like a page or a command.** It is shown as text and never carried out.
- **The disk is full.** The step goes on. The view says from when on nothing was kept.
- **Several steps at once.** Each has its own view, and Now lists them.
- **Claude Code asks for it.** It gets what any command gives it since r68: without restricted content and keys, and only after permission. Saying a word or stopping a step is prepared for the person.

## Requirements *(mandatory)*

### Functional Requirements

**Watching**

- **FR-001**: Every step of a feature MUST have a view: research, writing, building, repairing, judging, and the commands that KILN runs itself.
- **FR-002**: The view MUST be reached with one press from Now, from the gate that the step works for, from the record and from the trace, and with one command in the terminal.
- **FR-003**: It MUST show in order of time: what the step was given, each file and page it read, each search with the number of finds, each change to a file with the lines, each command with its result, each reply, and each word of a person.
- **FR-004**: What a step does MUST stand in the view within two seconds, and words while they are written.
- **FR-005**: The model's account of its thinking MUST be marked as the model's own, folded, and shown only where the model gives it for being read.
- **FR-006**: New things MUST NOT move the text that a person reads. "Follow" MUST be a choice that can be seen and changed.
- **FR-007**: Watching MUST NOT ask anything of a model, change what a step is told, or slow it down in a way that can be measured.

**Limits**

- **FR-008**: The view MUST show the replies, the time and the money used, each with its limit.
- **FR-009**: At four fifths of a limit KILN MUST warn in the view and on Now, once for each limit. It MUST NOT send a notice outside KILN for it.
- **FR-010**: A writer or worker MUST be told at four fifths of its replies how many are left. This changes what a step is told, whether or not somebody watches.
- **FR-011**: The limit of a feature's money MUST be changeable before it is reached.

**Saying and stopping**

- **FR-012**: A word to a step MUST show its state: waiting, read with the time, or not read.
- **FR-013**: A person who may say a word today MUST be able to stop a step, after one confirmation that says what is kept and what may still be paid.
- **FR-014**: A stop MUST be recorded with the person's name, and leave the feature with the ways on that every stop has.

**Judges**

- **FR-015**: While a judge works, its words and its account of its thinking MUST NOT be shown to anybody. After its decision they MUST be.
- **FR-016**: No view MUST offer a way to say something to a judge, and KILN MUST go on refusing it.

**Keeping**

- **FR-017**: The text of a step MUST be kept for 14 days after its end, unless a person sets another time: from "only while it runs" to 90 days, for each factory.
- **FR-018**: It MUST lie on this machine only, apart from the record. No gate, decision, measure or backup MAY depend on it. What r36 promised about its trace stays true.
- **FR-019**: Restricted content and what looks like a key MUST be left out before anything is shown or kept. The words of a step that has read something restricted MUST NOT be shown live or kept.
- **FR-020**: Everybody who may read a feature MAY watch its steps. A person who may only look MUST NOT see the field for a word or the button to stop.

**Everywhere**

- **FR-021**: The browser and the terminal MUST show the same content. The terminal MUST be able to follow a step and to print a finished one.
- **FR-022**: Movement MUST mean that KILN works, as elsewhere, and stand still for a person who asked for less motion. A screen reader MUST NOT be flooded: it hears each new line of the course, and not each word.

### Key Entities

- **Course of a step**: everything it did, in order: given, read, searched, changed, ran, wrote, was told.
- **Try**: one run of a step, with its beginning, its end and the reason for it.
- **Used and limit**: replies, time and money of a step, and the length of a reply.
- **Word to a step**: its text, who said it, and whether and when it was read.
- **Time to keep**: how long the text of steps stays on this machine, for each factory.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: In a feature with played models, every file read, search, change and command of every step stands in the view, in the right order, and nothing else does.
- **SC-002**: From something that a step does until it stands on the screen it takes at most two seconds, in 95 of 100 cases, with three steps at work.
- **SC-003**: The same feature costs the same with the view open and closed: the same requests, with the same content.
- **SC-004**: With the view open the steps take at most 2 in 100 longer.
- **SC-005**: A marked sentence in each kind of restricted content and a made-up key in five places appear neither on a screen, nor in a terminal, nor in a kept file.
- **SC-006**: A judge's words appear in no view before its decision, tried for each of the judges.
- **SC-007**: Each of the four limits is announced before it is reached. A played worker that is told ends before its last reply.
- **SC-008**: A person who opens a running step can say in 30 seconds what it does, whether it is near a limit, and how to stop it.
- **SC-009**: KILN killed at any moment of a step loses no more of the view than the last two seconds, and the step goes on as today.
- **SC-010**: All screens work with the keyboard alone and at a width of 390 pixels, in light and dark.

## Assumptions

- **A judge's words wait until it has decided.** The roadmap row says that a person sees how it decided "once it has decided". A person who reads half a verdict might stop the judge because of it.
- **Stopping a judge is possible**, because a person must be able to stop what costs money. The record shows it, and the judge starts anew.
- **Four fifths** is a first value for the warning. It can change while it is tried.
- **14 days**, because a feature takes days and not weeks. The tools of r36 stay 90 days, since they hold no text.
- **Telling a step how many replies are left is the one change to what a model reads.** It is said to every step, watched or not, so that watching changes nothing.
- **Only steps of a feature.** Questions to the knowledge base, research on the bench, spikes and the first roadmap have pages of their own. They may follow.
- **No new model, service or program** is needed, and nothing leaves the machine that does not leave it today.
- **A trial with a real model** shows whether the accounts of thinking help. It is asked for before it is made, with its cost.
- **For the product requirements** this is new. Approved with this specification: "OBS-7 (Should): **A live view into each step.** A person watches what a running step reads, writes, changes and runs, is warned before a limit, says a word to it and sees when it was read, or stops it. Judges can be watched, and their words are read after they have decided. It asks nothing of a model. The text stays on this machine for as long as a person has set."
