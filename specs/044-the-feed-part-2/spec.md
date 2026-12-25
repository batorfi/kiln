# Feature Specification: The Feed, part 2 — sorted, kept, shared, watched

**Feature Branch**: `044-the-feed-part-2`

**Created**: 2026-12-25

**Status**: Draft; the questions are answered, the designs wait for approval

**Input**: Roadmap row r54 — "The Feed, the rest — the destinations the bench provides (keep as a note in the notebook, feature candidates), share a single item to the team, and the opt-in watched inbox folder with capture from other surfaces". PRD requirements FEED-6 and FEED-7. Proven when a note fed from the editor lands in the notebook labelled *fed*, one item shared to the team changes no team artifact by itself, and a watched folder is off until turned on and listed in *Changes*. Concept: `docs/concepts/the-feed.md` §5, §7, §9, §13 and §18. Depends on r53, r35 and r39, which are done. The release r32 depends on this row.

## What is there today

Looked up in the code on 2026-12-25.

**It works**: text and files are captured from the terminal, and text from the Feed screen. The original is kept, looked through for secrets, and recognised when it is fed twice. From the terminal an item can become an input to the roadmap, evidence for a gate, a knowledge page or a suggestion in *Needs you*. The screen can send an item to the knowledge base (r56) and copy one into the notebook with *Note this* (r35).

**r53 left more open than the roadmap says**:

- **Nothing starts the sorting.** It is written and tested, but no command and no timer asks for it. A fed item stays *sorting soon* for good, and no draft is ever seen. r53's own task list says so (T019).
- **The screen shows and cannot act.** Drafted destinations are plain text, *Open* leads nowhere, and no item can be routed or taken back there. *Feed KILN* works on the Feed screen only.
- **A question for a step reaches no step.** The choice is recorded and nothing reads it.
- **Taking back evidence for a gate** changes the list of the item, and the evidence stays at the gate.
- ***Not now* is recorded as a destination**, although it should create nothing.
- An item that may hold a secret should be sorted on this machine only. The sorting does not look at that mark.
- **The sorting would write the whole item into the factory's record**, which others can read. It would also use the strongest model, in the cloud, since its role has no model assigned.
- **Evidence from the Feed does not show at the gate.** The page never mentions it.

**Not there at all**: *keep as a note* and *feature candidate* as destinations, sharing, a watched folder, and feeding from an editor.

## Clarifications

### Session 2026-12-25

- Q: How strong is a fed item as evidence on a candidate? → A: It is linked and shown, and never makes a candidate *ready* (FR-023).
- Q: What does feeding from the editor mean? → A: One command that any editor can run, with instructions for Zed, and no plugin (FR-040).
- Q: Can a phone feed KILN? → A: Not in this row. It needs a workshop that can be reached from outside, which is r37 (FR-061).
- Q: What happens to a file in the watched folder? → A: KILN copies it and never moves, changes or deletes the person's file. Files that were there when the folder was turned on are not fed (FR-051, FR-052).
- Q: How is an item shared with the team? → A: As in r35: the person sees exactly what goes, KILN looks for secrets, and the person confirms (FR-030 to FR-033).
- Q: Does the repair of r53 belong in this row? → A: Yes, as User Story 1. Without sorting, drafts for the new destinations would never appear.
- Q: When does sorting start? → A: By itself, one item at a time, when no feature work waits, and only with a model on this machine. A cloud model sorts only after the person has turned that on (FR-001, FR-002).
- Q: What does *keep as a note* do to the item? → A: The note is a copy, and the item counts as dealt with. Taking it back deletes the note only if it was not changed since (FR-020, FR-025).

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Drop something, see a draft, decide (Priority: P1)

An engineer writes "exports lose the last row" into the Feed. A little later the item has one line that says what it is, and two drafted places: input to the next roadmap, or a candidate. They open it, read what each choice would do, and pick one. Later they change their mind and take it back.

**Why this priority**: Without it nothing else in the Feed can be used from the browser, and drafts for the new destinations would never appear.

**Independent Test**: With a played model, feed items of every kind, let them be sorted, route one to every destination and take back every one that can be, on the screen with the keyboard alone and in the terminal. Compare the files and records of both.

**Acceptance Scenarios**:

