# Data model: Knowledge on the web

## Private store (`bench.db`)

`session.kind` gains `knowledge`.

`knowledge_question`

| Field | Meaning |
|---|---|
| `sessionId` | the session |
| `text` | the question, at most 2,000 characters |
| `scopes` | knowledge bases it may read |
| `feature` | the feature it is about, or none |
| `answer` | the outcome below as JSON, or none yet |
| `filed` | knowledge base and page, or none |

Deleting a question deletes the session with its rounds, sources and answer. A filed page stays.

**Outcome**

```text
state     answered | not-found | unchecked
text      the answer, or the model's words when unchecked
cited     [{ scope, page, title, flags }]        # each exists and was read
removed   [{ name, why: "no such page" | "not read" }]
read      [{ scope, page }]
heldBack  number of restricted pages that were not sent
missing   what the model says it did not find
model, where, ms, usd
```

`stopped` and `failed` are states of the session, with its stop code.

```text
planned → waiting → running → complete
                 ↘ cancelled   ↘ stopped (reason)
```

## Work: an ingest or a check

`{ id, what: ingest | lint, scope, name, by, model, where, state: waiting | running | done | failed, pages, findings, reason, reverted }`

Read from the record and the unit's own state each time. Nothing new is stored, and the text of a document is only in `raw/`.

## A person's own page

The labels of a page with the origin *person* and who wrote it. When a person changes a page that a model wrote, the origin of the model stays beside it, and a *validated* page goes back to *exploratory*, because what was checked has changed. Recorded as `wiki.page-edited`, as an edit in an ordinary editor.

## Page, as it is sent to a surface

`scope, name, title, kind, path, blocks, links {to, exists}, cites, sources, labels, reviewed, flags, findings`

**Flag**: `{ flag: restricted | drifted | due | contradicted | orphaned, state: yes | no | unknown, reason }`

**Hit**: `{ scope, name, title, kind, flags, around: [{ text, from, to }] }`

`kind` comes from the page's place and name: concept, feature, codebase, reference, answer, learning, other.

## Record

- `wiki.query-answered`: no longer written; still read.
- `wiki.answer-filed`: gains optional `feature`, `by`, `digest`, `scope`. No text.
- `bench.*` for a `knowledge` session: ids, model, where it ran, cost, state.
- `wiki.finding-resolved`: unchanged.
- An act that was held back for restricted pages is recorded with the number, not the names.

## Filed page

```text
---
title: <question, shortened>
labels as today: origins, maturity: exploratory
sources: ["retry-policy", …]
filed-by: human@…
written-by: <model>
restricted: true            # only when a cited page is
---
# <question>
<answer, with [[links]] to the cited pages>
```

## What stays on this machine

`restrictedIn(vault) → { paths, names }` in `record/src/config/restricted.ts`, read from the files each time. Flags (R5) and the reader of a question (R3) use it, so a page has one judgement.
