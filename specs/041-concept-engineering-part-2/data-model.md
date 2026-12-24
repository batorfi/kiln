# Data model: Concept Engineering, part 2 (r60)

Additions to r59's [data model](../039-concept-engineering-part-1/data-model.md). Fields that are new on an existing record are optional and part of a digest only when present, so older versions keep their digests.

## 1. Factory store (no text of a concept)

| Document | Key | Fields |
|---|---|---|
| `kiln.concept-pin` | feature | `serves[]`, `versions[]` of `{id, version}` (with `source` from stage 3), `behind[]`, `missing[]`, `admittedHead?`, `at`, `adopted[]` of `{id, from, to, by, at, reason}`, `merged?` of `{head, base, at}` (the commit approved at the Merge gate, and the base it stood on), `compared?` of `{commit, at, concepts, found, dropped, leftOut?}` |
| `kiln.difference` | difference id | `fingerprint`, `concepts[]` of `{id, version, view?, ideas[]}` where an idea is `{id, digest}`, `places[]` of `{file, from, to, digest}`, `commit`, `feature`, `state`, `resolution?` of `{how, by, at, ref?}` |
| `kiln.row-proposal` | proposal id | `op` (add, edit), `rowId?`, `short`, `serves[]`, `reason`, `from` (planner, or a difference), `base?` (what the row said when it was proposed), `state` (open, accepted, declined), `by?` |
| `kiln.concept-source` | `source` | `own` or `team`, `by`, `at` (stage 3) |

`kiln.concept` gains `view?: "as-is"`, `experience?: true` and `departsFrom?`. A PRD's version gains `requirements: {added, changed, retired}`. Team versions stand under `team:<id>`.

The reason for adopting and the reason for a proposal are a person's or planner's words about a decision, not text of a concept. The reason for accepting a difference stands on its page.

**No pin** (admitted before this row): the brief says so and shows the version in force.

**A step** (`kiln.unit`) gains `background?: {gate, versions[], requirements[]}`.

## 2. A difference's life

```text
open ──revise──► resolved     a session begins with it
  ├──propose───► resolved     a row proposal is made
  └──accept────► resolved     with a reason; silent until the sentence or the code changes
```

Its id comes from its fingerprint: the digest of the sentence and of the passage. The same pair is reported once, in whatever state it is, so an accepted difference returns only when the sentence or the lines change. Moving the lines within the file changes nothing.

Time changes nothing. An open difference whose sentence or code has changed since is shown as *may be out of date*.

## 3. Marked rows

A row is marked when all hold:

1. it is in the roadmap version shown and has not been admitted;
2. it serves requirement R;
3. since the last approval at a Roadmap gate, R was changed in the PRD, or the concept of R has a new version.

Before the first approval nothing is marked.

## 4. Context per gate

| Gate | Shown and given, from the pinned set |
|---|---|
| Roadmap | what changed since the last approval, marked rows, coverage, readiness |
| Concept | requirements served, their concepts, the vision |
| Architecture | system map, their concepts, the as-is pages of the same areas |
| Experience design | concepts marked as experience, mock-ups as illustrative |
| Specification | requirements served |
| Documentation | their concepts, and open differences |

Workers and local judges of these gates get the same text. A judge in the cloud gets none: what may be sent to it is decided per file, and a concept is no such file. Other gates show only names and versions, and their roles get nothing.

## 5. An as-is page

```markdown
---
type: concept
concept: as-is-payments
view: as-is
commit: 4f2a91c
status: approved
---
# Payments, as it is

*Part of the [[concept-map]].*

Payments uses the module accounts. ^i1

It retries a failed charge three times. ^i2

## Sources and origins
| Idea | Origin | Wording | Source |
|---|---|---|---|
| i1 | read from the code, measured | KILN | src/payments/index.ts:3, at 4f2a91c |
| i2 | read from the code, inferred, accepted by ana | concept-maker | src/payments/retry.ts:12-19, at 4f2a91c: "…" |
| i3 | from you (ana), in place of "Refunds are manual." | ana | |
```

| Origin | r34 label |
|---|---|
| read from the code | factory-produced |

