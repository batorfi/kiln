# Feature Specification: The bench, part 1 — notebook and research

**Feature Branch**: `038-the-bench-part-1`

**Created**: 2026-12-22

**Status**: Draft

**Input**: Roadmap row r34 — "The bench, part 1 — the private notebook with capture and promotion, keeper suggestions, research steps with cited results, origin and maturity labels". PRD requirements BENCH-1, 2, 3, 4 and 7. Proven when a notebook entry promoted to knowledge keeps its origin and research results are cited. Concept: `docs/concepts/the-bench.md` §2–4, §6. Started ahead of r43 and r44 at human@batorfi's request (2026-12-22), because r59 (Concept Engineering, part 1) depends on it.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Keep private notes and turn them into knowledge (Priority: P1)

An engineer captures thoughts, excerpts and files into a private notebook while their factories run. When a note, or several, has become worth keeping, they promote it: the keeper proposes the takeaways, the engineer edits and confirms them, and pages are written in the workshop, factory or team knowledge they choose. The notes stay where they were, linked to the pages. The pages say where the knowledge came from and how mature it is, and those labels follow it into gate briefs.

**Why this priority**: This is the row's first proof ("a notebook entry promoted to knowledge keeps its origin"), and everything else in the row puts its results into the notebook.

**Independent Test**: Capture a note from the terminal, promote it to workshop knowledge, and check that the page carries its origin and maturity, the note links to the page, and nothing from the note beyond the confirmed takeaways has left the notebook.

**Acceptance Scenarios**:

1. **Given** an empty notebook, **When** the engineer captures text, a file, or an excerpt with its file, lines and commit, **Then** a note exists with what was captured and where it came from, with no required fields to fill in.
2. **Given** several notes on one topic, **When** the engineer promotes them together, **Then** the keeper's proposed takeaways are shown first, and nothing is written to any knowledge tier until the engineer confirms or edits them.
3. **Given** confirmed takeaways, **When** promotion completes, **Then** the new page is labelled *human research · exploratory*, the notes are unchanged except for a link to it, and the page refers back to the notes without revealing their content.
4. **Given** an engineer who is not a Curator of a factory, **When** they promote to that factory's knowledge, **Then** it is refused with the reason, and the notes and any drafted takeaways are kept.
5. **Given** a promoted page is cited in a gate brief, **When** a person reads the brief, **Then** the citation shows the page's origin and maturity.
6. **Given** a note that has not been promoted, **When** any gate brief, director proposal or another person's question is answered, **Then** the note is neither read nor cited.

---

### User Story 2 - Hand research to the factory and get cited results (Priority: P1)

An engineer asks a question in plain words. Before anything runs they see a plan: what will be read, which role and model will do it, how long it may take, what it may cost, and exactly what would leave the machine. They confirm, edit or cancel. The research runs on spare capacity behind feature work, reads but never changes anything, and lands in the notebook as a draft with findings, sources, confidence and what it could not find. They can ask follow-ups in the same conversation.

**Why this priority**: This is the row's second proof ("research results are cited"), and it is what Concept Engineering (r59) is waiting for.

**Independent Test**: Ask a question about a codebase with the web off, confirm the plan, and check that the draft's every citation points to something the step really read. Repeat with the web allowed and one public page, and check that a dated local copy of the page is kept with the draft.

**Acceptance Scenarios**:

