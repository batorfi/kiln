# Feature Specification: Implementation knowledge and the workshop wiki

**Feature Branch**: `023-implementation-knowledge-and-the-workshop-wiki`

**Created**: 2026-12-10

**Status**: Draft

**Input**: User description: "r24 — Implementation knowledge and the workshop wiki (kiln-v1 program, row r24). Implementation digests per gate, feature stories, overviews, explainers and how-tos grounded in code at a commit with drift flagged; a workshop wiki anyone may edit, included read-only in every factory vault. Scope: PRD KNOW-5 and KNOW-6, and the gate-brief extensions they imply on top of r23's own BRIEF-5 citation slice. The multi-factory workshop registry, team-space cross-workshop sharing, a full codebase scan, the notebook/bench, a real people/roles ACL, deep editor integration, and whether a mature wiki becomes training data are each a later row's job (r25, r38, r30, r34/r35, r25, r44, and an undecided future respectively), not this one's."

## Clarifications

### Session 2026-12-10

- Q: When a learning is proposed for the workshop wiki, how does it avoid carrying a factory's restricted or sensitive content into that open, anyone-can-edit wiki? → A: **Automatic block.** A learning (or any other page) that touches content marked restricted is refused outright at the proposal step itself — it never reaches the workshop wiki by this or any other automatic path. This is a stricter guarantee than a human-review gate on promotion: restricted content cannot cross the boundary even for a moment awaiting a person's review: it simply never leaves the factory wiki where it was marked restricted.
- Q: Where does the workshop wiki's own git store actually live, given this row depends only on r23 and not r25 (the row that builds a registry for more than one factory)? → A: **Built now, as a separate, sibling vault/store.** The workshop wiki is this row's own deliverable, not a later row's — r23's own spec already assigned it to r24 by name, and the row's own text names it directly. It is built as its own, separate store next to the single factory's existing one, structured from day one as the workshop's own thing, so r25 can later register further factories against the same workshop wiki with no rework. Nothing is deferred and nothing is built as a disguised subset of the one factory's own store.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - A feature's story grows itself, gate by gate (Priority: P1)

As a feature moves through its gates, nobody writes anything down — the factory does. The moment each gate settles, KILN writes a digest of what the record shows (what was decided, what was rejected and why, what a judge found) into the factory's own raw sources, labelled as the factory's own production. The wiki keeper reads each digest, at low priority, typically while the factory is waiting on a person anyway, and grows that feature's story: opened at the Concept or Specification gate, extended at every gate after, completed at the Merge gate. By the time the feature merges, its story already exists — nobody had to go back and reconstruct it.

**Why this priority**: this is the row's own reason to exist — every other page type in this row is detail on top of a feature having a story at all; without it, implementation knowledge is just a plan that never executes.

**Independent Test**: walk one feature through several gates in a factory with a wiki, confirm a digest lands in the factory's raw sources the instant each gate settles, confirm the keeper's own ingest of each digest extends the same feature-story page rather than creating a new one each time, and confirm the story is marked complete only once the Merge gate settles.

**Acceptance Scenarios**:

1. **Given** a gate that has just settled, **When** the settlement is recorded, **Then** a digest of that gate's own record (decisions, rejected alternatives, judge findings, fix rounds, restarts, steering, tool approvals) is added to the factory's raw sources automatically, labelled as factory-produced, with no approval step.
2. **Given** a digest just added, **When** the keeper next has lane time (typically while the factory waits on a person), **Then** it ingests the digest and extends that feature's own story page rather than starting a new one.
3. **Given** a feature still short of its Merge gate, **When** its story page is read, **Then** it is marked "in progress" together with the gate the feature has reached so far.
4. **Given** a feature whose Merge gate has just settled, **When** the keeper ingests that digest, **Then** the feature's story page is marked complete, and the Merge gate's own brief shows what the feature added to the wiki with the story linked first.
5. **Given** a digest a Curator disagrees with, **When** they revert it like any other wiki change, **Then** the wiki returns to its state immediately before that digest was ingested.

---

### User Story 2 - A workshop wiki anyone can improve (Priority: P1)

Alongside every factory's own wiki sits one more: the workshop wiki. It holds what no single factory owns and every factory needs — how the local models behave, how Ollama and the host work, team conventions, shared-service contracts, lessons that proved true in more than one place. Anyone in the workshop can add a source, run an ingest, edit a page or file an answer back — there is no Curator gate here, only attribution and a lint pass like any other wiki. Because it sits inside every factory's own vault as a read-only copy, a factory's own pages can link straight to it.

