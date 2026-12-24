# Feature Specification: Knowledge on the web

**Feature Branch**: `042-knowledge-on-the-web`

**Created**: 2026-12-24

**Status**: Draft; the three questions are answered. Widened on 2026-12-24: everything KILN does with knowledge is on the web

**Input**: Roadmap row r56 — "Knowledge on the web — the Knowledge screen in the browser (S8): search, read and ask the factory wiki and the workshop wiki". PRD requirements WEB-3 (Should) and KNOW-1 to KNOW-6 (read). Proven when the Knowledge screen answers a question with citations and an honest "restricted" or "drifted" flag, and the vault, not the browser, stays the source of truth. Charter: screen S8 and journey J10. Depends on r24, which is done. The release r32 depends on this row.

## What is there today

- The knowledge base is written and used from the terminal (`kiln wiki`): ingest, ask, lint, findings, revert, maturity. It opens in Obsidian and Zed.
- The Knowledge screen exists as approved markup with sample data (r57). Nothing on it is real.
- There is no search, neither in the terminal nor on the screen.

The Feed can send a note to the knowledge base (`kiln feed route --destination knowledge-page`), and hands over one line about it instead of its text. Read in the code on 2026-12-24, not tried yet.

Four faults in asking were found by reading the code for this specification. A screen would show them to everybody:

1. An answer names the pages it rests on, and nobody checks that those pages exist.
2. An answer in plain words, without the form KILN asks for, ends as an error, and the text is lost. Seen in r60.
3. A question and the names of its pages go into the factory's record, where everybody who may read the record sees them.
4. Nothing keeps a restricted page from a keeper whose model runs in the cloud. Tried and confirmed on 2026-12-24 with a played connection (research R1). It is repaired first, on its own.

## Clarifications

### Session 2026-12-24

- Q: May a person file an answer and settle a finding on the screen? → A: Yes, these two and nothing else (FR-030 to FR-035). **Replaced the same day**, see below.
- Q: Who sees a question that was asked? → A: Only the person who asked, until they file the answer. This holds for `kiln wiki query` too (FR-025).
- Q: Whose knowledge does the screen cover? → A: The factory's, the workshop's and the team's together, each page marked with where it is from (FR-003).

### Session 2026-12-24, later

- Q: Can an engineer add knowledge on the web? → A: "I want all knowledge features available on the web." This replaces the first answer above. The screen gets everything that `kiln wiki` does (ingest, lint, revert, maturity, proposing a learning), writing a page, and sending a Feed item to the knowledge base (FR-060 to FR-077).

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Find a page and read it (Priority: P1)

An engineer has a design decision in front of them and remembers that somebody wrote about retries. They open **Knowledge**, type *retry*, and see the pages that speak of it, each with the sentence around the word. They open one. It reads as a page, its links lead on, and beside the title stands what they need to judge it: where it came from, how mature it is, when it was last reviewed, and whether the code it describes has changed since.

**Why this priority**: Reading is what people do most, it needs no model, and everything else on the screen leads to a page.

**Independent Test**: In a prepared knowledge base with a restricted page, a drifted page, a page due for review and one with a broken link, search for words with known places. Compare what is found with a list made by hand, open each page, and compare it and its flags with the file.

**Acceptance Scenarios**:

1. **Given** a knowledge base, **When** a person opens the screen, **Then** they see its pages grouped by kind, and how many are stale, drifted or contradicted.
2. **Given** a word that stands in some pages, **When** they search for it, **Then** they see those pages, the best first, with the words around the hit and which knowledge base each is in, and no model is asked.
3. **Given** a page, **When** they open it, **Then** its text, tables, lists, code and pictures are shown, its links lead to other pages, and a link that leads nowhere is recognisable.
4. **Given** a page that cites code, **When** the code has changed since, **Then** the page says *drifted*, names the file, and shows the commit it was written for.
5. **Given** a page marked restricted, **When** it is listed, found or opened, **Then** it says *restricted* and what that means.
6. **Given** a page changed in Obsidian a moment ago, **When** it is opened or reloaded, **Then** the new text is shown.
7. **Given** a page's address, **When** it is opened in another tab or from a gate brief, **Then** the same page appears.

---

### User Story 2 - Ask, and check the answer (Priority: P1)

A new team member asks why billing retries three times. Before anything is sent, the screen says which model answers and where it runs. A minute later the answer stands there: a few sentences, each page it rests on one click away, and a note that one of them has drifted. Where the knowledge base has no answer, KILN says so and names what it looked at.