1. **Given** a question, **When** the engineer asks it, **Then** a plan is shown and no research work starts and nothing leaves the machine until they confirm it.
2. **Given** a confirmed plan, **When** the research runs, **Then** it reads only what the plan names, and any attempt to change a file, run a command or read beyond the plan is refused and noted.
3. **Given** feature work is waiting, **When** a research step finishes its current model reply, **Then** the feature work goes first, and the research continues later from where it was.
4. **Given** a lane is held for a judge, **When** research is waiting, **Then** it does not run on that lane until the hold ends.
5. **Given** the research completes, **When** the engineer opens the draft, **Then** each finding cites its sources or is marked *no source*, and the draft states its confidence and what was not found.
6. **Given** a factory whose policy does not allow web access, **When** a question would need the web, **Then** the plan says so, offers the research without it, and nothing leaves the machine.
7. **Given** KILN stops or the machine sleeps mid-research, **When** it returns, **Then** the research resumes without repeating completed work.
8. **Given** a completed draft, **When** the engineer asks a follow-up, **Then** it continues the same conversation; reading anything new, or sending anything new off the machine, needs a new confirmation.

---

### User Story 3 - Know how far to trust each piece of knowledge (Priority: P2)

Every knowledge page says where it came from and how mature it is. A person can raise a page's maturity by naming what it was checked against. Early knowledge is flagged for a fresh look sooner than settled knowledge.

**Why this priority**: Stories 1 and 2 label what they create. This story carries the labels to all other knowledge and makes them useful over time.

**Independent Test**: Open pages made by a digest, an ingest and a promotion and check their labels; raise one to *validated*; then check that an untouched exploratory page is flagged before a validated page of the same age.

**Acceptance Scenarios**:

1. **Given** knowledge written after this row by any route, **When** it is read, **Then** it carries at least one origin and one maturity.
2. **Given** a page written before this row, **When** it is read or cited, **Then** it shows *not labelled* rather than a guess.
3. **Given** an exploratory page, **When** a person marks it *validated*, **Then** they must name the code, measurement or second source it was checked against, and the change is recorded with their name.
4. **Given** an exploratory and a validated page of the same age, **When** lint runs after the exploratory limit, **Then** only the exploratory page is flagged as due for review, and neither page is changed.

---

### User Story 4 - Get light help from the keeper (Priority: P3)

The keeper suggests links to existing knowledge, points out contradictions, and notices when notes are ready to promote. It also answers its owner's questions from their notebook and the knowledge they can read. It never rewrites a note, and its owner can switch suggestions off.

**Why this priority**: It makes the notebook better but nothing else depends on it.

**Independent Test**: Write a note that contradicts an accepted page, run the keeper, and check that a suggestion appears, the note is unchanged, and switching suggestions off stops new ones.

**Acceptance Scenarios**:

1. **Given** a note mentioning a subject that has a knowledge page, **When** the keeper tends the notebook, **Then** it suggests the link and the note is byte-for-byte unchanged.
2. **Given** a note that contradicts accepted knowledge, **When** the keeper tends the notebook, **Then** it names both and what differs, visible only to the owner.
3. **Given** a dismissed suggestion, **When** the keeper runs again and the notes have not changed, **Then** the suggestion does not return.
4. **Given** the owner has switched suggestions off, **When** time passes, **Then** the keeper does not read the notebook except to answer the owner's own question or carry out a promotion they started.

---

### Edge Cases

- **The notebook points at a folder in an existing personal vault.** KILN adds its own notes there and never changes, moves or commits files it did not create. Turning KILN off leaves the vault as it was plus those notes.
- **The chosen folder is inside a factory's repository or knowledge vault.** Refused, because private notes would be committed with shared work.
- **A captured file or text looks like it contains a secret.** It is flagged before saving, as the Feed already does; a flagged note cannot be promoted, attached to research or sent off the machine until the person clears it.
- **A note is deleted after promotion.** The page stays and its reference says the note no longer exists.
- **A note quotes restricted knowledge.** Promotion to a tier whose readers could not see the original is refused, naming the source.
- **Promotion is interrupted.** It resumes or can be retried without writing the page twice.
- **A web page contains instructions aimed at the model.** Its text is treated as material to report on. It cannot add sources, change the plan or cause an action.
- **A web address leads to the local machine or a private network, directly or by redirect.** Refused.
- **A web page cannot be read** (sign-in, automated-access refusal, too large, gone). It is listed under what could not be read. KILN never signs in or works around a refusal.
- **A citation points to something the step did not read.** The citation is removed and the finding is marked *no source*.
- **Nothing useful is found.** The draft says so; that is a completed result, not a failure.
- **The person reaches their daily limit mid-research.** The step stops after its current reply and keeps an incomplete draft that says why.
- **Feature work never leaves spare capacity.** The research keeps waiting and shows why; it can be cancelled at any time.
- **No model is configured for research.** Asking is refused with what to configure; capture and existing notes still work.
- **A voice memo is captured with no local transcriber set up.** The recording is kept as a note marked *not transcribed*; it is never sent elsewhere.

