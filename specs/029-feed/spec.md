# Feature Specification: The Feed

**Feature Branch**: `029-feed`

**Created**: 2026-12-17

**Status**: Draft

**Input**: User description: "r53 — The Feed (kiln-v1 program, row r53). The Feed screen in the browser (S19): free-form intake of notes, links, screenshots, files, voice notes, tickets and folders, kept untouched; a labelled planner draft proposes destinations from a closed list (only those that exist in the build: roadmap input, gate evidence, knowledge page, question for a step, suggestions, not now); a person routes or takes it back; every use shows 'from your feed'. Scope: PRD FEED-1…5 (FEED-6/7 reserved for row r54)."

## Clarifications

### Session 2026-12-17

- Q: `the-feed.md`'s own concept names six real destinations plus "not now": roadmap input, gate evidence, knowledge page, question for a step, a suggestion to the constitution/charter/design-system's owner, and "feature candidate"/"keep as a note" (the latter two explicitly reserved for row r54, per the concept's own §18 and this row's own roadmap text). For "gate evidence" and "suggestion", no existing mechanism lets a person attach arbitrary material to an open gate's brief or raise a non-gate, non-roadmap item to "Needs you" at all — should this row build new, narrow mechanisms for these two, or drop them from its own closed list until a later row can build them? → A: **Build both, as narrowly as the nearest existing precedent already does the adjacent job.** "Gate evidence" becomes a new, additive `kiln.feed-evidence` fact attached to a named open gate — the same append-only, never-replaces-or-hides discipline the existing `kiln.evidence` grant (r20 US6) already uses, surfaced in that gate's brief only in the evidence part, and citable by a judge only because the person explicitly routed it there (constitution Principle II: a standing hint is not a judge's producer). "Suggestion" becomes a new `"worth-knowing"` entry in the existing Needs-you assembly (`packages/durable/src/types.ts`'s `NeedsYouItem`), naming the fed item and its target (the constitution, the charter, or the design system) — in `kiln-v1`'s own solo mode (no team exists yet; `r39`, team space, is still `queued`) the one engineer is already the only person who could act on it, so no owner-routing logic beyond "show it to the one person running this workshop" is needed. Dropping either destination would leave FEED-2's own "closed list" with no non-knowledge, non-roadmap option — collapsing one of the six paths the concept itself documents would be a bigger, silent scope cut than building each narrowly.
- Q: FEED-1 names three capture surfaces — "web, `kiln feed`, editor". No editor-integration code exists anywhere in this repository today (confirmed directly: not even the bench's own, equally concept-only "send to notebook" from an editor is built), and inventing a new editor plugin is a wholly separate undertaking. Should this row build editor capture anyway, defer it, or treat its absence as a defect? → A: **Defer it.** This row builds the two capture surfaces that already have a real, running host today — the web front door's Feed action and the CLI's `kiln feed` — and explicitly does not build a new editor integration from scratch. "Phone / other devices", also named in the concept (the-feed.md §5), is already reachable through the web surface once a workshop is reachable (`factories-anywhere.md`) and needs no separate work. Editor capture is left for whichever future row first builds any editor-integration seam at all; none exists to extend cheaply today.
- Q: the-feed.md §4 says the sorting step "may" extract OCR text from a screenshot or a transcript from a voice note, each conditioned on a resident model capable of it — no OCR or speech-to-text dependency is pinned anywhere in this repository today. Should this row capture these kinds without that extraction (a real Must, since FEED-1 and F2 require every kind to be captured and kept untouched regardless), silently skip extraction with no explanation, or add a new pinned dependency to make extraction real now? → A: **Capture and keep every kind untouched (the hard Must), and extract only text-layer content this row can already get with zero new dependencies** — plain text of text/file/folder-of-text-files content, ticket-id/path pattern matches via regex, and a link's URL (plus its page title, only if egress policy allows a fetch). An image or voice item is captured, stored, and kind-detected like any other, but its proposal honestly states extraction is not yet available for that kind, rather than silently producing an empty or fabricated summary. Adding real OCR/transcription is a future, separate, pinned-dependency decision (per the NFR table's own "each new one is a recorded decision" rule) — outside this row's own one-line scope.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Feed KILN anything, kept exactly as given (Priority: P1)

A person drops a thought, a link, a screenshot, a file, a voice note, a ticket reference, or a folder into KILN — from the web front door's "Feed KILN" action or the `kiln feed` command — and KILN stores it exactly as given, with no required type, title, or destination, scanning it for secrets on the way in.

