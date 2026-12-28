# Data: Deep research

## In the private store (`bench.db`)

| Table | Key | Fields |
|---|---|---|
| `deep` | `r-` and a number | factory, name (for the page), `state`, `why` it stopped, model and place, limit in dollars, restricted, times, page of the knowledge base |
| `deep_brief` | research, number | the brief as JSON, its digest. A change adds a row |
| `deep_question` | research, number | question, why, suggestion, answer, who decided (`person`, `suggested`, `skipped`) |
| `deep_plan` | research, number | sections, limits, what leaves, the words of the person who asked for another one, digest, when it was approved. An approved plan cannot be changed |
| `deep_step` | research and step (`section/3`) | session, state, times |
| `deep_finding` | research, number | section, text, source, quote, questions; or why it was dropped |
| `deep_version` | research, number | the parts as JSON, by whom, from which version, digest |
| `deep_comment` | research, number | part, version, words, state, answer |
| `deep_purse` | research and reservation | dollars, step, settled |
| `deep_session` | session | the research and the step that it worked for, so that a restart finds them |
| `deep_note` | research, step, name | what a step left for the next one or for a second try: chosen words, pages that could not be read, when it was begun and stopped, how often completing was tried |

Sources, pages, searches and replies are in the tables that the Bench has.

## States of a research

```text
brief ─▶ plan ─ approve ─▶ researching ─▶ writing ─▶ review ─ complete ─▶ completed ─ take back ─▶ review
  ▲        │                  │  ▲                      │ ▲
  └────────┘                  ▼  │ go on                ▼ │
                            stopped                   revising
```

`stopped` says why: a person, no key, the model, the limit of a day. The limit of the research does not stop it: writing begins. `dropped` is possible from each state before `completed`, and removes everything but what it cost.

## Parts of a version

`summary` · `insights/1`… · `answers/1`… · `chapter-1/title`, `chapter-1/1`… · `meaning/1`… (never in the workshop's page) · `disagree/1`… · `not-found/1`…. The parts "how it was researched" and "sources" are made by KILN each time. A part: `text`, `findings`, `by` (`kiln` or the person), `conclusion`, `passage` (the words that are highlighted, and for which insight or point).

## In the factory's store

| Document | Key | Fields |
|---|---|---|
| `kiln.concept-link` | concept and page | `phrase`, `reason`, `quotes`, `state` (open, approved, turned-down, dropped), `version`, `by`, `at` |
| `kiln.concept` (as today) | | a version may have `linkOnly` |

## Events

In the workshop's record, by the person: `research.started` · `research.plan-approved` (sections, searches, sources, dollars, model, place) · `research.stopped` (why) · `research.went-on` (dollars) · `research.revised` (parts) · `research.completed` (page, sources of each kind, findings, dropped, searches, minutes, dollars) · `research.dropped`. The sites are in `bench.web-read` and the replies in `model.request-settled`, as today.

In the factory's: `concept.link-suggested` · `concept.link-decided` (turned down, brought back). An approval is `concept.approved` with `linkOnly`.

## Rules

- A plan can be approved only with the digest that was shown, and only for the brief that it was made from.
- A step's row is written before its session begins, and a finding before the step ends.
- A version is never changed. The one before stays readable.
- A part that is a person's own is not given to a step for changing.
