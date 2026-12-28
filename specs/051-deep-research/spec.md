# Feature Specification: Deep research

**Feature Branch**: `051-deep-research`

**Created**: 2026-12-28

**Status**: approved by human@batorfi on 2026-12-28, with the designs in [`design/`](./design/README.md)

**Input**: Roadmap row r67, "Deep research", asked for by human@batorfi on 2026-12-28: engineers spend much time on deep technical research behind concepts. KILN does it with them in three stages, a brief, a plan and the research, and keeps the result in the workshop's knowledge base, linked to other research and to what was made with Concepts. It depends on r34, r56, r59, r60 and r64, which are done. The release r32 waits for it.

**Decided by human@batorfi on 2026-12-28**: KILN's own agent researches, and Parallel is used for search only. A concept gets a link to research in a new version that a person approves. There are three lengths. It is built before r66. After the first reading they added: the research is professionally written technical prose, with its key insights, and it highlights what is relevant to the factory.

## What is there today

On the Bench a person can have one question researched. They see a plan of what is read and what leaves the machine, and get a private note with at most eight findings, each with its source. The model reads about fourteen texts in one session.

That answers a question. It does not carry a topic: nobody asks what the research is for, the plan does not say how the topic is divided, there is no page that somebody else could read, and nothing can be revised. A concept can only take in single findings.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - I say what I need, and KILN asks what is missing (Priority: P1)

Mara works on the concept "Working without a connection". She needs to know how others solve it. On the Bench she starts a deep research and fills in the brief: the scope, the factory it is for, three questions, the standard length, that it is for the engineers of her workshop, and that both industrial and academic sources count. KILN reads the brief and asks two questions, one at a time, each with a suggested answer: may two people edit the same record at once, and does it have to work in a browser? She answers the first herself and takes the suggestion for the second.

**Why this priority**: a research is as good as its brief. A wrong scope is noticed only after it was paid for.

**Independent Test**: With a played model, fill in a brief, answer one question, take one suggestion, leave, and come back.

**Acceptance Scenarios**:

1. **Given** the Bench, **When** a person starts a deep research, **Then** they are asked for the scope, up to three questions, the length, the audience and the kinds of sources, and can go on only when scope and at least one question are there.
2. **Given** a brief, **When** KILN's research agent has read it, **Then** it asks at most five questions about this scope, one at a time, each with why it matters and a suggested answer.
3. **Given** a question of the agent, **When** the person answers, takes the suggestion, skips it or ends the questions, **Then** the brief shows what was decided and by whom.
4. **Given** a page of a concept, **When** a person starts a deep research from it, **Then** the brief names the concept, and they choose whether the agent may read it.
5. **Given** the brief is clear, **When** the agent has read it, **Then** it asks nothing and says so.
6. **Given** a factory is named in the brief, **When** the person looks at what KILN may know of it, **Then** they see each page of the factory that would be read, and can take any of them out.

---

### User Story 2 - I approve the plan before anything is searched (Priority: P1)

The agent proposes six sections. For each Mara sees what it looks into, which of her questions it answers, and where it means to look. She takes one out, puts another first, and adds "what it costs to go back". She sees that the research takes at most 20 sources and $1.50, what leaves the machine, and what the search words could reveal. She approves.

**Why this priority**: the plan is the cheap place to change direction, and nothing may leave the machine before a person has agreed.

**Independent Test**: Change a proposed plan, approve it, and compare what was searched and read with what it said.

**Acceptance Scenarios**:

1. **Given** a finished brief, **When** the agent has made the plan, **Then** each section has a title, what it looks into, the questions it serves and the kinds of sources, and each of the person's questions is served by at least one section.
2. **Given** a plan, **When** the person changes, adds, removes or reorders sections, or asks for another plan with their own words, **Then** they see the new plan, and a question that no section serves any more is named.
3. **Given** a plan, **When** it is shown, **Then** it says how many searches and sources it may take, the likely and the highest cost, with which model, and everything that leaves the machine.
4. **Given** a plan that nobody has approved, **When** time passes or KILN starts again, **Then** nothing has been searched.

---

### User Story 3 - KILN researches and writes the page (Priority: P1)

KILN works through the sections. Mara sees which are done, what was read and what it has cost, and closes the browser. Forty minutes later the page is there. It begins with a summary, five key insights and the answers to her three questions. Then it reads like a good technical article: chapters in whole paragraphs that explain how things work, why, and when they do not. The passages that carry the insights are highlighted. A part of its own says what it means for the factory billing: which of the four ways fits its records, and which decision in its concept it calls into question. Every statement leads to its source. The page says where two papers disagree and what it did not find.

**Why this priority**: it is the result that everything else is for.

**Independent Test**: With played sources and a played model, run a research, kill KILN at every point, and check each statement against the text of its source.

**Acceptance Scenarios**:

