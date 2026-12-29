# Data: A live view into each step

## The course of a step

A file with one JSON object in each line. Every line has `at` (when) and `k` (what):

| `k` | Fields | Meaning |
|---|---|---|
| `begin` | `role`, `model`, `judge`, `feature`, `label`, `most` (replies) | The step began, or was taken up again |
| `ask` | `n`, `ms` (its time), `tokens` (its length, or null) | A reply is asked for |
| `think` | `n`, `add` | A piece of the account of the thinking |
| `text` | `n`, `add` | A piece of its words |
| `file` | `n`, `path`, `add` | A piece of a file that it writes |
| `reply` | `n`, `ms`, `think`, `text`, `usd` | The whole reply. The pieces before it no longer count |
| `read` | `path`, `lines`, or `restricted` | A file or page |
| `search` | `words`, `found` | A search, or a list of files |
| `change` | `path`, `lines`, `more`, `less` | What went and what came |
| `tool` | `name`, `failed` | Any other tool, and one that was refused |
| `run`, `said`, `ran` | `text`; `add`; `exit`, `ms`, `output` | A command of KILN, while it runs and after |
| `word` | `entry`, `n` | A word of a person was read, before this reply |
| `decided` | `verdict` | A judge has decided |
| `end` | `how`, `why` | The step ended |
| `gap` | `from`, `why` | Nothing could be kept since then |

`held: true` stands at a judge's words. `left: true` stands where the sieve took something out.

## In the factory's store

- `kiln.steer`: each entry gets `readAt` and `reply`.
- `kiln.unit-stop`, by step: `by`, `at`.

| Event | Fields |
|---|---|
| `unit.word-read` | the step, which word, before which reply |
| `unit.stop-asked` | the step. The actor is the person |
| `course.kept-changed` (workshop) | the factory, the days before and now |

## Time to keep

`courses/keep.json` in the workshop's folder: for each factory the days, 0 to 90. 0 means: only while the step runs. Nothing written means 14.

## States of a word

```text
waits ─┬─ the next reply is asked for ─▶ read, with the time
       └─ the step ends ───────────────▶ not read ─ a gate waits ▶ into the draft there, if the person wants
```
