# Feature Specification: Concept Engineering, part 2

**Feature Branch**: `041-concept-engineering-part-2`

**Created**: 2026-12-23

**Status**: Draft

**Input**: Roadmap row r60 — "Concept Engineering, part 2 — visuals from editable sources, concepts revised while features are built, concepts cited as context at the gates, drift resolved by a person, an as-is concept set from an existing codebase's scan, shared sets in a team, a second opinion on request, and the Concepts screen in the browser". PRD requirements CONC-9 to CONC-15, and CONC-16 in the browser. Proven when a concept revised during a feature leaves that feature's pinned version unchanged and flags the affected queued rows; an as-is concept set drafted from a scan labels every claim *measured* or *inferred*; and a difference between concept and merged code is resolved only by a person. Concept: `docs/concepts/concept-engineering.md` §5 to §14. Depends on r39, r43 and r59, all done.

## Clarifications

### Session 2026-12-23

- Q: Is the row built and merged in one piece? → A: In three stages, each with its own pull request: stories 1 to 3, then 4 and 5, then 6 and 7. It stays one row on the roadmap, done after the third.
- Q: May an image model make pictures? → A: No. Every picture has a source that can be edited and checked.
- Q: What draws the pictures? → A: The browser that shows them. Nothing is installed for it, and exported image files are not promised.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Change the concept while features are built (Priority: P1)

An engineer learns something while a feature is in progress and revises a concept. The feature goes on with the version it was admitted with, and its next gate brief says that a newer one exists. A person can keep the old version or adopt the new one. Rows that are waiting in the roadmap and rest on the changed concept are marked at the next Roadmap gate. At every gate the brief shows the concepts the feature comes from, with their versions, as background. Judges can read them, but do not measure the work against them.

**Why this priority**: It is the first part of the row's proof, and it keeps a concept useful after the first roadmap without letting it move the ground under a running feature.

**Independent Test**: Admit a feature that serves a requirement, revise and approve the concept behind it, then open the feature's next gate and the next Roadmap gate. Check the version shown, the notice, and the marked rows.

**Acceptance Scenarios**:

1. **Given** a feature admitted with version 2 of a concept, **When** version 3 is approved, **Then** every brief and every role of that feature still gets version 2, and the next brief says that version 3 exists and what changed.
2. **Given** that notice, **When** a person adopts version 3 with a reason, **Then** the decision is recorded and later steps get version 3. What was already decided is not reopened.
3. **Given** two queued rows that serve requirements of the changed concept and one that does not, **When** the next Roadmap gate opens, **Then** exactly those two are marked with the change, and the person can still approve.
4. **Given** a feature gate, **When** its brief is shown, **Then** it names the concepts and requirements the feature comes from, with version and labels, apart from what the work is measured against.
5. **Given** a judge that objects only because the work differs from a concept, **When** the brief is shown, **Then** that point is marked as resting on background, and the judge's words and verdict are not changed.
6. **Given** a revision that contradicts a merged feature, **When** its checks run before approval, **Then** the feature is listed and the owner can still approve.

---

### User Story 2 - Recover the concept of an existing product (Priority: P1)

A team has a system and no description of the idea behind it. From a finished scan or an explore space, the concept-maker drafts a system map, the functional areas and a vocabulary. Each claim shows its place in the code and whether it was *measured* or *inferred*. Where the existing documents and the code disagree, both are shown. The engineers correct what is wrong and add what code cannot tell, such as why it was built this way. Where the product should change, a separate concept says how it will differ from today.

**Why this priority**: It is the second part of the row's proof, and most teams have existing code.

**Independent Test**: Scan a repository whose structure is known, draft the as-is set, and compare each claim's label and citation with the code. Correct one claim, approve a page, scan a newer commit, and check that the correction is still there.

**Acceptance Scenarios**:

1. **Given** a finished scan, **When** a person asks for an as-is draft, **Then** they get a system map, functional areas and a vocabulary, in which every claim about the system has a citation at the scanned commit and one of the two labels.
2. **Given** a claim that a model calls measured, **When** KILN has no measured fact for it, **Then** it is shown as *inferred*.
3. **Given** an engineer who corrects a claim, **When** the page is drafted again after a newer scan, **Then** their words stay, marked as from a person, and a disagreement with the code is shown and not decided.
4. **Given** an approved as-is page and a to-be concept for the same area, **When** either is read, cited in a brief or found by a question, **Then** it says which of the two it is.
5. **Given** a large product, **When** the person chooses one area, **Then** only that area is drafted, and the map says what has not been described.
6. **Given** any of these steps, **When** they have finished, **Then** nothing in the team's repository has changed.

