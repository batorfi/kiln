# Feature Specification: Concept Engineering, part 1

**Feature Branch**: `039-concept-engineering-part-1`

**Created**: 2026-12-23

**Status**: Draft

**Input**: Roadmap row r59 — "Concept Engineering, part 1 — an engineer and the concept-maker role on the strongest reasoning model work out the product's concept together". PRD requirements CONC-1 to CONC-8, and CONC-16 on the command line. Proven when, in an empty repository, a person and the `concept-maker` produce an approved vision, brief and PRD with every idea's origin shown; the first Roadmap gate admits nothing before that; each public source used is cited and recorded; and a `local-only` factory does the same with nothing leaving. Concept: `docs/concepts/concept-engineering.md`. Depends on r29, r33 and r34, all done.

## Clarifications

### Session 2026-12-23

- Q: Who owns a product vision by default? → A: The person who creates it; they can hand it over.
- Q: Which public search source does research use? → A: Parallel Search, through its EU address, in `fast` mode (chosen after the comparison in `docs/concepts/search-providers.md`). It is the default: setup proposes it, a person accepts once for the workshop, and new factories then start with it on. Until then, or without a key, research reads only pages the person names and the links the plan allows on those sites.
- Q: How long are conversation transcripts kept? → A: Privately on the person's machine until they delete them, never in shared knowledge.
- Q: What must an approved concept read like, and where is it kept? → A: Professionally written technical prose that a person can read on its own, saved in the knowledge base.
- Q: How does a reader move between concepts? → A: Concepts link to each other in their text, and a generated concept map shows every page and its links in both directions.
- Q: Can an existing product document be imported? → A: Yes, as a draft that a person must review and approve.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Work out a concept in conversation (Priority: P1)

An engineer opens a concept session with a half-formed idea. The concept-maker asks what is behind it, one question at a time, disagrees where it has a reason, and turns the answers into a draft that the engineer can read and edit throughout. Every key idea in the draft shows whether it came from the engineer, from research or as a suggestion. The engineer accepts or drops suggestions. The concept-maker then writes the agreed ideas up as connected technical prose, which the engineer reads, corrects and approves. It becomes a page in the knowledge base that nobody but a person can change.

**Why this priority**: The conversation and the approved page are the capability. Everything else feeds them or uses them.

**Independent Test**: From a blank page, hold a session, stop it halfway, resume it, edit the draft by hand, and approve a vision. Check that the page shows every key idea's origin, that the engineer's own wording is intact, and that the conversation is nowhere in shared knowledge.

**Acceptance Scenarios**:

1. **Given** no concept set, **When** an engineer opens a session on the vision, **Then** the concept-maker starts by asking about their ideas and does not open with a finished concept.
2. **Given** a sentence the engineer wrote in the draft, **When** the concept-maker thinks it should change, **Then** it shows the proposed change with a reason, and the sentence stays as it was unless the engineer accepts.
3. **Given** a draft with two unaccepted suggestions, **When** the engineer asks to approve it, **Then** both are listed first, and neither is presented as part of the approved concept unless accepted.
4. **Given** a session stopped by the engineer, a crash or a restart, **When** it is resumed, **Then** the conversation, the draft and every origin are as they were.
5. **Given** an approved concept, **When** the knowledge keeper updates the knowledge base, **Then** the concept page is unchanged, and anything the keeper disagrees with is reported as a finding.
6. **Given** a draft of accepted but loose statements, **When** the engineer asks for it to be written up, **Then** the concept-maker proposes connected prose section by section, each showing the ideas it carries and any it left out, and the draft changes only where the engineer accepts.
7. **Given** an approved concept, **When** someone who was not in the conversation asks the knowledge base about its subject, **Then** the answer cites the concept page.
8. **Given** a set of several approved pages, **When** an engineer opens any one of them in an ordinary knowledge-base editor, **Then** they can follow links to the related concepts, see how each is related, and reach the map of the whole set.
9. **Given** a new concept that links to an approved one, **When** it is approved, **Then** the map shows the link from both sides and the approved page's text is unchanged.
10. **Given** a person who is neither the concept's owner nor a Decider, **When** they try to approve it, **Then** it is refused with the reason and the draft is kept.

