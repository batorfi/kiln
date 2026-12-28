# Contract: deep research

## What the model answers

Each answer is one block of JSON. What stands around it is ignored. An answer without it is asked for once more, then the step stops.

| Step | Answer |
|---|---|
| `ask` | `{"questions": [{"question", "why", "suggestion"}]}`, at most five; an empty list means that the brief is clear |
| `plan` | `{"title", "sections": [{"title", "looksInto", "questions": [1, 3], "sources": ["industrial", "academic"]}]}` |
| `section`: words | `{"searches": ["…"]}`, at most four, each at most 200 characters |
| `section`: choice | `{"read": [3, 1, 8]}`, numbers of the list |
| `section`: a source | `{"findings": [{"text", "quote", "questions": [1]}], "title", "by", "date"}` |
| `section`: enough | `{"missing": "…", "searches": ["…"], "disagree": [{"text", "findings": [4, 9]}]}` |
| `write` | `{"title", "paragraphs": [{"text": "… [F4]", "kind": "prose"}], "terms": ["…"]}`; `kind` may be `list`, `table` or `code` |
| `read-again` | `{"notCarried": [{"part", "sentence", "why"}]}` |
| `mend` | `{"sentences": [{"n", "text"}]}`: only for sentences that the second reading named |
| `around` | `{"summary", "insights": [{"text", "part", "passage"}], "answers": [{"question", "text", "sure", "why"}]}` |
| `meaning` | `{"points": [{"title", "text", "part", "passage", "page", "words", "against": true}]}` |
| `revise` | `{"parts": [{"part", "text"}], "answers": [{"comment", "text"}], "searches": ["…"]}` |

What stands in the brief, a source or a page of the factory is material between marks that it cannot contain.

## For the browser

`GET /bench/deep` lists them. `GET /bench/deep/one?id=` has the brief, the questions, the plan, the progress, the version with its parts, the comments, the changes against another version, and what completing would write. `GET /bench/deep/offer` has the lengths with their likely time and cost, the factory's pages that may be read, and what is missing (key, permission). `GET /bench/deep/completing?id=&name=` has the two pages as they would be written, the names in them that only the factory knows, whether the name is taken, and the digest. `GET /bench/deep` also has the searches of this month. Only the author gets an answer.

`POST /bench/deep/act` takes `start`, `brief`, `answer`, `plan`, `approve`, `stop`, `go-on`, `write-now` (the page from what is there), `edit`, `comment`, `uncomment`, `revise`, `back-to` (an earlier version), `meaning-again`, `source` (its kind, corrected), `complete`, `take-back` and `drop`. `approve`, `complete` and `edit` carry the digest that was shown.

`GET /concepts/links` and `POST /concepts/act` with `approve-link`, `turn-down-link`, `bring-back-link`. `GET /knowledge/page` has `concepts` (those that lead to it) and `meaning` for a research.

## In the terminal

```text
kiln research new ["scope"] [--question "…"]… [--length short|standard|deep] [--for "audience"] [--sources industrial|academic|both]
                  [--web <address>]… [--note <id>]… [--from-concept <name>]     asks for what is missing
kiln research answer <id> ["…" | --take | --skip | --enough]
kiln research plan <id> [--edit] [--again "in my words"]
kiln research approve <id> [--digest <digest>]                 without it, shows the plan and asks
kiln research list
kiln research read <id> [--part <part>] [--version <n>]      kiln research diff <id> [--from <n>]
kiln research comment <id> <part> "…"      kiln research edit <id> <part>      kiln research revise <id>
kiln research stop | drop <id>             kiln research go-on <id> [--most <dollars> | --write-now]
kiln research complete <id> [--digest <digest>] [--name <name>]      kiln research take-back <id>
kiln research brief <id>                   the brief, and changes to it with the options of `new`
kiln research back-to <id> <n>             an earlier version again, as a new one
kiln research again <id>                   the part about the factory, from its present pages
kiln research source <id> <n> industrial|academic
kiln research comment <id> <part> "…" --words "…"      kiln research comment <id> --take-back <n>
kiln concept links [<concept>] [--approve <n> --digest <digest> | --turn-down <n> | --bring-back <n>]
```

`kiln research "question"`, `plan`, `confirm`, `cancel`, `status`, `show` and `follow-up` go on for the single question. Each of these needs `--store`. An id that begins with `r-` is a deep research, one with `s-` a single question.
