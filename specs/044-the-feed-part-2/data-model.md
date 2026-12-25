# Data model: The Feed, part 2

## Workshop's database (`workshop.sqlite`)

**feed_item** gains

| Field | Meaning |
|---|---|
| `aside` | the person chose *not now* |
| `cleared_at` | the person looked at what may be a secret and said that it is none |
| `sorting_by`, `sorting_since` | which owner sorts it now |
| `origin` | file, lines, commit and uncommitted changes; or the page it was fed from |

What the screen shows is worked out and not stored: *waiting for you*, *not sorted*, *dealt with* (a choice stands, or it was put aside).

**feed_routing**: `destination` gains `note` and `candidate`. New are `made` (the note, candidate or gate it led to) and `digest` (the note as it was made).

```text
sending → active → taken-back
   │         ├───→ used          at a decided gate, read by a step or the planner
   │         └───→ withdrawn     its target is gone
   └──→ failed                   nothing was created; the item waits again
```

**feed_share**: `item_id`, `shared_id`, `version`, `at`. Sharing is not a destination and does not make an item dealt with.

**feed_setting**: `sorting` (*local*, *elsewhere*, *off*; at first *local*) and `folder` with who turned it on and when.

**feed_folder_file**: `name`, `size`, `changed`, `file_number`, `state` (*there before*, *seen once*, *fed*, *left out*), `why`, `item_id`. It is emptied when the folder is turned off.

A database of r53 gains the columns and tables when it is opened. Routings to `not-now` become `aside`.

## Private store of the bench (`bench.db`)

`session.kind` gains `feed`. The link from a candidate to its item is an ordinary private link with `what: feed`.

## Factory's record

**kiln.feed-evidence**: each fact gains `text` (up to 100,000 characters), `title`, and `takenBack` with who and when. A fact without `text` is from r53 and is shown as "its text was not kept".

**kiln.feed-question**: `id`, `step`, `feature` or none, `text`, `by`, `at`, `state` (waiting, read, taken back), `unit`.

## Team repository

A shared result with `kind: item`. Everything else as in r35.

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
