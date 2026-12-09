# Feature Specification: The factory knowledge base

**Feature Branch**: `022-the-factory-knowledge-base`

**Created**: 2026-12-09

**Status**: Draft

**Input**: User description: "r23 — The factory knowledge base (kiln-v1 program, row r23). An LLM wiki per factory (raw sources, pages, schema, log as a projection) with ingest, query and lint as steps, the Obsidian vault contract readable in Zed, Curator edit rights, and knowledge cited in gate briefs. Scope: PRD KNOW-1 (factory half), KNOW-2, KNOW-3, KNOW-4 (factory half), and the citation slice of BRIEF-5. The workshop wiki, team knowledge, implementation digests/feature stories, the notebook/bench, a real people/roles ACL, and deep editor integration beyond plain-markdown readability are each a later row's job (r24, r38, r34/r35, r25, r44 respectively), not this one's."

## Clarifications

### Session 2026-12-09

- Q: Should ingest/edit operations on a factory wiki enforce that only a named Curator may perform them, or just record who did it without checking whether they're allowed, the same attribution-only pattern r21's steering and r13's moves already use, since no real people/roles/permission system exists until r25? → A: **Attribution only.** Every wiki-changing operation takes a `--by <actor>` the same way `kiln gate move --by` already does — recorded, never access-controlled. This matches r13's own carried-forward note that nothing yet distinguishes a person from a program as an actor, and r21's steering, which records `by` without enforcing who may steer. A real Curator ACL arrives with r25's people/roles system; this row does not anticipate it.
- Q: Should the keeper role's ingest/query/lint conversations call a real local model from this row's first implementation, or should this row build the step/event mechanism first with a scripted stand-in keeper, deferring real model calls to a later row? → A: **Real from the start.** r16's real-worker machinery (pi-ai conversations, tool sets, checkpoint/replay discipline) is already generic over role kind, reachable through `kiln.config/agents/<role>.md` + `tiers.yaml` with no per-role-name special casing; `kind: "keeper"` is already reserved in the config schema (`packages/record/src/config/schema.ts`), the same way `kind: "planner"` was reserved before r18 wired it straight to real conversations with zero changes to the walk engine. Nothing architecturally forces a scripted stage first, and building one here would be throwaway work this row does not need.
- Q: Lint is supposed to check the keeper's own work on a different model, or even a different model family per the concept doc's stronger claim — but cross-family judge routing doesn't exist until r33/r45, far later than r23. Should lint in this row just bind to the strongest available local tier with no real family-diversity guarantee, or add a minimal "not the same model id as the keeper" check now? → A: **Strongest-tier default, no family check.** Mirrors r18's own planner precedent for a tier `tiers.yaml` leaves silent: default to the strongest configured tier, accepted and recorded, never refused. True cross-family diversity needs a model landscape (r33) and remote judges (r45) this row's own dependency (r20 only) does not reach; building a narrower, local-only stand-in for it now would be scope this row does not need and a later row would likely replace rather than build on.
- Q: Should this row add a browser screen for the wiki (start an ingest, ask a question, see lint findings and citations), satisfying constitution IX's CLI/browser parity rule within this row itself, or stay CLI/channel-only and leave a browser surface to a later row? → A: **CLI/channel-only this row.** The row's own text names no screen or region, unlike r22's, which implied one; "readable in Zed/Obsidian" is this row's actual reading surface, and gate-brief citations (FR-050/051) already surface in the browser through r20's existing gate-brief rendering with no new region of their own. The experience charter's own "S8 Knowledge" screen stays unbuilt and unclaimed by any row until a later one takes it on.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - A Curator teaches the wiki a new source (Priority: P1)

A Curator has something the factory should know — a design note, an incident report, a customer request. They add it to the factory wiki and start an ingest. The keeper reads it, talks through what's new and what it changes with the Curator, then writes a summary, updates every page the source touches, updates the index, and commits — one commit for the whole ingest. The Curator sees exactly what changed and can adjust a page or revert the whole thing if the result is wrong.

**Why this priority**: without ingest, there is no wiki — every other story in this row depends on a factory wiki actually containing something a Curator put there.

**Independent Test**: start a kiln owner process for a factory with no wiki yet, add one raw source, run an ingest naming it, and confirm a commit lands containing a source summary, at least one new or updated page, and an updated index — and that reverting that commit restores the wiki to its exact prior state.

**Acceptance Scenarios**:

