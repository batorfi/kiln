# Contract: related pages

## What the model answers

Its message ends with one block of JSON. Everything before it is ignored.

```json
{ "related": [ { "page": "card-payments-bank", "kind": "rests on", "reason": "The bank allows three tries in a day, and this is why the page stops after the third.",
  "here": "After the third try, support calls the customer.", "there": "A card may be charged at most three times in 24 hours." } ] }
```

- `kind` is read from the page that was asked about: `rests on`, `is the ground for`, `part of`, `has the part`, `example of`, `has the example`, `replaces`, `is replaced by`, `contradicts`, `see also`.
- An empty list means: nothing belongs with it. This is a good answer.
- A message without such a block is asked for once more, and then counted as unreadable.

## Operation of the factory: `wikiRelated`

`{ vault, key, by, do }`, with `do` one of:

| `do` | Also | Answers |
|---|---|---|
| `accept` | `relations`: up to 50 keys, each with the digest that was shown | `done`, and `left` with a reason for each |
| `turn-down`, `bring-back`, `remove` | `relations` | the same |
| `undo` | `decision` | the pages, or why not |
| `look` | `model` and `most`, as shown; `all` for every page | the look |
| `stop`, `go-on` (with `most`), `leave` | `look` | the look |
| `again` | `unit` of an addition | |

Refusals: `not-authorized`, `invalid-move` with words. Two people: the second one is told who was first. A suggestion for a page needs the right to write in its base.

## For the browser

`GET /knowledge/page` has `related` (kind in words, title, reason, scope, `by` KILN or a person) and `suggested`. `GET /knowledge/related` has the offer (pages, left out, model, place, likely, most, or `why` not), the look, the suggestions by kind, those turned down, and the dropped ones as numbers. `GET /knowledge/work` has `related` for each addition. `POST /knowledge/act` takes the commands above. An open page never carries the name of a restricted one, in any of these.

## In the terminal

```text
kiln wiki links [--vault factory|workshop] [--kind <kind>] [--json]     asks about one suggestion after the other
kiln wiki links accept|turn-down|bring-back|remove <number…>
kiln wiki links undo <number>
kiln wiki links look [--yes] [--most <dollars>] [--all]                 says the size, the model and the cost, then asks
kiln wiki links stop | go-on [--most <dollars>] | leave
```

All take `--store` and `--by` as the other `kiln wiki` commands do. Without a terminal and without `--yes` a look does not begin. A number stays the same as long as its suggestion is there. Exit 0: done. 1: refused, with the reason. 2: wrong use.
