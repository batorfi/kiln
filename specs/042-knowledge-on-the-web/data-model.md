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

## Port `leaving`

`mayLeave(workspace, path) → { yes } | { no: reason }` and `cleaned(workspace, path, text) → text`. Asked only when the model is not on this machine. Absent port and a knowledge base as workspace: nothing leaves.