**Why this priority**: It is the row's proof, and the reason to have a screen rather than a folder.

**Independent Test**: Ask questions with known answers, one that the pages cannot answer, one whose best page is restricted and one whose page has drifted, with a played model that also names a page that does not exist, answers in plain words, and stops halfway. Check what the person sees each time.

**Acceptance Scenarios**:

1. **Given** a question, **When** it is typed, **Then** the screen says which model will answer, whether it runs on this machine, and which knowledge base it reads, before the person asks.
2. **Given** a question that was asked, **When** the model works or waits for other work, **Then** the person sees that, can go on reading, can stop it, and finds the answer when they come back.
3. **Given** an answer, **When** it is shown, **Then** every page it names exists, can be opened, and carries its flags in the answer too.
4. **Given** an answer that names a page that does not exist, **When** it is checked, **Then** that citation is removed and the person is told.
5. **Given** an answer that names no existing page, **When** it is shown, **Then** it is marked as resting on nothing in the knowledge base, and cannot be filed.
6. **Given** a model that answers in plain words, **When** KILN cannot read the form, **Then** the model is asked once more, and if that fails too the person sees the words, marked as unchecked.
7. **Given** a keeper whose model runs in the cloud, **When** a question touches a restricted page, **Then** the page is not sent, and the answer says that something was left out.
8. **Given** a question the knowledge base cannot answer, **When** it is asked, **Then** the answer says so and names the pages that were read.

---

### User Story 3 - Keep a good answer (Priority: P2)

The answer was worth having. The person files it: they see the page as it will be, choose its name, and confirm. From then on the next person finds it by searching.

**Why this priority**: Without it knowledge is asked for again and again. It needs story 2.

**Independent Test**: File an answer, search for it, open it in an ordinary editor, and check its question, citations, labels and author. File under a name that is taken, and file twice.

**Acceptance Scenarios**:

1. **Given** an answer with at least one citation, **When** the person files it, **Then** they first see the page and its name, and it is written only after they confirm.
2. **Given** a name that is taken or belongs to a concept, **When** they confirm, **Then** nothing is written, and they can choose another.
3. **Given** a filed answer, **When** it is opened, **Then** it shows the question, the pages it rests on, who filed it and that a model wrote it.
4. **Given** a person who may not write in this knowledge base, **When** they read an answer, **Then** the screen says who may file it.

---

### User Story 4 - See what is wrong with the knowledge, and settle it (Priority: P2)

A Curator opens the findings: a page whose code has changed, two pages that contradict each other, one that nobody links to. Each leads to its page. They correct the page in their editor and mark the finding settled.

**Why this priority**: Findings exist today and are read only by those who know the command.

**Independent Test**: With one finding of each kind, open each, settle one, and compare with `kiln wiki findings`.

**Acceptance Scenarios**:

1. **Given** open findings, **When** the screen is opened, **Then** they are listed with their kind, their page and since when, and each leads to its page.
2. **Given** a finding, **When** a Curator settles it, **Then** it is gone here and in the terminal, and the record says who settled it. The page is not changed by that.
3. **Given** a page with an open finding, **When** it is read, **Then** the finding stands beside it.

---

### User Story 5 - Give KILN a document (Priority: P1)

A database engineer has a page of notes on how the billing tables are partitioned. They choose **Add knowledge**, paste the text or pick the file, and say what matters in it and whose knowledge it is. The screen says which model will read it and where that runs. They confirm. Some minutes later the pages KILN wrote stand there, each a click away, with the original beside them. One is wrong, so they take the whole thing back.

**Why this priority**: Knowledge that only people with a terminal can add stays small. The user asked for it.

**Independent Test**: Add a pasted text, a file, one marked restricted, one with a planted password, one that is too large and one that is there already, with a played model that also fails halfway. Compare the knowledge base with `kiln wiki ingest` of the same text.

**Acceptance Scenarios**:

1. **Given** a text or a text file, **When** the person adds it, **Then** they see before it is sent: its name, the knowledge base, the model and where it runs. Nothing is written or sent until they confirm.
2. **Given** an ingest under way, **When** the person leaves and comes back, **Then** they see what became of it.
3. **Given** a finished ingest, **When** it is shown, **Then** the original and every page written from it can be opened, and the person can take it back.
4. **Given** a text marked restricted and a keeper in the cloud, **When** it is added, **Then** nothing is sent, and the person can write it as a page instead.
5. **Given** a text that holds what looks like a password or a key, **When** it is added, **Then** it is refused and the place is named, without showing the secret.
6. **Given** a note in the Feed, **When** it is sent to the knowledge base, **Then** its whole text arrives, not a line about it.

