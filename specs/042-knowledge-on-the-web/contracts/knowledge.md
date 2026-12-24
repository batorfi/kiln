# Contract: the Knowledge screen and `kiln wiki`

● needs the factory running, because it uses a model.

## Terminal

```text
kiln wiki search <words> [--vault factory|workshop|team] [--json]
kiln wiki query <question> [--vault …] [--feature <id>] [--file-as <page>] [--yes]   ●
kiln wiki questions [<question>]           # yours, with their answers
kiln wiki file <question> --as <page> [--vault factory|workshop] [--feature <id>] [--yes]   ●
kiln wiki stop <question>                  ●
kiln wiki forget <question>
```

- `query` says before it sends which model answers and where it runs. It covers all knowledge bases unless `--vault` names one.
- With a model that is not on this machine, a question from a terminal goes out after that line; nothing is asked. Restricted pages are never sent.
- `query --file-as` shows the page and asks before it writes; `--yes` answers that, and is needed without a terminal.
- Filing goes through the running factory (`wiki.file`), because one process owns the record. It checks the page, its digest and the person's role again.
- Without a yes, `query --file-as` and `file` print the page, write nothing and end with 1.
- `--feature` without `--file-as` is taken, and says that the brief will list the answer once it is filed.
- `ingest`, `lint`, `findings`, `revert`, `propose` and `maturity` keep their form. They now check the role (FR-077), and `ingest` refuses text that looks like it holds a secret.
- `kiln feed route --destination knowledge-page` hands over the whole text of the item.

Exit codes: 0 done, also for *not found* and *unchecked*; 1 refused or failed; 2 wrong use.

`query --json` keeps `answer`, `citedPages`, `filedAsPage` and `commit`, and gains `state`, `removed`, `heldBack`, `read`, `missing`, `model` and `where`.

## Front door

All need the page's secret. Reads are GET and never cause a model call.

| Route | Answers |
|---|---|
| `/knowledge` | pages by kind, counts of flags, what the person may do in each knowledge base, and three models with where they run: `keeper` answers questions, `reader` reads documents, `checker` checks. One that is not set has `why` instead |
| `/knowledge/page?in=<base>&name=<page>` | one page |
| `/knowledge/search?q=<words>&in=<base>` | hits, and the number of all |
| `/knowledge/questions` | the person's own, newest first |
| `/knowledge/question?id=<id>` | one, with its state and outcome |
| `/knowledge/findings` | open findings |
| `/knowledge/work` | ingests and checks, running and finished, with their pages or their reason |
| `/knowledge/revert?id=<ingest>` | what taking it back would change |
| `/knowledge/document?id=<ingest>` | the text that was added, unchanged |
| `/knowledge/learnings` | recorded learnings and what became of them |
| `/knowledge/source?in=<base>&name=<page>` | the Markdown of a page and its digest, for editing |

`POST /knowledge/act` takes `{ command, … }`:

| Command | Takes | Effect |
|---|---|---|
| `ask` | `text`, `in[]` | starts a session, answers with its id at once |
| `stop` | `id` | |
| `forget` | `id` | |
| `draft` | `id`, `in`, `name` | the page as it would be, and its digest; writes nothing |
| `file` | `id`, `in`, `name`, `digest` | writes that page; 409 when it would now be another |
| `settle` | `finding` | |
| `ingest` | `in`, `name`, `text`, `focus`, `restricted`, `confirmed` | without `confirmed`: what would be sent, and to which model. With it: starts, answers with its id at once |
| `keep` | `in`, `name`, `text`, `restricted` | writes the document as a page, without a model: for a restricted one where the model is on another machine |
| `lint` | `in` | starts, answers with its id at once |
| `revert` | `id`, `digest` | takes back an ingest; 409 when it would now change something else |
| `maturity` | `in`, `name`, `to`, `against` | |
| `propose` | `learning` | |
| `preview` | `text` | the blocks as they would be shown; writes nothing |
| `save` | `in`, `name`, `text`, `digest`, `restricted` | writes one page; 409 with the present text when it has changed. No `digest`: a new page, 409 when the name is taken |
| `from-feed` | `item`, `in`, `name`, `restricted`, `confirmed` | an ingest of the item's whole text. Without `confirmed` it also answers with that text |

The text of a page or a document is at most 1 MB; more is 413. A text with something like a secret is 422, with the line and never the secret.

Anything else is 400. A name that is not in the listing is 404. A person without the role gets 403, with who has it.

The words of a search are in the address of a request to this machine. They are not logged and are not put into the browser's address line.

The screen's own address is `s8-knowledge.html#<base>/<page>`.

## The keeper's reply to a question

```json
{ "operation": "query", "answer": "…", "citedPages": ["factory:retry-policy"], "missing": "…" }
```

## Words on the screen

| State | Words |
|---|---|
| not found | "The knowledge base does not answer this." and the pages that were read |
| unchecked | "The model's reply was not in the form KILN can check. These are its words:" |
| citation removed | "KILN removed 1 citation: the page does not exist." |
| held back | "2 restricted pages were not sent to <model>. The answer may be incomplete." |
| no flag | nothing. Never "up to date" or "correct" |
