# Data: Knowledge that links itself by meaning

## In the factory's store

| Document | Key | Fields |
|---|---|---|
| `kiln.relation` | base and the two pages, in the order of their names | `a`, `b`, `kind` (from a to b), `reason`, `quotes`, `from` (an addition's unit or a look), `state`, `lines` (which of the two pages have the line by KILN), `wants` (which pages it is suggested for), `down` (the pages for which a person did not want it), `n` (its number for the terminal), `by`, `at`, `last` (the last decision and how it was before), `writing` (a decision that is being written) |
| `kiln.related-look` | base and number | `pages` (names, as they were at the start), `all`, `model`, `where`, `mostUsd`, `by`, `at`, `state`, `why`, `found`, `read`, `dropped` (a number for each fault), `leftOut` |
| `kiln.related-look` | base and `now` | `look` (the last one, so that two people cannot start two), `relations` (how many numbers were given out) |
| `kiln.related-read` | base and page | `digest` as last read, `at`; `look`, `asked`, `found`, `dropped` of that reading; `ended`: how the file ended before the section |
| `kiln.spend` (as today) | the look | limit, spent, reserved |

A page of the workshop has `workshop/` before its name.

## States of a relation

```text
            ┌─ turn down ─▶ turned-down ─ bring back ─▶ open
open ───────┤
            └─ accept ────▶ set ─ undo ─▶ open
                             └─ remove, by button or in the file ─▶ turned-down
open ─ a quoted place is gone, or a page ─▶ dropped (may come again)
```

After an addition the relation is `set` on the new page and `open` for the older one: `lines` has one page and `wants` the other. Turning it down there leaves the new page's line. Removing it takes both.

## States of a look

```text
running ─▶ done
   ├─ stop ─▶ stopped ─ go on ─▶ running
   ├─ the limit ─▶ limit ─ a higher one ─▶ running
   └─ the model fails twice ─▶ failed ─ go on ─▶ running
```

"Leave it at that" ends a stopped look as `done`, with the pages that it has read. One look for a base at a time.

## Events

`wiki.related-found` (from, scope, set, suggested, dropped, failed, model, usd) · `wiki.related-decided` (relation, what: accepted, turned-down, brought-back, removed or undone; commit) · `wiki.related-look-started` (look, pages, left out, model, where, most) · `wiki.related-look-stopped` (look, why, read) · `wiki.related-look-completed` (look, read, found, dropped). None holds the text of a page or a reason. The cost is in the events of the units.

## Rules

- One relation for two pages, whatever its kind. A new kind for a pair takes the place of an open one, never of a set one.
- The words for the other direction are made by KILN and never stored.
- An accepted "contradicts" makes one finding of the kind `contradiction`, with the relation's key as its id. Settling the finding leaves the relation.
- The name of a page follows Git's renames, as in the check of links.