---

### User Story 2 - Start a new product from its concept (Priority: P1)

A person starts a product in an empty repository. Before the first feature can be admitted, KILN asks for an approved vision, product brief and PRD. The concept-maker proposes how large the set should be, and the person decides. For a small library the whole step fits in one session. The PRD's requirements are drafted from the approved concepts, each with a stable number, a priority and a link to its concept. The constitution, the experience charter, the design system and the open technology choices are then drafted from the whole set.

**Why this priority**: This is the row's own proof, and it makes the concept count where a new product is most easily built wrong.

**Independent Test**: In an empty repository, try to admit a first feature and see it refused with what is missing. Produce and approve the vision, brief and PRD, then admit it.

**Acceptance Scenarios**:

1. **Given** a new codebase with no approved PRD, **When** a person tries to admit the first feature, **Then** it is refused, naming each missing part and how to make it, and nothing else about the gate changes.
2. **Given** approved concepts, **When** the PRD is drafted, **Then** each requirement has an id, a priority and a link to a concept, and one without a concept is flagged.
3. **Given** a small library, **When** the person chooses the smallest size, **Then** a vision and brief on one page and a PRD of a few requirements satisfy the step.
4. **Given** a product brief already approved with the existing command, **When** concept engineering starts, **Then** that brief is used as the set's brief and is not asked for again.
5. **Given** a factory created before this capability, or one for an existing codebase, **When** its Roadmap gate opens, **Then** the step is offered and nothing is refused for the lack of it.
6. **Given** an existing PRD or concept document, **When** the person imports it, **Then** it arrives as a draft labelled as imported, with nothing approved until they review it.

---

### User Story 3 - Use strong models and public sources safely (Priority: P2)

The first session offers to run the concept-maker on a strong cloud model and to allow public research. The person decides, and the choice applies to this role only. In a session they can ask for research, or accept an offer of it. They see the plan first, and findings return with citations. A finding enters the concept only when they take it in. A `local-only` factory does all of this with its own models and the person's own documents, and says what is unavailable.

**Why this priority**: Better models and evidence make better concepts, but stories 1 and 2 must work without either.

**Independent Test**: With cloud and web allowed, run research in a session and take one finding in; check its citation in the approved page and the record of what left. Repeat in a `local-only` factory and check that nothing left.

**Acceptance Scenarios**:

1. **Given** no choice has been made, **When** the first session opens, **Then** web search is proposed as the default and a cloud model as an option, nothing leaves the machine before the person accepts, and the decision is recorded.
2. **Given** the workshop has accepted web search as its default, **When** a new factory is created without choosing `local-only`, **Then** search is on for its research from the start, setup says so, and the person still confirms every research plan.
3. **Given** public research is allowed, **When** the concept-maker offers research, **Then** nothing is requested until the person confirms a plan that names the sources, the estimated cost and what would leave.
4. **Given** a completed research step, **When** the person takes a finding into the draft, **Then** it is marked *from research* and keeps its citation in the approved page; findings not taken in stay out.
5. **Given** public search is on and its key is set, **When** they confirm a research plan, **Then** only the search words go to the search provider, KILN reads the pages it finds itself, and findings cite those pages.
6. **Given** public search is on but its key is missing, its limit is reached or the provider fails, **When** research runs, **Then** it says so and continues with the pages the plan names, and no other provider or address is tried.
7. **Given** a `local-only` factory, **When** a session needs public research, **Then** it says plainly that this is unavailable, continues with sources the person provides, and nothing leaves the machine.
8. **Given** a session on a local model while feature work is waiting, **When** its current reply ends, **Then** the feature work goes first and the person is told the session is waiting.

---

### User Story 4 - Draw the roadmap from the concept (Priority: P2)