**Why this priority**: this is the row's other half, named equally in the row's own text — a factory's knowledge compounds faster once the ground everyone shares does not have to be rediscovered inside every factory separately.

**Independent Test**: from a workshop with one factory, add a source to the workshop wiki and run an ingest as someone who is not that factory's Curator, confirm it succeeds and is attributed to them, confirm the resulting page appears inside the factory's own vault under a read-only folder, and confirm a direct edit attempted inside that read-only copy is reported rather than kept.

**Acceptance Scenarios**:

1. **Given** the workshop wiki, **When** anyone in the workshop adds a source, runs an ingest, edits a page, or files an answer back, **Then** the operation succeeds and is attributed to them by name — no Curator permission is required or checked.
2. **Given** a change just made to the workshop wiki, **When** a factory's own vault is next read, **Then** the change appears inside that factory's vault as part of its read-only `workshop/` copy.
3. **Given** a factory's own read-only `workshop/` copy, **When** someone edits a page inside it directly rather than in the workshop wiki itself, **Then** the edit is reported and not kept — the factory's copy still reflects the workshop wiki's own content.
4. **Given** a feature newly admitted at the Roadmap gate, **When** its own gate briefs are assembled from then on, **Then** they read the workshop wiki exactly as it stood at that feature's admission, not whatever the workshop wiki has become since — reproducible across the whole feature, updated only between features.

---

### User Story 3 - Deeper knowledge about one feature, grounded in its own code (Priority: P2)

Beyond the story of how a feature came to be, a person exploring the code wants to know why it is the way it is, how to use or extend it, and exactly what its interfaces are. As a feature clears the gates that prove each of these true — Architecture for the intended shape, Code review and Verification for why and how, the Merge gate for the interfaces — the keeper writes a technical overview, an explainer per significant decision, and a how-to once the behaviour is proven; a reference page listing the exact interfaces is produced straight from the code itself at the merge commit, never written by the keeper. Every one of these cites the code it is about with a short excerpt, its path, its lines, and the commit it was true at.

**Why this priority**: valuable on its own, but it is detail layered onto a feature that already has a story (P1) — a factory can ship useful implementation knowledge with just feature stories before this layer exists.

**Independent Test**: walk a feature through Architecture, Code review, Verification, and Merge in a factory with a wiki, and confirm a technical overview exists after Architecture (and is revised after Code review), an explainer exists for at least one significant code decision after Code review and Verification, a how-to exists after Verification, and a reference page exists at Merge whose content comes from the code at the merge commit rather than from a keeper-written conversation.

**Acceptance Scenarios**:

1. **Given** a feature whose Architecture gate has settled, **When** the keeper ingests that gate's digest, **Then** a technical overview page exists describing the intended structure; **when** Code review later settles, **then** the same page is revised to describe the actual structure.
2. **Given** a significant decision visible in the code after Code review and Verification, **When** the keeper writes about it, **Then** an explainer page exists citing the code excerpt, the judge findings, and any human notes that shaped it.
3. **Given** behaviour proven by Verification, **When** the keeper writes about it, **Then** a how-to page exists citing the code, the tests that prove each step, and the specification.
4. **Given** a feature's Merge gate, **When** it settles, **Then** a reference page listing its exact interfaces, settings, or files is produced deterministically from the code at the merge commit — never drafted by the keeper as a conversation.
5. **Given** any of these pages, **When** it cites code, **Then** the citation is a short excerpt (around 15 lines) with the file's path, its lines, and the commit, reproduced in the page so it still reads correctly after the code moves on.

---

### User Story 4 - Lint catches knowledge the code has outgrown (Priority: P2)

Code written today changes tomorrow. Lint gains two new checks on top of r23's own: a page is flagged "drifted" the moment the code it cites has changed since the commit it names, with the diff that caused it shown alongside the flag — and an explainer or how-to's own claims about the code are checked against that code by a model from a different family than the keeper, exactly as r23's own lint already does for a factory wiki's content more broadly. Neither check edits anything; both only ever produce findings for a person to act on.

**Why this priority**: without this, implementation knowledge decays exactly the way the concept it is built on warns against — pages that quietly stop being true. It depends on pages already existing (P1–P3) to have anything to check.

