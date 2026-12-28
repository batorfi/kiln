# Feature Specification: Knowledge that links itself by meaning

**Feature Branch**: `050-links-by-meaning`

**Created**: 2026-12-28

**Status**: for review by human@batorfi, with the designs in [`design/`](./design/README.md)

**Input**: Roadmap row r64, "Knowledge that links itself by meaning", asked for by human@batorfi on 2026-12-28: knowledge that is added is linked by its meaning to what is there, and an engineer can have a whole knowledge base read for new links whenever they want. It depends on r24, r56 and r63, which are done. The release r32 waits for it.

## What is there today

When something is added to a knowledge base, the keeper writes a page and links it where its text names another page. The check under Upkeep finds words that speak of another page without leading there, and a person sets the link with one press (r63).

Both follow words. Nobody asks how two pages belong together when neither names the other: that a rule rests on a decision, that a guide is an example of a principle, or that a new page replaces an old one. A link also never says why it is there.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - What I add finds its place by itself (Priority: P1)

Anna adds the minutes of a meeting with the bank. The keeper writes the page "Card payments: what the bank allows". A moment later the page says under "Related" that "Trying a payment again" rests on it, and that it replaces "Card rules 2024". Each line has its reason. On the two older pages nothing has changed yet. KILN suggests a line for each of them, and Anna accepts one and turns the other down.

**Why this priority**: it is the feature. Knowledge grows by adding, and nobody links afterwards by hand.

**Independent Test**: In an invented base with played models, add a document that belongs with two older pages. Look at the new page, accept one suggestion, turn the other down, and take the document back.

**Acceptance Scenarios**:

1. **Given** a base with pages, **When** a document is added and its page is written, **Then** the page shows under "Related" at most five pages, each with how it belongs and why, without anybody asking.
2. **Given** a link on the new page, **When** a person opens the older page, **Then** it is unchanged, and beside it KILN suggests the same link in the other direction, with accept and turn down.
3. **Given** such a suggestion, **When** a person accepts it, **Then** the older page shows the new one under "Related", in the browser and in its file.
4. **Given** the document is taken back, **When** the new page goes, **Then** its links go with it, also from the older pages where they were accepted.
5. **Given** nothing belongs with the new page, **When** KILN has looked, **Then** it sets no link and says so where the addition is listed.

---

### User Story 2 - I see how pages belong together (Priority: P1)

Ben reads "Trying a payment again". Under "Related" he sees that it rests on "Card payments: what the bank allows", that "Billing retries" is an example of it, and why. He follows the first link. There he sees the same relation from the other side.

**Why this priority**: a link without its reason does not tell a reader whether to follow it.

**Independent Test**: Open two related pages in the browser, in the terminal and as files. Compare both directions and the reasons.

**Acceptance Scenarios**:

1. **Given** a page with related pages, **When** a person opens it, **Then** each stands there with the kind of relation in words, its title and its reason, sorted by kind.
2. **Given** a relation that both pages show, **When** a person changes from one to the other, **Then** it reads the right way round on each: "rests on" here is "is the ground for" there.
3. **Given** a relation that is wrong, **When** a person who may change the page removes it, **Then** it goes from both pages, and KILN does not suggest it again.
4. **Given** the page is opened in Obsidian or another editor, **When** a person follows a related page, **Then** it is an ordinary link of the page's text.

---

### User Story 3 - I have the whole base looked through (Priority: P1)

The base has grown to 214 pages in half a year. Ben opens Upkeep. KILN says how much there is to read, which model does it, that it runs elsewhere, and that it will cost about $0.10 and at most $0.30. He starts it, sees how far it is, and closes the browser. Later 23 new links between older pages wait for him, each with its reason. He accepts 19 and turns 4 down. In the next look these 4 do not come back.

**Why this priority**: it is what the user asked for in their own words, and the only way to link what was there before.

**Independent Test**: In an invented base with planted relations, start a look, stop it, go on, kill KILN in between, accept and turn down, and start a second look.

**Acceptance Scenarios**:

1. **Given** a knowledge base, **When** a person opens Upkeep, **Then** before the start they see how many pages are read, with which model, where it runs, the likely cost and the most it can cost.
2. **Given** a look that runs, **When** the person comes back, **Then** they see how far it is, what it has cost, and the suggestions so far.
3. **Given** a look that was stopped or cut off by a restart, **When** it goes on, **Then** it does not read again what it had read.
4. **Given** suggestions, **When** a person accepts one, several or all that they see, **Then** both pages of each show it, in one change that can be undone.
5. **Given** a suggestion that was turned down, **When** the base is looked through again, **Then** it does not come back. A person can still find it and bring it back.
6. **Given** nothing has changed since the last look, **When** somebody wants to start again, **Then** KILN says so before, and that only new and changed pages would be read.

### Edge Cases

- **Restricted pages.** They are never sent to a model elsewhere. An open page never names a restricted one, not even in a suggestion. The restricted page may name open ones.
- **Two bases.** A page of the factory may be linked to one of the workshop. The other way is not suggested, because the workshop's pages are read by people who do not have the factory's.
- **Approved concepts and generated reference pages.** Others may link to them. KILN writes no line into them; on the screen they still show who links to them.
- **A page changes after a suggestion.** The suggestion stays if both quoted places are still there. Otherwise it is dropped, and the page is looked at again in the next look.
- **A page is renamed or deleted.** Its relations follow the new name, or go. None leads nowhere.
- **A person writes or removes a line under "Related" in an editor.** Their line counts. One that they removed is treated as turned down.
- **The model names a page that does not exist, another kind of relation, or words that do not stand there.** KILN drops this answer and counts it. It is never shown.
- **A contradiction.** It is a relation, and as today also a finding under Upkeep, because somebody has to settle it.
- **No model, or it does not answer.** The addition is complete without links. The list of additions says so and offers to look again.
- **Two people decide on the same suggestion.** The first counts. The second sees who decided and how.