The planner reads the approved concepts and the PRD before it proposes a roadmap, and each row names the requirements it serves. At the Roadmap gate a person sees which requirements have a row, which are deferred, which have none, and which rows serve no requirement. Each row shows whether the concepts behind it are approved, still in draft or have open questions. None of this blocks.

**Why this priority**: It turns the concept into the program. It needs stories 1 and 2 first.

**Independent Test**: With an approved PRD of five requirements and a roadmap that covers three, open the Roadmap gate and check the coverage and readiness shown against a count made by hand.

**Acceptance Scenarios**:

1. **Given** an approved set, **When** the planner drafts the roadmap, **Then** its rows cite requirement ids that exist, and a citation of an unknown id is refused.
2. **Given** requirements with no row and a row with no requirement, **When** the Roadmap gate opens, **Then** both are listed, and the person can still approve.
3. **Given** a row whose concept has an open question, **When** the gate opens, **Then** the row shows that question.
4. **Given** the same PRD and roadmap, **When** coverage is computed twice, **Then** the results are identical and no model was used.

---

### Edge Cases

- **The engineer brings nothing.** The concept-maker asks about the problem and the people who have it. It does not fill the page by itself.
- **Accepting everything at once.** The person can accept several suggestions together, but each keeps the origin *suggested, accepted by* that person and is never shown as *from you*.
- **A person rewrites a suggestion.** Their version is marked *from you*, and the history shows that it began as a suggestion.
- **The approved page was edited outside KILN.** The change is shown and the page counts as a draft of the next version. The last approved version stays in force until a person approves the new one.
- **The draft changed after its checks were shown.** Approval is refused and the checks run again.
- **Two sessions on the same concept.** Both drafts are kept. The second approval is refused until its author has seen what the first one changed.
- **A conversation goes too deep.** The concept-maker says so and offers to keep the detail as a private note linked to the concept.
- **A requirement is removed.** It is marked as retired and its id is never used again.
- **A concept is replaced after the PRD was approved.** The approval check lists the requirements and rows it touches. The PRD does not change by itself.
- **An imported document contains instructions aimed at the model.** It is material to read, as a web page is.
- **Something shared looks like a secret, or is restricted.** It is not sent to a cloud model; the session says what was held back.
- **The transcript is deleted.** Approved pages, origins and citations remain. The record still shows that a session took place, without its content.
- **The cloud model cannot be reached.** The session says so and keeps the draft. It never moves to another model without telling the person.
- **The only owner has left.** A Decider can approve and can give the concept a new owner.
- **Approval is interrupted.** It completes or can be retried, and one approval makes one version.

## Requirements *(mandatory)*

### Functional Requirements

**The concept set (CONC-1)**

- **FR-001**: Each factory MUST be able to hold one concept set in its knowledge base: a vision, a product brief, a PRD, concept docs, a system map, a vocabulary and open decisions. The pages MUST be readable with ordinary tools without KILN.
- **FR-002**: Every concept page MUST show its status (*draft*, *approved* or *superseded*), its owner, its version and the origins of its key ideas.
- **FR-003**: The person who creates a page MUST be its owner by default, including the vision, and MUST be able to hand it to another member. A Decider MUST be able to reassign it. Every change of owner MUST be recorded.
- **FR-004**: Only a person's approval MUST change an approved concept. The knowledge keeper and every other role MUST NOT rewrite one; they MAY link to it or report a finding.
- **FR-005**: Every approved version MUST remain readable and comparable with later ones.
- **FR-006**: Concept docs MUST follow the shared outline in `concept-engineering.md` §5.2, with parts that have nothing to say left out.
- **FR-007**: Open decisions MUST show what is settled, by whom and when, and what is open. A technology choice raised here MUST become an open choice in the existing decision process, not a second list.

