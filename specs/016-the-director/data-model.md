# Data Model: The director (row r18)

Entities named in `spec.md`'s Key Entities section, given concrete shape against the real codebase (research.md R1–R8). Every content-bearing field follows r15/r17's established "a locator and a hash, never the text itself" convention (`contracts/src/events/catalog/builder.ts`'s `contentPair`).

## 1. Planner role

Not a new runtime type — a `kiln.config/agents/planner.md` file, parsed into the existing `RoleFile` shape (`record/src/config/schema.ts`):

```yaml
---
role: planner
kind: planner
tools: []            # a planner only drafts; FR-005 forbids it from changing code or settling a gate
judges_gate: null    # never a judge (constitution II does not apply to it; research.md R3)
version: 1
---
<system prompt body, matching worker.md's own shape>
```

`tiers.yaml` may bind `planner` explicitly (any tier, including cheaper than `strongest` — FR-002) or omit it, in which case `workers/src/config-roster.ts`'s `entryFor` resolves it to `strongest` (research.md R2). Either way, the tier actually bound is what a draft's `tier` field (below) records — never silently `"strongest"` if something cheaper actually ran.

## 2. Draft

A planner unit's labelled output. Stored as a document (`kiln.draft/<draftId>`, `draftId` a ULID-shaped opaque string assigned when the unit completes) and announced by exactly one `director.draft-created` event (research.md R7) whose `draftRef`/`draftDigest` point at it.

| Field | Type | Notes |
|---|---|---|
| `draftId` | string | the document's own key |
| `kind` | `"roadmap-proposal" \| "work-plan" \| "split"` | exactly one per draft (FR-004) — a planner wanting several alternatives runs several separate steps (spec Assumptions) |
| `unit` | string | the `kiln.unit` task id that produced it (FR-003: an ordinary unit, no new scheduling path) |
| `role` | `"planner"` | always, for every draft this row produces |
| `tier` | `Tier` | the tier the producing unit actually ran on (FR-002, User Story 3 AC3) |
| `choices` | `{ reason: string }[]` | one entry per discrete choice the draft makes; every choice carries a reason (FR-004) |
| `citations` | `{ claim: string; source: string }[]` | one per knowledge claim; **always `[]` this row** — no knowledge index exists (Clarifications); the field exists so a later row's index needs no shape change here |
| `proposals` | `Proposal[]` (embedded, see below) | the subset of the draft's content that would change something attributed to a person; `[]` for a draft with no such change |
| `checked` | `DraftCheckResult \| null` | `null` until the deterministic check runs; never mutated after it is set once (FR-012: recomputing it again must reach the same value, so the stored result is a cache of a pure function, not a second source of truth) |

A draft's `kind` determines what it may contain, but **wires into no gate's live brief this row** (Clarifications, FR-004) — a `roadmap-proposal` draft never alters `kiln.roadmap`'s `{ kind: "roadmap", factory }` brief (`durable/tasks/roadmap.ts`, confirmed unchanged); a `split` draft never itself produces `contracts/flow/engine.ts`'s `consequence()`'s `"split"` case output (confirmed: that function is r14's, untouched, and still the only thing that actually commits a `walk.split` event). Every draft this row produces is a standalone artifact, visible and decidable only through the `kiln director` CLI.

## 3. Draft check result

The deterministic, idempotent-to-recompute outcome of checking one draft against a committed-state snapshot (research.md R5).

| Field | Type | Notes |
|---|---|---|
| `result` | `"pass" \| "fail"` | |
| `faults` | `{ code: string; detail: string }[]` | `[]` on a pass; named by code on a fail (FR-011) — e.g. `unresolved-role`, `unresolved-row`, `dependency-cycle`, `unattributed-change` |

Computed by `director/src/checks.ts`'s `checkDraft(draft, snapshot): DraftCheckResult` — pure, no I/O (research.md R5). Checked rules (FR-010):
- every role, row, or dependency the draft names resolves to something real in the snapshot;
- no dependency cycle among anything the draft introduces;
- any change to a row or step attributed to a person other than the planner is present as a `Proposal`, never folded into the draft's content as if already applied.

A draft that fails is still stored and still announced (`director.draft-checked` with `result: "fail"`) — it is never silently dropped, and a person asking to see it is shown it labelled **failed check** with the specific fault (FR-011, User Story 1 AC3).

## 4. Proposal

The part of a draft that would change something attributed to a person. Embedded inside its owning draft's `proposals` array, but addressed independently once a draft exists (a proposal has its own stable id, since it — not its whole parent draft — is what gets accepted or rejected).

| Field | Type | Notes |
|---|---|---|
| `proposalId` | string | stable, derived from `${draftId}:${index}` |
| `draftId` | string | the owning draft |
| `targetRef` | string | what it would change (a row id, a step id) |
| `originalDigest` | hex sha-256 | the content hash of the target's value **at draft time** — this is what makes a stale accept refusable by name (spec Edge Cases, FR-021): if the live target's current digest no longer matches `originalDigest` when an accept is attempted, the accept is refused, never silently applied over a newer value |
| `proposedRef` / `proposedDigest` | string / hex | the content-pair for the proposed new value (`contentPair("proposed")`) |
| `reason` | string | why the planner proposes this |
| `decision` | `"pending" \| "accepted" \| "rejected"` | `"pending"` until a person's own command commits a `director.proposal-decided` event; once decided, never reconsidered automatically (FR-022) |

## 5. Proposal decision

Not a separate stored document — the act of a person's `kiln director accept`/`reject` command (research.md R8), committed through the owner's channel's new `proposal.decide` op, keyed exactly-once (`key` + request hash, the same `command.accepted`/`gate.move` discipline). Its outcome is one of:
- `"applied"` — the proposal's `decision` flips from `"pending"` to `"accepted"`/`"rejected"`, exactly that target's value changes (on accept) or stays (on reject), and a `director.proposal-decided` event commits;
- `"repeat"` — the identical request, retried, returns the original outcome with no second effect (FR-021);
- a named refusal — `key-conflict` (same key, different request), or `stale` (the target's live digest no longer matches `originalDigest` — spec Edge Cases).

## 6. Question / Answer

Never stored, never an event (research.md R7 — FR-043 is read literally: asking commits nothing). A `director/src/questions.ts` pure function over a record snapshot (read the same offline way `record show`/`status` already reads it, per research.md's closing note):

| Template | Answered from |
|---|---|
| *what is the factory doing now* | current walk/gate state (`durable`'s own `WalkView`/`GateState` projections) |
| *why is step/gate X next* | `contracts/src/flow/engine.ts`'s own `next`/`targetsOf`/`consequence` applied to the committed walk state — the same pure functions r14 already proves deterministic |
| *what changed since Y* | the event stream between two points (`record show --from --to`'s own read path) |
| *why did Z happen* | the specific event(s) that caused it, named by id |

Every answer's `sources: string[]` names the specific event id(s) or document ref(s) it was computed from (FR-041) — an answer with no traceable source for one of its claims is never returned. A question matching none of the four templates is refused by name (`{ refused: "unsupported-template" }`), never approximated (FR-042).