1. **Given** a factory with an empty wiki, **When** a Curator adds a source to `raw/` and starts an ingest, **Then** the keeper discusses the source's takeaways, writes a summary, creates or updates the pages it touches, updates `index.md`, and commits all of it as one commit.
2. **Given** an ingest in progress, **When** the owner process is killed mid-conversation, **Then** restarting it resumes the same ingest from where it left off, and no half-written page or partial commit is ever left behind.
3. **Given** a completed ingest the Curator disagrees with, **When** they revert it, **Then** the wiki returns to exactly the state it was in before that ingest — every page, the index, and the log.
4. **Given** an ingest that contradicts an existing page, **When** the keeper writes its summary, **Then** the contradiction is named in the ingest summary, resolved or left open, and never silently overwritten.

---

### User Story 2 - Anyone asks the wiki a question and gets a cited answer (Priority: P1)

Someone who can read the factory — an engineer, a Decider, the director planning a roadmap — asks the wiki something in plain language. The keeper reads the index, then the pages that matter, and answers with citations to the pages it used (which themselves cite their own sources). If the answer is worth keeping, a Curator can file it back as a permanent page.

**Why this priority**: querying is the other half of what makes a wiki useful day to day — without it, ingest only ever produces pages nobody reads.

**Independent Test**: with a wiki already containing at least one page, ask it a question whose answer the page covers, and confirm the answer cites that page by name, and that a Curator can file the answer back as a new page in one more step.

**Acceptance Scenarios**:

1. **Given** a wiki with existing pages, **When** anyone permitted to read the factory asks a question, **Then** the keeper answers with citations to the pages it drew on.
2. **Given** a good answer to a question, **When** a Curator chooses to file it back, **Then** it becomes a new page, reachable from the index like any other.
3. **Given** a question the wiki has no grounds to answer, **When** it is asked, **Then** the keeper says so plainly rather than inventing an answer with no citation.

---

### User Story 3 - Lint keeps the wiki honest (Priority: P2)

Periodically, a lint pass checks the wiki's health: contradictions between pages, pages whose claims rest only on the keeper's own prior writing, pages nobody has reviewed in a long time, orphan pages, missing cross-references — and, separately, that the vault itself is still a valid Obsidian vault. Lint never edits anything; it produces findings, and whoever keeps the wiki decides what to do with each one.

**Why this priority**: a wiki that drifts silently is worse than no wiki — lint is what keeps the compounding memory trustworthy, but a factory can ingest and query usefully before its first lint pass runs.

**Independent Test**: deliberately introduce a vault-contract violation (a broken wikilink) and a content issue (two pages that contradict each other), run lint, and confirm both are reported as findings naming the exact page and problem, with nothing auto-fixed.

**Acceptance Scenarios**:

1. **Given** a wiki with a broken wikilink, **When** lint runs, **Then** it is reported as a finding naming the page and the broken link.
2. **Given** two pages that contradict each other, **When** lint runs, **Then** both are named in a single finding describing the contradiction.
3. **Given** a page whose `reviewed` date is older than the configured threshold, **When** lint runs, **Then** it is flagged as stale.
4. **Given** any finding lint reports, **When** the pass completes, **Then** nothing in the wiki has been edited by lint itself — only findings exist, for a person to act on.

---

### User Story 4 - The wiki is a real Obsidian vault anywhere it's opened (Priority: P2)

A Curator opens the factory wiki's folder directly in Obsidian — wikilinks, backlinks, properties and the graph all work, with no KILN involved. They open the same folder in Zed and every page reads as clean markdown with readable front-matter. They edit a page directly in either tool; the next time KILN reads the repository, that edit is picked up, attributed to whoever committed it, and treated as part of the wiki from then on.

**Why this priority**: the vault contract is what makes the wiki worth anything outside KILN — a wiki unreadable without KILN is a database, not a wiki — but it matters once pages exist to read, after ingest (P1) is working.

**Independent Test**: open a factory wiki's folder directly in Obsidian with no KILN process running, confirm every link resolves and every page shows clean properties; separately, edit a page's text directly with a plain text editor, commit it, and confirm KILN's next read records that edit attributed to its author.

**Acceptance Scenarios**:

1. **Given** a factory wiki folder, **When** it is opened as an Obsidian vault, **Then** every wikilink resolves, every page's front-matter displays as Properties, and nothing requires a community plugin.
2. **Given** the same folder opened in Zed, **When** any page is viewed, **Then** it reads as plain, correctly formatted markdown with no KILN-specific syntax.
3. **Given** a page edited directly outside KILN and committed, **When** KILN next reads the repository, **Then** the edit is recorded, attributed to its committer, and the index and any links affected by a rename stay consistent.
4. **Given** a page renamed by a direct edit, **When** KILN next reads the repository, **Then** the old title is kept as an alias and nothing that linked to it breaks.