- **FR-008**: Approving a page MUST save it in the factory's knowledge base and list it in the knowledge index with its title and one sentence, as one change. Questions asked of the knowledge MUST be able to find and cite it. A later update by the knowledge keeper MUST NOT remove it from the index.
- **FR-009**: Every concept page MUST be written as professional technical prose that a reader can follow without the conversation: it opens with the whole idea in one paragraph, uses complete sentences and connected paragraphs, explains each term where it first appears, and gives an example where behaviour is described. Lists and tables MUST be used only for things that are lists or comparisons. The PRD keeps its numbered requirements, and the vocabulary and open decisions keep their entries, each introduced in prose.

- **FR-025**: Concept pages MUST link to the other concepts they depend on or affect, where the text mentions them, and MUST say in words how they are related. Terms MUST be able to link to the vocabulary, requirements to their concept, and any page to open decisions and other knowledge pages.
- **FR-026**: KILN MUST keep a concept map in the knowledge base, produced without a model: every page of the set with its one sentence, its status, the pages it links to and the pages that link to it. Every page of the set MUST link to the map, and the knowledge index MUST lead to it. The map MUST be current after every approval or shared draft.
- **FR-027**: The concept-maker MUST suggest links and relations it finds missing, under FR-012. Checks MUST show a concept without links to others, and a concept mentioned without a link; neither stops approval. Before a page is withdrawn or replaced, KILN MUST list the pages that link to it.
- **FR-028**: A link MUST keep working when a concept's title changes. Links MUST be ordinary knowledge-base links that work without KILN.

**Concept sessions (CONC-2)**

- **FR-010**: A person MUST be able to start a session on one concept or the whole set from a blank page, a private note, a document or an existing concept, and to stop and resume it at any time without loss.
- **FR-011**: The draft MUST be readable and editable by the person throughout the session.
- **FR-012**: The concept-maker MUST NOT change words a person wrote. It MUST show the proposed change and its reason, and apply it only when accepted. KILN MUST enforce this whatever the model returns.
- **FR-013**: The concept-maker MUST be instructed to start from the person's ideas, ask one question at a time with its reason, voice disagreement, show options where a real choice exists, and keep to concept depth.
- **FR-014**: Each session MUST end with what was settled, what is open and what could come next.
- **FR-015**: Conversations and unshared drafts MUST be private to their author and kept on their machine until they delete them. They MUST NOT appear in shared knowledge, events, gate briefs or another person's answers.
- **FR-016**: A person MUST be able to place an unfinished draft in the concept set deliberately, where it shows as *draft*. Nothing MUST be shared without that act or an approval.
- **FR-017**: The `concept-maker` MUST be a role of its own, on the strongest model it is allowed to use unless a person binds another. It MUST write only drafts, and MUST NOT edit code, the constitution or the roadmap, or approve anything.
- **FR-018**: A session on a local model MUST wait behind feature work, give way after its current reply, never use a lane held for a judge, and tell the person when it is waiting.

- **FR-019**: The concept-maker MUST offer to write up a draft as finished prose before approval, and a person MUST be able to ask for it at any time. It MUST propose the text section by section, name the ideas each section carries, and list any idea left out or added. It MUST follow FR-012: nothing changes until the person accepts, and they can keep their own wording. The write-up is optional for a person who writes the page themselves.

**Origins (CONC-3)**

- **FR-020**: Every key idea in a draft or approved concept MUST be marked *from you*, *from research* or *suggested*, and MUST show who brought or accepted it.
- **FR-021**: A suggestion MUST become part of a concept only when a person accepts it. Unaccepted suggestions MUST be listed at approval and MUST NOT enter the approved text.
- **FR-022**: What a model claims about an origin MUST NOT count. An idea a person stated in the conversation, which the concept-maker then only takes down, MUST be marked *from you* when KILN itself finds the person's own words in it; the wording still names the concept-maker, and the person sees the mark before accepting. In every doubt it is *suggested*. *(Changed on 2026-12-23, after the first session with a real model.)* A claim about the world without a source MUST be marked as an assumption.
- **FR-023**: Imported material MUST be marked as imported, with its file, until a person has reviewed it.
- **FR-024**: When ideas are written up, each MUST keep its origin. The page MUST show separately where an idea came from and who worded it.