## Requirements *(mandatory)*

### Functional Requirements

**Relations**

- **FR-001**: A relation MUST have one of six kinds, each with its words for the other direction: rests on (is the ground for), part of (has the part), example of (has the example), replaces (is replaced by), contradicts (both ways), see also (both ways).
- **FR-002**: Each relation MUST have a reason of at most 200 characters, and the place on each of the two pages that shows it.
- **FR-003**: KILN MUST check each answer of the model before anybody sees it: both pages exist, the kind is one of the six, the quoted places stand there word for word, the pair is not related yet, and nobody has turned it down. What fails MUST be dropped and counted.
- **FR-004**: A relation MUST stand in the file of the page as an ordinary link under a heading "Related", with its kind and reason. No other sentence of a page MAY change.
- **FR-005**: Every page MUST show its related pages with kind, title and reason, in both directions, in the browser and in the terminal.
- **FR-006**: A person who may change the page MUST be able to remove a relation. It then goes from both pages.

**When something is added**

- **FR-007**: After each addition that writes a page (a document, a filed answer, a learning, a page that a person writes, and what a gate leaves behind) KILN MUST look by itself for what belongs with it. No gate, step or addition MAY wait for this.
- **FR-008**: The new page MUST get at most five relations at once, as part of its addition. No line MAY be written into an older page without a person's yes.
- **FR-009**: For each older page KILN MUST suggest the same relation from its side. A person who may change that page accepts it or turns it down.
- **FR-010**: Taking the addition back MUST take back its relations on all pages, and its open suggestions.
- **FR-011**: The list of additions MUST say for each which relations were set, which wait, or that there were none.

**A look through the whole base**

- **FR-012**: A person who may change a base MUST be able to start a look through it, in the browser and in the terminal. It MUST NOT start by itself.
- **FR-013**: Before the start KILN MUST say how many pages are read, how many are left out and why, the model, whether it runs elsewhere, the likely cost and the most it can cost. It MUST stop before it goes over that most.
- **FR-014**: While it runs KILN MUST show how far it is and what it has cost. The person can leave, stop it, and go on later. After a restart it goes on without reading twice.
- **FR-015**: A look MUST change no page. It leaves suggestions, each with kind, reason and both places.
- **FR-016**: A person MUST be able to accept or turn down one suggestion, or all that they see together. What was accepted together MUST be one change, and it can be undone.
- **FR-017**: A pair that was turned down MUST NOT be suggested again, by a look or an addition, unless a person brings it back.
- **FR-018**: A later look MUST read only pages that are new or changed since, against all others. A person can ask for a full one.

**Privacy and record**

- **FR-019**: A restricted page MUST NOT be sent to a model elsewhere, and MUST NOT be named on an open page, in a suggestion for one, or in a message about one.
- **FR-020**: The record MUST hold who started, stopped, accepted, turned down and removed, the numbers of what was found and dropped, and the cost. It MUST NOT hold the text of pages or reasons.

### Key Entities

- **Relation**: two pages, a kind, a reason, and the place on each page that shows it.
- **Suggestion**: a relation that waits for a person: where it comes from, and what became of it.
- **Look**: one run through a base: who started it, which pages it has read, its cost and how it ended.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: A document is added to a base of 50 pages. Within two minutes its page shows where it belongs, and every older page is the same letter for letter.
- **SC-002**: After accepting and then taking back the addition, all older pages are the same letter for letter as before it.
- **SC-003**: In an invented base of 40 pages with 20 planted relations, a real model finds at least 14, and at least 8 of 10 of all that it suggests are right. *It needs a paid trial, which is asked for first.*
- **SC-004**: A look that is stopped once and killed at every point reads no page twice, loses no suggestion, and decides none by itself.
- **SC-005**: Of 10 suggestions that were turned down, none comes back in the next two looks and three additions.
- **SC-006**: With 5 restricted pages in the base, no request to a model elsewhere holds one of them, and no open page or suggestion for one names them.
- **SC-007**: A look costs at most what was said before. For 200 pages a person decides about 20 suggestions in under five minutes.
- **SC-008**: Everything can be done with the keyboard, at a width of 390 pixels, and in the terminal.

## Assumptions

- **Which model links**: a new role, `page-linker`, on the cheap model, in KILN's own settings DeepSeek V4.1 Flash. In r63's trial it found 5 of 5 missing links by words in each of three runs, for less than a tenth of a cent each. If it misses SC-003, the standard model takes over.
- **KILN chooses what the model compares.** Reading each page against each other would be 23,000 pairs for 214 pages. KILN picks the likeliest pages for each one on this machine, and the model judges only these. The plan says how. Nothing new is downloaded for it.
- **The new page gets its links without being asked**, as the roadmap row says. They are part of the addition, which can be taken back, and each can be removed.
- **The check for missing links stays.** It works on words in a sentence, and this on whole pages. If a sentence already links the two pages, "see also" is not suggested for them.
- **The team's folder and the private notebook stay out.** In the team's folder KILN writes nothing by itself. The notebook belongs to one person.
- Pages that exist already are linked by a look, and never by the update of KILN.
- **For the product requirements** this is new, and is proposed with the approval of this specification: "KNOW-7 (Must): what is added to a knowledge base is linked by meaning to what is there, with the kind of relation and its reason. Older pages change only after a person's yes. A person can have a whole base looked through for new links at any time, and knows the cost before."