---

### User Story 5 - A gate brief shows what the wiki contributed (Priority: P3)

When a Decider opens a gate brief, it includes a "Context from the wiki" entry: the pages the keeper's relevant queries drew on, each labelled with the page it came from and flagged if it hasn't been reviewed in a long while. The brief never treats any of this as a reason to decide one way or another — it is there to inform, exactly like a judge's finding, never to settle anything.

**Why this priority**: this is the row's own payoff for every other story — a wiki nobody can see from a gate is only useful to whoever thinks to go ask it directly; it is last because it depends on gate briefs (r20) and a wiki with something to cite (P1–P2) already existing.

**Independent Test**: with a wiki containing at least one reviewed page and one stale page, open a gate brief for a feature that would plausibly cite the wiki's content, and confirm both a fresh citation and a stale-flagged citation render correctly, with no gate-deciding behavior attached to either.

**Acceptance Scenarios**:

1. **Given** a gate brief for a feature in a factory with a wiki, **When** the brief is assembled, **Then** it includes a "Context from the wiki" entry naming every page cited, each labelled with its own page.
2. **Given** a cited page whose `reviewed` date is older than the configured threshold, **When** the brief renders it, **Then** it is shown flagged as potentially stale.
3. **Given** a wiki citation shown in any brief, **When** a gate move is made, **Then** nothing about the citation is checked, required, or consulted by the move itself — the citation is read-only context, never a cause.

### Edge Cases

- What happens when an ingest crashes partway through the keeper's conversation? It resumes from its last durable checkpoint on restart; a half-written page or partial commit is never left in the wiki.
- What happens when two ingests are requested for the same factory wiki at once? They run one at a time, like any other step on the factory's lane — never two concurrent writers to the same vault.
- What happens when a Curator edits a page directly (in Obsidian or a text editor) while an ingest touching the same page is already in progress? The ingest's own commit and the direct edit are two separate commits in sequence; whichever lands second is what the vault (and KILN's next read) reflects, and nothing is silently merged.
- What happens when a page is renamed? Its old title is kept in `aliases`, and every link to it is updated in the same commit — old links keep resolving.
- What happens when an existing file under `raw/` is changed after the fact (outside KILN)? It is reported, since `raw/` is immutable by convention; KILN keeps citing the version it originally ingested until a person reverts the change.
- What happens when a query has no page in the wiki that actually answers it? The keeper says so rather than answering without a citation.
- What happens when a page's front-matter is missing or malformed? Lint reports it as a vault-contract finding; the page is not blocked from being read, only flagged.
- What happens when a filed-back answer's name collides with an existing page's title? The file-back is refused by name, the same way a duplicate name anywhere else in the vault is — one name, one page.

## Requirements *(mandatory)*

### Functional Requirements

**The three layers (KNOW-1, factory wiki only)**

- **FR-001**: Each factory that has opted into a wiki MUST have its own vault: an immutable `raw/` for sources, a keeper-written `pages/` for the wiki itself, a schema file (`AGENTS.md`) naming the vault's conventions, and an `index.md` catalog of every page with a one-line summary.
- **FR-002**: `raw/` sources MUST never be edited by the keeper once added; a change to an existing file under `raw/` MUST be reported, not silently accepted.
- **FR-003**: Pages under `pages/` MUST be written and updated by the keeper and MAY be edited directly by a Curator, in KILN or any other editor.
- **FR-004**: `log.md` MUST be generated from the factory's own ordered record, never hand-edited, so it cannot drift from what happened.

**Ingest (KNOW-2)**

- **FR-010**: A Curator MUST be able to add a source to a factory's `raw/` and start an ingest, optionally naming what to focus on.
- **FR-011**: An ingest MUST be a single durable, resumable conversation between the keeper and the person who started it, ending in exactly one commit containing the source summary, every page it touched or created, and the updated index.
- **FR-012**: An ingest interrupted before its commit MUST resume from its last durable checkpoint on restart, and MUST NOT leave a partial commit behind.
- **FR-013**: Every completed ingest MUST produce a summary showing its takeaways, every page changed with what changed, every new page, and any contradiction the keeper resolved or left open.
- **FR-014**: A Curator MUST be able to revert a completed ingest as a whole, restoring the wiki to its exact state immediately before that ingest.

**Query (KNOW-2)**

