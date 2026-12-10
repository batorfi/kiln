# Data Model: Implementation knowledge and the workshop wiki (r24)

Almost every entity below is a filesystem artifact (a page, a front-matter field) or a projection read live from
already-committed events — the SAME discipline r23's own data-model.md established. Two new Durable documents are
added; no existing document or event is removed or renamed.

## §1 — The factory vault grows two new raw-source conventions, not a new directory shape

```text
knowledge/factory/
├── raw/
│   ├── <source-slug>.md         # UNCHANGED (r23): a Curator-supplied ingest source
│   └── record/
│       ├── <gateId>.md          # NEW: a gate's own implementation digest (research.md R4/R7)
│       └── learning-<eventId>.md # NEW: the event behind one learning (research.md R6)
└── pages/
    └── <page-slug>.md           # UNCHANGED shape; front-matter gains `code` and `restricted` (§2)
```

- **Digest source** (`raw/record/<gateId>.md`): assembled text, never person-authored — the gate's own decision,
  rejected alternatives, judge findings, fix rounds, restarts, steering and tool approvals, folded the same way
  `full-brief.ts`'s existing `gateHistoryOf`/`work` already fold them for a brief (FR-001-004). Immutable once
  written, exactly like any other `raw/` source (FR-011, inherited unchanged from r23).
- **Learning source** (`raw/record/learning-<eventId>.md`): the one event that revealed a learning — a judge
  finding, a failed fix round, a restart, a model misbehaving, a disproven assumption (FR-030/031).

## §2 — Page front-matter gains two new, simple keys; no new page kind beyond what §3 already covers

```yaml
---
title: ...
created: ...
updated: ...
sources: [...]              # UNCHANGED (r23)
code: ["src/lane.ts@7c2e9a1", "src/lane.ts:40-55@7c2e9a1"]   # NEW (FR-015): path[, lines]@commit, one per citation
restricted: true             # NEW, optional (FR-032/research.md R10): present only when set; absent = not restricted
---
```
Both are simple Obsidian property types (a list of strings, a boolean) — no change to the "simple front-matter
only" rule FR-032 (r23's own FR) already enforces, and no new parsing capability in `lint.ts`'s existing minimal
scanner (research.md R10).

## §3 — Page TYPE is a convention the keeper's prompt follows, never a stored field (research.md R4/R12)

| Page type | Opened | Extended/completed | Grounded in | Written by |
|---|---|---|---|---|
| Feature story | Concept/Specification gate's first digest | every later gate; completed at Merge | the record (§1) | keeper, via `runIngest` |
| Technical overview | Architecture gate's digest | revised after Code review | the record + code excerpts | keeper |
| Explainer | Code review/Verification gate's digest, per significant decision | — | code excerpts + judge findings + human notes | keeper |
| How-to guide | Verification gate's digest, once behaviour is proven | — | code + tests + spec | keeper |
| Reference | the Merge commit | regenerated on a later merge touching the same files | the code at that commit, directly | `reference.ts` (research.md R8) — **no model call** |
| Learning | the moment it happens (§1) | — | the revealing event | keeper |

No `pageType` field is stored anywhere; a page's front-matter `sources`/`code` and its own prose are the only
record of what kind of page it is, exactly as r23 never stored "this page came from an ingest vs. a Curator edit"
as a field either — it is always read from context (the commit's own kind, here: which `raw/record/*` source
produced it).

## §4 — LearningProposal (`kiln.wiki-learning`, NEW Durable document)

A learning candidate needs state beyond "committed or not" — whether it has been proposed to the workshop wiki,
accepted, or refused for touching restricted content (FR-030-032) — the same kind of frequently-queried state
r23's own `kiln.wiki-finding` (its research.md R5) already materializes alongside its causing event.

```ts
interface WikiLearningDocData {
  id: string;                 // stable, assigned at wiki.learning-recorded
  factoryPage: string;        // the page in the FACTORY vault the learning was written to
  eventRef: string;           // the record event that revealed it (§1)
  status: "recorded" | "proposed" | "accepted" | "refused-restricted";
  recordedAt: number;
  proposedAt?: number;
  decidedAt?: number;
  decidedBy?: string;
}
```
Keyed by `id`. Added to `durable/src/store.ts`'s `DocName`/`DOC_NAMES` as `"kiln.wiki-learning"`. Committed
atomically with its causing event, same discipline as r23's `kiln.wiki-finding`.