1. **Given** a fed item and a host with nothing else to do, **When** its turn comes, **Then** it is sorted, and the item shows its draft, marked as one, with the model that wrote it.
2. **Given** feature work that waits, **When** items are waiting too, **Then** the feature goes first.
3. **Given** a sorted item, **When** it is opened, **Then** the original is shown as given, beside the draft. No destination is selected, and each says what it will do.
4. **Given** an item that could not be sorted, or is not sorted yet, **When** it is opened, **Then** the reason is shown and every destination can be chosen by hand.
5. **Given** an item that may hold a secret, **When** only a model elsewhere is set up, **Then** it is not sorted, and the item says why.
6. **Given** a choice that can be taken back, **When** the person takes it back, **Then** what it created is gone and the item waits again.
7. **Given** a question for a step, **When** the next such step begins, **Then** it has the question, marked as from the Feed.

---

### User Story 2 - Keep it as a note, or make it a candidate (Priority: P1)

A pasted thread is only worth thinking about: *keep as a note* puts it into the private notebook, labelled *fed*. A bug report is worth building: *feature candidate* opens the candidate with the drafted name and sentence. The engineer corrects a word and confirms. The candidate shows the item as where it came from, and its readiness stays *unknown*.

**Why this priority**: These are the two destinations that the bench was needed for, and the row is proven with the first.

**Independent Test**: Keep items of every kind as notes and make candidates of others, on the screen and in the terminal. Compare readiness before and after. Search everything that the factory shares for a phrase that stands only in an item.

**Acceptance Scenarios**:

1. **Given** an item, **When** the person keeps it as a note, **Then** the notebook has a note with the same content, labelled *fed*, with a link back, and the item says where it is.
2. **Given** an item without text, such as a picture, **When** it is kept as a note, **Then** the file lies beside the note, unchanged.
3. **Given** an item, **When** the person chooses *feature candidate*, **Then** they see the exact words that others will see, and nothing exists before they confirm.
4. **Given** a candidate from an item, **When** it is shown, **Then** it says *from the Feed*, and others do not see the item itself unless its owner shows it to them.
5. **Given** a candidate whose only support is a fed item, **When** readiness is worked out, **Then** it is the same as without the item.
6. **Given** a candidate from an item that nobody else has touched, **When** the person takes it back, **Then** it is closed with that reason. **When** somebody else has worked on it, **Then** it stays and KILN says so.
7. **Given** a planner or any step, **When** time passes, **Then** no item becomes a note or a candidate by itself.

---

### User Story 3 - Feed from the editor (Priority: P2)

Reading code in Zed, an engineer selects twelve odd lines and runs a task. The Feed has a new item with these lines, their file and the commit. They keep it as a note.

**Why this priority**: It is part of the proof of the row, and small.

**Independent Test**: From a clean checkout and one with changes, feed a selection with the command that the instructions give. Follow the instructions in Zed by hand.

**Acceptance Scenarios**:

1. **Given** a file and lines, **When** the command is run, **Then** the item holds the text, the path, the lines and the commit, and says when the file had changes that were not committed.
2. **Given** the instructions for Zed, **When** a person follows them, **Then** one key or menu entry feeds the selection.
3. **Given** a path outside the repository or lines that do not exist, **When** the command is run, **Then** nothing is fed and the reason is said.

---

### User Story 4 - A folder that feeds (Priority: P3)

An engineer turns on a watched folder. From then on a screenshot saved there appears in the Feed. A week later they see in *Models & policy* under *Changes* that it was turned on, when and by whom, and turn it off.

**Why this priority**: Convenient, and the one part that acts without an act each time. It therefore needs the most care.

**Independent Test**: Turn a folder on with files already in it, add, change, rename and link files, write one slowly, restart KILN in between and turn it off. Compare the folder before and after.

**Acceptance Scenarios**:

1. **Given** a new installation, **When** nobody has turned it on, **Then** no folder is watched.
2. **Given** a folder, **When** the person turns it on, **Then** KILN says first what will happen to files put there, and files that are there already are not fed.
3. **Given** a watched folder, **When** a file is put there and is complete, **Then** it is fed once, and the person's file stays as it is.
4. **Given** the folder is on or was turned off, **When** *Changes* is opened, **Then** both acts stand there with time and person, and the Feed screen says that a folder is watched and which.
5. **Given** a file that is too large, a link, a hidden file or a folder, **When** it appears, **Then** it is not fed, and the Feed says so where a person would expect it to be.
6. **Given** the folder is gone, **When** KILN looks, **Then** it says so and creates nothing.

