# Contract: features that meet

## For the walk (`FeatureWorkApi.others`)

Absent: the factory knows of no others, and the gates say so.

| Call | Answers |
|---|---|
| `tell(rows)` | writes this factory's rows on the board |
| `see()` | all features of the same project, and the paths without a warning |
| `wait(feature, other)` / `unwait(feature)` | done, or the circle that it would close |
| `changed(signal)` | ends when the board is another than before |
| `quiet(path, on, by)` | sets or takes back "needs no warning" |
| `found(feature, trial)` | the result of a trial, for the other feature too; a newer one stays |
| `foundBy(feature)` | what other features found together with this one |
| `together.main(copy)` | main, as this machine knows it |
| `together.try(copy, { head, main, others, red, signal, began })` | one trial with its result, as in R6; one at a time on this machine |

## Operations of the factory

One operation, `meetAct(gate, key, by, act)`, on the channel `gate.meet`. Only a person who may decide there.

| `act` | Does | Refused |
|---|---|---|
| `{ do: "wait", for: { store, feature } }` | the gate waits | the gate is decided; the other one is over, unknown or itself; a circle; it waits already; a gate other than Work plan and Merge |
| `{ do: "end-wait" }` | the waiting ends | nothing waits |
| `{ do: "again", other }` | both are tried again | one runs already; not at Merge |
| `{ do: "quiet", path, on }` | a file or folder needs no warning; `gate` may be null | a path outside of the project |

The same key twice gives the same answer.

## For the browser

The gate's brief has `meets`: `known` (false without a board), `compared` (how many, when), `features` (name, factory, gate, task, runs or not), `files` (path, here, there), `remarks` (folders), `wait`, and at Merge `together` (trials and places). At Roadmap it has `underWay`. `GET /factories/meetings` gives each meeting of this machine once. `POST /gate/wait`, `/gate/wait-end`, `/gate/pair-again`, `/gate/no-warning`. A knowledge job has `turn` (who writes now) after two seconds of waiting.

## In the terminal

```text
kiln factories [--meetings] [--json]
kiln factories --no-warning <path> [--undo] --in <factory>
kiln gate read [together] --in <factory>
kiln gate wait --for <feature> --in <factory>
kiln gate wait --end --in <factory>
kiln gate try-together [--with <feature>] --in <factory>
```

Exit 0: done. 1: refused, with the reason. 2: wrong use.
