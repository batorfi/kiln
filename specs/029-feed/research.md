# Research: The Feed

## R1 — The sorting unit reuses the keeper/planner scheduling precedent, workshop-scoped rather than factory-scoped

`packages/knowledge/src/keeper.ts` (r23/r24) and `packages/director/src/roadmap/session.ts` (r18/r22) both
schedule an ordinary `kiln.unit` task — `f.tasks.create(key, "kiln.unit", {label, steps: 1, needsLane: true,
model, workspace, role, inputs}, {kind: "factory"})` — await it with a long, generous timeout
(`awaitKeeperOutput`'s own 600s precedent, found necessary by a real local-model run per its own comment), and
unsafely cast its final plain-text message (JSON, markdown-code-fence-stripped) to a typed output shape
(`keeper.ts`'s own `finalAnswer`/`stripCodeFence`).

Both existing callers hold a `Factory` instance (`f`) — the keeper ingests into one factory's own wiki, the
planner drafts one factory's own roadmap proposal. The Feed has no such factory to hand it: a fed item belongs
to the workshop as a whole, not to any one feature or factory (the-feed.md §6: "sorting is a workshop-level
step... it is not a step of any factory and does not hold a factory lane"). Checked directly: `packages/host/
src/scheduler.ts` only comments that per-factory scheduling `priority` is deferred ("that re-evaluation for this
first cut") — no real lowest-priority/never-preempts scheduling exists anywhere in this codebase today, for the
keeper or the planner either, despite their own concept docs' matching aspirational wording ("lowest priority,"
"never preempts a judged step"). The keeper and planner's own `needsLane: true` units are ordinary,
equal-priority units today, not specially deprioritized ones.

**Decision:** the Feed's own sorting unit is scheduled against whichever factory the host's scheduler would
otherwise pick for an ordinary workshop-level job (the same resolution the keeper/registry already rely on for
their own workshop-level units) — an ordinary `needsLane: true` unit, `{kind: "factory"}`-owned, with the exact
same output-parsing discipline (`finalAnswer`/`stripCodeFence`, duplicated rather than imported, since it is a
small, self-contained pair of functions and the Feed's own module should not import `packages/knowledge` for
two private helpers). No new scheduler-priority mechanism is invented to honor the concept doc's own aspirational
"lowest priority, never preempts" language — that would be a scheduler-level change affecting every other
workshop-level step too, far outside this row's own one-line scope, and neither the keeper nor the planner
actually has it today either. This row matches the real precedent, not the aspiration.

**Rationale:** inventing new scheduling infrastructure here would be scope creep disguised as faithfulness to a
concept doc whose own aspirational framing is already unmet by two existing, shipped rows. Matching the real,
working precedent keeps this row's own footprint to "one more unit-scheduling call site," identical in kind to
two that already exist and are already tested.

**Alternatives considered:** importing `scheduleKeeperUnit` directly and passing a `role: "feed-sorter"` —
rejected, since `scheduleKeeperUnit`'s own signature requires a `Factory` the Feed does not naturally have one
of, and reusing it would blur the keeper's own factory-scoped job with the Feed's own workshop-scoped one.

## R2 — Storage: an extension of the existing workshop-level `WorkshopStore`, not a new durable store

`packages/workshop/src/store.ts` (r25/r27) already holds workshop-level, non-factory state — the factory
registry, worktree records, overlap signals, and (r27) health signals/baselines/heartbeats — in one plain SQLite
file (`workshop.sqlite`, via `openGuardedSqlite`, the same `node:sqlite` primitive `owner-lock.ts` already uses
directly), explicitly chosen in r25's own research because "a full Pi Durable store... is deeply wired to
gates/walks/roadmap/wiki this row needs none of." Every lifecycle transition on that state ALSO commits a
matching event — confirmed directly in `packages/workshop/src/registry.ts` (`workshop.factory-registered`/
`workshop.factory-retired`) and `packages/workshop/src/health-telemetry.ts` (`health.signal-raised`/
`health.signal-updated`, etc.) — each via the SAME `appendEvent` call (`#durable/record/simple-log.ts`) into the
SAME `events.jsonl` file beside `workshop.sqlite`, inside the host's own store directory (`DEFAULT_HOST_STORE_
PATH`, `#durable/paths.ts`, overridable per `--host-dir`). `health-telemetry.ts`'s own header comment states the
discipline plainly: "these are free functions, never `WorkshopStore` methods, so `store.ts` itself never needs
to know a log path exists" — the SQLite write and the event commit are two separate calls, composed by a third,
thin wrapper function.

A fed item's own raw content (a file, a screenshot, an audio recording) does not belong in SQLite as a blob —
every existing workshop-level table stores small, structured rows only. The-feed.md §12 itself already names the
right shape: "item **content** lives in the workshop store beside the record... not in the event stream; the
events carry hashes."

**Decision:** three new tables — `feed_item`, `feed_proposal`, `feed_routing` — are added to the SAME
`workshop.sqlite` `WorkshopStore` opens today (a new `SCHEMA` block, the same `CREATE TABLE IF NOT EXISTS`
style already used for `health_signal` etc.), with new `WorkshopStore` methods following the exact same naming
and shape as the existing `raiseSignal`/`resolveSignal`/etc. A new, free-function wrapper module (not a
`WorkshopStore` method, mirroring `health-telemetry.ts`'s own `raiseSignal`/`resolveSignal` wrappers exactly)
commits a matching `feed.*` event (`feed.captured`, `feed.sorted`, `feed.sort-failed`, `feed.routed`, `feed.
unrouted`) to the same `events.jsonl`, for every state transition. An item's own raw content is written as a
file under `<hostDir>/feed/<itemId>/original.<ext>` (plus any extracted-text sidecar), named by the item's own
id — never inside SQLite, never inside the event log, which (per the-feed.md §12 and matching how health
evidence is already only ever a JSON blob, not a file reference with no cap) carries only the item's own content
hash and metadata.

**Rationale:** this is a direct, structural match to r27's own already-built precedent (a mutable SQLite
projection, kept consistent with a parallel, immutable, append-only event log, both scoped to the one host) —
not a new architectural pattern, and not a reach for the full Pi Durable machinery r25 already rejected for
workshop-level state for the identical reason the Feed itself is workshop-level, not factory-level (constitution
Principle XI: moving a factory to another host neither carries along nor orphans a Feed item, because no Feed
item was ever part of that factory's own store).

**Alternatives considered:** (a) a full Pi Durable store for Feed items, gaining replay/upcast machinery this
row has no use for and r25 already rejected for an analogous need — rejected for the same reason. (b) storing
Feed items inside one arbitrarily-chosen factory's own store — rejected outright: it would make Feed items
disappear or become orphaned the moment that one factory were retired or moved, violating F8 ("personal by
default," scoped to the workshop, not to any one factory) and constitution Principle XI.

## R3 — "Gate evidence" is a new, narrow, additive fact — not a reuse of `kiln gate evidence`

`packages/durable/src/gate/evidence.ts` (r20 US6, BRIEF-6) is the existing `kiln gate evidence` mechanism —
confirmed by reading it directly: `evidenceCostOf`/`requestEvidence` (name representative, exact signature
checked during implementation) exist solely to request an *additional model-gathered* evidence grant, re-running
a judge role on a gate that already has one (`evidenceRoleOf`'s own lookup refuses any gate kind with no
evidence-gathering unit at all). There is no existing path, anywhere in this mechanism, for a *person* to attach
outside material — a Feed item — to an open gate's own brief.

**Decision:** a new, small, additive fact type — a labelled reference from a named open gate to a fed item,
appended (never replacing or hiding a prior one, the exact same append-only discipline `kiln.evidence` grants
already use per FR-017) — surfaced in that gate's own brief in its evidence part (the-feed.md §10: "a gate brief
shows fed evidence in the yardstick or evidence part, never in the author's context unmarked"). A gate's own
judge may read it, but only because the brief shows it was explicitly routed there by a person — the same
independence boundary (constitution Principle II) the existing evidence-grant mechanism already respects.

**Rationale:** dropping "gate evidence" from the closed list (rather than building it) would leave the-feed.md's
own six-destination closed list with one fewer real path than either the concept doc or this row's own roadmap
text names — a bigger, silent scope cut than building the mechanism as narrowly as the nearest existing
precedent already does an adjacent job.

**Alternatives considered:** extending `kiln.evidence` itself to also accept person-supplied material — rejected,
since that type's own existing contract (`contracts/more-evidence.md`, r20) is specifically about a model-run
grant with its own cost/role lookup; folding an unrelated, person-supplied fact into the same type would weaken
what "an evidence grant" means everywhere else it's already read.

## R4 — "Suggestion" is a new Needs-you source, not a new owner-routing system

Checked directly: nothing in `packages/durable/src/types.ts`'s `NeedsYouItem` assembly (or any of its callers)
has a path for a non-gate, non-roadmap item to reach anyone's Needs-you today — every existing `"worth-knowing"`
entry is produced by the same assembly r20/r25 already built for gate/roadmap-adjacent facts. `docs/concepts/
team-space.md`'s own richer, per-tier-owner suggestion-routing (naming which of several team members owns the
constitution vs. the charter vs. the design system) is explicitly team-mode territory; `r39` (team space) is
still `status: "queued"` (confirmed by reading `specs/ROADMAP.md` directly) — no team exists yet in `kiln-v1`.

**Decision:** a new `"worth-knowing"` `NeedsYouItem` source, populated from `feed_routing` rows targeting
"suggestion," naming the fed item and which foundation it targets (the constitution, the charter, or the design
system). In `kiln-v1`'s solo mode, this reaches the one engineer running the workshop — already the only person
who could act on it — so no owner-lookup logic is built at all; "the named owner" collapses to "whoever is
looking at this workshop's own Needs-you" until a team exists.

**Rationale:** the alternative (dropping "suggestion" from the closed list) has the same cost as dropping "gate
evidence" (R3) — a silent, bigger scope cut than this row's own grounded, minimal addition.

**Alternatives considered:** building a general-purpose, team-aware "suggestion inbox" now, ahead of r39 —
rejected as solving a problem (`kiln-v1` has exactly one possible reader) this codebase does not have yet.

## R5 — "Roadmap input" reuses the existing `pointers` field; no schema change

`specs/020-shaping-the-roadmap-together/data-model.md` §2 already defines the roadmap brief's own schema,
including `pointers: string[]` — "knowledge pages, spikes, issues, notebook entries — plain text/paths, no index
lookup." This field already exists, is already read fresh by every planner step that drafts a roadmap proposal
(same data-model.md §2, "Relationships"), and already tolerates arbitrary plain-text entries with no index or
validation beyond file shape-checking.

**Decision:** routing an item to "roadmap input" appends one new, labelled plain-text entry (e.g. `"from your
feed: <gist> (<link to the item>)"`) to this existing field — no change to the roadmap brief's own schema, no
new field, no new validation rule.

**Rationale:** the field's own documented purpose and its "plain text/paths, no index lookup" looseness already
fit this exactly; inventing a dedicated, structured field for Feed-sourced pointers specifically would be a
narrower, less consistent mechanism than the one the roadmap already has for exactly this kind of loosely-
structured external reference.

## R6 — OCR and speech-to-text extraction are out of scope; capture of every kind is not

Checked every `package.json` under `kiln/` directly: no OCR or speech-to-text dependency (no `tesseract`,
`whisper`, or equivalent) is pinned anywhere in this repository. The-feed.md §4's own "what the sorting step MAY
extract" column is explicit that OCR text and a transcript are each conditional — "if a local model that can
read images is resident," "local transcription only unless a hybrid model is explicitly configured" — never a
hard requirement on their own. FEED-1/F2, by contrast, are hard requirements: every kind (including screenshots
and voice notes) must be capturable and kept untouched regardless of whether any extraction ever succeeds.

**Decision:** capture and storage happen identically for every kind (FR-001/FR-002 are unconditional). The
deterministic "intake" extraction step only attempts text-layer content obtainable with zero new dependencies —
plain text of text/file/folder-of-text-files content, ticket-id/path pattern matches via regex, and a link's URL
plus (only if egress policy allows a fetch) its page title. An image or voice item's own proposal states plainly
that extraction is not yet available for that kind, rather than fabricating a gist from nothing or silently
omitting the field.

**Rationale:** adding a new OCR/speech-to-text dependency is, per the NFR table's own rule ("each new one is a
recorded decision"), a decision this row's own one-line scope does not ask for and should not make unilaterally
inside a spec whose own PRD citation is FEED-1…5, none of which names a specific extraction technology.

**Alternatives considered:** silently skipping extraction with no indication — rejected, since the-feed.md §14's
own "failure and edge cases" discipline is to always name what happened and why, never to leave a gap
unexplained.

## R7 — Editor capture is deferred; no seam exists anywhere in this codebase to extend

Checked directly: no code anywhere in this repository implements any editor integration — not even the-bench.md's
own, equally concept-only "send to notebook" from an editor, which the-feed.md itself cites as the shape editor
capture should share ("same shape as send to notebook"). Both are concept-stage aspirations with zero existing
implementation to extend cheaply.

**Decision:** this row builds the two capture surfaces that already have a real, running host today — the web
front door's "Feed KILN" action and the CLI's `kiln feed` — and does not build a new editor plugin from scratch.
"Phone / other devices" (the-feed.md §5) is already covered by the web surface once a workshop is reachable
(`factories-anywhere.md`) and needs no separate work from this row.

**Rationale:** inventing a new editor-integration mechanism (a Zed/VS Code extension, a new IPC surface) from
nothing is a materially bigger, wholly separate undertaking than anything named in this row's own one-line
roadmap scope, and would be the first such mechanism in this codebase for anything, not just the Feed.
