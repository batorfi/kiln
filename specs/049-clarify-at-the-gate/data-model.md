# Data: Clarify at the Specification gate

## In the factory's store

| Document | Key | Fields |
|---|---|---|
| `kiln.clarify` | gate and round | `runs` (1 to 3), `state`, `by`, `model`, `same` (it is the writer's own), `asked`, `waiting` (questions not shown yet), `now` (the question that is shown), `answers`, `change` (the number of the last change), `writing`, `failed` |
| `kiln.clarified` | feature and gate | `list`: question, answer, date, and the parts it changed. For the later rounds |
| `kiln.gate-document` (extended) | gate and round | `clarifiedMissing`: answers that the next version no longer has |

**Question**: `n`, `name` (at most 60 letters), `asks`, `why`, `options` (at most 4), `suggested`, `because`.

**Answer**: `n`, `asks`, `text`, `suggested` (it was taken), `at`, `parts`, `proposals`, `state` (`written`, `entry-only`, `taken-back`).

**Change of a part**: `key`, `title`, `before` (null: the part is new), `after`, `follows` (only of a new one).

## States

```text
none ──start──▶ looking ──▶ asking ──answer──▶ writing ──▶ asking … ──▶ ended
                   │           │                  │
                   └── failed ─┴──── stop ────────┴──────────────▶ ended
```

- `looking`: a request runs. The person can comment, and also decide.
- `asking`: nothing runs.
- `writing`: a request runs or the file is written. A move waits.
- `failed`: with a reason (`model`, `limit`, `unreadable`). Going on repeats the request; stopping ends it.
- `ended`: with what is clear and what is open. A new start is possible until `runs` is 3.

A decision of the gate ends every state. What comes later changes nothing.

## Events

`gate.clarify-started` (feature, gate, round, run, model, same) · `gate.clarified` (asked, answered, suggested, entry only, how it ended) · `gate.clarify-taken-back` (number). None holds the text of a question or an answer. The cost is in the events of the units, as for every step.

## Rules

- At most 5 questions are shown in one run, and 3 runs in one round.
- One answer for each question. A second one shows the first.
- The key of a question under Clarifications is its words. One that stands in the document already is not asked again.
- A new requirement gets the next free number, counted over all rounds. KILN gives it, not the model.
- A part of the writer's questions and the entries under Clarifications cannot be changed by the model.