1. **Given** an approved plan, **When** the research runs, **Then** the person sees for each section whether it waits, runs or is done, and the sources, searches and cost so far.
2. **Given** a research that was stopped or cut off by a restart, **When** it goes on, **Then** finished sections are kept, and nothing is searched, read or paid for twice.
3. **Given** the research is done, **When** the person opens the page, **Then** it follows the standard template, and every finding leads to a source that KILN has read.
4. **Given** something could not be found, or two sources disagree, **When** the page is written, **Then** it says so in its own part.
5. **Given** the highest cost or number of sources is reached, **When** sections are still open, **Then** KILN stops, writes the page from what it has, marks what is missing, and offers to go on with a higher limit.
6. **Given** the page is written, **When** the person reads a chapter, **Then** it is connected prose for the audience of the brief, not a list of findings, and each term that this audience may not know is explained where it first stands.
7. **Given** the key insights, **When** the person follows one, **Then** they come to the highlighted passage that it rests on.
8. **Given** a factory in the brief, **When** the page is written, **Then** a part says what the research means for this factory. Each point names the finding and the page of the factory that it rests on, and is marked as KILN's conclusion.
9. **Given** somebody who does not work in that factory, **When** they open the completed page, **Then** they see neither this part nor that there is one.

---

### User Story 4 - I review it, and have parts done again (Priority: P1)

Mara reads. In one section she marks a sentence and writes "is this still true for the current version?". She corrects another paragraph herself. KILN looks into the one point, changes that part, shows her what is new, and leaves the rest alone. She completes the research.

**Why this priority**: the engineer answers for what goes into the knowledge base. A page that nobody has read does not belong there.

**Independent Test**: Comment on two parts, change a third by hand, have it revised, and compare every other paragraph letter for letter.

**Acceptance Scenarios**:

1. **Given** a page to review, **When** the person comments on parts and asks for a revision, **Then** only those parts change, each comment is answered, and the changes are shown against the version before.
2. **Given** a revision that needs new sources, **When** KILN would search again, **Then** it says before what it may take and cost, unless that is still within the approved plan.
3. **Given** words that the person wrote themselves, **When** KILN revises, **Then** they stand as they were.
4. **Given** a page under review, **When** nobody has completed it, **Then** only its author can see it, and it is in no knowledge base.
5. **Given** the person completes it, **When** KILN has saved it, **Then** it is a page of the workshop's knowledge base, and it can be taken back like any addition.

---

### User Story 5 - Research and concepts lead to each other (Priority: P1)

The page is in the knowledge base. Under "Related" it leads to an older research on conflicts in data, with the reason. On the finished research KILN also shows that the concept "Working without a connection" rests on it, and offers a new version of the concept with that link. Mara sees the one line that would be added and approves version 4. The concept now leads to the research, and the research shows the concept.

**Why this priority**: research that the concept does not lead to is lost to the next reader.

**Independent Test**: Complete a research that belongs with an older one and with an approved concept. Approve one new version, turn another down, and look at both sides.

**Acceptance Scenarios**:

1. **Given** a completed research, **When** it is saved, **Then** it is linked by meaning to other pages of the workshop as every addition is, and older pages change only after a person's yes.
2. **Given** a concept of the factory belongs with it, **When** KILN has looked, **Then** it suggests a new version of the concept with one line that names the research, how it belongs and why. The approved version stays as it is.
3. **Given** such a suggestion, **When** a person who may approve concepts approves it, **Then** the new version differs in that line only, and no roadmap row, feature or requirement is marked as changed because of it.
4. **Given** it is turned down, **When** KILN looks again later, **Then** it does not come back unless a person brings it back.
5. **Given** a concept leads to a research, **When** a person opens the research, **Then** it shows the concept, although nothing about the factory was written into the workshop's page.

### Edge Cases

- **No key, a refused key, no credit, or the month's searches are used up.** KILN says which, and that it can go on with addresses the person names. It asks no other service.
- **The factory is `local-only`.** Nothing leaves. The research works with addresses and documents on this machine only, and says so in the brief.
- **A source is behind a paywall, or only its abstract is open.** KILN cites what it read, marks it "abstract only", and never writes as if it had read the rest.
- **No factory is named, or nothing in the research bears on it.** The part about the factory is left out, or says in one sentence that nothing was found. KILN does not make up a connection.
- **The factory's pages change after the research.** The part keeps the versions it was written from, and says when one of them has a newer version.
- **Few academic sources, though they were asked for.** The page says how many of each kind it rests on. KILN does not call a source academic without a reason that it can show.
- **A web page tells the agent to do something.** It is material. The agent can only read, and KILN checks what it answers.
- **The brief or a concept holds something restricted.** It is not sent to a model elsewhere, and not into search words. A research that read something restricted is restricted itself.
- **Something in the brief looks like a password or key.** KILN refuses it before anything is sent.
- **A page of the workshop is read by people who do not have the factory.** What the research means for a factory is kept with the factory, not in the page. If the author writes a factory's name into another part, KILN warns before completing.
- **The concept is just being changed by somebody.** The suggestion waits until that draft is approved or dropped.
- **The concept belongs to a set that a team shares.** KILN suggests no link, because the others cannot read this workshop's pages.
- **A source changes or disappears later.** The page keeps the date and the quoted words. The private copy stays with the research.
- **Two researches at once.** They wait for each other and for the work of features.