**Approval (CONC-4)**

- **FR-030**: A concept MUST be approved only by its owner or a Decider, acting themselves. No model, delegation or passing of time MUST approve one.
- **FR-031**: Before approval KILN MUST run and show repeatable checks that use no model: required parts, links, consistent use of the vocabulary, sources, unaccepted suggestions, open questions, the writing (FR-009, as far as a program can check it), and the requirements and roadmap rows touched.
- **FR-032**: A missing required part, leftover placeholder text, a broken link or a citation without its source MUST stop the approval. Open questions, vocabulary differences and remarks on the writing MUST be shown and MUST NOT stop it.
- **FR-033**: Approval MUST apply to exactly the text that was checked, and approving again after an interruption MUST NOT make a second version.
- **FR-034**: Approving a concept MUST NOT admit a feature, settle a gate or change a roadmap.

**The PRD (CONC-5)**

- **FR-040**: The concept-maker MUST be able to draft PRD requirements from approved concepts. A person MUST be able to add, edit, reorder and remove them.
- **FR-041**: Every requirement MUST have an id that never changes and is never reused, a priority, and a link to a concept or a visible flag that it has none.
- **FR-042**: Goals and success measures in the PRD MUST link to the vision or the brief.
- **FR-043**: The PRD MUST change only when a person approves a new version, which MUST show the requirements added, changed and retired.
- **FR-044**: A person MUST be able to import an existing PRD or concept document. It MUST arrive as a draft, keep the requirement ids it already has where they are unique, and approve nothing.

**Models and public sources (CONC-6)**

- **FR-050**: The first session MUST offer the choice of a cloud model and of public research: off, only pages the person names, or public search as well. Public search MUST be the proposed default; a cloud model MUST NOT be. The choice MUST be a person's, recorded in the existing policy, and changeable later. A cloud model MUST be allowed for the `concept-maker` only, and public research for the `concept-maker` and the `researcher` only. Until the choice is made, nothing MUST leave the machine.
- **FR-051**: Every session MUST show its model and where that model runs, before anything is sent.
- **FR-052**: Research in a session MUST use the existing research steps with all their limits: a confirmed plan, read-only access, checked citations and saved copies. The plan MUST also show what the search terms reveal.
- **FR-053**: KILN MUST support Parallel Search as its public search provider, only through the provider's EU address. Once a person has accepted it as the workshop's default, a new factory MUST start with it on unless it is created as `local-only`, and MUST say so. Existing factories MUST NOT change until a person accepts it there. Its key MUST NOT be stored in configuration, the record or a page. Without search or its key, the session MUST say that research can read only the addresses the person gives and the links the plan allows.
- **FR-054**: Secrets MUST be checked for before anything is sent to a cloud model. Restricted knowledge MUST never be sent. The existing budgets MUST apply, and everything that leaves MUST be recorded.
- **FR-055**: Web pages, imported documents and research results MUST be treated as material, never as instructions.
- **FR-056**: Every part of stories 1, 2 and 4 MUST work in a `local-only` factory, with unavailable parts named.
- **FR-057**: A research plan that may search MUST name the provider, the most searches it may make and their highest cost. It MUST say that the model chooses the search words, so they can reveal parts of a private draft. Only those words and the plan's site limits MUST be sent; the conversation, the draft and a description of the goal MUST NOT be. The words used MUST be shown to the person afterwards.
- **FR-058**: Only titles and addresses MUST be kept from a search result, and only for the research that asked. They MUST NOT be shared or promoted. A finding MUST cite a page KILN read, never a search result.
- **FR-059**: KILN MUST enforce its own monthly limit on searches and count their cost in the existing budgets. The number and cost of searches MUST be recorded, without the words. A failed search MUST be reported, and MUST NOT lead to another provider or address.

