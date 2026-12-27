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
| `GET now`, `GET gate?id=` | carry the state of the pull request, and when the code host was asked |
| `POST gate/act` with `act: "merge"` and `how` | everything between the approval and main. `how` is one of `ask`, `merge`, `close`, `rerun`, `take`, `main`, `main-worker`, `check-worker`, `remark`, `clear`, `merged`, `check` |

`how`: `ask` asks the code host now. `merge` merges the approved commit. `close` ends without merging. `rerun` runs a failed check again. `take` takes in a commit that somebody else pushed. `main` brings main in, and `main-worker` lets the worker settle its conflicts. `check-worker` sends a failed check to the worker with its output. `remark` sends a remark of a colleague to the worker or to the roadmap, or leaves it. `clear` says with a reason that a found place holds no secret. `merged` says that it was merged by hand. `check` runs the commands at a commit that KILN has not tried. Only a person may do any of them.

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

0. Only a person can approve here when the project has a code host. Work that was handed over, Merge included, waits at this gate.
1. Search all commits and the text. On a find nothing is sent.
2. Push the branch, without force.
3. Look for an open pull request of the branch; if there is none, open one with the approved title and text.
4. Keep its number and the approved commit. Merge nothing.

Each step can be done again without harm.

## What KILN asks before it offers merging

Open, not a draft, its last commit the approved one, no conflicts, and nothing that GitHub names as missing. What cannot be read counts as missing.