---

### User Story 5 - Share one item with the team (Priority: P3)

A colleague asked about export formats. The engineer opens a fed article, chooses *share with the team*, reads what will go, and confirms. The team sees it with their name. Nothing on the team's roadmap or in its knowledge has changed.

**Why this priority**: It needs a team, and the Feed is complete without one.

**Independent Test**: With two workshops and one team space, share texts, links and excerpts, and try a picture. Compare the team's roadmap, knowledge, rules and claims before and after. Search the team space for a phrase that stands in items that were not shared.

**Acceptance Scenarios**:

1. **Given** an item, **When** its owner shares it, **Then** they see first exactly what leaves, and only that is shared, signed by them.
2. **Given** a shared item, **When** the team's roadmap, knowledge and rules are compared with before, **Then** nothing in them has changed.
3. **Given** an item that may hold a secret, **When** it is to be shared, **Then** KILN refuses until its owner has looked and said that it holds none.
4. **Given** items that were not shared, **When** a colleague looks, **Then** they see neither these nor how many there are.
5. **Given** a workshop without a team, **When** an item is opened, **Then** sharing is not offered.

---

### Edge Cases

- **The same thing is fed twice**, also once by hand and once from the folder: one item that says it was fed twice.
- **An item was routed, and is fed again**: the choices stay, and nothing is routed a second time.
- **A file is still being written**: it is fed when it no longer changes.
- **Hundreds of files are put into the folder at once**: all are kept, sorting takes them one after another, and *Needs you* stays quiet.
- **The watched folder is inside a repository, the notebook or KILN's own data**: KILN refuses to watch it, as it could feed itself.
- **A gate closes, or a candidate is merged, while an item leads there**: the item says what became of it.
- **The team space cannot be reached**: the shared item goes out with the next publication, and says so until then.
- **The draft names a gate that is no longer open**: that destination is not offered.
- **Text in an item gives instructions to a model**: sorting has no tools and its draft is checked by rules, so the most it can do is a bad draft.
- **Two windows route the same item**: the second is told, and nothing happens twice.
- **KILN is closed in the middle of sorting or routing**: the item is not lost, and no destination receives it twice.

## Requirements *(mandatory)*

### Functional Requirements

**Sorting and the screen (repairs FEED-2, 4 and 5)**

- **FR-001**: Fed items MUST be sorted without a person asking for each, one at a time and after all feature work.
- **FR-002**: Sorting MUST name the model and where it ran. A model elsewhere MUST sort only after the person has turned that on. Sorting MUST follow the workshop's rules on what may leave this machine, and an item that may hold a secret MUST be sorted on this machine or not at all.
- **FR-003**: A person MUST be able to ask for sorting again, and to turn sorting off.
- **FR-004**: The Feed screen MUST let a person capture text and files, open an item, choose a destination, take one back, and filter. All of it MUST be possible in the terminal too, with the same rights and results.
- **FR-005**: *Feed KILN* MUST work wherever a real screen shows it.
- **FR-006**: No destination MUST be selected beforehand, and each MUST say what it does and whether it can be taken back.
- **FR-007**: A question for a step MUST reach the next matching step once, marked as from the Feed.
- **FR-008**: Taking back MUST remove what the choice created, also evidence at a gate that is still open. At a decided gate it MUST be refused.
- **FR-009**: *Not now* MUST create nothing.
- **FR-010**: Everything that came from an item MUST show *from your feed* and lead to the original, and the original MUST list where it went.
- **FR-011**: Text from items MUST be shown as text and never run in the page.
- **FR-012**: Evidence from the Feed MUST be shown at its gate with its text, who put it there, and that no judge has seen it. Before a person sends an item to a gate or a step, KILN MUST say that others will read it.

**Note and candidate**

- **FR-020**: *Keep as a note* MUST put the content unchanged into the person's notebook, labelled *fed*, with a link to the item.
- **FR-021**: *Feature candidate* MUST use the way of r35: the drafted words can be changed, and the person confirms exactly what others will see.
- **FR-022**: The sorting MAY draft both destinations. It MUST NOT read the notebook.
- **FR-023**: A fed item MUST NOT count towards a candidate's readiness. It MUST be shown as where the candidate came from.
- **FR-024**: Taking back a candidate MUST close it and keep its history. It MUST be refused when somebody else has worked on it, or when it is on the roadmap.
- **FR-025**: An item kept as a note MUST count as dealt with. Taking it back MUST delete the note only if it was not changed since; otherwise the note MUST stay, and KILN MUST say so.

