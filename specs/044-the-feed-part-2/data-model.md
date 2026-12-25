# Data model: The Feed, part 2

## Workshop's database (`workshop.sqlite`)

**feed_item** gains

| Field | Meaning |
|---|---|
| `aside` | the person chose *not now* |
| `cleared_at` | the person looked at what may be a secret and said that it is none |
| `sorting_by`, `sorting_since` | the claim of the owner that sorts it now, renewed each minute. After five minutes without that, it is free |
| `origin` | file, lines, commit and uncommitted changes; or the page it was fed from |

What the screen shows is worked out and not stored: *waiting for you*, *not sorted*, *dealt with* (a choice stands, or it was put aside).

**feed_routing**: `destination` gains `note` and `candidate`. New are `made` (the note, candidate or gate it led to), `digest` (the note as it was made), `detail` (what carrying on needs: the factory, the words that were confirmed, and why it failed) and `sender` (the process that is sending it).

```text
sending → active → taken-back
   │         ├───→ used          at a decided gate, read by a step or the planner
   │         └───→ withdrawn     its target is gone
   └──→ failed                   nothing was created; the item waits again
```

**feed_proposal** gains `locality`: where the model ran.

**feed_share**: `item_id`, `shared_id`, `version`, `at`. `shared_id` is made up for the team, so that it says nothing about the item. It is saved before anything leaves (version 0), so a second try has the same name. Sharing is not a destination and does not make an item dealt with.

**feed_setting**: `sorting` (*local*, *elsewhere*, *off*; at first *local*) and `folder` with who turned it on and when.

**feed_folder_file**: `name`, `size`, `changed`, `file_number`, `state` (*there before*, *seen once*, *being read*, *fed*, *left out*), `why`, `item_id`. It is emptied when the folder is turned off.

A database of r53 gains the columns and tables when it is opened. Routings to `not-now` become `aside`.

## Private store of the bench (`bench.db`)

`session.kind` gains `feed`. The link from a candidate to its item is an ordinary private link with `what: feed`.

The note and the candidate of a choice are named after the choice, so carrying it on finds the one that is there. A note that KILN may not delete any more stays, and `detail.why` of the choice says why.

## Factory's record

**kiln.feed-evidence**: each fact gains `text` (up to 100,000 characters), `title`, and `takenBack` with who and when. A fact without `text` is from r53 and is shown as "its text was not kept".

**kiln.feed-question**: `id`, `step`, `feature` or none, `text`, `by`, `at`, `state` (waiting, read, taken back), `unit`.

## Team repository

A shared result with `kind: item`. Its text is letter for letter what was fed: it carries no labels, whatever stands at its top, and it is no evidence for a candidate. Everything else as in r35.

## Events

| Event | Where | Carries |
|---|---|---|
| `feed.captured` | workshop | item, kind, way (terminal, screen, editor, folder) |
| `feed.sorted` | workshop | item, number of drafts, model, where it ran. **No longer the sentence** |
| `feed.sort-failed` | workshop | item, one of a fixed list of reasons |
| `feed.routed`, `feed.unrouted` | workshop | item, destination, choice, person |
| `feed.put-aside`, `feed.cleared` | workshop | item, person |
| `feed.shared` | workshop | item, version, person |
| `feed.folder-changed`, `feed.sorting-changed` | workshop | the new value without the folder's name, person |
| `feed.evidence-attached`, `feed.evidence-taken-back` | factory | gate, item, person |
| `feed.question-asked`, `feed.question-read`, `feed.question-taken-back` | factory | question, step, person or unit |

The events of r53 keep their version. The workshop's log carries none, and nothing checks an old line of it, so older lines are still read. A second version was not possible for `feed.sorted`: the check of the record demands that an old event can be brought to the new one without loss, and here losing the sentence is the purpose.
