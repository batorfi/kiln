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

`GET /gate/read` has `meets`, in words that the terminal uses too (`cli/src/meet-view.ts`): `known` (false without a board), `compared` and `when`, `with` (name, factory, where it is; per file what happens here and there; folders), `wait`, `canWait`, `found`, `quiet`, and at Merge `together` (trials and places). At Roadmap it has `underWay`. A restricted title is `null`, and then the feature's own name is not sent either.

Another feature has an `id` there: a digest. No place of this machine is sent. KILN finds the feature again among those that the gate names, so a page cannot ask about any other.

| Address | Does |
|---|---|
| `POST /gate/act` with `act` `wait` (`other`), `wait-end`, `pair-again` (`other`), `no-warning` (`path`, `on`) | `meetAct`. 409: what the page showed is no longer so. 422: refused, with the reason |
| `GET /gate/change?id&file&other` | what the other one changed in a file that the gate names. 404 for every other file, and when it is restricted |
| `GET /factories/meetings` | each meeting of this machine once, and who waits for whom. It is read from the board, so factories need not run |
| `GET /knowledge/work` | has `turns` too: in which base this factory waits longer than two seconds, and for whom |
| `GET /knowledge` | has `completed` too: pages that were added to a list in the last week |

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