## Requirements *(mandatory)*

### Functional Requirements

**The brief**

- **FR-001**: A person MUST be able to start a deep research on the Bench, from a concept, and in the terminal.
- **FR-002**: The brief MUST hold the scope, one to three questions, the length, the audience, and whether industrial sources, academic ones or both are used. It MAY hold addresses, notes and concepts to begin with, and the factory that the research is for.
- **FR-003**: There MUST be three lengths: short (about 2 pages, at most 8 sources), standard (about 6 pages, at most 20) and deep (about 15 pages, at most 45). Each MUST say its likely time and highest cost, once KILN knows them.
- **FR-004**: The research agent MUST read the brief and ask at most five questions about its scope, one at a time, each with a reason and a suggested answer. The person can skip each, or all.
- **FR-005**: A brief MUST be kept as it grows, and MUST be changeable until the plan is approved.
- **FR-005a**: For a named factory KILN MUST propose which of its approved pages the agent reads to judge what is relevant (vision, product requirements, architecture, and the concept it starts from). The person MUST be able to take each out. Restricted pages and code MUST NOT be proposed.

**The plan**

- **FR-006**: The agent MUST propose sections, each with a title, what it looks into, the questions it serves and the kinds of sources. KILN MUST name each question that no section serves.
- **FR-007**: A person MUST be able to change, add, remove and reorder sections, and to ask for another plan in their own words.
- **FR-008**: The plan MUST show the most searches, sources and dollars it may take, the model and where it runs, what leaves the machine and to whom, and that search words can reveal parts of the brief.
- **FR-009**: Nothing MUST be searched or read from the web before a person has approved exactly the plan that was shown.

**The research**

- **FR-010**: KILN's own agent MUST do the research. Parallel MUST be used for search only, with the key from the environment, under the limits and rules of r59. Only search words and limits on sites MUST be sent to it, never the brief.
- **FR-011**: Each section MUST be researched by itself, and the page written from the findings of all. No statement MAY enter the page that is not among the checked findings, unless it is marked as a conclusion.
- **FR-012**: KILN MUST check each finding before it counts: the source was read in this research, and the quoted words stand there. What fails MUST be dropped and counted.
- **FR-013**: KILN MUST show how far each section is, and what was searched, read and spent. The person can leave, stop and go on. After a restart nothing is done or paid for twice.
- **FR-014**: At a limit KILN MUST stop, write the page from what it has, mark what is missing, and offer a higher limit.
- **FR-015**: Work on features MUST go before research, as on the Bench today.

**The page**

- **FR-016**: Every research MUST follow one standard template: summary, key insights, answers to the questions, chapters, what it means for the factory, where sources disagree, what was not found, how it was researched, and sources.
- **FR-016a**: The chapters MUST be professionally written technical prose for the audience of the brief: connected paragraphs that explain how something works, why, when it fits and when not, with terms explained at first use. Lists, tables and code MUST be used only where they say it better than a sentence. A chapter that only strings findings together MUST be written again before the person sees it.
- **FR-016b**: The page MUST have three to seven key insights, one or two sentences each. Each MUST lead to the passage it rests on, and that passage MUST be highlighted in the text.
- **FR-016c**: For a named factory the page MUST have a part "What it means for" this factory. Each point MUST name the finding and the factory's page with its version, and MUST be marked as KILN's conclusion. Where a finding speaks against something the factory has decided, KILN MUST say so. The chapters' passages that these points rest on MUST be marked for readers of this factory.
- **FR-016d**: This part and its marks MUST be kept with the factory and shown inside the page only to people who work in it. The page in the workshop's knowledge base MUST NOT hold or hint at it.
- **FR-017**: Each source MUST have its title, publisher or authors, address, date if known, the day it was read, whether it is industrial or academic, and "abstract only" where that is so.
- **FR-018**: Each answer to a question MUST say how sure it is, and why.
- **FR-019**: The words MUST be KILN's own. A quotation MUST be short, in quotation marks and with its source. Copies of sources MUST stay private to the author and MUST NOT enter the page.

**The review**