---

### User Story 3 - Settle differences between the concept and the code (Priority: P2)

After a merge, KILN compares what was built with the concepts it touches. A difference appears as a finding that quotes the concept and points to the code. It does not interrupt anyone. A person decides: revise the concept, propose a feature that changes the system, or accept the difference with a reason. KILN corrects neither side.

**Why this priority**: It is the last part of the row's proof. It needs the versions of story 1.

**Independent Test**: Merge a feature that breaks one sentence of an approved concept, check the finding against the code, and resolve it in each of the three ways.

**Acceptance Scenarios**:

1. **Given** a merged feature that contradicts a concept, **When** the comparison ends, **Then** a finding quotes the sentence with its version, cites the code at the merged commit, and is labelled *inferred*.
2. **Given** a finding, **When** nobody resolves it, **Then** it stays open for as long as it takes, and no gate waits for it.
3. **Given** a finding, **When** a person chooses to revise, propose a feature or accept with a reason, **Then** the choice is recorded with their name, and the concept, the roadmap and the code are not changed by that choice alone.
4. **Given** an accepted difference, **When** later merges do not touch it, **Then** it is not reported again.
5. **Given** a merge that touches no concept, or a factory without a set, **When** it ends, **Then** nothing is reported.
6. **Given** a finding whose quotation or code cannot be found, **When** it would be shown, **Then** it is dropped and counted.

---

### User Story 4 - Work on concepts in the browser (Priority: P2)

An engineer opens the Concepts screen beside Roadmap and Knowledge. They see the whole set as a map and as a list, with status, owner, open questions and recent changes. They hold a session with the conversation on one side and the draft on the other, and see where each idea came from. They follow links between concepts, compare versions, and go from a concept to its requirements, rows and features. They see the checks and approve there.

**Why this priority**: Developing a concept is reading, comparing and rewriting side by side, which a terminal shows poorly. The command line already works without it.

**Independent Test**: In the browser alone, open a set, hold a session on one concept, accept one suggestion, edit a paragraph, approve, and follow the concept to a feature. Check that the command line shows the same state.

**Acceptance Scenarios**:

1. **Given** a set of approved and draft pages, **When** the screen opens, **Then** the map and the list show each with its status, owner and open questions, and every link can be followed in both directions.
2. **Given** a session begun in the terminal, **When** it is opened in the browser by the same person, **Then** the conversation, the draft and the origins are the same, and the reverse is also true.
3. **Given** a session open in two places, **When** both change the same part of the draft, **Then** the second change is not saved over the first, and its author sees both.
4. **Given** a draft whose text changed after its checks were shown, **When** the person approves, **Then** it is refused and the checks run again.
5. **Given** a merged feature, **When** its row is opened, **Then** the person can go back to the requirement and the concept it came from, and from the concept forward to the feature.
6. **Given** a person working only with the keyboard or a screen reader, **When** they do everything in this story, **Then** all of it can be done, and the map is also readable as a list.

---

### User Story 5 - Show an idea as a picture (Priority: P2)

In a session the engineer asks for a picture: the building blocks and how they relate, a flow, what a key screen could be like, or the whole idea on one page. The concept-maker makes it from a source that can be edited, with a sentence that says the same thing. The engineer changes the source or asks for a change, and accepts it as they accept text. A mock-up is always marked as illustrative.

**Why this priority**: A picture often settles in a minute what prose leaves vague, but every other story works without it.

**Independent Test**: Make one picture of each kind, change its source by hand, approve the page that holds it, and open the page in KILN and in an ordinary knowledge-base editor.

**Acceptance Scenarios**:

