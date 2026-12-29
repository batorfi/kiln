# Data: A live view into each step

## The course of a step

A file with one JSON object in each line. Every line has `at` (when) and `k` (what):

| `k` | Fields | Meaning |
|---|---|---|
| `begin` | `role`, `model`, `judge`, `label` | The step began, or was taken up again. The role `kiln`: a command that KILN runs itself |
| `wait` | `for`, `ms` | It waits for a model, a person, money or a host |
| `ask` | `n`, `most` (replies), `ms` (its time), `tokens` (its length, or null), `model` | A reply is asked for. The same `n` again: the one before was broken off |
| `think` | `n`, `add` | A piece of the account of the thinking |
| `text` | `n`, `add` | A piece of its words |
| `file` | `n`, `path`, `add` | A piece of a file that it writes |
| `sign` | `n`, `does`, `path`, `words` | It is alive, and there is nothing to show: the words are held back, or the model gives none |
| `reply` | `n`, `ms`, `thought` (how long), `think`, `text`, `tokens`, `usd`, `quiet`, `failed` | The whole reply. The pieces before it no longer count. `quiet`: it has read something restricted, so its words are not written |
| `read` | `path`, `lines`, or `restricted` | A file or page |
| `search` | `words`, `in`, `found`, `files` (at most 30) | A search, or a list of files |
| `change` | `path`, `lines`, `more`, `less` | What went and what came |
| `tool` | `name`, `failed` | Any other tool, and one that was refused |
| `run`, `said`, `ran` | `text`; `add`; `exit`, `ms`, `output` | A command of KILN, while it runs and after |
| `word` | `entry`, `n` | A word of a person was read, before this reply |
| `decided` | `verdict` | A judge has decided |
| `end` | `how`, `why`, `by` | The step ended |
| `gap` | `from`, `why` | Nothing could be kept since then |

`held: true` stands at a judge's words. `left: true` stands where the sieve took something out: a line with a key, a password that is given its value, any line of a private key, or a name that holds one.

What a step was given is not in its course. The view takes it from the record. The view also says `quiet` (its words are held back) and `findings` (what a judge found, once it has decided).

## In the factory's store

- `kiln.steer`: each entry gets `readAt` and `reply`.
- `kiln.unit-stop`, by step: `by`, `at`.

| Event | Fields |
|---|---|
| `unit.word-read` | `unit`, `word`, `reply`: the step, which word, before which reply |
| `unit.stop-asked` | `unit`, `by` |
| `course.kept-changed` (workshop) | `factory`, `from`, `to`: the days before and now |

## Time to keep

`courses/keep.json` in the workshop's folder: for each factory the days, 0 to 90. 0 means: only while the step runs. Nothing written means 14.

## States of a word

```text
waits ─┬─ the next reply is asked for ─▶ read, with the time
       └─ the step ends ───────────────▶ not read ─ a gate waits ▶ into the draft there, if the person wants
```
