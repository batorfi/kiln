# Data model: The bench, part 1

## 1. Private store — `<KILN home>/bench/bench.db` (user-only access)

| Table | Fields | Rules |
|---|---|---|
| `note` | `id, path, digest, source, capturedAt, attachment?, secretFlag, clearedAt?, sourceVault?, restricted` | `source` is an open text value (`cli-text`, `cli-file`, `cli-stdin`, `code`, `web`, `voice`, `kiln-item`, …) |
| `session` | `id, kind, factoryId, state, question?, planId?, model, parentId?, createdAt, endedAt?, stopCode?, errorDetail?` | `kind`: `research`, `takeaways`, `tend`, `ask` |
| `plan` | `id, sessionId, commit, codePaths[], vaults[], noteIds[], web{allowed, addresses[], hosts[], maxPages, linkDepth, searchHost?}, role, model, locality, estimate{minutes?, usd?}, leaves[], confirmedAt?, digest` | not changeable once confirmed; an edit makes a new plan |
| `round` | `sessionId, n, checkpoint, usage` | unique on `(sessionId, n)`; written before the task commit |
| `source` | `id, sessionId, type, ref, commit?, url?, readAt, digest, text, restricted` | one row for each page of a thing actually read |
| `webpage` | `id, sessionId, address, finalAddress, depth, title, text, links, refused?, readAt` | one row for each address asked for, and each search; asked for once. Copies are in `bench/web/<id>.txt` (text) and `.original` (as received) |
| `refusal` | `sessionId, what, why` | what was asked for and not given; listed in the draft |
| `tended` | `noteId, digest` | the text of a note, without KILN's lines, when the keeper last looked at it |
| `suggestion` | `id, type, noteIds[], target?, text, key, state` | `type`: `link`, `contradiction`, `ready`. `state`: `open`, `accepted`, `dismissed`; unique on `key` |
| `promotion` | `id, noteIds[], tier, factoryId?, takeaways, origins[], state, pages[], commit?` | `state`: `drafting`, `awaiting-confirmation`, `writing`, `done`, `cancelled`, `refused` |
| `usage` | `day, sessionId, ms, usd` | daily totals for caps; `day` is the machine's local date |
| `setting` | `key, value` | `notebookPath`, `suggestions` (on), `remoteKeeper` (off), `transcriber` (unset) |

### Session states

```
planned ──confirm──► waiting ──lane──► running ──► complete
   │                    ▲                 │
   │                    └──gives way──────┤
   └──cancel──► cancelled ◄──cancel───────┤
                          stopped ◄──cap, error
```

`stopCode`: `cap-time`, `cap-spend`, `model-unavailable`, `egress-blocked`, `round-limit`, `timeout`, `internal`. This code is the only failure detail that leaves the private store.

## 2. Note file

```markdown
---
captured: 2026-12-22T21:00:00Z
from: code
file: src/lease.ts
lines: 40-62
commit: abc1234
---
<exactly what was captured>
```

`promoted-to: ["workshop/leases"]` is the only line KILN may add later. Files a person writes themselves need no front matter.

## 3. Research draft

A note with `from: research`, `origins: ["research step"]`, `maturity: exploratory`, `role`, `model`, and `complete: true|false`. Sections: Question, Findings, Confidence, Not found, Could not read, Sources. Each finding ends with `[S1]`-style references or *no source*.

**Checking**: a reference is kept only if its source row exists for this session or its parents. A quoted passage must also appear in the saved text. Otherwise it is removed and the finding marked. The check shows that the source was read, not that it supports the finding.

## 4. Factory store

- Task kind `kiln.bench`: input `{ sessionId, kind }`, checkpoint `{ round }`, outcome `{ sessionId, status, stopCode? }`.
- `kiln.lane` document: unchanged. The background queue is in memory, like the existing one.

## 5. Page labels (front matter)

```yaml
origins: ["human research", "research step"]
maturity: exploratory
checked-against: "code: src/lease.ts@abc1234"   # required for validated
promoted-from: ["private note (zsolt, n-42)"]
```

Origins: `external`, `factory-produced`, `human research`, `research step`, `spike-measured`. Maturity: `exploratory` < `validated` < `decided`. A missing or unknown value reads as *not labelled*.

## 6. Configuration

```yaml
# factories/<name>.yaml
egress:
  rules: []
  web: { allow: true, hosts: ["*"] }

# policies/egress.yaml — a false here cannot be loosened by a factory
web: { allow: true }

# policies/research.yaml — every key optional
caps: { minutes_per_person_per_day: 120, usd_per_person_per_day: 5 }
limits: { max_pages: 10, link_depth: 1 }
search: { endpoint: "https://…", query_param: q, results: "items", url_field: url, title_field: title, credentials: "env:SEARCH_KEY" }   # credential_header: x-… for a service that does not take "Authorization: Bearer"
review_after_days: { exploratory: 30, validated: 180 }
```

## 7. Events

| Event | Data | Log |
|---|---|---|
| `bench.note-captured` | `noteId, source` | workshop |
| `bench.research-requested` | `sessionId, factory` | workshop |
| `bench.research-confirmed` | `sessionId, role, model, locality, web` | factory |
| `bench.web-read` | `sessionId, host, policy` | workshop, before each request |
| `bench.research-completed` | `sessionId, minutes, usd, sources` (a count) | factory |
| `bench.research-stopped` | `sessionId, stopCode` | factory |
| `bench.note-promoted` | `promotionId, tier, pages, origins` | factory, or workshop for the team tier |
| `wiki.maturity-changed` | `page, from, to, checkedAgainst` | factory |

A web capture made with no research records `bench.web-read` in the workshop's log with the note's identifier.