---

### User Story 6 - Write or correct a page (Priority: P2)

The engineer knows better than the page. They choose **Edit**, change the text, look at how it will read, and save. The page says who changed it. A new page works the same way.

**Why this priority**: What an expert knows is often in no document. It needs story 1.

**Independent Test**: Write a page, change it, change it in an ordinary editor while it is open on the screen, and try a concept page, a source and a page of the team.

**Acceptance Scenarios**:

1. **Given** a page that the person may change, **When** they save, **Then** it is committed under their name, and shown as theirs.
2. **Given** a page that changed on disk meanwhile, **When** they save, **Then** nothing is overwritten, and they see both texts.
3. **Given** a concept page, a source in `raw/` or a team page, **When** it is opened, **Then** it cannot be changed here, and the screen says where it can.
4. **Given** text that was not saved, **When** the person leaves the page, **Then** it is still there when they come back in the same tab.

---

### User Story 7 - Look after the knowledge base (Priority: P3)

A Curator starts a check, sees what it found, marks a page validated and says what it was checked against, takes back an ingest that went wrong, and proposes a learning for the workshop.

**Why this priority**: It is done seldom and by few. All of it exists in the terminal.

**Independent Test**: Do each act once on the screen and once in the terminal, on two copies of one knowledge base, and compare files and record.

**Acceptance Scenarios**:

1. **Given** a knowledge base, **When** a person starts a check, **Then** they see that it runs, with which model, and afterwards its new findings.
2. **Given** a page, **When** it is marked validated, **Then** the person must say what it was checked against, as in the terminal.
3. **Given** an ingest, **When** it is taken back, **Then** the person first sees which pages go or change back.
4. **Given** a recorded learning, **When** it is proposed, **Then** it goes to the workshop's knowledge, or the screen says that it rests on a restricted page and stays.

---

### Edge Cases

- **A file that is no text**, such as a PDF or a picture: it is refused, and the screen says what works.
- **An ingest that later pages build on**: when taking it back is not possible without a conflict, nothing changes, and the person is told.

- **An empty knowledge base**: the screen says how pages come about, and the command.
- **Thousands of pages, or one that is very long**: the list and the search stay usable, and what is cut is said.
- **A page that is no page**: broken properties, no title, a link instead of a file, unreadable characters. It is listed with what is wrong; the others are not affected.
- **Text that means harm**: a page can hold markup, scripts or addresses. Nothing in it runs, and no picture or address is fetched.
- **The same name in two knowledge bases**: both are shown, each with where it is from.
- **The code cannot be read**: whether a page has drifted is then *unknown*, never *fine*.
- **A question while the keeper is reading a source**: it waits its turn, and says so.
- **The factory is stopped or restarted while a question is out**: the person sees what became of it. It is not asked twice.
- **A page deleted while it is open, or after an answer cited it**: the screen says that it is gone.
- **Two people settle the same finding, or file under the same name**: the second is told.

## Requirements *(mandatory)*

### Functional Requirements

**Pages (KNOW-1, KNOW-3)**

- **FR-001**: The screen MUST list the pages of the knowledge base, grouped by kind, with title, origin and flags.
- **FR-002**: The files MUST stay the only source of truth. What the screen shows MUST be what the files say when it is opened; it MUST NOT keep a copy that can differ.
- **FR-003**: The screen MUST cover the factory's knowledge, the workshop's and, where the factory has one, the team's. Every page MUST say which it is from.
- **FR-004**: A page MUST be shown with its headings, lists, tables, code and links. Pictures as text MUST be drawn as on the Concepts screen.
- **FR-005**: A page's address MUST be stable, so that a brief, a Concepts page or a person can point at it.
- **FR-006**: A page of the concept set MUST lead to the Concepts screen, where it is approved and changed.
- **FR-007**: The person MUST be told where the file is, so that they can open it in their own editor.

**Honest flags (KNOW-5, KNOW-6)**

- **FR-010**: Every page MUST show what is known of it: origin, maturity, who wrote or reviewed it and when, and what it cites.
- **FR-011**: *Restricted*, *drifted*, *due for review*, *contradicted* and *orphaned* MUST each be shown in words, with the reason, wherever the page appears: in the list, among hits, on the page and in an answer.
- **FR-012**: When KILN cannot tell, the flag MUST say *unknown*. The absence of a flag MUST NOT be worded as approval.
- **FR-013**: The rules for these flags MUST be those of gate briefs and `kiln wiki`, so that one page never has two judgements.

