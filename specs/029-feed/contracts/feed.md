# Contract: capturing, sorting, and routing a fed item

## `kiln feed` — the CLI capture surface

```
kiln feed "<text>"             # captures the literal text
kiln feed <path>                # captures a file, screenshot, voice recording, or folder at that path
<command> | kiln feed           # captures piped stdin as text
```

Every invocation requires `--store <dir>` (or `--host-dir <dir>` where the workshop-level store, not a factory's
own, is the right scope — resolved during implementation, data-model.md §2/§5) like every other channel-only
command (`kiln roadmap`, `kiln wiki`). On success, prints the new item's own id and detected `kind` as one JSON
line; on a refused capture (over the size cap, an unsupported kind), prints the refusal and the reason, matching
every other CLI command's own refusal shape in this codebase.

## The web front door's "Feed KILN" action

Reachable from every one of the 20 screens' own shared frame (already present in the nav-rail/frame markup since
r57) — a button, drag-and-drop anywhere on the page, and paste. Submits to the same channel the CLI uses; no
screen's own markup beyond the frame's existing action needs a new element (data-model.md §7).

## What a draft never does (FEED-3, the-feed.md §6)

A sorting draft never changes anything outside the Feed, calls a tool, writes to knowledge, the roadmap, a brief,
or a gate, or contacts anyone. Its only effect is the `feed_proposal` row and the `feed.sorted` event
(data-model.md §2/§4).

## What each destination does when chosen — the fixed, stated effect (FEED-2)

| Destination | Effect | Reversible |
|---|---|---|
| Roadmap input | one new, labelled line in the next roadmap brief's existing `pointers` field (data-model.md §6) | yes — take-back removes the line |
| Gate evidence | one new, additive fact attached to the named, still-open gate's own brief, in its evidence part (data-model.md §6) | yes — take-back removes the fact; automatically withdrawn if the gate closes first (FR-033) |
| Knowledge page | a page is drafted (the existing keeper-unit round trip) and filed to the chosen tier, labelled as filed from a person | no — the page is ordinary from then on; edited or deleted like any other page, not "taken back" |
| Question for a step | the item is held, then appended, labelled, to the next matching step's own `inputs` once that step is scheduled | yes, while still held; automatically withdrawn if no matching step is ever scheduled before the item's own retention expires |
| Suggestion | one new `"worth-knowing"` entry in the owning person's own Needs-you, naming the fed item and its target foundation | yes — take-back removes the entry |
| Not now | nothing | n/a — the item simply stays `waiting` |

Choosing an already-actively-routed destination for the same item a second time is refused (FR-027,
data-model.md §3).

## Trail — what every surface above must show (FEED-4)

Each surface listed in the table shows "from your feed" and a link back to the original item. The original item
itself lists every destination it was routed to, by whom, when, and that destination's present state
(`active`/`taken-back`/`consumed`/`withdrawn`).

## What this contract forbids

- A proposal may never name a destination outside the six-entry closed list, nor cite a gate, tier, step kind,
  or foundation that does not exist — such output is rejected before being shown, never surfaced as trustworthy
  (data-model.md §2).
- A fed item, by itself, is never a requirement, an approval, or a move — only a person's own routing choice has
  any real effect (FEED-3).
- No destination this row builds changes a factory's own durable store, event stream, or lane (constitution
  Principle XI; data-model.md "out of scope").
- No capture surface beyond the web front door and the CLI is built by this row (editor capture, the watched-
  inbox folder — research.md R7, FR-053).
