# Contract: versioning, checks, and journey coverage

Covers FR-030-033, FR-050-053, DIR-7, EXP-5. See research.md R3, R9; data-model.md §3, §5.

## Producing a version

Every one of these commits produces exactly one new `kiln.roadmap-version` document (data-model.md §3), never mutating a prior one:

- a direct row edit (contract: roadmap-brief-and-rows.md)
- a proposal decided, accepted or rejected (reusing `decideProposal`, r18, unmodified — research.md R4)
- a new planner draft committed (`commitDraftCreated`, r18, unmodified)

Each commit, in the SAME transaction:

1. Reads every current `kiln.roadmap-row` document.
2. Builds a `CommittedStateSnapshot` (rows, roles — unchanged from r18 — and `rowOwner` folded with pins, per roadmap-brief-and-rows.md).
3. Calls `checkDraft` (r18, unmodified) against that snapshot for dependency/reference/cycle/unattributed-change faults.
4. Computes the journey coverage map (below) against the SAME row set.
5. Writes one `kiln.roadmap-version` with both results and a fresh `versionId`.

## Journey coverage

A pure function `computeCoverage(charterText: string, rows: RoadmapRowDocData[]): JourneyCoverageEntry[]` (research.md R9):

1. Parse `.specify/memory/experience-charter.md`'s "Top journeys" section for each journey id and its step ids (e.g. `J3` → `["J3.1","J3.2","J3.3","J3.4","J3.5"]`) — plain text parsing, the charter's own existing format, no schema change.
2. For each row, scan its `short` text for any charter step id occurring literally (e.g. `J3.2`).
3. For each journey, `coveredBy` lists every `(rowId, stepId)` match found; `uncovered` lists every step id with no match.
4. A row citing a step id absent from the charter's own parsed set is reported as a SEPARATE fault (not folded into `uncovered`), appended to the SAME version's `checked.faults` (FR-052) — distinguishing "nothing covers a real journey" from "something cites a fake one."

Computing this reads only the charter file and the row set already read for step 1 above — no model call, no knowledge-index lookup, no event committed (FR-053).

## Comparing two versions

`diffVersions(a: RoadmapVersionDocData, b: RoadmapVersionDocData): RowDiff[]` — reads each version's `rowIds`/`ordering` plus the `kiln.draft-target` content at `roadmap-row:<id>` for the digests each version's own `checked`/`producedBy` names (never re-fetching "live" content, which may have moved past either version by the time of comparison) and reports added/removed/reordered/changed rows (FR-032). Pure, deterministic, reads only already-committed data.

## What never happens

- `checkDraft`'s own function body (`director/src/checks.ts`) is never modified by this row (research.md R3) — every fault this row's negative suite exercises is produced by the EXISTING three rules, fed a snapshot that now reflects pins.
- A failed version is never the one a gate0 brief names as current (contract: gate0-binding.md) — but a failed version is still kept, addressable, and shown labelled failed (FR-031), never discarded.