**Independent Test**: let a page cite a code excerpt, then change that code, run lint, and confirm the page is flagged drifted with the diff shown; separately, let an explainer make a claim its cited code does not support, run lint, and confirm that claim is reported as a finding — with neither page auto-edited by either check.

**Acceptance Scenarios**:

1. **Given** a page citing code at a commit, **When** that code changes afterward and lint next runs, **Then** the page is flagged "drifted," with the diff that caused the drift shown alongside the flag.
2. **Given** a drifted page cited in an open gate's brief, **When** that brief is shown, **Then** the drift flag is shown wherever the page is cited.
3. **Given** an explainer or how-to making a claim about code, **When** lint checks it against the code it cites, **Then** a claim the code does not support is reported as a finding, the same way a contradiction between two pages already is.
4. **Given** either check's finding, **When** lint's pass completes, **Then** nothing has been edited, reverted, or otherwise altered by lint itself — only findings exist, for whoever keeps the wiki to act on.

---

### User Story 5 - Learnings are captured the moment they happen (Priority: P3)

Something unexpected happens — a judge finds something nobody predicted, a fix round fails, a step restarts, a model misbehaves, an assumption turns out wrong. The moment it happens, a learning page is written from the event that revealed it, not reconstructed afterward from memory. A learning that would hold true beyond the one factory where it happened is proposed to the workshop wiki, where anyone can turn the proposal into a real page.

**Why this priority**: valuable, but the smallest and most occasional slice of this row — a factory can have a complete, useful implementation knowledge base (P1–P4) for a long time before its first genuinely surprising event happens.

**Independent Test**: force a fix round to fail (or a step to restart) in a factory with a wiki, and confirm a learning page is written from that specific event with no delay, and that it is shown as a candidate for the workshop wiki rather than silently staying factory-only.

**Acceptance Scenarios**:

1. **Given** a judge finding something unexpected, a failed fix round, a restarted step, a misbehaving model, or a wrong assumption, **When** the event that reveals it is recorded, **Then** a learning page is written from that event, not reconstructed later.
2. **Given** a learning that plausibly holds beyond the one factory where it was written, **When** it is written, **Then** it is proposed for the workshop wiki rather than staying silently factory-only.
3. **Given** a proposed learning, **When** anyone in the workshop reviews it, **Then** they can turn it into a real workshop-wiki page or leave the proposal unacted on — nothing promotes itself automatically.
4. **Given** a learning that touches content marked restricted, **When** it would otherwise be proposed for the workshop wiki, **Then** the proposal is refused outright at that step — the learning stays factory-only, and nothing restricted ever reaches the workshop wiki by this path.

---

### User Story 6 - A gate brief shows the whole knowledge story so far (Priority: P3)

Building on r23's own "Context from the wiki" entry, a gate brief for a feature with implementation knowledge shows every page that feature has produced so far — its story first, then whatever overview, explainers, how-tos, and learnings exist at that point — and flags plainly when any cited page (from the factory wiki, the workshop wiki, or this feature's own growing knowledge) is stale, drifted, or changed since the gate opened. None of it is ever a reason a gate moves one way or another.

**Why this priority**: this is where every other story in this row becomes visible to the person actually deciding — but it depends on there being knowledge to show (P1–P5) first.

**Independent Test**: open a brief for a feature partway through its gates with an in-progress story, a drifted explainer, and a workshop-wiki citation pinned from an earlier version than the workshop wiki's current one, and confirm all three render with their correct labels and flags, with no gate-deciding behavior attached to any of them.

**Acceptance Scenarios**:

1. **Given** a gate brief for a feature with implementation knowledge, **When** it is assembled, **Then** it links that feature's own story first, followed by its other pages, each labelled by page type.
2. **Given** a cited page that is drifted, stale past its review threshold, or changed since the gate opened, **When** the brief renders it, **Then** the flag is shown plainly alongside the citation.
3. **Given** a cited workshop-wiki page with a newer version than the one pinned for this feature, **When** the brief renders it, **Then** it notes that a newer version exists.
4. **Given** any of this brief's knowledge citations, **When** a gate move is made, **Then** nothing about any citation is checked, required, or consulted by the move itself.

### Edge Cases