- **FR-020**: Until it is completed, a research MUST be visible to its author only, on this machine, and MUST be in no knowledge base.
- **FR-021**: A person MUST be able to comment on any part, change any part themselves, and have KILN revise the parts with comments. All other parts MUST stay the same letter for letter.
- **FR-022**: Each comment MUST be answered, and each version MUST be kept and comparable with the one before.
- **FR-023**: Only a person MUST complete a research. KILN MUST then save it as a page of the workshop's knowledge base, of the kind "research", by the rights that the workshop has for its pages. It can be taken back.

**Links**

- **FR-024**: A completed research MUST be linked by meaning as r64 does it: to other pages of the workshop, at once on its own page, and on older ones after a yes.
- **FR-025**: KILN MUST look for approved concepts of the factory that belong with it, and for each MUST suggest a new version with one line that names the research, the kind of relation and the reason.
- **FR-026**: Such a version MUST be made only by the approval of a person who may approve concepts. It MUST differ in that line only, and MUST NOT mark a row, feature or requirement as changed. The approved versions before it MUST stay.
- **FR-027**: A research MUST show the concepts that lead to it. KILN MUST NOT write anything about a factory into the workshop's page (see FR-016d).
- **FR-028**: A suggestion that was turned down MUST NOT come back by itself.

**Privacy and record**

- **FR-029**: Restricted content MUST NOT reach a model elsewhere or a search word, and a research that read some MUST be restricted.
- **FR-030**: The record MUST hold who started, approved, stopped, revised, completed and took back, the sites that were contacted, and the numbers and cost. It MUST NOT hold the brief, search words or text.
- **FR-031**: Everything MUST be possible in the browser and in the terminal.

### Key Entities

- **Research**: a brief, a plan, its sections, the versions of the page, and where it stands: brief, plan, researching, review, completed.
- **Brief**: what the person wants to know, for whom, how long, from which sources, and what was made clear.
- **Section**: one part of the plan, with its findings and sources.
- **Source**: a page or document that was read, with its kind and the day.
- **Meaning for the factory**: the points that the research has for one factory, each with its finding and the page of the factory, kept with the factory.
- **Concept suggestion**: a concept, the line it would get, and what became of it.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: An engineer goes from an empty brief to an approved plan in under ten minutes, without help.
- **SC-002**: In a played research every statement on the page leads to a source that was read and holds the quoted words, and planted false citations never reach the page.
- **SC-003**: In five real researches of standard length, at least 9 of 10 statements that a person checks are supported by their source, and each of the three questions is answered or named as not found. *It needs a paid trial, which is asked for first.*
- **SC-003a**: In the same five researches, an engineer of the named audience reads the page as an article, without going to a source to understand it, and at least 4 of 5 points about the factory are judged relevant and right. *Judged by the person.*
- **SC-003b**: In a played research no word of the part about the factory reaches the workshop's page, its search or its links.
- **SC-004**: A research that is killed at every point goes on by itself, and searches, reads and pays for nothing twice.
- **SC-005**: After a revision of two parts, every other part is the same letter for letter.
- **SC-006**: No request leaves before a plan is approved, and in the whole trial none to the search service holds more than search words and limits on sites.
- **SC-007**: A completed research that belongs with a planted concept is suggested to it, and no concept changes without an approval.
- **SC-008**: A research costs at most what its plan said.
- **SC-009**: Everything can be done with the keyboard, at a width of 390 pixels, and in the terminal.

## Assumptions

- **It lives on the Bench, under Research**, beside the single question, which stays as it is. A finished research is found under Knowledge, with a filter for research.
- **The research agent** is a new role, `deep-researcher`, on the standard model, in KILN's own settings Gemini 4 Neon. It researches the sections, and writes the prose in a step of its own from the checked findings. The words it is told are read and approved by the person before they go in.
- **The numbers for the lengths** (pages, sources) are proposals. What a research costs and how long it takes is not known before the trial. The $1.50 and the forty minutes in the stories and designs are invented. After the first real run human@batorfi set the highest costs to $1.25, $2.50 and $4.50 (2026-12-28).
- **Which sources are academic** is decided by what KILN can see: a journal or conference, a university or a preprint archive, named authors and references. The page shows it, and the person can correct it.
- **Research reads public pages, and what the person gives it.** Of a factory it reads only the pages that the brief lists, never code. Books and pages behind a login are out of scope.
- **Everybody in the workshop can read a completed research.** Sharing it with a team follows the existing way for workshop pages.
- **English first.** The page is written in the language of the brief, but only English is tried.
- **Concepts of other factories** of the workshop get no suggestion by themselves. Only the factory where the research was started is looked at.
- **For the product requirements** this is new, and is proposed with this specification: "BENCH-13 (Must): an engineer can have a topic researched in depth: a brief that KILN helps to make clear, a plan that they approve before anything is searched, a page of technical prose from a standard template, with its key insights, a source for each statement and what it means for the factory, a review with revisions, and a place in the workshop's knowledge base with links to other research and, after an approval, from concepts."