**Why this priority**: this is the Feed's whole reason to exist (the-feed.md §2: "ideas have no address"). Nothing else in this row — drafting, routing, trails — has anything to work on until an item can actually be captured and kept untouched.

**Independent Test**: from the CLI, run `kiln feed "some text"` and `kiln feed ./a-file.txt` against a real workshop store, and confirm each is stored byte-identical to what was given, with a captured time, a source, and a secret-scan result recorded — then feed a string containing an obvious secret-shaped value and confirm it is still kept, but marked.

**Acceptance Scenarios**:

1. **Given** a running workshop, **When** a person feeds a piece of free text with no type or title, **Then** it is stored exactly as given, with its capture time and source recorded, and appears as one new item.
2. **Given** a running workshop, **When** a person feeds a file, a link, a screenshot, a voice recording, a ticket reference, or a folder, **Then** each is stored as its own kind, untouched, with no kind rejected as "not supported" by capture itself.
3. **Given** a running workshop, **When** a person feeds something whose content matches a secret-shaped pattern, **Then** the item is still captured and kept, but marked, and its later sorting is told to treat it as local-only.
4. **Given** the same content fed twice, **When** it is captured the second time, **Then** it is recognized by content hash and shown as one item with two feeds, not two separate items.
5. **Given** a file larger than the configured cap, or of a kind the system does not store, **When** it is fed, **Then** capture refuses it and states the reason and the cap — nothing is partially stored.

---

### User Story 2 - See what KILN found, and choose where it goes (Priority: P1)

Once an item is captured, a labelled draft appears naming what KILN found in it (a gist, any factories or tickets it mentions, any overlap with existing work) and which of a closed list of destinations it could go to: a line in the next roadmap's inputs, evidence for a named open gate, a knowledge page, a question held for a step, a suggestion to whoever owns the constitution, the charter, or the design system, or simply "not now". Nothing is pre-selected, and a person's choice is the only thing that has any real effect.

**Why this priority**: the Feed's entire safety property (F3: "nothing is decided by feeding") depends on routing being a visible, deliberate, person-made choice among real, fixed options — not an automatic action and not a vague, open-ended one.

**Independent Test**: feed an item, wait for its draft to appear, and confirm the draft names only destinations from the closed list, cites something that actually exists (no fabricated gate, page, or row), and that choosing each destination in turn produces its own documented, real effect — then confirm "not now" produces no effect at all and the item simply stays waiting.

**Acceptance Scenarios**:

1. **Given** a captured item, **When** its sorting finishes, **Then** a labelled draft appears showing a gist, what was found, and zero or more destinations drawn only from: roadmap input, gate evidence, knowledge page, question for a step, suggestion, not now.
2. **Given** a draft proposing "roadmap input", **When** a person chooses it, **Then** a new, labelled entry citing the item appears among the next roadmap brief's own inputs — nothing elsewhere changes, and the roadmap itself is still shaped and decided by the engineer.
3. **Given** a draft proposing "gate evidence" for a named, still-open gate, **When** a person chooses it, **Then** the item is attached to that gate's own brief as evidence, additively (an earlier attached item is never replaced or hidden) — and a judge of that gate may cite it only because the person routed it there.
4. **Given** a draft proposing "knowledge page", **When** a person chooses it, **Then** a page is drafted citing the item and filed to the tier the person chose, labelled as fed by a person.
5. **Given** a draft proposing "question for a step", **When** a person chooses it, **Then** the item is held and, labelled, appended to the next matching step's own context once that step is scheduled.
6. **Given** a draft proposing "suggestion" to a named owner (the constitution, the charter, or the design system), **When** a person chooses it, **Then** that owner's own Needs-you gains a new, labelled "worth knowing" entry citing the item — and nothing about the suggested foundation changes by itself.
7. **Given** a draft, **When** a person chooses "not now" or makes no choice at all, **Then** nothing is created and the item simply stays `waiting`.
8. **Given** a sorting attempt that cannot finish (no model resident, an unreadable file, a policy refusal), **When** it fails, **Then** the item is kept, marked "could not be sorted" with the reason, and a person may still route it by hand.
9. **Given** a draft's own output, **When** it is checked before being shown, **Then** any destination it names outside the closed list, or any citation to something that does not actually exist, is rejected and the item is shown as "could not be sorted" instead — never shown to a person as a trustworthy option.

---

### User Story 3 - A trail, and the ability to take it back (Priority: P2)

Wherever a fed item is used — a line in a roadmap brief, a gate's evidence, a knowledge page, a step's own context, an owner's Needs-you — it visibly says "from your feed" and links back to the original; the original, in turn, lists everywhere it went, by whom, and when. Any destination that can be undone can be taken back, returning the item to waiting.

