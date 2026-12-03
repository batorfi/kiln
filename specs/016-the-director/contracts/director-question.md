# Contract: a record-answered question

Covers FR-040–043 (DIR-4, Should). The smallest-diff reading of "a conversational interface to the director" — no model call, nothing committed (research.md, closing note).

## CLI surface

`kiln director ask <template> [args...] --store <dir>` — read-only, offline, through a fresh reader, never the owner (matching `record-commands.ts`'s own header comment verbatim: "the record read from outside, offline, through a fresh reader — never an owner"). No channel connection, no `runCommand`, no event committed — ever (FR-043).

## Supported templates (the fixed, named set — FR-040)

| Template | Answered from | Example invocation |
|---|---|---|
| `state` | the current walk/gate projection (`durable`'s `WalkView`/`GateState`) | `kiln director ask state --feature <id>` |
| `order` (*why is step/gate X next*) | `contracts/flow/engine.ts`'s `next`/`targetsOf`/`consequence` applied to the committed walk state — r14's own pure functions, unchanged | `kiln director ask order --feature <id> --gate <key>` |
| `history` (*what changed since Y*) | the event stream between two points, the same read path `record show --from --to` already uses | `kiln director ask history --feature <id> --since <seq>` |
| `cause` (*why did Z happen*) | the specific event(s) that caused it, named by id | `kiln director ask cause --event <id>` |

## Answer shape

```json
{ "answer": "<text>", "sources": ["<event-id-or-doc-ref>", "..."] }
```

Every claim in `answer` names the specific event, document, or decision it is computed from, surfaced in `sources` (FR-041) — an answer with no traceable source for one of its claims is never returned; the command fails loudly instead of guessing.

## Unsupported question

```json
{ "refused": "unsupported-template", "detail": "needs a mechanism this row does not build (the LLM explain-step path, r20)" }
```

Named by code, never approximated and never passed to a model (FR-042).

## Guarantees

- Asking the same question twice with nothing changed in between returns the identical answer — a pure function of the record's current committed state, not of anything stateful in the asking (User Story 5 AC2).
- Asking any question, of any shape, commits no event and settles no gate (FR-043, SC-006) — verified for every supported template, not merely assumed.