1. **Given** a request for a picture, **When** it is ready, **Then** the person sees the picture, its source and its sentence, and it enters the draft only when they accept it.
2. **Given** a source that cannot be drawn, **When** the picture is made, **Then** the person sees what is wrong and the source, and the approval is stopped until it can be drawn or is removed.
3. **Given** a concept mock-up, **When** it is shown anywhere, also in a gate brief, **Then** it is marked as illustrative and not as an approved design.
4. **Given** a source that contains a script, or an address elsewhere, **When** it is drawn, **Then** nothing runs and nothing is requested.
5. **Given** two versions of a page, **When** they are compared, **Then** the changes to a picture's source can be read like changes to text.

---

### User Story 6 - Share one set in a team (Priority: P3)

Engineers who build one product share one concept set in the team's knowledge. Everyone reads it, and anyone can begin a session on it. Each concept has an owner, and the team's rules may ask for a review by others. A new version of the vision or the PRD needs the team's agreement, as the team roadmap does. When two people revise the same concept, each sees that the other is doing so.

**Why this priority**: It matters only where several people build one product, and it rests on stories 1 to 4.

**Independent Test**: With two workshops in one team, share a set, revise one concept from both, agree a new PRD, and check what each factory reads and that no gate was settled by it.

**Acceptance Scenarios**:

1. **Given** a shared set, **When** a member's factory drafts a roadmap or opens a gate, **Then** it reads the shared version, and says so.
2. **Given** a proposed PRD, **When** fewer members have agreed than the team's rule asks for, **Then** the earlier version stays in force and shows who is still asked.
3. **Given** two members revising one concept, **When** the second begins, **Then** both are told. Both drafts are kept, and the second approval is refused until its author has seen the first change.
4. **Given** a new version agreed by the team, **When** it takes effect, **Then** no member's gate is settled and no feature in progress changes.
5. **Given** a member whose factory may send nothing outside, **When** the set was written with a cloud model elsewhere, **Then** they can read it, and their own factory still sends nothing.
6. **Given** a private session or draft, **When** the set is shared, **Then** nothing of it reaches the team.

---

### User Story 7 - Ask another model for its opinion (Priority: P3)

Before approving, the engineer asks a different model to look for contradictions, weak premises and missing parts. They see its remarks beside the draft, use what they find useful, and approve or not as they see fit.

**Why this priority**: It improves a concept, but it is advice and never needed.

**Independent Test**: Plant a contradiction between two concepts, ask for a second opinion, and approve without acting on it.

**Acceptance Scenarios**:

1. **Given** a draft, **When** the person asks for a second opinion, **Then** they first see which model gives it and where that runs, and it is another model than the one that helped to write the draft.
2. **Given** remarks, **When** the person approves without acting on them, **Then** the approval works, and the page does not say that a model approved it.
3. **Given** only one model is available, **When** they ask, **Then** KILN says so and asks nobody.
4. **Given** a remark, **When** the person takes it into the draft, **Then** it is marked *suggested* like any other idea from a model.

---

### Edge Cases

- **A feature was admitted before this row.** It has no pinned version. Its brief says so and shows the version in force, marked as such.
- **A row serves no requirement.** It pins the vision and the PRD only, and the brief says that no concept is named.
- **A pinned version was withdrawn since.** The feature keeps it, and the notice says that it is no longer in force.
- **A concept is revised twice during one feature.** One notice covers everything since the pinned version.
- **The concept and the specification disagree.** The specification counts. The difference is shown, not judged.
- **The scan is older than the code, or found almost nothing.** The as-is draft names its commit and what was not read. It does not fill gaps.
- **The code has changed under an approved as-is page.** The affected claims are marked. The page stays approved until a person approves a new version.
- **No model is available after a merge.** The comparison waits and is listed as not done. The merge does not wait.
- **One difference concerns several concepts.** It is one finding that names them all.
- **A team member leaves with a draft.** The draft is private and stays on their machine. The concept can get a new owner as before.
- **The team space cannot be reached.** Factories go on with the last version they have, and say how old it is.
- **The browser is closed during a session.** Nothing that was shown or saved is lost.
- **A source hides text for the model or for people.** It is material, as an imported document is, and what is hidden is shown with the source.

## Requirements *(mandatory)*

### Functional Requirements

**Revising while features are built (CONC-10)**

