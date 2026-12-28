# Data: Factories that know of each other

## In the workshop's store

| Table | Key | Fields |
|---|---|---|
| `feature_board` | store and feature | `factory`, `project`, `title`, `restricted`, `repo`, `branch`, `head`, `base`, `gate`, `state` (working, waits, stands still, merged, dropped, failed), `task` and `of`, `planned` (file, number and title of the task, built or not), `changed` (files), `waits_for`, `since`, `at` |
| `no_warning` | project and path | `by`, `at` |
| `pair_result` | project and the two features, in the order of their names | `heads` (both and main), `state`, `command`, `output` (its end, at most 20,000 letters), `places`, `at`, `by_store` |

The old table `overlap_signal` is no longer written or read. It is not deleted.

## In the factory's store

| Document | Key | Fields |
|---|---|---|
| `kiln.wait` | gate | `for` (store and feature), `title`, `by`, `at`, `standing`, `ended` (`what`: merged, dropped, stopped, sent-back, decided, person; `by`, `at`) |
| `kiln.meets` | feature | the meetings that are in the record already, with their files |
| `kiln.pair` | feature | the trials of this Merge gate: for each other feature the three commits, `state`, `command`, `says`, `places`, `at`; `all` for the one with all |

## States of a trial

```text
waits its turn ─▶ runs ─┬▶ fits
                        ├▶ lines conflict
                        ├▶ fails with both
                        ├▶ unsteady
                        └▶ not tried (why)
any ─ one of the three commits is another now ─▶ old ─▶ waits its turn
```

## Beside a knowledge base's Git data

`kiln-turn.sqlite`: the lock. `kiln-turn/`, there only during a turn: who has it since when, the git command that runs, and the list of what is being written, with the texts from before. Both are in the Git folder, so they are in no commit.

## Events

`features.met` and `features.parted` (both features, files) · `gate.waits` and `gate.wait-ended` (gate, feature, what, by) · `pair.tried` (both features, the commits, state, ms) · `warning.set` (path, on or off, by) · `wiki.index-completed` (scope, added). None holds code, output or the title of a restricted feature.

`workshop.overlap-detected` stays readable in old records, and is not written any more.

## Rules

- A factory writes only its own rows of the board.
- A meeting is recorded by both factories, each in its own record, once for each set of files.
- A wait stands for one gate. There is at most one for each feature.