- What happens when a gate settles but the feature's wiki has not opted in (no factory wiki exists)? No digest is written and nothing in this row runs — implementation knowledge requires r23's factory wiki to already exist for that factory.
- What happens when two gates for the same feature settle in close succession, before the keeper has ingested the first digest? Both digests queue on the factory's lane like any other wiki ingest; they are ingested one at a time, in the order their gates settled, never concurrently against the same vault.
- What happens when the keeper is busy with a feature-work step when a digest is ready? The digest waits — implementation-knowledge ingests run at low priority and never delay or interrupt a feature step.
- What happens when a reference page's generator finds the code at the merge commit inconsistent with itself (for example, a documented interface that no longer exists)? The generator produces the page from what the code actually shows; a stale claim elsewhere that disagrees with it is lint's job to flag, not the generator's.
- What happens when a feature is abandoned rather than merged? Its story stays "in progress" at whatever gate it last reached — nothing retroactively marks it complete or deletes it.
- What happens when the workshop wiki changes while a feature is mid-flight? The feature's own `workshop/` copy and its briefs keep showing the version pinned at that feature's admission; the live workshop wiki keeps moving; the two are reconciled only for the feature's next, later admission.
- What happens when a learning is proposed for the workshop wiki but nobody ever acts on the proposal? It stays a visible, unpromoted proposal — nothing expires or auto-promotes it.
- What happens when a learning worth proposing touches content marked restricted? The proposal is refused outright at that step (Clarifications) — restricted content never crosses from a factory wiki to the workshop wiki by this or any other automatic path.
- What happens when an explainer's cited code and a how-to's cited code overlap, and one drifts but not the other? Each page is checked and flagged independently, even when they cite the same file.

## Requirements *(mandatory)*

### Functional Requirements

**Implementation digests (KNOW-5, digest slice)**

- **FR-001**: The instant any gate settles for a feature in a factory with a wiki, KILN MUST write a digest of that gate's own record (decisions and who made them, rejected alternatives, judge findings, fix rounds, restarts, steering, tool approvals) into that factory's raw sources, with no approval step.
- **FR-002**: Every digest MUST be labelled as produced by the factory itself, distinguishing it from any source a Curator added, exactly as the wiki already distinguishes outside knowledge from its own.
- **FR-003**: A Curator MUST be able to revert a digest's own ingest like any other wiki change.
- **FR-004**: Digests MUST be ingested by the keeper on the factory's lane at low priority, never delaying or interrupting a feature-work step already running.

**Page types grounded in code at a commit (KNOW-5, page slice)**

- **FR-010**: A feature's story page MUST open at its Concept or Specification gate, be extended at every gate it reaches after, and be marked complete only once its Merge gate settles; before that it MUST be marked "in progress" together with the gate reached so far.
- **FR-011**: A technical overview page MUST exist once a feature's Architecture gate settles, describing the intended structure, and MUST be revised once Code review settles to describe the actual structure.
- **FR-012**: An explainer page MUST exist for each significant code decision visible once Code review and Verification have settled, grounded in the code excerpt, the judge findings, and any human notes that shaped it.
- **FR-013**: A how-to page MUST exist once Verification has proven the behaviour it describes, grounded in the code, the tests that prove each step, and the specification.
- **FR-014**: A reference page listing a feature's exact interfaces, settings, or files MUST be produced deterministically from the code at the Merge gate's own commit, never authored by the keeper as a written conversation.
- **FR-015**: Every page that cites code MUST reproduce a short excerpt (around 15 lines) with that code's path, lines, and commit, and MUST list the code it covers in its own front-matter so the wiki can be explored starting from a file.

**Drift and code-grounded claims (KNOW-5, lint slice)**

- **FR-020**: Lint MUST flag a page "drifted," with the diff that caused it, the moment the code it cites has changed since the commit the page names.
- **FR-021**: Lint MUST check every explainer's and how-to's claims against the code they cite, using a model from a different family than the keeper, and MUST report an unsupported claim as a finding.
- **FR-022**: Neither the drift check nor the code-grounded-claims check MUST edit, revert, or otherwise alter any page — each MUST only ever produce a finding for a person to act on.
- **FR-023**: A gate brief citing a drifted page MUST show the drift flag wherever that page is cited.

**Learnings (KNOW-5, learning slice)**

- **FR-030**: The moment a judge finds something unexpected, a fix round fails, a step restarts, a model misbehaves, or an assumption proves wrong, a learning page MUST be written from that event, grounded in the event itself.
- **FR-031**: A learning that plausibly holds beyond the one factory where it was written MUST be proposed for the workshop wiki; nothing MUST promote a proposal into a real workshop-wiki page automatically.
- **FR-032**: A learning (or any other page) that touches content marked restricted MUST be refused outright at the proposal step itself (Clarifications) — restricted content MUST NOT cross from a factory wiki to the workshop wiki by this or any other automatic path, not even as an unpublished draft awaiting a person's review.

