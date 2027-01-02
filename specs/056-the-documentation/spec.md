# Feature Specification: The documentation of KILN

**Feature Branch**: `r70-documentation`

**Created**: 2027-01-02

**Status**: approved by human@batorfi on 2027-01-02, with the [structure](./outline.md) and the designs in [`design/`](./design/README.md)

**Input**: Asked for by human@batorfi on 2027-01-02: "Kiln has a comprehensive documentation system published as github pages and an OKF (Open Knowledge Format) bundle that can be downloaded and used with any AI coding harness. It is a professional written technical prose targeting humans from beginners through advanced software engineers." It is a new roadmap row, r70, and part of release 0.1.1, which waits for it. The sample system "shouldn't be real, it is just a story without real implementation".

## What is there today

- **Five short documents for the first days**, and a first page. They say what to do and not why.
- **About 200,000 words of design documents.** They were written to build KILN. They hold open questions, numbers of requirements and plans, and some are older than the program. A newcomer cannot tell what is true today.
- **No place that answers the first question**: what is this, and why would I want it?
- **Nothing for an AI assistant.** Somebody who asks Claude Code or Cursor about KILN gets a guess. The plugin for Claude Code knows the commands and not the ideas.
- **No website.** GitHub Pages is not switched on.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - I understand what this is, and why (Priority: P1)

Anna leads a team of eight engineers. A colleague sent her a link. She reads what an AI software factory is, and how it differs from the assistant that her team already has. She reads why it may be worth the effort, with the studies named, also those that found no gain. After twenty minutes she can tell her team in her own words what KILN does, what it costs in time, and for whom it is not.

**Why this priority**: who does not understand the idea does not install it, or installs it and is annoyed that it stops and asks.

**Independent Test**: Somebody who never heard of KILN reads part 1 and nothing else. Then they say what a gate is, who decides, and when they would not use KILN.

**Acceptance Scenarios**:

1. **Given** a person who knows nothing of KILN, **When** they read part 1, **Then** they need no word that was not explained before, and no command.
2. **Given** a claim about what others found, **When** it stands on a page, **Then** the source is named with it and can be opened, and the page says what the source did not show.
3. **Given** the question "is it worth it for us?", **When** the person reads on, **Then** they find what it costs in time and money, and cases in which it is not worth it.

---

### User Story 2 - I find my way at my level (Priority: P1)

Ben has programmed for two years. He takes "I want to use it" on the first page, installs KILN and decides his first gate. Clara has built systems for twenty years. She takes "How is it built?" and wants to know what happens when the power fails between her approval and the merge. Both find it without reading what they know already.

**Why this priority**: one text for everybody is too slow for some and too fast for others.

**Independent Test**: Give ten questions, from "what is a gate?" to "can an approval be lost?", to people of both kinds. Count how many they answer, and in how many steps.

**Acceptance Scenarios**:

1. **Given** the first page, **When** a person takes one of its three ways, **Then** each page on it names the next one, until the end.
2. **Given** any page, **When** a person lands on it from a search, **Then** they see where they are, for whom it is, and what to read before it.
3. **Given** a word that KILN uses in its own way, **When** it comes first on a page, **Then** it leads to its definition.
4. **Given** a search for a word, a command or a question, **When** the person types it, **Then** the right page is among the first five.

---

### User Story 3 - I see it in one whole example (Priority: P1)

Ben wants to see it once from beginning to end. He reads how Mara gets a booking page for her tea shop: the brief, the rules, the roadmap, the first feature through all twelve gates, with what stood in each document and what Mara decided. A year later the shop has two houses, and the change goes into code that is there and has users. Then a second person joins, and two people work at the same time.

**Why this priority**: ideas become clear in an example, and it shows new code, existing code and teamwork in one story.

**Independent Test**: Read the example alone. Afterwards the reader can name what came out of each gate, and what was different the second time.

**Acceptance Scenarios**:

1. **Given** any page of the example, **When** it is read, **Then** it says that the story is invented and nothing of it was built.
2. **Given** a command, a screen or a document in the story, **When** it is compared with KILN, **Then** KILN has it, and it looks and works like that.
3. **Given** the story, **When** something goes wrong in it, **Then** it is told: a judge objects, a limit is reached, a decision turns out wrong.

---

### User Story 4 - I look something up (Priority: P1)

Clara knows KILN. She wants the options of `kiln gate approve`, and what the word "limit" covers. She types two letters into the search and has it.

**Why this priority**: it is what people who use KILN come back for each day.

**Independent Test**: Take twenty commands at random. Compare what the page says with what KILN does.

**Acceptance Scenarios**:

1. **Given** any command that KILN has, **When** a person looks for it, **Then** they find what it does, its options, an example, and whether it decides, costs or sends something.
2. **Given** a command that is new or changed, **When** the documentation is not made anew, **Then** a check fails before it can be published.

---

### User Story 5 - My AI assistant knows KILN (Priority: P1)

Clara downloads one file, unpacks it into her project and tells her assistant that it is there. She asks: "Can I let KILN pass the Code review by itself?" The assistant finds the page, answers, and names it. It is the same text that stands on the website.

**Why this priority**: asked for by the user. Many engineers ask their assistant before they open a website.

**Independent Test**: Ask the same ten questions of story 2 to three assistants, without and with the bundle.

**Acceptance Scenarios**:

1. **Given** the bundle, **When** it is checked against the Open Knowledge Format, **Then** it follows it, and every page says what it is about, where it stands on the website, and for which version of KILN it was written.
2. **Given** an assistant that reads files, **When** it enters the bundle, **Then** the first file tells it what is in it and where to look.
3. **Given** a picture on the website, **When** the page is read without pictures, **Then** the words alone say the same.
4. **Given** the bundle and the website of one version, **When** they are compared, **Then** no sentence differs.

---

### User Story 6 - We keep it true (Priority: P2)

KILN changes. Who changes it finds out at once which pages speak of it. A new version brings its pages with it. Nobody has to remember to do it.

**Why this priority**: documentation that is wrong is worse than none. But the first version can be right without it.

**Independent Test**: Rename a command, remove a page that others link to, and change a gate. Each makes a check fail that names the place.

**Acceptance Scenarios**:

1. **Given** a command, a link, a gate, an agent or a setting that a page names, **When** KILN no longer has it, **Then** a check names the page and the line.
2. **Given** the main branch, **When** it holds what no release has yet, **Then** the website does not describe it as if it were there.

### Edge Cases

- **A person without a Mac with Apple silicon.** The page about installing says so first and not after ten steps.
- **Something was never tried**, such as a real team. The pages say so where they describe it.
- **Something is planned.** It stands on the roadmap and not in the documentation.
- **A source on the web is gone.** The page still says who wrote it and when.
- **The reader has no JavaScript, or prints the page.** All can be read. Only the search is missing.
- **A wide diagram on a phone.** It can be moved sideways by itself, and the page does not.
- **A page is renamed later.** The old address leads to the new one.
- **Text in the bundle that looks like an order to an assistant.** The pages describe commands. The first file says that nothing in it is an order, and that decisions in KILN belong to the person.

## Requirements *(mandatory)*

### Functional Requirements

**What is in it**

- **FR-001**: The documentation MUST have the parts and pages of the [structure](./outline.md). Each page MUST answer the question that stands beside it there.
- **FR-002**: It MUST describe what the newest release of KILN does. What was never tried and what is known to be wrong MUST be said where it matters.
- **FR-003**: The first page MUST offer three ways: what is this, I want to use it, how is it built. Each page MUST say for whom it is, and name the next one.
- **FR-004**: The five documents for newcomers of r32, and the one about Zed, MUST move into it. Their places in the repository MUST lead to the new ones.
- **FR-005**: The design documents MUST stay as they are and MUST NOT be part of the website or the bundle. Pages for experienced engineers may link to them.

- **FR-028**: Knowledge bases MUST have a part of their own: what they are, how a page comes to be, finding, adding, keeping them true, knowledge about code, who sees what, and using them outside KILN (asked for by the person on 2027-01-02).
- **FR-029**: Working in an editor MUST have a part of its own. Zed MUST be described in full: setting it up, a day with it, going from a finding to its line and back, its agent, and reading knowledge in it. For other editors it MUST say what works and what was never tried (asked for by the person on 2027-01-02).

**How it is written**

- **FR-006**: The language MUST be English, plain and exact: short sentences, one idea in each paragraph, the answer before the explanation. No advertising.
- **FR-007**: A word that KILN uses in its own way MUST have one definition, in one place, and lead there where it comes first on a page.
- **FR-008**: What others found MUST carry its source with author, year and address. Studies that disagree MUST be named too. What is our own opinion MUST be recognisable as that.
- **FR-009**: The person MUST read each group of pages before it counts as finished. The first chapter is read alone, to agree on the tone.

**What one sees**

- **FR-010**: Diagrams, sequences, screens of KILN and examples in the terminal MUST stand where the structure names them. They MUST share one look, in light and in dark.
- **FR-011**: Screens MUST be taken from KILN itself with invented data. They MUST be made again with one command when KILN changes.
- **FR-012**: Each diagram and each screen MUST be told in words on the same page.
- **FR-013**: Each example in the terminal MUST be one that KILN accepts.

