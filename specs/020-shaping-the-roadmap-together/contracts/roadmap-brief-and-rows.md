# Contract: the roadmap brief, direct row edits, and pins

Covers FR-001-004, FR-020-022, DIR-7. See research.md R1, R3, R4, R8; data-model.md §1, §2, §4.

## The roadmap brief

`kiln.config/roadmap-brief.md` is read and written exactly like any other `kiln.config/` file (r17 convention, research.md R8):

1. A write (`kiln roadmap brief edit` / the browser's own S7 "Your inputs" region, R2) validates the new content against the brief's shape (data-model.md §2) through `record/src/config/`'s existing discipline. Invalid content is refused; the previous valid content is untouched (FR-002).
2. An absent file reads as every field empty (FR-004) — never an error, never a refusal to proceed.
3. Every planner step that drafts a `"roadmap-proposal"` (contract: shaping-session.md) reads this file FIRST, fresh, at the moment it runs (no cached copy, matching every other `kiln.config/` read already in this codebase).

## Direct row edits

A command `editRoadmapRow(s, rowId, { short?, deps?, pinned?, by })`:

1. If `rowId` does not yet exist (a brand-new row), create its `kiln.roadmap-row` document (data-model.md §1) with `origin: "person"`, `lastChangedBy: "person"`.
2. If `rowId` exists, apply the named field changes directly — no check, no gate, takes effect immediately (FR-020). Set `lastChangedBy: "person"`.
3. Write the row's own `content` (its `short`/`deps`/structured text, canonically serialized) into `kiln.draft-target` at `targetRef: "roadmap-row:<rowId>"` (data-model.md §4) — the SAME document a planner's proposal against this row will later digest-check against.
4. Produce a new `kiln.roadmap-version` (data-model.md §3) with `producedBy: { kind: "direct-edit", by }`, running `checkDraft` against the current set of all `kiln.roadmap-row` documents.

Remove/reorder/split/merge/rename are each this same primitive applied to one or more rows in a single commit (e.g. split = one row's `deps` cleared and two new rows created with it named as their shared predecessor) — no separate mechanism per verb.

## Pins

`editRoadmapRow`'s `pinned: true` sets `kiln.roadmap-row`'s own `pinned` field — independent of `origin`/`lastChangedBy` (FR-021). Un-pinning (`pinned: false`) is the same command, itself producing a new version (Edge Cases: a pin made or removed is a direct edit like any other).

**Folding pins into `checkDraft` (research.md R3)**: whenever a `CommittedStateSnapshot` is built for `checkDraft` (either for a new planner draft, or for re-checking a version after any edit), its `rowOwner` map is built as:

```ts
rowOwner.set(row.id, (row.pinned || row.lastChangedBy === "person") ? "person" : "planner");
```

`checkDraft` itself (`director/src/checks.ts`) is never modified — this mapping is built fresh by the caller, every time, from the CURRENT `kiln.roadmap-row` documents (never cached from when a draft was first produced).

## What never happens

- A planner draft never writes to `kiln.roadmap-row` or `kiln.draft-target` directly — only `appliedChanges` targeting a row `checkDraft` has already approved as non-person-owned may ever be folded straight in (r18's own existing rule, unmodified); anything else becomes a `DraftProposal`.
- A direct edit is never blocked by a check — FR-020's own guarantee; checks run AFTER an edit, producing the edit's own version's `checked` result, never gating the edit itself.