Paths: `pages/concept/as-is/<id>.md`, such as `as-is-map.md`, `as-is-vocabulary.md` and `as-is-payments.md`. A link finds a page by its file name, so the file name is always the id.

- `commit` holds the first 12 characters. It is not part of the digest: reading the same text at another commit is no new text. `view`, `departs-from` and `experience` are in the digest when they are there, so the digests of older versions stay as they are.
- A correction keeps the sentence of the code, not of an earlier correction. It has no citation, because no place in the code speaks for a person's words.
- When a model rewords a measured sentence, it becomes *inferred*. `workers` protects these paths and `pages/concept/differences/` as it does the rest of `pages/concept/`.

## 6. Pictures (stage 2)

````markdown
```mermaid
flowchart LR
  capture["Capture"] --> sync["Sync"]
```
**Picture:** A note is captured first and synchronised later. ^i12
````

A mock-up says **Picture (illustrative mock-up):**. Its fence is `kiln-mockup`, the infographic's `kiln-infographic`. The idea is the source and the sentence together.

| Check | Stops approval |
|---|---|
| the source cannot be drawn | yes, with the line |
| no sentence | yes |
| a mock-up whose sentence does not say that it is illustrative | yes |
| a building block that the set does not name | no, listed |

## 7. Private store

`session.kind` gains `as-is`, `compare` (stage 1) and `opinion` (stage 3). A draft may belong to a space; `init --from-space` moves it to the factory. A picture is a suggestion with `op: picture`. `concept_opinion` holds the remarks of one opinion by its session, beside the conversation and never in it; `forget` deletes them. `session.model` is written when a model has answered. Which models helped with a draft stays known after `forget`.

## 8. Team space (stage 3)

| File in the team space | Holds |
|---|---|
| `knowledge/concept/<id>/<version>.md` | the page |
| `proposals/<id>/` | every change of a shared concept, a version or an owner, is a signed proposal; the page's whole text is in it |
| `knowledge/concept/<id>/<step>.json` | one agreed change: version or owner, the digest of the step before, the proposal, who and when, the page's digest. A copy for who joins later: a workshop goes by the signatures |
| `concept-revisions/<id>--<member>.json` | who revises, from which version, since when; signed |

`knowledge/concept/` is not copied into a vault with the rest of the team's knowledge: only checked versions get there (R20).

`Proposal` gains `form: 2`, `id` and `base` (digest of what it replaces), all signed. `Proposal.target` gains `concept` (name, version, digest, text) and `concept-owner` (name, member); their `base` is the digest of the step before, so the steps of a concept form a chain. An ordinary concept needs its owner's signature and the reviews of the rules; the first version makes its proposer the owner; the vision and the PRD need the quorum; an owner is changed by the owner alone, or by the quorum. A roadmap proposal that revokes a member names how far each concept had come: what they signed before that counts, and what comes after does not. `TeamRule` gains `concept-review`, with concepts and an optional reviewer.

| On the workshop's machine | Holds |
|---|---|
| `<host-dir>/team-trust.json` | accepted keys, roadmap and rules in force, accepted proposals, the steps of each concept, who confirmed the first state and when (R23) |
| the factory's vault, `team/concepts/<name>.md` | the page of the newest accepted version, one commit a version |
| the factory's store | `kiln.concept-source` (which set is read); the team's concepts under `team:<id>` |

A pin's versions gain `source: "team"`; absent means the factory's own. `session.model` is filled for concept sessions from T100 on.

## 9. Events

| Event | Data |
|---|---|
| `concept.pinned` | feature, versions |
| `concept.version-adopted` | feature, conceptId, from, to, by |
| `concept.visual-added` | conceptId, version, kind |
| `concept.compared` | feature, commit, concepts (count), found, dropped |
| `concept.drift-found` | differenceId, feature, commit, concepts with versions |
| `concept.drift-resolved` | differenceId, how, by |
| `roadmap.row-proposed`, `roadmap.row-proposal-decided` | proposalId, from; decision, by |
| `concept.source-chosen` | source, by |
| `team.concept-shared`, `team.concept-revision-announced`, `team.concept-agreed` | conceptId, version, digest or member |
| `team.trust-confirmed` | deciders and quorum, short keys, by |

A comparison that could not run is a state shown on request, not an event for each attempt.