**Sharing (FEED-6)**

- **FR-030**: Sharing MUST be an act on one item. No setting MUST share by itself.
- **FR-031**: It MUST show exactly what leaves before it leaves, and MUST follow the team's rules on secrets and restricted material.
- **FR-032**: A shared item MUST be signed by its member and MUST change no roadmap, knowledge, claim or rule of the team.
- **FR-033**: KILN MUST say before sharing that it cannot be taken back completely, as the history of the team space keeps it.
- **FR-034**: Only text MUST be shared in this row. For a picture or another file KILN MUST say that it cannot be.

**From the editor (FEED-7)**

- **FR-040**: One command MUST feed a selection with its file, lines and commit. Instructions for Zed MUST be part of the documentation. KILN MUST NOT change the settings of an editor.

**The watched folder (FEED-7)**

- **FR-050**: It MUST be off until a person turns it on for one folder that they name. Turning it on and off MUST be recorded and MUST stand under *Changes*.
- **FR-051**: KILN MUST only read in that folder. It MUST NOT move, change or delete anything there, and MUST NOT follow links out of it.
- **FR-052**: Files that were there when it was turned on MUST NOT be fed. A new file MUST be fed once, when it is complete, also after a restart.
- **FR-053**: What was not fed MUST be shown with the reason.
- **FR-054**: KILN MUST refuse folders that hold its own data, the notebook, a repository it works on, or the person's whole home folder.

**What is recorded, and limits of this row**

- **FR-060**: Every capture, sorting, choice, taking back, sharing and change of the folder MUST be an event that names who acted. Events MUST carry no text of an item, and a factory's record MUST hold it only when the person sent the item to a gate or a step there. *(Today `feed.sorted` carries the drafted sentence.)*
- **FR-061**: This row MUST NOT build feeding from a phone (r37), an editor plugin or KILN's tasks for Zed (r44), reading text out of pictures or speech, connections to trackers, or a browser extension.

### Key Entities

- **Item**: one fed thing, kept as given, with where it came from and what became of it.
- **Draft**: what an item is, in one sentence, and where it could go. Never a decision.
- **Choice**: one destination that a person chose for an item, with its state.
- **Watched folder**: one folder, who turned it on and when, and what was there at that moment.
- **Shared item**: a signed copy in the team space.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: Lines fed with the editor's command land in the notebook, labelled *fed*, in one walk without a second tool.
- **SC-002**: In a workshop with a local model and no other work, every item of a mixed set is sorted or says why not, without anybody asking.
- **SC-003**: Every destination has its stated effect, and taking back every one that can be taken back leaves its target as it was, in the terminal and on the screen.
- **SC-004**: Readiness is the same with and without fed items, in every prepared case.
- **SC-005**: After sharing, the team's roadmap, knowledge, claims and rules are the same, byte for byte.
- **SC-006**: After every test of the watched folder, its files are the same as before, and each new one was fed exactly once.
- **SC-007**: A phrase planted in an item is found in no event, and nowhere that others see, unless its owner put it there.
- **SC-008**: Of the items that may hold a secret, none reaches a model on another machine.
- **SC-009**: With feature work waiting, sorting delays it by at most the reply in progress.
- **SC-010**: Ending KILN at every step loses no item and delivers none twice.
- **SC-011**: Everything on the Feed screen can be done with the keyboard alone.
- **SC-012**: Someone who has not used the Feed drops an item, understands the draft and chooses, without help. A person has to try this.

## Assumptions

The author's own calls, open to change on review.

1. **The order of building** is sorting and the screen, then note and candidate, then the editor, the folder, and sharing. Each part is usable without the next.
2. **New designs are needed** for the Feed screen, the page of an item, and the watched folder. The approved ones show a list without actions. A person approves the designs, and the change to the charter that comes with them, before anything is built on the screen.
3. **One watched folder** for each person is enough.
4. **Files fed on the screen** have the same limit in size as in the terminal, 25 MB.
5. **Feeding from the editor works through the terminal command.** Any editor that can run a command can use it.
6. **What a colleague can do with a shared item** is read it. To use it, they feed or note it themselves.
7. **No new kind of model role** is needed: the sorter of r53 stays.
