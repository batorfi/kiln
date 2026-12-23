# Data model: Concept Engineering, part 1 (r59)

## 1. Private store (`bench.db`, new tables)

| Table | Fields | Notes |
|---|---|---|
| `concept_draft` | `id`, `factoryId`, `part`, `name`, `path`, `digest`, `baseVersion`, `state`, `createdAt` | `part`: vision, brief, prd, doc, map, vocabulary, decisions. `state`: open, approved, dropped |
| `concept_idea` | `draftId`, `id`, `text`, `origin`, `by`, `acceptedBy`, `wordedBy`, `from`, `was`, `citation`, `assumption`, `removedAt` | `origin`: you, research, suggested, imported |
| `concept_suggestion` | `id`, `draftId`, `op`, `ideaId`, `section`, `text`, `reason`, `state` | `op`: add, change, remove, compose. `state`: open, accepted, dropped, outdated |
| `concept_message` | `draftId`, `n`, `from`, `text`, `sessionId`, `at` | the transcript; deletable |

A suggestion to change an idea keeps the digest of the text it was made for. If the person has changed that text since, it becomes `outdated` and cannot be accepted.

`session.kind` gains `concept`.

A table `search_use` holds `month` and `count`, for the monthly limit. No words.

## 2. A draft's life

```text
open ──approve──► approved ──(next change)──► a new draft, baseVersion = the approved version
  └──drop──► dropped
```

A draft whose `baseVersion` is no longer the approved one cannot be approved until its author has run `kiln concept diff` and confirmed (two sessions on one concept).

## 3. A concept page

```markdown
---
type: concept
concept: payments
status: approved
owner: human@ana
version: 2
approved-by: human@ana
approved-at: 2026-12-23
origins: ["human research", "external"]
maturity: decided
---
# Payments

*Part of the [[concept-map]].*

Every charge belongs to exactly one account. ^i1

## Sources and origins
| Idea | Origin | Wording | Source |
|---|---|---|---|
| i1 | from you | ana | |
| i4 | from research, taken in by ana | ana | https://example.com/, read 2026-12-23: "…" |
| i6 | suggested, accepted by ana | concept-maker | |
| i9 | from you; from research | written up by the concept-maker, accepted by ana | https://example.com/, read 2026-12-23: "…" |
```

| Idea origins on the page | r34 label |
|---|---|
| from you | human research |
| from research, imported | external |
| suggested, accepted | factory-produced |

A full page is in [contracts/example-concept.md](./contracts/example-concept.md). `from` lists the ideas a written-up paragraph replaces; their earlier wording stays in the private store.

`decided` is right for an approved page: the approval is a recorded decision (r34 FR-062). A shared draft is `exploratory`.

## 4. Factory store (no text)

| Document | Key | Fields |
|---|---|---|
| `kiln.concept` | concept id | `part`, `owner`, `version`, `versions[]` of `{version, digest, commit, approvedBy, approvedAt, page?}` (`page`: the concept on whose page it stands, for a brief on the vision's page), `openQuestions` (count), `sharedDraft` |
| `kiln.concept` | `_index` | ids |
| `kiln.prd` | `prd` | `requirements[]` of `{id, priority, conceptId, state, reason?}`, `highest` per area, `retired[]` |
| `kiln.concept-policy` | `policy` | `required`, `offerDeclinedBy?` |

`kiln.product-brief` (r29) stays the record of the brief. Approving a brief by either command writes both it and `kiln.concept`. A brief approved before this row is read from r29's document as version 1.

`RoadmapRowDocData` gains `serves?: string[]`. It is optional and part of a row's digest only when present, so earlier versions keep their digests.

## 5. Events

| Event | Data |
|---|---|
| `concept.session-opened` | conceptId, part |
| `concept.draft-shared` | conceptId, digest |
| `concept.suggestion-accepted` | conceptId, count |
| `concept.approved` | conceptId, part, version, digest, commit, by, ideas by origin (counts) |
| `concept.superseded` | conceptId, version, supersededBy |
| `concept.owner-changed` | conceptId, from, to, by |
| `prd.approved` | version, digest, requirements (count), by |
| `prd.amended` | version, digest, added, changed, retired (ids), by |
| `prd.requirement-deferred` | requirementId, deferred, by |

Subjects are `factory`: the record refuses a subject with a path in it, which is how two of r34's older events are lost. `brief.approved` is still written for a brief. Session activity and cost use r34's events. `bench.research-completed` gains an optional `searches` count, and its `usd` includes them. Names of concepts are ids made by the person and are shown as such before the first use.

## 6. Checks before approval

| Check | Stops approval |
|---|---|
| a required part is missing or empty | yes |
| placeholder text or an empty section | yes |
| a link in the set leads nowhere | yes |
| an idea *from research* without its citation | yes |
| a claim marked as needing a source | no, shown as an assumption |
| unaccepted suggestions | no: listed, and left out of the page |
| open questions | no |
| no link to any other concept, in a set that has others | no, shown |
| a concept mentioned without a link | no, shown |
| the name is already used by another page in the vault | yes |
| accepted ideas the prose does not carry | no, listed |
| remarks on the writing (research R19) | no, listed |
| a term used differently from the vocabulary | no |
| requirements without a concept (PRD) | no, flagged |
| goals not linked to the vision or brief (PRD) | yes |
| requirements and rows this change touches | no, listed |

Only capitalisation and listed *avoid* words are compared for the vocabulary. Whether a term is used with the right meaning cannot be checked without a model.

## 7. Policy (`kiln.config`)

```yaml
# factories/<name>.yaml
profile: hybrid
tier_overrides: { concept-maker: concept }
egress:
  rules:
    - { category: source, locality: remote, allow: true, roles: [concept-maker] }
    - { category: spec,   locality: remote, allow: true, roles: [concept-maker] }
    - { category: design, locality: remote, allow: true, roles: [concept-maker] }
  web: { allow: true, hosts: ["*"], roles: [concept-maker, researcher], search: true }

# policies/research.yaml, for the workshop
search:
  provider: parallel
  default: on                      # new factories start with search, unless local-only
  credentials: env:PARALLEL_API_KEY
  searches_per_month: 1000
```

`search` takes either `provider` or r34's own form with an `endpoint`, never both. With `provider`, an address, header or field name is a configuration error, and so is an unknown provider or a key written in place of its variable's name.

`roles` is optional everywhere. An unknown role or an empty list is a configuration error. A workshop floor that forbids a category still wins.