- **FR-001**: Admitting a feature MUST pin the versions of the vision, the PRD and every concept behind the requirements its row serves. Everything KILN gives the feature's roles and briefs from the set MUST be the pinned version.
- **FR-002**: Approving a new version MUST NOT change a feature in progress. The feature's next brief MUST say that a newer version exists, what changed and which requirements it touches.
- **FR-003**: Adopting a newer version for a feature MUST be a person's recorded decision with a reason. It MUST NOT reopen a settled gate.
- **FR-004**: The next Roadmap gate MUST mark every queued row that serves a requirement of a concept changed since the last approval there, and no other. It MUST NOT block. The planner MAY propose edits to those rows.
- **FR-005**: The checks before approval MUST list the requirements, queued rows, features in progress and merged features that the change touches. KILN MUST find these from recorded links. If a model is asked whether a merged feature is contradicted, its answer MUST be labelled *inferred*.
- **FR-006**: Rows that a planner proposes when a roadmap is shaped again MUST be able to name the requirements they serve, as in the first roadmap.

**Context at the gates (CONC-11)**

- **FR-010**: The briefs of the Roadmap, Concept, Architecture, Experience design, Specification and Documentation gates MUST show the parts of the pinned set named for each in `concept-engineering.md` §11.2, with version, status and labels.
- **FR-011**: These parts MUST be shown as background, apart from what the work is measured against, in the brief and in what a judge gets.
- **FR-012**: Judges MUST be told not to raise findings against a concept. A finding that names only a concept as its basis MUST be marked so for the person. KILN MUST NOT remove it or change the verdict.
- **FR-013**: No gate move, delegation or check MUST rest on the content of a concept page. The precondition of r59's FR-060 rests on recorded approvals and stays as it is.

**An existing product (CONC-12)**

- **FR-020**: A person MUST be able to start an as-is draft from a finished scan of a factory or an explore space, for the whole product or for one area.
- **FR-021**: The draft MUST hold a system map, functional areas and a vocabulary. Every claim about the system MUST cite code, history or a document at the scanned commit, and MUST be labelled *measured* or *inferred*. Only KILN MUST decide that something is measured.
- **FR-022**: Where a document and the code disagree, the draft MUST show both, with their places.
- **FR-023**: A person's correction or addition MUST be marked as from a person, MUST win over what was drafted, and MUST remain when the draft is made again.
- **FR-024**: Every page MUST be either *as it is* or *as it should be*, and MUST say which wherever it is shown or cited. A to-be page MUST be able to name the as-is page it departs from.
- **FR-025**: As-is pages MUST be approved, versioned, owned and linked like other concepts. A claim whose code has changed since MUST be marked, without changing the page.
- **FR-026**: Nothing MUST be written to the team's repository. A PRD MUST NOT be required for an existing product.

**Differences after a merge (CONC-13)**

- **FR-030**: After each merge KILN MUST compare what was built with the current approved concepts that the feature serves or whose cited code it changed. The comparison MUST wait behind feature work and MUST NOT delay the merge.
- **FR-031**: A finding MUST quote the concept with its version, cite the code at the merged commit and be labelled *inferred*. KILN MUST check that both exist, and MUST NOT show a finding for which one does not.
- **FR-032**: Only a person MUST resolve a finding: revise the concept, propose a feature, or accept the difference with a reason. The resolution MUST be recorded with their name. Passing time MUST NOT resolve one.
- **FR-033**: Revising MUST open a session that begins with the finding. Proposing a feature MUST make a proposal for the next Roadmap gate and admit nothing. An accepted difference MUST NOT be reported again until the concept or the cited code changes.
- **FR-034**: Findings MUST be shown as *worth knowing* and MUST NOT interrupt or block.

**Pictures (CONC-9)**

- **FR-040**: A person MUST be able to ask for a system picture, a flow or storyboard, a concept mock-up and a one-page infographic, and to edit the source of each.
- **FR-041**: Every picture MUST have a readable source kept with the page, a sentence that says the same thing, and an origin like any other idea. It MUST enter a draft only when a person accepts it.
- **FR-042**: The checks before approval MUST find a picture that cannot be drawn, has no sentence, or names a building block that the set does not know. The first two MUST stop the approval.
- **FR-043**: Every concept mock-up MUST be marked as illustrative wherever it is shown. It MUST NOT count as a design at the Experience design gate.
- **FR-044**: Drawing a picture MUST happen on this machine, MUST NOT run code from the source and MUST NOT request anything. KILN MUST NOT download a drawing tool by itself.
- **FR-045**: Approved pages with pictures MUST be readable in an ordinary knowledge-base editor.
- **FR-046**: Pictures MUST NOT come from an image model.

