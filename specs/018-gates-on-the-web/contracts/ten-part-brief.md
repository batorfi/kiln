# Contract: the ten-part gate brief

Covers FR-001–005, FR-011–014 (BRIEF-1, BRIEF-3, BRIEF-4). See research.md R3, R5; data-model.md §1.

## Shape

`assembleBrief(flow, feature, walkState, gate, round)` returns one JSON object with exactly these top-level keys, always present, never omitted even when a part has nothing to show:

```
{ headline, stateVersion, orientation, decision, work, yardstick, evidence, risks, provenance, history, options, otherActions }
```

A part with nothing real to say states that plainly inside its own shape (e.g. `work.steps: []`, `yardstick.charter: null` where the gate is not an interface gate) — it is never dropped from the object, and never silently blank with no explanation (FR-004).

## Completeness

The whole object is built in one synchronous pass over already-fetched snapshots (the gate document, the walk state, the read model's `FeatureHistory`, the two charter/design-system files' frontmatter). It is returned to the caller (the web route, the CLI's `kiln gate brief`) only once every key is populated — never streamed, never partially sent while a part is still being computed (FR-003). Both callers render the *same* object; the web route serializes it to JSON for the page's script, `kiln gate brief` renders it to text (`brief-text.ts`) — one assembly, two presentations, never two assemblies.

## Honest gaps (FR-004, FR-013)

Three parts are **known, named** places a gap can appear in this row, and each has one fixed, honest value for "not yet available" rather than an invented one:

| Gap | Where it appears | Honest value |
|---|---|---|
| Factory wiki (r23, unbuilt) | `evidence`/Roadmap/Merge gate emphasis | `knowledge: "not yet available"` |
| Roadmap admission's profile/policy/budget/host (not structured data anywhere yet) | Roadmap gate's `orientation`/`yardstick` | `profile: "not yet available"`, `policy: "not yet available"`, `budget: "not yet available"`, `host: "not yet available"` — the real `proposal` (a roadmap-proposal draft's `choices`/`proposals`/`references`) is shown in full |
| An interface gate not applicable to this feature | `orientation.applicability["2a-experience"\|"6a-ui-review"]` | `{ applies: false, why: <the real Reason object `gateBrief()` already computes> }` — never a blank slot (spec Edge Cases) |

## Headline (BRIEF-2)

`headline` is a small, fixed projection (`gateKey`, `gateName`, `feature`, `waitingSince`) — the *same* object wherever the gate appears outside its own brief (Needs you, the live view, the tab title). It is never extended with a move control: FR-005 is enforced by the headline's own type simply having no field for one, not by a UI-layer convention that could be bypassed.

## The options part (BRIEF-1's "moves not available, and why")

`options.available`/`options.unavailable` come from `moveOptions()` (data-model.md §5) — the *same* function `move.ts`'s own `decide()` calls to enforce. A reason string in `unavailable` is never written twice in two different words; it is the literal detail `move.ts` would refuse a real submission with.

## Per-gate emphasis (BRIEF-4, FR-011/012/014)

- **Roadmap gate (`gate0`)**: `orientation`/`yardstick` surface the real proposal plus the honest gaps table above.
- **Merge gate (`9-pr`)**: `work`/`evidence` tell the feature's own end-to-end story (every settled gate's decision, every step's outcome, from `history`) and name `knowledge: "not yet available"` for "what this adds to knowledge."
- **`2a-experience`/`6a-ui-review`**: `yardstick.charter`/`yardstick.designSystem` carry `{ id, version }` read live from the two committed files' own frontmatter (research.md R5); `evidence` carries an approved-vs-built comparison (the gate's own `judge`/`check` verdict plus the walk's `fix.verdicts`) — the *same* ten-key shape as every other gate, nothing special-cased in structure.

## What this contract does not cover

The "more evidence" request/grant lifecycle (contracts/more-evidence.md) and the move intake's own refusal shapes (contracts/state-version-and-moves.md) — this contract only covers what is *shown*, never what is *decided* or *granted*.