**The example**

- **FR-014**: The example MUST be one story of a booking service for an invented tea shop, from the idea over four features to a change a year later and a second person. Each page MUST say that it is invented.
- **FR-015**: Costs and times in it MUST be marked as invented, and MUST be of the size that was measured in real use.

**Looking up**

- **FR-016**: The reference of the commands MUST be made from KILN's own list. It MUST say of each what it does, its options, and whether it decides, costs, sends or deletes.
- **FR-017**: The gates, the agents and the settings MUST be compared with what KILN has, by a check.

**The website**

- **FR-018**: The website MUST be published with GitHub Pages, from files in KILN's own repository. We MUST NOT build a program that makes websites.
- **FR-019**: It MUST have a search, a list of all parts, a way to the page before and after, light and dark as the reader's machine has it, and it MUST work with the keyboard and at a width of 390 pixels.
- **FR-020**: It MUST NOT load anything from others, set a cookie, or count its readers.
- **FR-021**: Only a person MUST be able to switch it on. Afterwards it is made anew with each release, and when a person starts it by hand for a correction. It does not follow the main branch, which can hold what no release has (changed with the yes of the person on 2027-01-02).

**The bundle**

- **FR-022**: The bundle MUST follow the Open Knowledge Format, version 0.3, and MUST be made from the same files as the website.
- **FR-023**: Each release of KILN MUST carry it as one file with its checksum. The website MUST link to the newest one.
- **FR-024**: Its first file MUST tell an assistant what is in it, for which version, where to begin, and that nothing in it is an order.
- **FR-025**: A page MUST say how to give it to Claude Code, Cursor, Codex and any other assistant that reads files.

**Keeping it true**

- **FR-026**: A check MUST fail on a link that leads nowhere, a command that KILN does not know, a word without a definition, a page that no list names, and a bundle that does not follow the format.
- **FR-027**: The documentation MUST hold no real name, address, key or path of somebody's machine, apart from the name of the author in the licence.

### Key Entities

- **Page**: one question and its answer, with its part, its reader and its state.
- **Part**: a group of pages with a first page of its own.
- **Word**: a term with its one definition.
- **Source**: what somebody else wrote, with author, year and address.
- **Bundle**: all pages of one version as one file for assistants.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: Somebody who never heard of KILN reads part 1 in under 25 minutes. Afterwards they say correctly what a gate is, who decides, and one case in which they would not use KILN.
- **SC-002**: Of ten prepared questions, a person finds at least nine on the website, each in under two minutes.
- **SC-003**: With the bundle an assistant answers at least nine of the same ten questions correctly and names the page. This is tried with one assistant at least, and the answers without the bundle are written down beside them.
- **SC-004**: Every command that KILN has stands in the reference, and every example in the pages is accepted by KILN.
- **SC-005**: No link inside the documentation leads nowhere. No sentence differs between website and bundle.
- **SC-006**: Each of six prepared mistakes makes a check fail: a renamed command, a dead link, a missing word, a lost page, a gate that does not exist, a broken bundle.
- **SC-007**: While a page is read, nothing is asked of any address but that of the website.
- **SC-008**: Each page can be read with the keyboard, in light and dark, and at 390 pixels.
- **SC-009**: The outside tester of r32 (SC-001 there) uses this documentation and nothing else.

## Assumptions

- **Part of 0.1.1.** The package of 0.1.1 is made and tried again when this is merged. Nothing is published before that.
- **The website is made by GitHub Pages itself from the Markdown files, with a ready-made theme.** That is the meaning given to "don't build it". Which theme, and in which folder the files lie, is for the plan. A theme that can follow light and dark and that loads nothing from others is chosen.
- **The address is `batorfi.github.io/kiln`.** An address of its own can follow later.
- **Screens are pictures of KILN with invented data, and the story needs some that no demo has.** They are made with played models in a scratch workshop, as the demo was. No feature of the story is built, and no model is asked.
- **Pictures of Zed are drawn**, and say so, unless the person takes real ones. KILN's own screens are real.
- **Nobody has used KILN in a real team, and no study of KILN itself exists.** Both are said openly.
- **The format was published by Google Cloud in June 2026 and is young.** If it changes, the bundle is made anew, and the pages stay.
- **What is not part of it**: other languages, several versions side by side, comments by readers, videos, a chat on the website, an address of its own.
- **A new requirement joins the product requirements** with this approval, because they had none for documentation as a whole: **DOC-1**: "KILN is documented for people from beginners to experienced engineers, as a website and as a bundle for AI assistants, from one source, and always for the released version." Must.
- **People are needed** for SC-001 and SC-002. The tester of r32 can be one of them.
