# Contract: `kiln concept`, the concept-maker's reply, and the guards

## Commands

All take `--by <person>` (default: the workshop owner), `--host-dir`, `--config-dir` and `--json`. Exit codes: 0 done, 1 refused or failed, 2 wrong usage. `--store` names the factory. Commands marked ● need it running, because they use a model.

```text
kiln concept setup [--model <id> | --local] [--research off|named|search] [--this-factory-only] [--yes]   # without options: shows the choice and what each would send
kiln concept start <part|name> [--from <file> | --note <id> | --concept <name>]
kiln concept talk <name>                               ●  # a conversation in the terminal
kiln concept say <name> "text"                         ●  # one message
kiln concept show <name> [--approved | --version <n>]     # draft, suggestions, origins
kiln concept edit <name>                                  # prints the draft's path, or opens $EDITOR
kiln concept accept <name> <suggestion>... | --all
kiln concept drop <name> <suggestion>...
kiln concept research <name> "question" [--web <address>]... [--path <pattern>]...   ●  # shows a plan; confirm it with kiln research confirm
kiln concept take <name> <research> [<finding>...] [--section <heading>]   # without numbers: lists the findings; with them: brings those in
kiln concept write-up <name> [--section <heading>]      ●  # proposes finished prose, beside the ideas it replaces
kiln concept check <name>
kiln concept diff <name> [--with <version>]
kiln concept share <name>                                 # puts the draft in the shared set
kiln concept approve <name> --digest <digest> [--interface true|false]
kiln concept owner <name> --to <person>
kiln concept import <file> --as <part|name>
kiln concept list                                         # the set: status, version, owner, open questions, and what is still required
kiln concept map [<name>]                                 # the whole set, or one page: links to, linked from
kiln concept coverage
kiln concept defer <requirement> --reason <text> | --undo
kiln concept decline                                      # an earlier or existing codebase: do not offer this again
kiln concept forget <name>                                # deletes the transcript, after showing what goes
```

- **`--research`**: `off`; `named` reads only pages the person names and links the plan allows; `search` also finds pages with Parallel, and is the default answer. The first time, accepting it also makes it the default for new factories in this workshop; `--this-factory-only` does not. `search` works once `PARALLEL_API_KEY` is set where the factory runs. Setup never asks for the key.
- **`--yes`** accepts what `setup` has just shown. A cloud model, and public search the first time, show what they mean and exit 1 without it. In a terminal, `setup` without options asks, and Enter means `search`. `named`, `off` and `--local` need no `--yes`.
- **`take`** refuses a finding without a source that was read, and everything from a research that read restricted knowledge.
- **Before `setup`** nothing is sent: `talk`, `say`, `write-up` and `research` show the choice and exit 1.
- **`approve`** takes the digest shown by `check`. Without it, or if the draft changed, it shows the checks again and exits 1. The brief also needs `--interface`, as in r29.
- **`accept --all`** lists what it accepts first and accepts only what `show` last displayed.
- **`talk` and `say`** print the model and where it runs before the first message.
- Vision and brief on one page: `kiln concept start vision --with-brief` makes one draft, and approving it records both parts.

## The concept-maker's reply

```json
{
  "say": "what it tells the person",
  "question": { "text": "one question", "why": "why the answer matters" },
  "proposals": [
    { "op": "add", "section": "Principles", "text": "…", "reason": "…", "assumption": true },
    { "op": "change", "idea": "i4", "text": "…", "reason": "…" },
    { "op": "remove", "idea": "i9", "reason": "…" },
    { "op": "compose", "section": "How it works", "paragraphs": [ { "text": "…", "ideas": ["i2", "i5"] } ] }
  ],
  "open": ["what is still undecided"],
  "tooDeep": "what belongs in a note instead"
}
```

| KILN does | Because |
|---|---|
| keeps only the first question | FR-013 |
| makes every proposal an open suggestion | FR-012, FR-021 |
| drops a proposal for an idea that does not exist, and says so | |
| keeps the origins of the ideas a paragraph names, and reports ideas left out | FR-019, FR-024 |
| ignores any origin, author or source the model claims | FR-022 |
| escapes images and HTML in its text | r34's review |

## A research plan that may search

```text
Search:   Parallel (eu.parallel.ai), up to 10 searches, at most $0.01
Leaves:   search words the model chooses from what it reads. They can reveal parts of your draft.
          Then requests to the pages it finds, within the sites below.
```

The researcher's `read-web` tool keeps its form: given search words, it returns titles and addresses. `kiln research show` lists the words that were sent, to their author only.

## Ideas in the draft file

A block ends with ` ^i<number>`. New blocks need none; KILN adds it. Open suggestions are not in the file. They are shown by `show`.

## The Roadmap gate

`approve` is refused with `invalid-move` while `kiln.concept-policy.required` is true and a part is missing:

> This new product has no approved vision and PRD yet. Make them with: kiln concept start vision, kiln concept start prd.

Reject, revise and row edits work as before.

The brief gains `evidence.concepts`:

```ts
{
  required: boolean, missing: Part[],
  offered: boolean,                       // an earlier or existing codebase that has not declined
  coverage: null | { covered: {id, rows}[], deferred: {id, reason}[], uncovered: id[], rowsServingNone: rowId[], gone: {rowId, ids}[] },   // null: no approved PRD
  rows: { [rowId]: string },               // what each row is called
  readiness: { rowId, concepts: { id, status: "approved" | "draft" | "missing", openQuestions: number }[] }[]
}
```

A factory that declined a concept set and has none reads `"not yet available"`, as for other evidence. The rows are those of the roadmap version the gate shows. The gate gives the number of open questions; `kiln concept coverage` also shows the questions.

## Rows

`kiln roadmap row edit <row> --serves PAY-1,PAY-3`; an empty list takes them away. An unknown or retired id is refused. The first roadmap's planner returns `serves` for each feature; a reply with an unknown id is refused as a whole.

## Drafting (repairs r29)

`kiln brief|constitution|charter|design-system draft` and `kiln decision propose` keep their arguments. They now draft from the approved concept set where there is one, otherwise from the brief.