**The workshop wiki (KNOW-6)**

- **FR-040**: A workshop MUST have one workshop wiki, structured exactly like a factory wiki (an immutable `raw/`, a keeper-written `pages/`, a schema file, an `index.md` catalog, a `log.md` generated from its own ordered record) but its own, separate vault — not nested inside any one factory's store, built now rather than deferred (Clarifications).
- **FR-041**: Anyone in the workshop MUST be able to add a source, run an ingest, edit a page, or file an answer back on the workshop wiki, with no Curator permission required or checked — every change still attributed to its actor by name, recorded, and linted like any other wiki change.
- **FR-042**: The workshop wiki MUST be included inside every factory's own vault as a read-only folder.
- **FR-043**: An edit made directly inside a factory's own read-only copy of the workshop wiki MUST be reported and NOT kept; the workshop wiki itself is the only place such an edit is ever kept.
- **FR-044**: Each feature MUST read the workshop wiki as it stood at that feature's own admission at the Roadmap gate, and MUST keep showing that same pinned version in its own briefs for as long as the feature is open, regardless of later changes to the live workshop wiki.
- **FR-045**: A factory's own copy of the workshop wiki MUST be updated by KILN only between features, never while a feature is mid-flight.
- **FR-046**: Workshop-wiki ingests and lint passes MUST run on spare workshop capacity, never on any one factory's lane, and MUST never delay a factory's own feature work.

**Cited in gate briefs (BRIEF-5, continued from r23)**

- **FR-050**: A gate brief for a feature with implementation knowledge MUST link that feature's own story page first, followed by its other pages, each labelled by page type.
- **FR-051**: A cited page flagged drifted, stale past its configured review threshold, or changed since the current gate opened MUST show that flag plainly wherever the brief cites it — extending r23's own staleness flag (FR-051 of `specs/022-the-factory-knowledge-base/spec.md`) to cover drift as well.
- **FR-052**: A cited workshop-wiki page with a version newer than the one pinned for the citing feature MUST be noted as having a newer version available.
- **FR-053**: No gate move, delegation, or check MUST take any citation introduced by this row — a digest, a feature story, an overview, an explainer, a how-to, a reference page, a learning, or a workshop-wiki page — as its cause (constitution X); every one of them is read-only context, never a condition any move checks or requires.

**Reusing r23's own mechanism (no new role, no new conversation path)**

- **FR-060**: Implementation-knowledge ingests and the workshop wiki's own operations MUST each run as an ordinary KILN step through the same `kind: "keeper"` real-worker mechanism r23 already built — no new role, no new conversation path, and no change to the walk engine itself.
- **FR-061**: The automatic digest-at-gate-settlement trigger MUST be a side effect scheduled off the existing `gate.settled` event already committed by the walk engine — the same event r20's own gate-brief rendering and r22's own roadmap-proposal scheduling already key off — introducing no new kind of walk-engine hook.
- **FR-062**: Every operation this row introduces MUST commit at least one event from the set `wiki.digest-proposed`, `wiki.digest-added`, `wiki.page-drifted`, `wiki.learning-recorded`, `wiki.workshop-updated`, `wiki.conformance-failed` to the record (the factory's own for a digest or drift flag, the workshop's own for a workshop-wiki change), through the same backbone every other event already commits through.

### Key Entities

- **Implementation digest**: a factory-produced raw source, written automatically into a factory's own `raw/record/` the instant a gate settles, never requiring approval.
- **Feature story**: the page type that grows across a feature's own gates and completes at its Merge gate, grounded in that feature's own record.
- **Technical overview, explainer, how-to guide, reference page**: the remaining implementation-knowledge page types, each grounded in the code at a commit and written or generated once the gate that proves it true has settled.
- **Learning**: a page written the instant an unexpected event reveals it, optionally proposed onward to the workshop wiki.
- **Drift flag**: a lint-produced marker that a page's cited code has changed since the commit it names, shown wherever that page is cited.
- **Workshop wiki vault**: a second, separate wiki belonging to the workshop as a whole, open to everyone, included read-only inside every factory's own vault and pinned per feature.
- **Code citation**: a short excerpt with a path, lines, and a commit, reproduced inside the page that cites it.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: A feature that merges has a complete story page the moment its Merge gate settles, with **0** manual authoring steps required to produce it.
- **SC-002**: **100%** of implementation-knowledge pages that cite code show a path, lines, and a commit reproduced inside the page itself, never only a link.
- **SC-003**: Anyone in the workshop can add a source and see it reflected inside every factory's own vault, with **0** Curator permission required anywhere in that path.
- **SC-004**: A deliberately changed piece of cited code is caught as "drifted," with its diff shown, in the next lint pass, **100%** of the time.
- **SC-005**: A deliberately unsupported claim in an explainer or how-to is caught as a lint finding, **100%** of the time, with **0** of it silently left unflagged.
- **SC-006**: Every gate brief for a feature with implementation knowledge shows that feature's full knowledge story so far, and **0** gate decisions are ever blocked, required, or changed by any citation this row introduces.

