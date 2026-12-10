# Contract: drift, code-grounded claims, and learnings (KNOW-5, FR-020-023, FR-030-032)

## Drift (FR-020/021)

1. `lint.ts`'s existing `lintMechanical(vaultPath)` pass gains a new check, `checkDrift`: for every page with a
   `code: [...]` front-matter entry (data-model.md §2), call `code.ts`'s `currentContentAt(path)` (research.md
   R9) and compare it against the excerpt baked into the page at its cited commit.
2. A mismatch commits `wiki.page-drifted { page, citedCommit, currentCommit, findingId }` and a `kiln.wiki-
   finding` row (data-model.md §5), exactly like any other lint finding — open until a person resolves it
   (`kiln wiki findings --resolve`, unchanged from r23).
3. A gate brief citing a drifted page shows the flag (contract: digests-and-pages.md's brief extension, data-
   model.md §9) — read-only context, never a block (Constitution Article X, unchanged).

## Code-grounded claims (FR-022/023)

1. A second new check, `checkCodeGroundedClaims`: for each explainer/how-to page, the strongest model from a
   DIFFERENT family than the keeper's own (the SAME cross-model principle r23's own lint already carries, per
   r23's Clarification 3 — this row inherits it, does not re-decide it) is given the page's prose and its own
   cited excerpts (already baked into the page, never re-fetched by the model) and asked whether the prose's
   claims hold given the excerpts.
2. A claim the model cannot verify commits `wiki.conformance-failed { check: "code-grounded-claims", page,
   findingId }` plus a `kiln.wiki-finding` row — same open/resolved lifecycle as drift.

## Learnings (FR-030-032)

1. The SAME consumer mechanism as digests (research.md R5/R6), filtering `batch` for `walk.fix-round` (a failed
   round), a unit outcome of `"failed"`/`"aborted"`, or a judge's own structured verdict event, instead of
   `gate.settled`.
2. For each one not yet turned into a learning (`lookupIngestState` against `record/learning-<eventId>`, reused
   unmodified), it writes `raw/record/learning-<eventId>.md` (the event's own description) and calls `runIngest`
   with a focus hint inviting a learning page — the keeper decides whether what happened is worth a page.
3. On settle, `wiki.learning-recorded { id, factoryPage, eventRef }` is committed, and a `kiln.wiki-learning`
   document (data-model.md §4) is created with `status: "recorded"`.
4. **Learnings that hold beyond one factory are proposed for the workshop wiki** (FR-031): `kiln wiki propose
   --learning <id>` reads the learning's own factory page's front-matter (including every page it cites via
   `sources`/`code`) for `restricted: true` (data-model.md §2). If set anywhere in that chain, the proposal is
   refused outright — `status` moves to `"refused-restricted"`, and nothing is written to the workshop vault
   (FR-032, Clarification 1: automatic block, no review step). Otherwise the SAME page content is ingested into
   `knowledge/workshop/` (contract: workshop-wiki.md) with `status: "proposed"`, later `"accepted"` once it
   lands (workshop-wiki ingests have no approval gate either — `"proposed"` and `"accepted"` differ only by
   whether the ingest has settled, not by any human sign-off).
