# Contract: gates, answers and the pull request

## In the browser, under `/f/<factory>/api/`

| Request | Does |
|---|---|
| `GET gate/document?id=` | the document in parts, with the changes since the last round, comments and answers |
| `GET gate/drawing?id=&file=` | one drawing, without scripts |
| `POST gate/draft` | keeps a comment, own words or an answer. Decides nothing |
| `POST gate/move` | as today, and takes the draft with it. `reasons` for what is accepted although open |
| `POST gate/look-again` | asks the judge to read the changed document |
| `POST commands/allow` | allows commands, after showing them |
| `POST feature/continue` | goes on after a stop: again with a hint, another model, own repair, a higher limit |
| `GET feature/pull-request?name=` | its state, and when the code host was asked |
| `POST feature/ask-host` | asks the code host now |
| `POST feature/publish` | tries again to push and to open |
| `POST feature/merge` | merges the approved commit |
| `POST feature/remark` | sends a colleague's remark to the worker, to the roadmap, or leaves it |

The rules of the front door hold for all of them: the secret, the person from the session, `200` with `seen` and `digest` before an act that costs, leaves the machine or cannot be undone, `409` when something changed since. After `409` everything the person wrote is still there.

## In the terminal

```text
kiln gate read [part] [--all] [--changes] [--in <factory>]
kiln gate comment <part> "<text>"      kiln gate answer <question> <a|b|"text">
kiln gate change <part> --file <file>  kiln gate approve|revise|reject [--note] [--reason <n>="<text>"]
kiln commands show|allow               kiln feature continue|merge|publish [--in <factory>]
```

`kiln feature merge` and `kiln gate approve` at Merge ask before they act.

## What approving at Merge does, in order

1. Search all commits and the text. On a find nothing is sent.
2. Push the branch, without force.
3. Look for an open pull request of the branch; if there is none, open one with the approved title and text.
4. Keep its number and the approved commit. Merge nothing.

Each step can be done again without harm.

## What KILN asks before it offers merging

Open, not a draft, its last commit the approved one, no conflicts, and nothing that GitHub names as missing. What cannot be read counts as missing.
