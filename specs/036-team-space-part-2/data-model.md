# Data Model: Team space, part 2

Every entity below is grounded in research.md's own decisions (R1-R10); field names match the real file/type
shapes those decisions commit to, not placeholders.

## 1. Claim (team-space file: `claims/<claimId>.json`)

| Field | Type | Notes |
|---|---|---|
| `claimId` | string | stable id, assigned at creation |
| `itemId` | string | the team-roadmap item this claim belongs to (`TeamRoadmapItem.id`) |
| `workshop` | string | the claiming workshop's own member id |
| `paths` | string[] | glob patterns; empty until the Work plan gate refines it (FR-002) |
| `kind` | `"advisory"` \| `"exclusive"` | exclusive only on a path a `required-review`/`protected-path` team rule names protected |
| `createdAt` | ISO string | set once, never changed |
| `renewedAt` | ISO string | updated by every publish from the owning workshop (R1a) |
| `releasedAt` | ISO string? | set once, on merge or work stopping (FR-003); never set merely for staleness/expiry |
| `signedBy` | string | the workshop's own member id (redundant with `workshop`, matching `Vote`'s own self-naming convention) |
| `signature` | string | `sign(privateKeyPem, canonicalJson(the rest))` |

**Derived, never stored**: `stale` (no renewal for 3 days, advisory only), `expired` (7 days advisory / 48 hours
exclusive) — both computed live from `renewedAt` (R1a), never written to the file.

**Lifecycle**: created at team-roadmap-item adoption (FR-001, paths empty) → refined at Work plan gate (FR-002,
paths filled) → renewed on every publish (FR-004) → released at merge/stop (FR-003) or superseded once another
claim on the same path observes it expired (R1a).

## 2. Protected path / required-review rule (team-space file: `rules.md`'s own `RulesHead.rules`, extending `TeamRule`)

| Field | Type | Notes |
|---|---|---|
| `kind` | `"protected-path"` \| `"required-review"` | r38 already built the first; this row adds the second (R6) |
| `path` | string | `protected-path` only |
| `owner` | string | `protected-path` only — who the blocked workshop is told to ask |
| `paths` | string[] | `required-review` only; empty means every feature (2026-12-22 clarification) |
| `reviewer` | string? | `required-review` only; absent means any current Decider on the target workshop's own roster may ask anyone |

Quorum-gated exactly like every other rule (r38's own mechanism, unchanged) — adding a `required-review` rule is
a `rules` proposal like any other.

## 3. Request (team-space file: `requests/<id>.json` + `requests/<id>.response.json`)

| Field | Type | Notes |
|---|---|---|
| `requestId` | string | |
| `kind` | `"opinion"` \| `"required-review"` \| `"delegated-decider"` \| `"hand-over"` | R5 |
| `from` | string | the asking workshop's own member id |
| `to` | string | the named teammate |
| `feature` | string | the feature this request concerns |
| `gateId` | string? | the specific gate, when the request concerns one |
| `scope` | `"gate"` \| `"feature"`? | `delegated-decider`/`hand-over` only; absent for `opinion`/`required-review` |
| `expiresAt` | ISO string? | `delegated-decider`'s own time bound (FR-023); `opinion` uses the fixed 3/7-day timers instead (FR-020), never this field |
| `signedBy`, `signature` | string | as Claim |

Response: `{requestId, by, decision: "opinion" | "approve" | "decline" | "revoked", revokedAt?, signedBy,
signature}`. `decision: "revoked"` is the granting workshop's own act (FR-026), not the delegate's.

**Derived, never stored**: an `opinion` request's own `stale`/`expired` state (3/7 quiet days, FR-020), computed
live exactly like a Claim's own (R1a).

**Within-workshop hand-over** (no request file at all, R5): a small, local, workshop-owned durable record —
`{gateId, from, to, handedAt}` — naming who the wait is routed to, purely informational; authorization comes
from PPL-1's own roster (§4 below), already satisfied before the hand-over is even attempted.

## 4. Roster entry (`kiln.config/workshop.yaml`'s new, optional `roster` field)

| Field | Type | Notes |
|---|---|---|
| `person` | string | a local name, or a team-space member id once one is granted a role here |
| `roles` | string[] | any of Decider / Operator / Curator / Observer / Auditor |

Absent `roster` derives a single synthetic entry from `workshop.yaml`'s own existing `owner`/`roles` fields
(R3) — every workshop configured before this row needs zero migration.

## 5. Team knowledge page (team-space file: `knowledge/<slug>.md`, the fourth reserved directory)

Unstructured markdown, editable by any member, published the same way any other team-space file is (`publish()`,
unchanged). No new fields of its own — its ENTRY into a factory vault's `team/` tier (R9) is what is new, not
its own on-disk shape.

## 6. Pulled-in durable facts (unchanged shapes, new consumers)

- `PullRequestDocData` (r31, unchanged) — `{url, openedAt}`. R7/R8 read it, write nothing new to it.
- `TeamRoadmapItem` (r38, unchanged) — already read by `TeamApi.roadmapItems()`.

## 7. New event types

All in `contracts/src/events/catalog/team.ts`, flipping r38's own seven placeholders to `emitted: true` and
adding two the 2026-12-22 clarifications introduced that r38 could not have anticipated:

| Event | Fired when | New or r38 placeholder |
|---|---|---|
| `team.claim-made` | FR-001, a team-roadmap item adopted | r38 placeholder, now real |
| `team.claim-refined` | FR-002, Work plan names paths | r38 placeholder, now real |
| `team.claim-released` | FR-003, merge or stop | r38 placeholder, now real |
| `team.claim-expired` | R1a, first observed at the moment another claim contends for the same path | r38 placeholder, now real |
| `team.overlap-detected` | FR-006, shown in a brief | r38 placeholder, now real |
| `team.request-sent` | R5, any of the four `kind`s | r38 placeholder, now real |
| `team.request-received` | R5 | r38 placeholder, now real |
| `team.response-signed` | R5/R6, including a required-review satisfied | r38 placeholder, now real |
| `team.request-expired` | FR-020, an opinion request ages out unanswered | new (2026-12-22 clarification) |
| `team.request-revoked` | FR-026, a grant/hand-over revoked before use | new (2026-12-22 clarification) |

Plus, in a new `contracts/src/events/catalog/roster.ts`:

| Event | Fired when |
|---|---|
| `roster.edited` | FR-015, a successful roster edit |
| `roster.action-refused` | FR-011/FR-015, any role-gated action or roster edit refused for an unrecognized/unauthorized actor, naming which kind of action |

And in `contracts/src/events/catalog/process-fit.ts` (r31's own file, extended):

| Event | Fired when |
|---|---|
| `pull-request.review-posted` | R7, a KILN-signed approval mirrored onto the real pull request, success or failure named |

No event is added for "overlap shown," "CI status shown," or "queue position shown" on their own — all three are
read-only evidence surfaced inside an existing brief (R7/R8), the same reasoning r30/r31 already applied to their
own read-only evidence fields (spec.md's own Assumptions section).
