# Contract: clarify

## What the model answers

Its last message ends with one block of JSON. Everything before it is ignored.

```json
{ "changes": [ { "part": "FR-005", "text": "…" }, { "after": "SC-002", "kind": "SC", "text": "…" } ],
  "questions": [ { "name": "the longest time", "asks": "How long may a payment take, with all its tries?", "why": "…", "options": ["90 seconds", "3 minutes"], "suggested": 0, "because": "…" } ] }
```

- The first request has only `questions`. An empty list means: nothing important is unclear.
- `part` is a key that KILN gave in the list of parts. `after` puts a new one behind that part; `kind` is `FR`, `SC` or `edge`.
- What does not fit this form, names an unknown part, or makes a document with a fault: KILN says what is wrong and asks once more.
- Too many questions: the first ones count. One without a suggestion or a reason is dropped.

## Operation of the factory: `gate.clarify`

`{ gateId, key, by, do }`, with `do` one of:

| `do` | Also | Answers |
|---|---|---|
| `start` | `model`, as the page showed it | the state |
| `answer` | `n`, and `text` or `suggested: true` | the state |
| `stop` | | the state |
| `again` | | the state, after `failed` |
| `take-back` | `n` of the answer | the state, or the parts that are in the way |
| `proposal` | `n`, `part`, `take: true` or `false` | the state |

The same `key` gives the same answer. Refusals: `not-authorized`, `unknown-gate`, `stale` (decided, or answered already), `invalid-move` with words.

`GET /gate/document` has `clarify` beside the document, read before it: `why` not (or null), `model`, `place`, `same`, `left` and `limit` (dollars), `runsLeft`, and the state `now`. `POST /gate/act` with `act: "clarify"` does one of the above and gives the document back. A decision carries `clarified`, the number of the last change that was read. A gate other than Specification has none.

## In the terminal

```text
kiln gate clarify [--gate <id>] [--in <factory>|--store <dir>]    says which model asks and what is left, then asks one question after the other
    --yes            begin without being asked
    --answer <a|words>, --suggested, --stop, --undo <n>, --take <part>, --keep <part>, --again    one step, for a script
    --json           the state as data
```

Without a terminal and without `--yes` it begins nothing. Exit 0: done. 1: refused, with the reason. 2: wrong use.