## §5 — DriftFlag and ClaimFinding are `kiln.wiki-finding` rows, not a new document (research.md R9)

A page citing code that has moved since its cited commit, and a claim a code-grounded-claims pass cannot verify
against the cited excerpt, are each reported exactly like any other lint finding (FR-020-023) — the SAME
`kiln.wiki-finding` document r23 already built, with `text` naming which check produced it ("drifted:
src/lane.ts@7c2e9a1 changed in a3f91c2" / "unverified claim: ..."). No schema change to that document; no new
document kind for either check.

## §6 — The workshop wiki is a second instance of §1-§5's own vault shape, at a second path (research.md R2/R3)

```text
knowledge/workshop/            # NEW, sibling to knowledge/factory/ — its own self-contained git repository
├── AGENTS.md / index.md / log.md / raw/ / pages/     # IDENTICAL shape to knowledge/factory/
```
Its own ingest/lint events (§7) are committed to the SAME single Pi Durable record every other event already
lives in (research.md R3) — distinguished from factory-wiki events purely by which vault path and `by` actor they
name, never by a second store. A factory's own vault gets a **read-only copy** under `workshop/` at feature-
admission time (FR-041-044); an edit attempted against that copy is reported (`wiki.conformance-failed`) and
never kept (FR-045) — this is a projection/sync step, not a new entity: the copy IS the workshop vault's own git
history, fast-forwarded to the version pinned when the feature was admitted.

## §7 — Events (EXTENDING `contracts/src/events/catalog/knowledge.ts`)

| Event | Carries | Caused by |
|---|---|---|
| `wiki.digest-proposed` | `{ gateId, featureId, source: "record/<gateId>" }` | the digest consumer (research.md R5), before its ingest unit is scheduled |
| `wiki.digest-added` | `{ gateId, featureId, unit, pagesWritten: string[], commit }` | the digest's own ingest settling (reuses `wiki.ingest-completed`'s shape, tagged by gateId) |
| `wiki.page-drifted` | `{ page, citedCommit, currentCommit, findingId }` | the drift lint check (research.md R9) |
| `wiki.conformance-failed` | `{ check: "code-grounded-claims", page, findingId }` | the code-grounded-claims lint check |
| `wiki.learning-recorded` | `{ id, factoryPage, eventRef }` | the learning consumer (research.md R6) |
| `wiki.workshop-updated` | `{ unit, pagesWritten: string[], commit, vault: "workshop" }` | an ingest/lint/revert run against `knowledge/workshop/` (reuses r23's own ops, tagged by vault) |

Every event's cause and actor follow Principle VII exactly as r23's own catalog already does; `wiki.digest-added`
and `wiki.workshop-updated` deliberately mirror `wiki.ingest-completed`'s own shape rather than inventing a
second ingest-result schema — they exist as separate names only so a consumer, a brief, or a lint pass can tell
a gate-triggered digest or a workshop-vault op apart from an ordinary Curator-requested ingest without reading
the source slug or vault path to find out.

## §8 — The digest/learning Consumer (role, not a document — research.md R5/R6)

A `Consumer` (`mode: "effect"`) registered on the factory's own backbone, exactly where
`cli/src/gate-commands.ts:382` already registers the read-model consumer today. It is not a Durable entity any
more than the keeper or Curator are (r23's own data-model.md §5) — it resolves through the SAME
`Factory["backbone"].register(...)` mechanism every other consumer already uses.

## §9 — Gate-brief knowledge citation generalizes, never a new entity (research.md R11)

`durable/src/walk/full-brief.ts`'s `evidence.addsToKnowledge` lifts its `g.gateKey === "9-pr"` restriction to run
at every gate, still reading `wiki.query-answered`/`wiki.answer-filed`/`wiki.digest-added`/`wiki.page-drifted`/
`wiki.learning-recorded` events straight from the store, filtered by `featureId` — still a projection, never a
document, still never requiring `durable` to import `knowledge`.