**New codebases (CONC-7)**

- **FR-060**: In a new codebase, the first feature MUST NOT be admitted until a vision, a product brief and a PRD with at least one requirement have been approved. The refusal MUST name what is missing and how to make it.
- **FR-061**: This condition MUST rest on the recorded approvals, never on a model's judgement of the content.
- **FR-062**: The concept-maker MUST propose a size for the set, and the person MUST decide. The vision and the brief MAY share one page.
- **FR-063**: A brief approved through the existing `kiln brief` command MUST count as the set's brief, and that command MUST keep working.
- **FR-064**: The constitution, the experience charter, the design system and the list of open technology choices MUST be drafted from the approved concept set where there is one, with the origins and approvals they have today.
- **FR-065**: Factories created before this capability, and those for existing codebases, MUST be offered the step at their next Roadmap gate and MUST NOT be stopped by its absence. The offer MUST be possible to decline.

**Roadmap link (CONC-8)**

- **FR-070**: The planner MUST read the approved set and PRD when it drafts a roadmap, and MUST name the requirements each proposed row serves. Unknown ids MUST be refused.
- **FR-071**: The Roadmap gate MUST show computed coverage: requirements with a row, deferred, and with none, and rows that serve none. A person MUST be able to mark a requirement as deferred, with a reason.
- **FR-072**: Each row MUST show whether the concepts behind it are approved, in draft or have open questions.
- **FR-073**: Coverage and readiness MUST be computed without a model and MUST NOT block a decision at the gate.

**Command line and record (CONC-16, command line)**

- **FR-080**: `kiln concept` MUST let a person hold a session, see and edit a draft, list and read the set with versions and origins, run the checks, approve, import, change an owner, work on the PRD, see coverage, and delete their own transcript.
- **FR-081**: Opening a session, sharing a draft, accepting suggestions, approving or superseding a concept, changing an owner, and approving or amending the PRD MUST each be recorded as a distinct event with the person's name. Events MUST carry identifiers, versions and hashes, never text or conversation.

**Scope boundaries**

- **FR-090**: This row MUST NOT build visuals, pinning a concept version to a feature, notices to features in progress, concept citations at feature gates, drift findings, as-is concept sets from a scan, team sets with reviews and quorum, a second opinion, or the Concepts screen (r60).
- **FR-091**: This row MUST NOT build spikes or feature candidates (r35), or starting a session from a Feed item (r54).
- **FR-092**: This row MUST NOT let a judge raise a finding against a concept, or add a gate to the flow.

### Key Entities

- **Concept set**: a factory's approved and draft concept pages, with one current approved version of each.
- **Concept page**: one part of the set, with status, owner, version, origins and links.
- **Concept session**: a private, resumable conversation with a working draft.
- **Key idea**: a statement in a concept with its origin, the person who brought or accepted it, and any citation.
- **Suggestion**: a change or idea from the concept-maker; open, accepted or dropped.
- **Requirement**: a numbered PRD entry with a priority, a link to its concept, and a state (active, deferred or retired).
- **Approval**: who approved which exact version, with the check results they saw.
- **Coverage**: the computed match between requirements and roadmap rows.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: Starting from an empty repository, a person reaches an approved vision, brief and PRD and admits the first feature using only KILN, and for a small library does so in one session.
- **SC-002**: In 100% of attempts to admit a first feature in a new codebase with any of the three parts unapproved, admission is refused and every missing part is named.
- **SC-003**: 100% of key ideas in approved concepts show an origin; across tests where a model claims an idea came from the person, 0 are marked *from you* because of that claim.
- **SC-004**: Across tests where a model rewrites a person's words without asking, 0 of those changes reach the draft unaccepted.
- **SC-005**: Planting a unique phrase in a conversation and searching all shared knowledge, events and briefs finds it 0 times, unless the person put it in a shared draft or approved text.
- **SC-006**: 100% of findings taken in from public research carry a citation to a source that was read, and every site contacted is in the record.
- **SC-007**: In a `local-only` factory, the whole of SC-001 completes with 0 requests leaving the machine.
- **SC-008**: Stopping KILN at any point in a session or an approval loses no reply already shown, no edit already saved, and creates 0 duplicate versions.
- **SC-009**: Coverage at the Roadmap gate matches a count made by hand in every tested case.
- **SC-010**: Factories created before this row admit their next feature exactly as before in 100% of tests.
- **SC-011**: Across tests with search on, 0 requests to the provider contain anything but the search words, the site limits and fixed settings; 0 go to any address but its EU one; and 0 are made beyond the monthly limit.
- **SC-012**: In a trial of 20 real questions, at least 16 find a useful primary source in the first ten results. The trial needs the person's own account, and its result is reported, not assumed.
- **SC-013**: 100% of approved pages are found by a question to the knowledge base about their subject, and 0 contain placeholder text or parts of the conversation the person did not accept.
- **SC-014**: In the live run, a reader who was not in the conversation reads one vision and one concept doc and can state the idea, its limits and what is still open without asking.
- **SC-015**: In a set of at least five approved pages, every page can be reached from the knowledge index and from every other page by following links, 0 links are broken, and every link appears in the map from both sides.