- **FR-020**: Anyone permitted to read a factory MUST be able to ask its wiki a question in plain language.
- **FR-021**: An answer MUST cite the pages it drew on, and MUST NOT be given with no citation when the wiki has no grounds to answer.
- **FR-022**: A Curator who asked a question MUST be able to file a good answer back as a new page, reachable from the index like any other.

**Lint and the vault contract (KNOW-2, KNOW-3)**

- **FR-030**: A lint pass MUST check a wiki's content health (contradictions between pages, pages resting only on the keeper's own prior writing, stale pages past their `reviewed` date, orphan pages, missing cross-references) and its vault conformance (broken wikilinks, duplicate or ambiguous page names, forbidden characters in titles, malformed or missing front-matter, plugin-only syntax, broken embeds) in the same pass.
- **FR-031**: Lint MUST only ever produce findings — it MUST NOT edit any page, revert any change, or otherwise alter the wiki itself.
- **FR-032**: Whoever keeps the wiki (a Curator, for a factory wiki) MUST decide what happens to each finding — fixed, dismissed, or left as a known gap — and that decision MUST be recorded.
- **FR-033**: Every wiki MUST be a plain git repository and a valid Obsidian vault: wikilink syntax for internal links, file names unique across the whole vault, no characters Obsidian or the filesystem reject in names, UTF-8 with LF line endings and no byte-order mark.
- **FR-034**: Every page's front-matter MUST use only Obsidian's simple property types (text, list, number, checkbox, date), and MUST NOT depend on any community plugin anywhere in the vault.
- **FR-035**: Renaming a page MUST keep its prior title in `aliases` and update every link to it in the same commit.

**Curator edit rights and attribution (KNOW-4, Clarifications)**

- **FR-040**: Every operation that changes a wiki (an ingest, a direct page edit, a revert, a filed-back answer) MUST record who performed it, attributed by name, in the factory's own ordered record.
- **FR-041**: This row MUST NOT enforce who may perform a wiki-changing operation — attribution is recorded, not access-controlled (Clarifications); a real Curator permission system is a later row's job.
- **FR-042**: A page edited directly outside KILN (in Obsidian, Zed, or any editor) MUST be picked up and recorded, attributed to its committer, the next time KILN reads the repository.

**Cited in gate briefs (BRIEF-5, factory-wiki slice)**

- **FR-050**: A gate brief for a feature in a factory with a wiki MUST include a "Context from the wiki" entry naming every page the keeper's relevant queries cited.
- **FR-051**: A cited page whose `reviewed` date is older than a configurable threshold (default 90 days) MUST be flagged as potentially stale wherever it is cited in a brief.
- **FR-052**: No gate move, delegation, or check MUST take a wiki citation as its cause (constitution X) — a citation is read-only context, never a condition any move checks or requires.

**The keeper role (KNOW-2, Clarifications)**

- **FR-060**: Ingest, query, and lint MUST each run as an ordinary KILN step on the factory's lane, through the same real, role-driven worker mechanism r16 built — `kind: "keeper"` reusing the existing config and conversation machinery unmodified, never a second, bespoke conversation path.
- **FR-061**: When `tiers.yaml` leaves the keeper or lint role unbound, it MUST default to the strongest configured tier, accepted and recorded, never refused (Clarifications) — this row does not require or check that lint runs on a different model family than the keeper.
- **FR-062**: Every wiki operation MUST commit at least one event from the set `wiki.ingest_started`, `wiki.ingest_completed`, `wiki.page_edited`, `wiki.reverted`, `wiki.query_answered`, `wiki.answer_filed`, `wiki.lint_finding`, `wiki.finding_resolved`, `wiki.schema_changed` to the factory's own ordered record, through the same backbone every other event already commits through.
- **FR-063**: Ingest, query, lint, and revert MUST each reach the `kiln` CLI and the owner's existing channel; this row MUST NOT add a browser screen or region for the wiki (Clarifications) — a cited page already renders inside the existing gate-brief region (FR-050/051) through r20's own rendering, with no new region of its own.

### Key Entities

