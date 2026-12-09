# Contract: the Roadmap gate reads exactly one version

Covers FR-040-045, DIR-7, constitution VI. See research.md R1, R2; data-model.md §3.

## Extending `liveFactsOf` for gate0 (research.md R2)

`durable/src/walk/full-brief.ts`'s `liveFactsOf(s, gateId, g)` gains an early branch:

```ts
if (g.gateKey === "gate0") {
  const version = await latestVersion(s);   // the latest kiln.roadmap-version, by `at` — new, this row
  return { roadmapVersionId: version?.versionId ?? null, roadmapChecked: version?.checked ?? null } as JSON;
}
```

`stateVersion` (unchanged, `sha256Hex(canonicalJson(await liveFactsOf(...)))`) now genuinely changes whenever the roadmap does. `gate/move.ts`'s existing staleness comparison (lines 100-101, unmodified) starts refusing a stale gate0 move with no further code — it has been running, vacuously, since gate0 existed.

## Assembling the gate0 brief

`full-brief.ts`'s existing `g.gateKey === "gate0"` branch (currently `evidence.proposal = "not yet available"`) is replaced:

1. Read the latest `kiln.roadmap-version`. If its `checked.result !== "pass"`, walk backward to the most recent PASSING version instead (FR-044) — a failed version is never the one named current.
2. `evidence.proposal` becomes that version's own content: every row, its `origin`, `pinned` state, and (if a `DraftProposal` is pending against it) the pending proposal's own proposed value shown alongside the live one.
3. A new `evidence.coverage` carries that version's `coverage` (data-model.md §5) — the journey coverage map (EXP-5).
4. `headline`/`orientation` name the version's `versionId` explicitly (FR-040) — "which inputs it answers" is read from the roadmap brief's own entries the version's rows/proposals cite (contract: shaping-session.md's `citesBriefEntries`, extended to a version's own content where a row's proposal reason cites a brief entry — same citation convention, no second mechanism).

`evidence.profile`/`policy`/`budget`/`host` stay `"not yet available"`, unchanged — this row does not touch them.

## Approving

`gate/move.ts`'s move intake is unmodified beyond R2's `liveFactsOf` extension. An approve at gate0:

1. Is refused `"stale"` if `move.stateVersion` does not match the CURRENT `stateVersion` (R2) — i.e., the brief's own named version is no longer the latest (FR-041).
2. Otherwise commits exactly as every other gate's approve already does — `walk.ts`'s existing `"decide"` phase, unmodified. What it ADMITS (the next feature's own content) is read from the named `kiln.roadmap-version`'s rows (FR-042) — this row does not change how a feature is actually admitted (`kiln feature admit`, r14, untouched); it changes what the Roadmap gate's OWN decision is now informed by and bound to.
3. A proposal still pending against the approved version is left exactly as it is — never auto-accepted, auto-rejected, or discarded (FR-045, Clarifications). Nothing about approval reads or writes `kiln.draft`/`DraftProposal` documents at all; it reads only the `kiln.roadmap-version` and `kiln.roadmap-row` documents the version itself names.

## Shaping independent of the gate being open

Every command in roadmap-brief-and-rows.md and shaping-session.md is reachable at any time — there is no check anywhere in either contract for "is gate0 currently open." A feature in progress is never altered by any of this (FR-043) because nothing here ever touches `kiln.row`/`kiln.unit`/`kiln.gate` documents for an in-progress feature — only `kiln.roadmap-row`/`kiln.roadmap-version`/`kiln.draft`/`kiln.draft-target`, read by gate0 alone.

## What never happens

- No change to `kiln.roadmap`'s own task mechanics (`durable/src/tasks/roadmap.ts`) — its checkpoint phases and `openGate` call signature are untouched; only the `brief` CONTENT `openGate` is called with, and what `liveFactsOf` computes for it, change.
- No change to `kiln feature admit`'s own exactly-once discipline (r14) — admitting the next feature after gate0 approves reads the version's rows as plain input, the same way it has always read whatever named the next feature.