**Search**

- **FR-015**: A person MUST be able to search titles and text in all covered knowledge bases. It MUST NOT need a model and MUST NOT leave the machine.
- **FR-016**: A hit MUST show the page, where it is from, its flags and the words around the match.
- **FR-017**: `kiln wiki search` MUST give the same hits in the same order.

**Ask (KNOW-2)**

- **FR-020**: Before a question is sent, the screen MUST say which model answers, where it runs and which knowledge it reads.
- **FR-021**: Asking MUST go through the existing keeper, its lane, budget and policy. Work on features and gates MUST go first.
- **FR-022**: KILN MUST check without a model that every cited page exists. A citation that fails MUST be removed and the person told.
- **FR-023**: An answer with no valid citation MUST be shown as resting on nothing in the knowledge base, and MUST NOT be filed.
- **FR-024**: An answer that KILN cannot read MUST be asked for once more. If that fails, its words MUST be shown as unchecked, and never lost.
- **FR-025**: A question and its answer MUST be private to the person who asked until they file the answer. The record MAY say that a question was asked, by whom and what it cost, and MUST NOT contain its text or the pages. They MUST be able to delete it. Questions recorded before this row stay as they are.
- **FR-026**: A restricted page MUST NOT be sent to a model outside the machine. When one was held back, the answer MUST say so, without its content.
- **FR-027**: The person MUST be able to stop a question, leave the screen and come back to it.
- **FR-028**: FR-022 to FR-026 MUST hold for `kiln wiki query` as well.

**File and settle (KNOW-4)**

- **FR-030**: A person who may write in a knowledge base MUST be able to file an answer there, after seeing the page and its name.
- **FR-031**: Filing MUST NOT overwrite a page and MUST NOT write where concepts are.
- **FR-032**: A filed page MUST hold the question, the answer, its citations, its labels, who filed it and which model wrote it. The model's words MUST NOT be labelled as a person's.
- **FR-033**: Open findings MUST be listed with kind, page and date.
- **FR-034**: A person with the right to MUST be able to settle a finding. That MUST NOT change the page.
- **FR-035**: Each of these acts MUST be recorded with the person's name.

**Safety and use**

- **FR-040**: Text from a page, a source, a question or a model MUST be shown as text. Nothing in it may run or cause a request.
- **FR-041**: Every act that writes or sends something MUST need the secret that the other screens need, and MUST be one of a fixed list.
- **FR-042**: Only files of the covered knowledge bases MUST be readable through the screen, never through a link or a path that leads out.
- **FR-043**: The screen MUST follow the experience charter and the design system, work with the keyboard alone, in light and dark, and on a narrow window. It MUST use the charter's word, *Knowledge*.
- **FR-044**: No sample data MUST be left on the screen.

**Add a document (KNOW-1, KNOW-2)**

- **FR-060**: A person MUST be able to add pasted text or one text file (Markdown or plain, at most 1 MB) to the factory's or the workshop's knowledge, with a name and an optional focus.
- **FR-061**: Before anything is sent or written the screen MUST say the name, the knowledge base, the model and where it runs, and MUST wait for a confirmation.
- **FR-062**: It MUST be the same ingest as in the terminal, with the same rights, lane, budget and record. The original MUST be kept unchanged.
- **FR-063**: Text that looks like it holds a secret MUST be refused, naming the line and not the secret.
- **FR-064**: A person MUST be able to mark a document restricted. A restricted one MUST NOT be sent to a model outside the machine. When no model may read it, the person MUST be able to keep it as a page, word for word.
- **FR-065**: The person MUST see their ingests, running and finished, with the pages written or the reason of a failure, also after a restart.
- **FR-066**: A Feed item that is sent to the knowledge base MUST arrive with its whole text, from the screen and from `kiln feed route`.

**Write a page (KNOW-4)**

- **FR-067**: A person with the right to MUST be able to write a new page and to change one, as Markdown, and see how it will read before saving.
- **FR-068**: Saving MUST commit that page only, under the person's name, and MUST be recorded and linted as an edit in an ordinary editor is.
- **FR-069**: Saving MUST NOT overwrite a change that was made elsewhere since the page was opened.
- **FR-070**: Concept pages, sources, the pages that KILN keeps itself (`index.md`, `log.md`, `AGENTS.md`), copies of the workshop's and the team's pages MUST NOT be changed here. The screen MUST say where they are.
- **FR-071**: KILN MUST set the labels of a page. A person's own text MUST be labelled as theirs, and a page that a model wrote and a person changed MUST say both. A validated page that is changed MUST become exploratory again.