## Assumptions

- **This row's work never delays a feature step (decided, grounded in r16/r18/r23's own existing lane discipline)** — every ingest and lint pass this row adds (digests, learnings, the workshop wiki's own operations) runs at low priority, on the factory's lane for factory-side work and on spare workshop capacity for the workshop wiki, exactly as r23 already established for its own ingest/query/lint steps.
- **No new role and no new walk-engine hook are needed (decided, grounded in the existing `gate.settled` event and r23's `kind: "keeper"` mechanism)** — the automatic digest trigger is a side effect of an event the walk engine already commits and that r20/r22 already key off; implementation-knowledge and workshop-wiki steps reuse r23's own real-worker mechanism unmodified. This is a technical grounding fact, not an open design call.
- **The workshop wiki's own vault lives as a second, separate store alongside the single factory's existing store on the same host, structured as the workshop's own thing from day one (decided, see Clarifications).** The concept doc states plainly that "the workshop wiki lives with the workshop," not nested inside any one factory's store, and r25 ("One workshop, several factories") will later need to attach more than one factory to the same workshop wiki without rework. Because r24 depends only on r23 and not on r25's own multi-factory registry, there is today exactly one factory per workshop — this row builds the workshop wiki as its own, separate vault now, so r25 can register further factories against it later with no change to this row's own storage shape.
- **No browser screen or region is added for implementation knowledge or the workshop wiki this row (this author's own call, following r23's own Clarification 4 precedent, not a user-confirmed decision — flagged for review).** The row's own text names no screen; the experience charter's "S8 Knowledge" screen remains unbuilt and unclaimed by any numbered row today; a cited page renders inside the existing gate-brief region (FR-050 through FR-053) through r20's own rendering, with no new region of its own. The six new page types and the drift flag do not, on their own, change this calculus from r23's own reasoning.
- **Lint's code-grounded-claims check inherits r23's own "strongest configured tier, no real cross-family guarantee" default (carried forward from r23's own Clarifications, not re-decided here)** — true cross-family model diversity still needs a model landscape (r33) and remote judges (r45), neither of which this row depends on.
- **Curator and workshop-member attribution stay attribution-only this row, exactly as r23 decided for the factory wiki.** No real people/roles/permission system exists until r25; "anyone in the workshop" means anyone whose actor name is recorded, not an enforced identity.
- **The multi-factory workshop registry and any cross-factory knowledge-sharing detection are out of scope.** Moving knowledge up when the same fact appears in several factory wikis needs more than one factory to ever trigger — that is r25's "One workshop, several factories" job, which this row does not depend on.
- **Team-space cross-workshop sharing is out of scope.** r38 depends on both this row and r25; team knowledge as its own third tier is r38's job.
- **A full codebase scan and brownfield knowledge discovery are out of scope.** `raw/scan/<commit>/` facts and `pages/codebase/` pages from an existing codebase's full scan are r30's job, which depends on this row rather than the reverse.
- **The notebook, origin labels, and maturity labels are out of scope.** `the-bench.md`'s private, unruled per-person vault and its promotion-by-ingest mechanism belong to r34/r35, exactly as r23 already excluded them.
- **A real Curator or people/roles access-control system is out of scope.** That is r25's job, same as r23 already assumed.
- **Deep editor integration beyond plain-markdown readability is out of scope.** Ready-made Zed projects per vault, Zed-openable tours, and a read-only KILN MCP server serving wiki content to editor agents remain `zed-integration.md`'s proposal, built in r44.
- **Whether a mature wiki becomes training data for a smaller local model is out of scope.** The concept doc's own open question #5 is explicitly left undecided and is not this row's concern.