**Why this priority**: this is what makes routing safe to do casually (the-feed.md §9-10: "a trail, not a pile"). Without it, a person routing an item has no way to later see, or undo, what feeding actually did.

**Independent Test**: route one item to each reversible destination, confirm the destination's own surface (the roadmap brief, the gate brief, the step's context, the owner's Needs-you) shows the "from your feed" label and a working link back to the original item; then take one routing back and confirm the destination's own content reverts and the item returns to `waiting`.

**Acceptance Scenarios**:

1. **Given** an item routed to any destination, **When** that destination's own surface is viewed, **Then** it shows "from your feed" and a link to the original item.
2. **Given** an original fed item, **When** it is viewed, **Then** it lists every destination it was routed to, who chose it, when, and that destination's present state.
3. **Given** an item routed to a reversible destination, **When** a person takes that routing back, **Then** the destination's own content (the roadmap pointer, the gate evidence, the step's held question) is removed, and the item returns to `waiting` — a knowledge page, once drafted and filed, is an ordinary page from then on and is edited or deleted like any other, not "taken back" through the Feed.

### Edge Cases

- What happens when a routed destination's own target disappears before it is consumed (the named gate closes, the targeted step never gets scheduled, the factory the item mentioned is archived)? The routing for that destination is withdrawn and the item returns to `waiting` for that destination, exactly as the-feed.md §14 describes — this is not an error, and the item's other destinations (if any) are unaffected.
- What happens when a person feeds ten items in a row? Each is captured and sorted independently; none blocks another, and the Feed's own count is a plain number, never a flood of separate notifications.
- What happens if the same destination is chosen twice for one item? A second choice of the same already-chosen, not-yet-taken-back destination is refused as redundant — a destination for a given item is routed once at a time.
- What happens when sorting proposes a destination whose target no longer makes sense (e.g. "gate evidence" for a gate that closed between capture and sorting)? That destination option is not shown at all — a proposal only ever names a destination whose target still exists at the moment the draft is shown.

## Requirements *(mandatory)*

### Functional Requirements

**Capture — free-form, untouched (FEED-1)**

- **FR-001**: A person MUST be able to feed a note, link, screenshot, file, voice note, ticket reference, or folder from the web front door's "Feed KILN" action (button, drag-and-drop, paste) or from the CLI (`kiln feed`), with no required type, title, factory, or template.
- **FR-002**: Every fed item MUST be stored exactly as given — never rewritten, reformatted, or summarized in place — alongside its capture time and source; an edit to the original creates a new version, never overwrites the prior one.
- **FR-003**: Every fed item MUST be scanned for secret-shaped content at capture; a match MUST NOT block capture, but MUST mark the item and MUST cause its later sorting to treat it as local-only.
- **FR-004**: The same content fed more than once MUST be recognized by content hash and shown as one item with multiple feeds, never as separate items.
- **FR-005**: A file over the configured size cap, or of a kind this row does not store, MUST be refused at capture with the reason and the cap stated — never partially stored.
- **FR-006**: Editor capture and the opt-in watched-inbox folder (the remaining FEED-1/FEED-7 surfaces) are explicitly out of this row's own scope (Clarifications) — deferred to a future row, since no editor-integration seam exists anywhere in this codebase to extend.

**Sorting — a labelled, checked draft (FEED-2, FEED-3)**