**The Concepts screen (CONC-16)**

- **FR-050**: The front door MUST have a Concepts screen with the set as a map and a list, a session with its draft, each page with its pictures, versions, requirements, rows and features, the PRD with its coverage, and open findings.
- **FR-051**: Everything a person can do with `kiln concept` in a session, on a draft, at an approval and on the PRD MUST be possible on the screen, with the same checks and refusals. The commands MUST keep working, and MUST gain what this row adds.
- **FR-052**: The screen and the terminal MUST work on the same session, and one MUST NOT overwrite the other's change unseen.
- **FR-053**: Private sessions and drafts MUST be shown only to their author. The screen MUST be reachable only as the front door is today.
- **FR-054**: From a merged feature a person MUST be able to go back to its requirement and concept, and from a concept forward to its rows, features and code.
- **FR-055**: Only an approval or a review that somebody asked for MUST appear as *waiting on you*.
- **FR-056**: The screen MUST follow KILN's own experience charter and design system. The change to the charter that adds this screen MUST be approved by a person before the screen is built.
- **FR-057**: Everything on the screen MUST work with the keyboard and a screen reader, and nothing MUST be shown by colour or position alone.

**A second opinion (CONC-14)**

- **FR-060**: A person MUST be able to ask a different model than the draft's for contradictions, weak premises and missing parts. The model and where it runs MUST be shown first, and the rules for what may leave the machine MUST apply.
- **FR-061**: The result MUST be shown as advice. It MUST NOT approve, stop or be needed for an approval, and MUST be private to the person who asked until they share it.

**In a team (CONC-15)**

- **FR-070**: Members MUST be able to share one concept set in the team's knowledge. Placing a factory's set there MUST be a person's deliberate act. A factory MUST read either its own set or the team's, and say which.
- **FR-071**: Each shared concept MUST have an owner. The team's rules MAY ask for reviews by others before an approval. A new version of a shared vision or PRD MUST need the team's quorum.
- **FR-072**: Beginning a revision of a shared concept MUST be announced to the members with the person's name and nothing of the draft. Both drafts MUST be kept, and a person merges them.
- **FR-073**: Nothing agreed in the team MUST settle a gate, admit a feature or change a feature in progress in any workshop.
- **FR-074**: Private sessions, drafts and second opinions MUST NOT reach the team. A page MUST show who contributed ideas, and MUST NOT count or rank people.
- **FR-075**: Before a page is shared, the person MUST see whether it holds anything marked *restricted*, and such content MUST NOT be shared. What a member's factory may send elsewhere MUST be decided by that factory's own rules only.

**Record and limits**

- **FR-080**: Pinning, adopting, superseding, adding a picture, finding and resolving a difference, sharing, announcing and agreeing MUST each be recorded with the person or the cause. Events MUST carry identifiers, versions and hashes, never text.
- **FR-081**: Every part MUST work in a `local-only` factory with a local model, and unavailable parts MUST be named.
- **FR-082**: Factories without a concept set, and sets made with r59, MUST work as before without any change by hand.

**Scope boundaries**

- **FR-090**: This row MUST NOT build as-is *specifications*, tours, recovered decisions or a readiness report (r46 to r48), or a screen for explore spaces.
- **FR-091**: This row MUST NOT build spikes or the candidate list (r35), or start a session from a Feed item (r54).
- **FR-092**: This row MUST NOT add a gate, a judge or a kind of move, or make a concept binding.
- **FR-093**: This row MUST NOT publish the set to the product's repository.

### Key Entities