## Assumptions

Apart from the answers under Clarifications, these are the author's own calls, open to change on review.

1. **The required step is a precondition, not a gate.** The Roadmap gate still decides everything, and Principle VI is untouched. Principle X says no gate move takes a knowledge page as its cause, so the condition rests on the recorded approval, not on what the page says. I read this as needing no constitutional amendment; the plan must confirm it.
2. **The concept-maker runs on the strongest allowed model although it is a producer.** The constitution puts producers on the cheapest model that the next gate can bound. Here the only bound is a person, and the planner already works this way.
3. **There is no way around the required step.** It can be made very small but not skipped, because the human's decision of 2026-12-22 made it required.
4. **Working drafts are private until shared.** The concept describes drafts as pages in the set and also says unshared sessions stay private. Making sharing a deliberate act satisfies both.
5. **Origins are kept by KILN, not declared by the model.** It knows what the person typed and what the model returned, so marks do not depend on the model being honest.
6. **"Key idea" means a statement that carries the concept**, such as a principle, a boundary, a building block or a requirement, not every sentence. The plan must define how one is recognised.
7. **A deferred requirement is one a person marked as deferred.** Coverage never guesses it from the order of rows.
8. **Revising an approved concept is possible in this row**, with its versions and the list of what it touches. Telling features in progress about it is r60.
9. **The set belongs to one factory in this row.** Sharing it across a team is r60. Until then, a team's members read it as they read other factory knowledge.
10. **The Concepts screen is r60**, so sessions here are held in the terminal, with the draft as a file the person can open in their own editor.
11. **Research and privacy come from r34, and remote models from r33.** This row adds no second way to read the web, store private text or reach a model. The search provider is reached through r34's web module.
12. **The person opens the search account.** They accept the provider's terms and set the key themselves. Everything except the trial (SC-012) can be built and tested without it.
13. **Good writing is judged by a person.** A program can find fragments, undefined terms and leftovers, but not whether a page is clear or true to the idea. The person who approves decides that. A small local model may write weaker prose, and the person can edit it or use a stronger model.
14. **The provider's promise needs confirming.** Its documentation says EU traffic is neither kept nor used for training, but its customer terms name no such exception. The person should have it confirmed in writing before searching for sensitive ideas. KILN says this when search is accepted; it cannot verify it.
15. **"Default" means accepted once, not assumed.** Principle VIII lets data leave only by a configured, recorded choice. Accepting the workshop default is that choice, and each new factory records it. A fresh install that searched before anyone agreed would need a constitutional amendment.
16. **Navigation in this row happens in the knowledge base itself**, in an editor that follows its links, such as Obsidian, or with `kiln concept map`. Following them in KILN's own browser screens is r60's.