**Look after it (KNOW-3 to KNOW-6)**

- **FR-072**: A person MUST be able to start the check (`lint`), see that it runs and with which model, and see what it found.
- **FR-073**: A person MUST be able to change a page's maturity by the rules of the terminal: *validated* names what it was checked against, and *decided* is never given here.
- **FR-074**: A person MUST be able to take back an ingest, after seeing what changes by it.
- **FR-075**: Recorded learnings MUST be listed, and a person MUST be able to propose one for the workshop.
- **FR-076**: Every command of `kiln wiki` MUST have its place on the screen, and a test MUST fail when a new one has none.
- **FR-077**: Each of these acts MUST use the code that the terminal uses, need the role that KNOW-4 names, and record the person's name. A person without the role MUST be told who has it. This holds for the terminal too.

**Scope boundaries**

- **FR-050**: This row MUST NOT build an editor that shows formatting while one types, reading of PDFs, pictures or databases, deletion of pages, or changes to the team's knowledge.
- **FR-051**: This row MUST NOT build the rest of the Feed (r54), a graph of pages, charts of how knowledge is used (r36), or the editor's side (r44).
- **FR-052**: The screen MUST NOT be able to move, settle or influence a gate.

### Key Entities

- **Knowledge base**: a folder of plain pages with its history: the factory's, the workshop's or the team's.
- **Page**: one file with its text, properties, links, citations and flags.
- **Flag**: one judgement about a page, in words and with its reason.
- **Hit**: a page that a search found, with the words around the match.
- **Question and answer**: private to its author until filed, with the model, the pages it rests on and what was left out.
- **Finding**: something wrong with the knowledge, open or settled by a person.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: On a prepared knowledge base, 100% of pages can be found by a word from their title, and 100% open with the text of the file.
- **SC-002**: For every prepared page, the flags on the screen, in the terminal and in a gate brief are the same.
- **SC-003**: With 5,000 pages, the hits of a search are there in under one second.
- **SC-004**: In 100% of shown answers every citation opens an existing page. Of planted citations of pages that do not exist, 0 are shown as valid.
- **SC-005**: Of planted answers in plain words, 0 end in an error or are lost.
- **SC-006**: With a cloud keeper and planted text in restricted pages, that text is found 0 times in what is sent.
- **SC-007**: The planted text of private questions is found 0 times in the record, in events and in the knowledge base.
- **SC-008**: Search and reading cause 0 requests to other machines, also for a page that tries to.
- **SC-009**: Reading, searching, asking and settling leave the files of all knowledge bases unchanged. Every other act changes only the pages it showed before.
- **SC-010**: A person finds a page, reads it, asks, files the answer, settles a finding, adds a document and corrects a page with the keyboard alone.
- **SC-011**: Of ten questions on a real knowledge base, asked with the configured keeper, the share judged right by somebody who knows it is reported, not assumed.
- **SC-012**: Every act of stories 5 to 7 leaves the same files and the same record as its command in the terminal.
- **SC-013**: Of planted secrets in added documents, 0 reach the knowledge base, the record or a model.
- **SC-014**: Of changes made on disk while a page was open on the screen, 0 are overwritten.
- **SC-015**: An engineer who has never used the terminal adds a document and finds its pages without help.

## Assumptions

1. **The approved markup of S8 is the starting point** (r57), as decided for every screen. What the sample data does not show (search hits, waiting, a restricted page, no answer) needs designs. They are drawn before building and shown for approval.
2. **The experience charter needs a small addition** if the regions of S8 change. A person approves it.
3. **One factory at a time.** The screen shows the factory whose front door is open, as the Concepts screen does.
4. **Rights are those that exist**: Curators write in the factory's knowledge, everybody in the workshop's (KNOW-4), members in the team's. In the team's nothing is written from the screen in this row: publishing there is a step of its own.
5. **Everybody who can open the front door may read restricted pages**, as they can read the files. *Restricted* is about what leaves the machine or goes to others.
6. **Search is by words, not by meaning.** One by meaning would need a model of its own. It can be a later row.
7. **The keeper stays as it is configured.** On this workshop that is a cloud model since 2026-12-24, so FR-020 and FR-026 matter here from the first day.
8. **The faults in asking are repaired where they are**, so that the terminal gets the same answers as the screen.
9. **SC-011 needs a live model and a person.** Its result is reported, whatever it is.
