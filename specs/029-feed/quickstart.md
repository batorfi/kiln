# Quickstart: validating the Feed

## Prerequisites

- A real workshop (`kiln owner --store <test-store>`), same as any existing web front door walkthrough.
- A model bound to whichever tier the sorting unit's role resolves to (`kiln.config/tiers.yaml`), same
  prerequisite the keeper/planner units already need — sorting a fed item otherwise sits at `"sorting-soon"`
  indefinitely, which is itself a valid, testable state (FR-014), not a failure.

## Manual walkthrough — the row's own acceptance step

1. From the CLI: `kiln feed "Retry limits should be a setting, not a constant" --store <test-store>`. Confirm the
   command prints the new item's own id and `kind: "text"`.
2. From the CLI: `kiln feed ./some-file.txt --store <test-store>`. Confirm it is captured as `kind: "file"`, byte-
   identical to the source file.
3. Feed the same text a second time. Confirm it is recognized by content hash and shown as the SAME item with
   two feeds, not a new one (User Story 1, Scenario 4).
4. Feed a string containing an obvious secret-shaped value (e.g. a fake API-key-looking token). Confirm the item
   is still captured, but marked `secretFlagged: true`.
5. Wait for sorting (or trigger it directly via whatever CLI/API surface implementation lands on). Confirm a
   draft appears naming a gist and zero or more destinations drawn only from: roadmap input, gate evidence,
   knowledge page, question for a step, suggestion, not now (User Story 2, Scenario 1).
6. Choose "roadmap input" for one item. Confirm a new, labelled line citing the item appears in the next roadmap
   brief's own `pointers` (contracts/feed.md).
7. Open a real gate (`kiln gate open ...`, matching the existing test harness's own setup). Feed something, and
   once its draft proposes "gate evidence" for that gate, choose it. Confirm the gate's own brief now shows the
   item in its evidence part, labelled "from your feed."
8. Choose "knowledge page" for one item. Confirm a page is drafted and filed, labelled as filed from a person.
9. Choose "not now" for one item. Confirm nothing is created and the item stays `waiting` (User Story 2,
   Scenario 7).
10. Take back the roadmap-input routing from step 6. Confirm the line is removed from the roadmap brief and the
    item returns to `waiting` for that destination (User Story 3, Scenario 3).
11. Open the web front door's Feed screen (`s19-feed.html` through a running `kiln owner`). Confirm it shows this
    row's own real items and proposals, with "Feature candidate"/"Keep as note" proposal actions still visually
    present (r57's own unmodified markup) but producing no effect when clicked (FR-041).

## Automated check

```sh
cd kiln
node --experimental-strip-types --test packages/workshop/tests/feed.test.ts
node --experimental-strip-types --test packages/cli/tests/feed-cli.test.ts
node --experimental-strip-types --test packages/workshop/tests/store-health.test.ts packages/workshop/tests/registry.test.ts
```

Expected: the new `feed.test.ts` confirms, against a real `WorkshopStore`, the full capture → sort → route →
take-back round trip for each of the six destinations, the duplicate-hash collapse, the secret-flag path, and
the rejected-proposal path (a fabricated destination or a nonexistent target never reaches `feed_proposal`).
The new `feed-cli.test.ts` confirms a real `kiln feed` round trip end to end. The existing `store-health.test.ts`/
`registry.test.ts` continue to pass unmodified (no existing `WorkshopStore` table or method changed shape).

## Out of scope — do not expect these to exist

- A "feature candidate" or "keep as a note" destination that actually does anything (row r54's own scope,
  FR-050) — their proposal actions remain visible but inert.
- Sharing a single item to a team, or the watched-inbox folder (row r54's own scope, FR-050) — `kiln-v1` has no
  team mode yet.
- Real OCR text or a voice transcript in a draft's own gist (research.md R6) — an image/voice item's draft states
  plainly that extraction is not yet available for that kind.
- Editor capture (research.md R7) — only the web front door and `kiln feed` exist as capture surfaces.