- **Factory wiki vault**: a per-factory git repository holding `raw/`, `pages/`, `AGENTS.md`, `index.md` and a generated `log.md` — this row's own storage, living alongside the factory's existing store on its one host.
- **Source**: an immutable document under `raw/`, added by a Curator, read but never edited by the keeper.
- **Page**: a markdown file under `pages/` with wikilink-formatted YAML front-matter, written by the keeper and editable directly by a Curator.
- **Ingest**: a durable, resumable step that turns one source into a single commit of wiki changes.
- **Query**: a durable step that answers a question with citations, optionally filed back as a page.
- **Lint finding**: a reported issue (content or vault-contract) that the wiki's keeper never resolves on its own — a person decides.
- **Keeper**: the dedicated `kind: "keeper"` role that reads, writes, and maintains the wiki, bound through r16's existing real-worker mechanism.
- **Curator**: the person attributed as the actor on a wiki-changing operation — a recorded label this row does not yet enforce as a permission.
- **Wiki citation**: an entry in a gate brief naming a page the keeper's query drew on, labelled stale when past its review threshold, never a cause for any gate decision.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: A Curator can add one new source and see every page it touches updated, in a single ingest conversation, with **0** manual cross-reference edits needed afterward.
- **SC-002**: Anyone permitted to read a factory gets a cited answer to a plain-language question about its wiki, **100%** of the time the wiki has grounds to answer — and a plain "no grounds to answer" the rest of the time, never an uncited guess.
- **SC-003**: **100%** of a factory wiki's pages open as a fully-linked note in Obsidian and as clean, plain markdown in Zed, with **0** broken wikilinks and **0** plugin-only syntax anywhere in the vault.
- **SC-004**: A lint pass surfaces **100%** of a set of deliberately introduced vault-contract violations (a broken link, a duplicate name, a forbidden character, malformed front-matter) in a single pass, with **0** of them auto-fixed.
- **SC-005**: Reverting an ingest restores the wiki to a state **byte-identical** to its state immediately before that ingest, with **0** manual cleanup.
- **SC-006**: Every gate brief for a feature in a wiki-enabled factory shows which pages informed it, each labelled with its own review age, and **0** gate decisions are ever blocked, required, or changed by a wiki citation alone.

## Assumptions

- **Curator edit rights are attribution-only this row (decided, see Clarifications)** — every wiki-changing operation records its actor by name; nothing yet checks whether that actor was allowed to perform it. A real, enforced Curator permission system is r25's "people and roles" job, not this row's.
- **Keeper conversations are real from the start (decided, see Clarifications)** — ingest, query, and lint each run through r16's existing, role-agnostic real-worker mechanism, using the `kind: "keeper"` role already reserved in the config schema; no scripted stand-in keeper is built or later replaced.
- **Lint has no cross-family model guarantee this row (decided, see Clarifications)** — it defaults to the strongest configured tier, like r18's planner. True cross-family judge diversity needs a model landscape (r33) and remote judges (r45) this row does not depend on.
- **No browser screen is added for the wiki this row (decided, see Clarifications)** — ingest, query, lint, and revert reach the CLI and the owner's channel only; the experience charter's own "S8 Knowledge" screen stays unbuilt, unclaimed by any row today, left for whichever later row takes it on.
- **The vault lives in a fixed local directory alongside the factory's existing store, as a plain git repository on this one host.** Making a factory's store — and its wiki with it — portable across hosts is `factories-anywhere.md`'s job (r37), far later than this row's dependency (r20 only).
- **The workshop wiki, team knowledge, and anything "anyone in the workshop can edit" are out of scope.** This row builds the factory wiki and the Curator's own edit rights over it only; the workshop wiki (open to everyone, included read-only in every factory vault) is r24's and r38's job.
- **Implementation knowledge — digests, feature stories, overviews, explainers, how-tos, reference pages, and code-drift checking — is out of scope.** `wiki.digest_proposed`, `wiki.digest_added`, `wiki.page_drifted`, `wiki.learning_recorded` and `wiki.workshop_updated` are not committed by this row; a factory's own gate record becoming a wiki source, and the pages that describe how code was built, are r24's "implementation knowledge" job.
- **The notebook, origin labels, and maturity labels are out of scope.** `the-bench.md`'s private, unruled per-person vault and its promotion-by-ingest mechanism belong to r34/r35.
- **A full codebase scan and brownfield knowledge discovery are out of scope.** `raw/scan/<commit>/` facts and `pages/codebase/` pages from an existing codebase's full scan are r30's and `brownfield.md`'s job.
- **Deep editor integration beyond plain-markdown readability is out of scope.** Ready-made Zed projects per vault, Zed-openable tours, and a read-only KILN MCP server serving wiki content to editor agents are `zed-integration.md`'s proposal, built in r44.
- **No real multi-person access-control system exists yet anywhere in the codebase** — "Curator" is a recorded label on an action's actor field this row introduces, not an enforced identity, consistent with every actor-attribution convention KILN already has (`kiln gate move --by`, r21's steering).