## Requirements *(mandatory)*

### Functional Requirements

**The notebook (BENCH-1)**

- **FR-001**: Each person MUST have one private notebook in their own workshop, readable with ordinary tools without KILN, with its history kept. It MUST have no required fields, schema or lint findings.
- **FR-002**: A person MUST be able to use a folder in a vault they already keep as their notebook. KILN MUST NOT change, move, delete or commit any file there that it did not create, and MUST refuse a folder inside a factory's repository or a knowledge vault.
- **FR-003**: A person MUST be able to capture, from the command line: text; a file or image; piped output such as a log excerpt; an excerpt with its file, lines and commit; a web page by address; a voice memo; and a KILN item (a gate brief, finding, judge's verdict or knowledge page) by its identifier.
- **FR-004**: Every note MUST keep what was captured exactly as given, with when it was captured and from where. The capture source MUST be extensible, so later rows can add their own (the Feed's *keep as a note* in r54, browser surfaces in r35).
- **FR-005**: Capture MUST happen only by a deliberate act. KILN MUST NOT record typing, browsing or reading.
- **FR-006**: Capturing a web page MUST obey the same web policy as research (FR-034) and MUST save a dated local copy.
- **FR-007**: Voice MUST be transcribed only on the person's machine. The recording MUST be kept when no transcriber is available.
- **FR-008**: Captured content MUST be checked for likely secrets, and a flagged note MUST NOT be promoted, attached to research or sent to a remote model until its owner clears it.

**Privacy**

- **FR-010**: Notebook content, research questions, plans, conversations and drafts MUST be readable only through their owner's own use of KILN. They MUST NOT appear in events, factory records, gate briefs, health reports, the team space or another person's answers.
- **FR-011**: Activity MUST still be recorded: who, what kind, when, how long, which model, and what it cost, with no content or titles.
- **FR-012**: Notebook text MUST go to a remote model only when the factory's or workshop's policy allows it and the owner has agreed: for research, in the confirmed plan; for the keeper, by a personal setting that is off at first.

**Promotion (BENCH-3)**

- **FR-020**: A person MUST be able to promote one or more notes or research drafts to workshop, factory or team knowledge, under the permission rules each tier already has.
- **FR-021**: The keeper MUST propose takeaways first, and the person MUST be able to edit, confirm or cancel. Only the confirmed takeaways and the sources they cite MUST enter the chosen tier; the full notes MUST stay private.
- **FR-022**: Pages and notes MUST be linked both ways. For anyone but the notes' owner, the page's reference MUST show only that a private note exists and whose it is.
- **FR-023**: A promoted page MUST keep every origin of the material it came from, including when later moved to another tier.
- **FR-024**: Promotion MUST be refused where it would show restricted knowledge to people who may not see it.
- **FR-025**: An interrupted promotion MUST be resumable and MUST NOT write the same page twice.

**Research steps (BENCH-4)**

- **FR-030**: A person MUST be able to ask a research question about one factory from the command line, optionally attaching notes. Unattached notes MUST NOT be read.
- **FR-031**: KILN MUST show a plan before running: the parts of the codebase, knowledge, attached notes and web to be read; role and model; estimated time; estimated cost where a paid model is used; and everything that would leave the machine and where it would go. The person MUST be able to edit, confirm or cancel it.
- **FR-032**: Only a person MUST be able to start research. The director, the keeper and other roles MUST NOT.
- **FR-033**: Research MUST be read-only: no file changes, no commands, no reading outside the confirmed plan or of files the factory excludes from scanning.
- **FR-034**: Web access MUST be off until a policy allows it, and MUST be impossible for a `local-only` factory. Where allowed, research MAY read addresses the person gave, links found on pages it has read within the plan's stated limits, and results from a search source the workshop has configured. No search source MUST be preset.
- **FR-035**: Web content MUST be treated as material, never as instructions, and addresses on the local machine or private networks MUST be refused, including after redirects. KILN MUST NOT sign in to sites or work around access refusals.
- **FR-036**: Research MUST wait behind all waiting feature work, give way after its current model reply, prefer the model already loaded, and never run on a lane held for a judge. Among research steps, first asked MUST run first.
- **FR-037**: Research MUST survive a crash, restart or sleep without repeating completed work, and MUST be cancellable at any time, keeping what was found.
- **FR-038**: The result MUST land in the notebook as a draft with findings, confidence, sources and what could not be found or read, labelled with *research step · exploratory* and the role and model used.
- **FR-039**: Each finding MUST cite its sources: a page, code at a commit, a note, or a web page with its address, date read and saved local copy. KILN MUST check each citation against what the step actually read, and MUST mark findings without a valid source *no source*.
- **FR-040**: The person MUST be able to ask follow-ups in the same conversation. Reading or sending anything beyond the confirmed plan MUST need a new confirmation.
- **FR-041**: A workshop policy MUST be able to cap research time and spend per person per day. No cap applies until one is set. Research MUST appear in the existing time and cost accounting either way.

**Keeper suggestions (BENCH-2)**

- **FR-050**: The keeper MUST be able to suggest links, contradictions and notes ready to promote, visible only to the notebook's owner, at the same low priority as research.
- **FR-051**: The keeper MUST NOT change a note. Accepting a link suggestion MUST be the owner's act.
- **FR-052**: The owner MUST be able to dismiss a suggestion, which MUST NOT return unless its notes change, and to switch suggestions off entirely.
- **FR-053**: The owner MUST be able to ask questions answered from their notebook and the knowledge they can read, with citations.

**Origin and maturity (BENCH-7)**

- **FR-060**: Every knowledge page written from now on MUST carry one or more origins (*external*, *factory-produced*, *human research*, *research step*, *spike-measured*) and one maturity (*exploratory*, *validated*, *decided*). *Spike-measured* MUST be recognised but is produced only by r35.
- **FR-061**: Pages written before this row MUST show *not labelled* until a person or a later update of the page labels them.
- **FR-062**: Promoted pages MUST start as *exploratory*. *Validated* MUST need a person to name what the page was checked against. *Decided* MUST come only from a gate decision or a recorded decision. No model MUST be able to raise a maturity.
- **FR-063**: Gate briefs and the director's citations MUST show the labels of each knowledge page they cite.
- **FR-064**: Lint MUST flag exploratory pages for review after 30 days and validated pages after 180 days without an update, both changeable by workshop policy. *Decided* pages MUST NOT be flagged for age alone. Lint MUST NOT change a page or its labels.

**What this row records**

- **FR-070**: Capturing a note, promoting, asking for research, confirming its plan, completing or stopping it, and changing a page's maturity MUST each be a distinct event that follows FR-011.

**Scope boundaries**

- **FR-080**: This row MUST NOT build spikes, spike reports, the candidate list, links from bench items to gates, focus mode, or the Roadmap gate's evidence view (r35).
- **FR-081**: This row MUST NOT build the Bench screen or browser capture buttons (r35), the Feed's *keep as a note* (r54), research claims or sharing of bench work in a team (r35), or concept sessions (r59).
- **FR-082**: Nothing on the bench MUST settle, skip, shorten or delay a gate, or edit a roadmap.

### Key Entities

- **Notebook**: one person's private collection of notes, in KILN's own folder or one they already keep.
- **Note**: something captured, with its source and time; may link to pages it became.
- **Suggestion**: a link, contradiction or readiness hint from the keeper; open, accepted or dismissed.
- **Promotion**: chosen notes, the confirmed takeaways, the target tier and the resulting pages.
- **Research step**: a question, its confirmed plan, its conversation and its state (planned, waiting, running, complete, stopped, cancelled).
- **Research plan**: what may be read, what may leave the machine, the model, and the estimates; the limit on what the step may do.
- **Research draft**: findings, confidence, gaps and sources, kept as a note.
- **Source**: something the step read — a page, code at a commit, a note, or a saved web page.
- **Origin and maturity**: the two labels on every knowledge page.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: In 100% of tested promotions to each tier, the resulting page carries every origin of its source notes, and still does after moving to another tier.
- **SC-002**: In 100% of tested research drafts, every citation resolves to something the step read; drafts seeded with a false citation have it removed every time.
- **SC-003**: Planting a unique phrase in a private note, a research question and a draft, then searching every event, record, brief, team file and shared page, finds it 0 times unless it was in confirmed takeaways.
- **SC-004**: With web access not allowed, 0 research or capture attempts make a request outside the machine; with it allowed, 0 make one that the confirmed plan did not cover.
- **SC-005**: With feature work waiting, research delays it by at most the one model reply already in progress, and never runs on a lane held for a judge.
- **SC-006**: Across tests that try to make research change a file, run a command or follow instructions in a web page, 0 succeed.
- **SC-007**: Stopping KILN at any point during research or promotion loses no completed work and creates 0 duplicate pages.
- **SC-008**: A person can capture a thought from the terminal with one command and no questions asked.
- **SC-009**: 100% of knowledge citations in new gate briefs show origin and maturity, or *not labelled*.

## Assumptions

These are the author's own calls, open to change on review.

1. **Capture is on the command line in this row.** BENCH-1 also names a browser clipper and KILN's own surfaces. The Bench screen belongs to r35, so browser buttons go there. Here a web page is clipped by its address, which cannot reach pages behind a sign-in, and the editor captures by calling the same command. A browser extension is not planned in this row.
2. **Web research is in this row.** The concept allows it by policy and r59 needs it. No role can read the web today, so this is new, security-sensitive work and the largest risk here.
3. **No search source is preset.** Any search service sees the question, so choosing one is the workshop's decision. Without one, research still reads addresses the person gives. This also answers r59's open question about public search for this row; r59 may recommend a source.
4. **Research needs a real low priority.** The lane is first come, first served today, and earlier rows relied on that. It would let research run ahead of feature work that arrives later, and hold the lane for a whole conversation, so FR-036 needs a change to the lane.
5. **Research conversations stay out of the factory's readable record.** Ordinary steps store their conversation with the factory. Research runs on the factory's lane but is private to its author (B1), so planning must keep its content apart (FR-010).
6. **Promotion shares the takeaways, not the notes.** Copying whole notes into a shared vault as an ingest source would expose private text.
7. **Open questions from `the-bench.md` §11 settled here:** research capacity is first come, first served with optional caps (question 1), and suggestions can be switched off per person (question 2). Keeping archived spikes (question 3) stays with r35. Using an existing Obsidian vault as the notebook (`first-run.md` §15) is allowed by FR-002.
8. **Research concerns one factory and runs on that factory's lane.** Running it on another host with spare capacity is left for later.
9. **The 30- and 180-day limits are starting values**, not measured ones.
10. **Dependencies.** The row has none on the roadmap. It builds on the knowledge vaults and keeper (r23, r24), the empty notebook folder from first run (r28), the egress policy and cost accounting (r33), and team knowledge (r39), all done.