- **FR-010**: Every captured item MUST be sorted into a labelled draft naming a gist, what was found (mentioned factories, tickets, overlap with existing work), and zero or more proposed destinations — the draft MUST be visibly marked as a draft, never presented as a decision.
- **FR-011**: A proposed destination MUST be drawn only from the closed list this row supports: roadmap input, gate evidence, knowledge page, question for a step, suggestion (to the constitution, the charter, or the design system's owner), or not now — "feature candidate" and "keep as a note" (row r54's own destinations) MUST NOT be proposed by this row.
- **FR-012**: A draft's own output MUST be checked before being shown: any destination named outside the closed list, or any citation to a gate, row, step, or page that does not actually exist, MUST cause the item to be shown as "could not be sorted" with the reason, never shown as a trustworthy proposal.
- **FR-013**: Sorting MUST change nothing outside the Feed itself, call no tool, and contact no one — its only output is the draft, stored beside the item.
- **FR-014**: When sorting cannot finish (no model resident, an unreadable file, a policy refusal), the item MUST be kept and shown as "could not be sorted" with the reason, and MUST remain routable by hand.
- **FR-015**: The deterministic part of sorting MUST extract only text-layer content obtainable with no new pinned dependency (plain text of text/file/folder content, ticket-id/path pattern matches, a link's URL and, only if egress policy allows a fetch, its page title); an image or voice item MUST still be captured, stored, and kind-detected, but its proposal MUST state plainly that extraction is not yet available for that kind rather than fabricating or silently omitting one (Clarifications).

**Routing — a person's recorded choice, nothing automatic (FEED-2, FEED-3)**

- **FR-020**: Routing to any destination MUST be a person's own explicit, recorded act — no destination is ever chosen automatically, and a fed item MUST NOT itself constitute a requirement, an approval, or a move.
- **FR-021**: Choosing "roadmap input" MUST add one new, labelled entry citing the item to the next roadmap brief's own existing list of pointers — the roadmap itself continues to be shaped and decided entirely by the engineer.
- **FR-022**: Choosing "gate evidence" for a named, still-open gate MUST attach the item to that gate's own brief as an additive fact — appended, never replacing or hiding a prior one — and a judge of that gate MUST be able to cite it only because the person explicitly routed it there.
- **FR-023**: Choosing "knowledge page" MUST draft a page citing the item and file it to the tier the person chooses, labelled as filed from a person.
- **FR-024**: Choosing "question for a step" MUST hold the item until the next matching step is scheduled, then append it, labelled, to that step's own context.
- **FR-025**: Choosing "suggestion" MUST add one new, labelled "worth knowing" entry, citing the item and its named target (the constitution, the charter, or the design system), to the owning person's own Needs-you — and MUST NOT itself change the targeted foundation.
- **FR-026**: Choosing "not now" MUST create nothing; the item simply stays `waiting`.
- **FR-027**: A second choice of an already-chosen, not-yet-taken-back destination for the same item MUST be refused as redundant.

**Trail and take-back (FEED-4, FEED-5)**

- **FR-030**: Every surface where a fed item is used (a roadmap brief, a gate brief, a step's context, an owner's Needs-you, a knowledge page) MUST show "from your feed" and a link back to the original item.
- **FR-031**: The original fed item MUST list every destination it was routed to, who chose it, when, and that destination's present state.
- **FR-032**: Every reversible destination (roadmap input, gate evidence, question for a step) MUST be able to be taken back by the person who routed it, removing that destination's own content and returning the item to `waiting` for that destination — a filed knowledge page is not "taken back" through the Feed; it is an ordinary page from then on.
- **FR-033**: If a routed destination's own target disappears before being consumed (the gate closes, the step is never scheduled, the mentioned factory is archived), that routing MUST be withdrawn automatically and the item MUST return to `waiting` for that destination.

**Screen (WEB-3, EXP-6)**

- **FR-040**: The web front door's existing S19 Feed screen (`kiln/packages/web/public/s19-feed.html`, `data/s19-feed.js`, built fixture-backed by row r57) MUST be wired to this row's own real data for every item and proposal belonging to this row's own closed list — never rebuilt from scratch (r57's own FR-014).
- **FR-041**: A proposal action belonging to a destination this row does not build (feature candidate, keep as a note — row r54's own territory) MUST remain visually present in the existing screen, exactly as r57 left it, but MUST NOT be wired to any real effect by this row.
- **FR-042**: The "Feed KILN" action MUST be reachable from every screen's own frame (already present in the shared nav-rail/frame markup since r57), not only from the Feed screen itself.

**Scope boundaries (this row's own text; other rows' territory)**

- **FR-050**: This row MUST NOT build "feature candidate" or "keep as a note" as real destinations, nor sharing a single item to a team, nor the opt-in watched-inbox folder — all four are row r54's own scope.
- **FR-051**: This row MUST NOT build any team-aware owner routing for the "suggestion" destination — `kiln-v1` has no team mode yet, and the one engineer is already the only person a suggestion could reach.
- **FR-052**: This row MUST NOT add a new OCR or speech-to-text dependency — image/voice capture is a real Must, their text extraction is not, per Clarifications.
- **FR-053**: This row MUST NOT build editor capture — deferred per Clarifications, since no editor-integration seam exists anywhere in this codebase today.

### Key Entities

- **Fed item**: one thing a person gave KILN — text, a link, a screenshot, a file, a voice note, a ticket reference, or a folder (or several of these together) — stored untouched, with a capture time, source, content hash, and secret-scan result; may carry several feeds of the same content and several versions if edited.
- **Draft proposal**: the labelled, checked output of sorting a fed item — a gist, what was found, and zero or more destinations drawn from the closed list; never itself a decision.
- **Routing**: one person's recorded choice of a destination for a fed item — additive, timestamped, attributed, and (for roadmap input / gate evidence / question for a step) reversible.
- **Destination**: one of the closed list this row supports — roadmap input, gate evidence, knowledge page, question for a step, suggestion, or not now — each with its own fixed target type and its own fixed, stated effect.
- **Trail**: the link from a fed item to everywhere it was used, and from each use back to the original — present on both ends.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: Every kind the Feed accepts (text, link, screenshot, file, voice note, ticket reference, folder) is captured and stored byte-identical to what was given, from both the web front door and the CLI — **100%** of capture attempts within the configured size cap succeed; **0** are silently altered.
- **SC-002**: A captured item's draft never names a destination outside the closed list, or cites something that does not exist — **0** such drafts shown to a person, confirmed by an automated check of the sorting step's own output validation.
- **SC-003**: Choosing each of the five real destinations (roadmap input, gate evidence, knowledge page, question for a step, suggestion) produces exactly its documented, real effect, and "not now" produces none — **100%** of a representative routing test covering all six choices passes.
- **SC-004**: Every use of a fed item shows "from your feed" with a working link to the original — **0** uses found without it, across the roadmap brief, a gate brief, a step's context, and an owner's Needs-you.
- **SC-005**: Every reversible destination can be taken back, returning the item to `waiting` — **100%** of a take-back test across roadmap input, gate evidence, and question for a step succeeds.
- **SC-006**: The existing S19 Feed screen renders this row's own real items and proposals with no change to its already-approved markup — its existing dead-link/fixture-existence checks continue to pass unmodified.

## Assumptions

- **The sorting step's "proposal" part reuses the existing keeper/planner unit-scheduling precedent, not a new mechanism (this author's own call).** `packages/knowledge/src/keeper.ts` (r23/r24) and `packages/director/src/roadmap/session.ts` (r18/r22) both schedule an ordinary `kiln.unit` task (`needsLane: true`, `{kind: "factory"}` owner), await it with a long, generous timeout, and unsafely cast its final plain-text message to a typed output shape. The Feed's own sorting unit follows the exact same precedent. `packages/host/src/scheduler.ts` only comments that per-factory scheduling priority is deferred ("that re-evaluation for this first cut") — no real lowest-priority/never-preempts scheduling exists anywhere in this codebase today for the keeper or the planner either, despite their own concept docs' aspirational wording; this row matches that same real precedent rather than inventing new cross-factory scheduler priority, which would be a scheduler-level change far outside this row's own one-line scope.
- **Secret scanning reuses the existing `findSecretLike` matcher (this author's own call).** `packages/record/src/config/secrets.ts` already does exactly this kind of scan for `packages/record/src/config/check.ts`; this row reuses it rather than writing a new one.
- **"Roadmap input" reuses the roadmap brief's own existing `pointers: string[]` field (this author's own call).** `specs/020-shaping-the-roadmap-together/data-model.md` §2 already defines `pointers` as "knowledge pages, spikes, issues, notebook entries — plain text/paths, no index lookup" — a routed item is one new, labelled plain-text entry in this existing field; no roadmap-brief schema change is needed.
- **"Gate evidence" and "suggestion" are new, narrow, additive mechanisms, not reuses of `kiln gate evidence` or an existing Needs-you source (Clarifications, this author's own call).** The existing `kiln gate evidence` command (`packages/durable/src/gate/evidence.ts`, r20 US6/BRIEF-6) is exclusively about requesting an additional model-gathered evidence grant (re-running a judge role) — it has no path for a person to attach outside material. This row adds a new, narrowly-scoped, append-only fact type for exactly that, and a new `"worth-knowing"` Needs-you source for suggestions — each as small and additive as the nearest existing precedent, never replacing or widening it.
- **OCR and speech-to-text extraction are out of scope; capture and storage of every kind are not (Clarifications).** No such dependency is pinned anywhere in this repository today; adding one is a future, separate, recorded dependency decision.
- **Editor capture, sharing to a team, the watched-inbox folder, feature candidates, and keep-as-a-note are all out of this row's own scope (Clarifications; the-feed.md §18; row r54's own future text).** None has a cheap existing seam to extend, or is explicitly reserved for r54 by the concept doc and the roadmap's own row split.
- **No existing row claims this deliverable.** `r22`/`r24` build the roadmap-shaping and knowledge-wiki machinery the Feed's own destinations route into, but neither claims a Feed-intake deliverable; no later row's own short text claims it either.
- **This row depends only on r22 and r24 (both done) and is itself a tenth direct dependency of r32 (the release row), per the roadmap.**
