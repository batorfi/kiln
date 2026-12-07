# Contract: Needs you

Covers FR-019–024 (DIR-6). See research.md R9; data-model.md §6.

## The three sections, always present

`waiting-on-you`, `suggestions`, `worth-knowing` are each always rendered, even empty — an empty section states so plainly (per spec Edge Cases: "never hidden, never silently merged"). This row populates the first and third from real data and leaves the second honestly empty (Clarifications):

- **`waiting-on-you`**: one item per gate this factory currently has open, computed the same way the Factory live view already does (`factory.liveGate`, or, across every feature, every open gate the owner's task list reports as a pending `kiln.gate` decision) — never a second, independent notion of "open."
- **`worth-knowing`**: recently-settled gates and moves, read from r19's own read model (`FeatureHistory`) with no new fold logic — the exact facts the Factory live view and Feature record screens already show, reframed under "what's worth knowing."
- **`suggestions`**: `[]` in this row. Rendered as its own section with its own, honest "nothing here yet" state — never collapsed into `worth-knowing`, never fabricated.

## What every item carries (DIR-6's "headline and what it blocks")

Every item, in every section, carries the headline shape §1 of `contracts/ten-part-brief.md` defines (reused verbatim, never a second headline shape) and a `blocks` fact: for a `waiting-on-you` item, the feature it's gating; for `worth-knowing`, what it previously blocked, now resolved.

## Ordering (FR-021/022)

Default: `(stakes desc, blockingOthers desc, waitingSince asc)`. A person may choose `oldest-first`, `teammates-first`, or `by-factory` instead — all four are **pure re-sorts of the same set**; none ever removes an item (FR-022's own words: "choosing an order MUST only resort the items, never hide any of them"). In this single-person, single-factory row, `teammates-first`/`by-factory` necessarily sort identically to `oldest-first` (there is exactly one person, one factory) — they are accepted and applied, not rejected as unavailable, so a later row (r25, team-space) can make them meaningfully different without this contract changing.

## What Needs you never does (FR-023/024, constitution V/IX)

- It never decides, settles, expires, or withdraws anything — every item it lists is a read of something decided (or left pending) elsewhere.
- It updates only when a real committed event changes what it would show — never on a timer, never "just because time passed" (an open browser tab left alone shows the same thing until a real event arrives, exactly like r19's existing SSE push for the other three screens).

## CLI parity (WEB-6)

`kiln needs` returns the same three sections, the same items, the same default and alternate orderings, as plain JSON — read by the same owner-channel round-trip (`status`/`needs`, research.md R10) every other CLI command already uses. The browser route and the channel op read the **same in-process data** — a `NeedsApi` port on `Services` (research.md R9), implemented once by `ownerCommand` over the one read-model instance it already builds — never two independently-folded copies of the same facts.
