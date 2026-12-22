# Data Model: New codebases

Four new durable document kinds, four new events, one new flow-file key, two new injected ports. Constitution,
charter and design system stay committed repository files (r28) and are not modelled here beyond their versions.

## §1 — `kiln.product-brief` (one per factory, key `"brief"`)

| Field | Type | Notes |
|---|---|---|
| `digest` | string | sha256 of the approved page text |
| `pagePath` | string | vault path, `pages/product-brief.md` |
| `approvedBy` | string | actor id, `<name>@<token>` |
| `origin` | `"written" \| "drafted"` | `drafted` = a planner unit produced the first text; both are "from a person" once approved |
| `hasInterface` | boolean | **decided by the approver** (`--interface true\|false`, FR-006); gates the charter/design-system offers |
| `approvedAt` | number | |

**Page**: markdown with frontmatter `origin: person`, then seven headings — Problem, Users, Outcomes, Non-goals,
Constraints, Quality attributes, Success measures. `framing-checks.ts` refuses approval if any heading is missing or
empty. **Event**: `brief.approved`.

## §2 — Roadmap-brief feed (no new document)

On `brief.approved`, `director/src/roadmap/brief-feed.ts` merges into `kiln.config/roadmap-brief.md`
(`record/config/roadmap-brief.ts`'s existing shape): Outcomes → `goals`, Non-goals → `mustNots`, Constraints →
`constraints`. Pure merge: an entry already present (exact text) is not duplicated, an entry a person already wrote or
edited is never overwritten (FR-003).

## §3 — `kiln.open-choice` (one per choice, key `choiceId`)

| Field | Type | Notes |
|---|---|---|
| `choiceId` | string | slug, `^[a-z0-9][a-z0-9-]{0,40}$` |
| `title` | string | e.g. "Language and runtime" |
| `options` | string[] | candidates, edited by the person before approval |
| `listedBy` | `"planner" \| "person"` | who first proposed this choice |

A choice is **decided** iff a current `kiln.decision` exists for its `choiceId`; **open** otherwise (derived, never
stored). No starter defaults: the planner may propose options, never a pre-selected one (FR-042).

## §4 — `kiln.decision` (one per decision, key `decisionId`)

| Field | Type | Notes |
|---|---|---|
| `decisionId` | string | `<choiceId>-<n>`, n counts from 1 |
| `choiceId` | string | the open choice this decides (or a free slug for a choice a person added later) |
| `status` | `"current" \| "superseded"` | exactly one `current` per `choiceId` |
| `supersededBy` | string? | the later `decisionId` |
| `choice` | string | the option decided |
| `evidence` | `{ kind: "note"\|"link"\|"bench"; text: string }[]` | freeform; `bench` is accepted unvalidated until r34/r35 (FR-041) |
| `consequences` | string | |
| `bindsConstitution` | boolean | when true the constitution is re-approved at the next version in the same command |
| `decidedBy` | string | actor id |
| `decidedAt` | number | |
| `pagePath` | string | `pages/decision-<decisionId>.md` |

**State transitions**: `(none) → current` on first decision; `current → superseded` when a later decision for the same
`choiceId` is committed (same transaction as the new decision). A superseded decision is never deleted.
**Events**: `decision.recorded` on every new decision; `decision.superseded` on the displaced one.

## §5 — Flow file (existing `kiln.config/flows/<name>.yaml`, one new key)

```yaml
# kiln.config/flows/foundation.yaml — written by `kiln skeleton init`
extends: standard
no_triage_skip: true
verify_from_clean_clone: true   # NEW (r29) — Verification must pass a clean-clone check before `approve`
version: 1
```

`FlowDefinition` gains `verifyFromCleanClone?: boolean` (default absent = false); `readFlowFile` reads it exactly like
`no_triage_skip`. A flow without the key behaves exactly as before.

## §6 — `kiln.clean-clone` (one per feature, key = feature name; overwritten in place on each run)

| Field | Type | Notes |
|---|---|---|
| `feature` | string | |
| `commit` | string | the committed head that was cloned — never the worktree's uncommitted state |
| `result` | `"pass" \| "fail"` | |
| `steps` | `{ name: "build"\|"test"\|"thin-path"; command: string; ok: boolean; exitCode: number; tail: string }[]` | `tail` = last 2 KB of output |
| `verifiedAt` | number | |

The temporary clone directory is **never** persisted and is removed in a `finally`. **Event**:
`skeleton.verified-from-clean-clone` on every run (`result` carried).

## §7 — `kiln.skeleton.yaml` (committed in the skeleton's own repository)

Written by the skeleton feature itself (FR-022); read by the clean-clone run for the thin-path command.

```yaml
thin_path: "npm run quickstart"     # one command that exercises the end-to-end path; exit 0 = walked
```

For a library: the command runs one public function through the public API. Absent file ⇒ the `thin-path` step is
recorded `ok: false` with `tail: "no kiln.skeleton.yaml"` — the check fails honestly, never passes vacuously.

## §8 — Events (`contracts/src/events/catalog/greenfield.ts`)

| Type | Data | Commit site |
|---|---|---|
| `brief.approved` | `{ by, origin, digest, hasInterface }` | `cli/src/brief-commands.ts` approve, with the `kiln.product-brief` write |
| `decision.recorded` | `{ decisionId, choiceId, by, bindsConstitution }` | `cli/src/decision-commands.ts` decide |
| `decision.superseded` | `{ decisionId, supersededBy }` | same transaction as `decision.recorded` |
| `skeleton.verified-from-clean-clone` | `{ feature, commit, result }` | `durable/src/tasks/clean-clone-task.ts` |

Reused unchanged: `constitution.approved` (`{ by, origin, version }`), `charter.approved`, `design-system.approved`
(`{ version, digest, by }`) — an amendment is the same event at a higher `version`.

## §9 — Ports (`durable/src/types.ts`)

```ts
export interface CharterApi {
  charter(): Promise<{ id: string; version: string; text: string } | null>;
  designSystem(): Promise<{ id: string; version: string } | null>;
}
export interface CleanCloneApi {
  /** Clones the committed history, runs steps, removes the clone. Never throws on a failing step. */
  run(feature: string): Promise<{ commit: string; steps: CleanCloneStep[] }>;
}
```

Both optional on `Services`/`FactoryOptions`; absent ⇒ the yardstick reads "not yet available" / the check records
`fail` with `tail: "no clean-clone port wired"` (never silently passes).

## §10 — Gate-brief evidence added

| Gate | Field | Content |
|---|---|---|
| `gate0` | `evidence.openChoices` | `{ decided: [{choiceId, decisionId}], open: [{choiceId, title}] }` |
| `gate0` | `evidence.productBrief` | `{ digest, approvedBy, hasInterface }` or "not yet available" |
| `2a-experience`, `6a-ui-review` | `yardstick.charter` / `designSystem` | read through `s.charter` (R4) |
| `2-architecture` | `evidence.decisions` | every `kiln.decision`, current first, superseded marked with `supersededBy` |
| `7-verification` | `evidence.cleanClone` | the `kiln.clean-clone` document, or "not yet available" |