- **Pinned set**: the versions of the vision, the PRD and the concepts that a feature was admitted with, and any later version a person adopted for it.
- **As-is page**: a concept page that describes the product as it is, with a citation and a label for each claim.
- **To-be page**: a concept page that describes what the product should become, and may name the as-is page it departs from.
- **Difference**: a finding after a merge, with the quoted concept, the cited code, and its state (open, or resolved in one of three ways, by whom and why).
- **Picture**: an editable source with its kind, its sentence and its origin.
- **Second opinion**: a model's remarks on one version of a draft, private to the person who asked.
- **Shared set**: a team's concept set, with owners, reviews asked for, and agreements.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: In 100% of tests that revise a concept during a feature, the feature's later briefs and roles get the pinned version, and the notice appears in the next brief.
- **SC-002**: At the Roadmap gate the marked rows match a list made by hand in every tested case: none missing and none too many.
- **SC-003**: In an as-is draft of a repository whose structure is known, 100% of claims have one of the two labels and a citation that opens at an existing place. 0 claims are *measured* because a model said so.
- **SC-004**: 100% of people's corrections are still there after a second scan and draft.
- **SC-005**: Across all tests, 0 differences are resolved, and 0 concepts, roadmaps or code files changed, without a person's recorded choice.
- **SC-006**: Ten merges with one planted contradiction each, and ten without, are compared with a real local model. The number found and the number reported wrongly are published in the notes, and every reported one has an existing quotation and place.
- **SC-007**: Across tests where a judge names only a concept as its basis, 100% of those findings are marked, and 0 verdicts are changed.
- **SC-008**: A person does the whole of story 4 in the browser without the command line, and the state shown in both is the same.
- **SC-009**: An automatic accessibility check of every new view finds 0 violations, and the whole of story 4 is done once with the keyboard alone.
- **SC-010**: Drawing any picture, also from a source made to do harm, leads to 0 requests and 0 scripts run.
- **SC-011**: Planted phrases from private sessions, drafts and second opinions are found 0 times in shared knowledge, events, briefs or the team space.
- **SC-012**: Across all team tests, 0 gates are settled or features changed in a workshop by an act of another one.
- **SC-013**: Factories without a set, and sets made with r59, behave exactly as before in 100% of tests.
- **SC-014**: In one live run, an engineer who knows an existing product reads its as-is set and marks each claim as right or wrong. The share that is right is reported, not assumed.
- **SC-015**: Stopping KILN at any point in a session, an approval, a comparison or a share loses nothing that was saved and creates 0 duplicate versions or findings.

## Assumptions

The first three were agreed on 2026-12-23 (Clarifications). The others are the author's own calls, open to change on review.

1. **One row, built in stages.** The row is larger than r59. Stories 1 to 3 hold its whole proof and are merged first, then 4 and 5, then 6 and 7. The row is done after the third stage.
2. **No image model.** Its output has no source to edit, compare or check, which the concept asks for. This answers open question 5 of `concept-engineering.md` §21.
3. **The browser draws the pictures.** The front door already runs in one, so no drawing tool has to be installed. The knowledge base keeps the source in forms that ordinary editors show. This answers open question 4 for concepts only; the interface gates may still choose a tool.
4. **A shared set does not carry anybody's rules.** The team shares pages, and each factory's own policy decides what that factory sends to a model. A page may have been written with a cloud model elsewhere; it shows that. This answers open question 2.
5. **Sharing begins in the team's knowledge, not by a link between factories.** A factory with a set of its own keeps it until a person places it there.
6. **"Touches" is computed from links**: a row serves a requirement, a requirement links to a concept, and an as-is claim cites a file. A concept that is linked to nothing is reported as touching nothing.
7. **Comparing with merged code needs a model**, so its findings are always *inferred*. A small local model will miss some and report some wrongly; SC-006 measures it.
8. **No new judge.** The comparison and the second opinion are advice to a person. Neither has a verdict, so Principle II does not apply to them. The plan must confirm this.
9. **A person still approves an as-is set**, because an approved page is what the planner and the briefs read.
10. **The Concepts screen starts from the designs of r59** (`specs/039-concept-engineering-part-1/design/`). New designs are needed for differences, versions, pictures and teams.
11. **The scan is r30's and r43's.** This row adds no other way to read code. Their limits remain: six parsed languages, and descriptions that rest on part of a large module.
12. **"Propose a feature" uses the roadmap proposals that exist.** The candidate list of r35 can take this over later.
13. **The judged and live criteria (SC-006, SC-014) need a real model, and SC-014 a person.** Their results are reported whatever they are.
