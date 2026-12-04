# Implementation Plan: The director (row r18)

**Branch**: `016-the-director` | **Date**: 2026-12-03 | **Spec**: [spec.md](./spec.md)

**Input**: Feature specification from `/specs/016-the-director/spec.md`

## Summary

The planner is a new `kind: planner` role — `ROLE_KINDS` has reserved it since r17, so `kiln.config/agents/planner.md` plus an optional `tiers.yaml` entry is all config-shape work this row needs; `record/src/config/schema.ts`'s `checkRole` already validates it with no kind-specific branch. The one real gap is that nothing today gives an *unbound* planner a default tier (`bindRole`/`isJudge` only ever refuse a judge's weak binding — they implement no default for anyone), so `workers/src/config-roster.ts`'s `entryFor` gets one small, targeted addition: an unbound `kind: planner` role resolves to `"strongest"` instead of throwing `UnknownRoleError` (research.md R2). Everything else this row builds is new source inside `kiln/packages/director/` — a package already declared (`kiln.json`, a `boundaries.json` layer entry granting it `contracts, record, durable, lane, workers`, a `#director/*` import-map alias, and an actor-grammar literal) specifically so this row could give it its first files (research.md R4). `director/src/` holds: scheduling a planner unit with `roleVersion` deliberately left unresolved so `config-roster.ts`'s existing live-resolution at actual unit-start is what ends up recorded, never a value baked in at plan time (closing r17's own carried-forward gap, by construction — research.md R6); a pure `checkDraft(draft, snapshot)` deterministic check (FR-010–012); the proposal lifecycle; and the four-template, record-answered question surface that commits nothing, ever (FR-043 read literally — there is no event for it at all). Three new event types (`director.draft-created`, `director.draft-checked`, `director.proposal-decided`) join the catalog the same way r17's `config.ts` did. Accept/reject runs through the owner's live channel — a new `proposal.decide` op alongside the existing five — not the ownerless admin writer r17 used for config/model checks, because a proposal belongs to a specific feature's in-flight state and only the owner may write to it (research.md R8). None of the three draft kinds wires into any gate's own live brief this row (Clarifications) — every acceptance scenario is proven through a new `kiln director` CLI family alone.

## Technical Context

**Language/Version**: TypeScript, Node `^22.19.0 || >=24.1.0` (unchanged from r16/r17)

**Primary Dependencies**: none new. No npm package is added — every mechanism this row needs (`runCommand`'s ledger, the owner channel, `record/src/config`'s role-shape validation, `contracts/src/events/catalog/builder.ts`'s schema helpers, `contracts/flow/engine.ts`'s pure functions) already exists.

**Storage**: one new document family, `kiln.draft/<draftId>` (content-addressed by an opaque id assigned at draft-completion time, not by a content hash — unlike r17's write-once config blobs, a draft's `checked` field is set exactly once after creation, so it is write-once-then-finalized, not immutable from the instant it's created); three new event types (`director.draft-created`, `director.draft-checked`, `director.proposal-decided` — research.md R7); the existing `kiln.command` ledger (`durable/src/commands.ts`) and owner-channel exactly-once discipline are reused unmodified for `proposal.decide`.

**Testing**: `node tests/run.ts` (default + proof tiers, as r12–r17); new fixtures under `fixtures/planner-drafts/<case>/` (mirroring r17's `fixtures/kiln.config-invalid/<case>/` convention: `unresolved-role/`, `dependency-cycle/`, `unattributed-change/`, each a full draft-shaped fixture, not a diff).

**Target Platform**: macOS (as the rest of the codebase), loopback-only (no new network surface)

**Project Type**: single Node package tree (`kiln/packages/*`), systems/infrastructure feature — no UI (the planner is reached through the `kiln` CLI only, matching r17's "files plus the CLI" convention; spec Assumptions)

**Performance Goals**: not latency-bound; `checkDraft` is a one-pass, offline, pure function over a draft and a committed-state snapshot taken once (research.md R5); the Q&A surface is a one-shot offline record read, the same cost class as `record show`/`status`.

**Constraints**: a planner unit's `UnitSpec` never carries a pre-resolved `roleVersion` (FR-031, research.md R6) — the only source of a draft's recorded role version is `config-roster.ts`'s live resolution at the unit's actual start, unchanged since r16/r17; `checkDraft` must be pure — no I/O inside the function itself (FR-012); `proposal.decide` must go through the owner's single-writer channel, never a second, independent writer (research.md R8); the Q&A surface commits zero events under any input (FR-043); a draft's `citations` field is always `[]` this row — no knowledge index exists to cite (Clarifications); none of the three draft kinds alters a gate's own live brief (Clarifications).

**Scale/Scope**: one workshop, one host, CLI-only; the planner is one more role among the existing six kinds, the draft/proposal/question surfaces are new source entirely inside the already-reserved `director` package.

**Grounding notes (confirmed by reading the real code during this planning session, not assumed):**
- `record/src/config/schema.ts` line 13: `ROLE_KINDS = new Set(["work", "judge", "planner", "keeper", "researcher"])` — `"planner"` has been legal since r17; `checkRole` validates every kind identically.
- `contracts/src/roles.ts`'s `bindRole`/`isJudge` are a **judge floor**, not a **producer default** — they throw only when a `roster.judges` member binds below `strongest`; they do nothing for an unbound non-judge role. `workers/src/config-roster.ts`'s `entryFor` throws `UnknownRoleError` on an unbound role today, for every kind alike — the one gap this row closes with a kind-specific default (research.md R2).
- `kiln/packages/director/kiln.json` (full contents): `{"name": "@kiln/director", "responsibility": "Deterministic orchestration of a feature's flow and the planner's checked drafts — arrives with r18."}`. `checks/boundaries.json`: `"director": { "imports": ["contracts", "record", "durable", "lane", "workers"] }`, already present. `kiln/package.json`'s import map already has `"#director/*": "./packages/director/src/*"`. The actor-id grammar (`contracts/src/events/grammar.ts`'s `ACTOR_PATTERN`) already accepts the literal actor token `"director"`. Three in-repo comments (`flow/types.ts:80`, `flow/engine.ts:2`, `durable/tasks/row.ts:3`) name r18 by number as the row that fills this package in.
- `contracts/src/flow/v2.ts`'s `roster` (`judges`: 5 names, `producers`: 10 names) is consumed only by `isJudge`/`bindAll`/`judgeUnitsBoundStrongest` and flow validation — all scoped to the 12-gate flow's own author/judge roles. The planner is never added to it (research.md R3); it is not a flow-gate role.
- `durable/src/tasks/unit.ts` lines 54–58 record whatever `roleVersion` a `UnitSpec` carries onto `unit.started` — a pass-through, not a resolver. `durable/src/tasks/validate.ts`'s `UnitSpec.roleVersion?: number` is optional; leaving it unset is a legal, already-supported input shape.
- `contracts/src/events/catalog/builder.ts`'s `entry`/`obj`/`contentPair`/`oneOfStr` helpers and `catalog/index.ts`'s `all` array are the exact, unmodified pattern for adding `director.ts` (research.md R7) — the same pattern r17's `config.ts` used.
- `durable/src/channel/protocol.ts`'s `ChannelRequest` union, `OPS` array, and `channel/server.ts`'s dispatch `switch` are a closed, additive list — `gate.open`/`gate.move`/`gate.state`/`feature.admit`/`feature.state`/`feature.next`/`feature.move` today, `proposal.decide` joins them the same way (research.md R8). `cli/src/gate-commands.ts`'s own header comment ("a completer NEVER opens the store... a refusal is an answer") is the exact contract a new `director-commands.ts` reuses for `accept`/`reject`; `cli/src/record-commands.ts`'s header comment ("the record read from outside, offline, through a fresh reader — never an owner") is the exact contract `director ask` reuses.
- `contracts/src/flow/engine.ts`'s `consequence()` already computes `split+revise`'s real effect (`durable`, unchanged) — confirming a planner's `split` draft has a real, existing move to eventually wire into (a later row's job, not this one's).

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

| Rule | On the hook? | How the design satisfies it |
|---|---|---|
| **I** Author/judge separation | **Yes — the row's own central guarantee** | No role, including the planner, ever decides the gate its own artifact feeds (FR-023): a draft's checked status is a deterministic rule's output, never the planner's own say; a proposal's accept/reject is always a person's committed command (`proposal.decide`), never auto-applied (FR-020). |
| **II** Judges on the strongest model | N/A — the planner is never a judge | The planner is deliberately never added to `flow/v2.ts`'s `roster.judges` (research.md R3); `bindRole`/`isJudge`'s refusal path is untouched and never triggers for it. Its own default-to-strongest (FR-002) is a *recorded choice*, not a refusal — an Operator may rebind it lower, unlike a judge. |
| **III** One lane, sequential | No change | A planner step runs as an ordinary `kiln.unit` on the existing single lane (FR-003) — no new scheduling abstraction. |
| **IV** Model affinity | No change | `lane/src/affinity.ts` is not read or written by this row; a planner unit participates in existing affinity ordering like any other unit. |
| **V** A missing person never approves | **Yes — extended by analogy** | An unresolved proposal leaves the engineer's original value in effect indefinitely (FR-020, User Story 2 AC2) — nothing about a proposal's mere existence, or time passing, ever settles it; only a person's committed `accept`/`reject` does. |
| **VI** Roadmap gate human-only | No change | A roadmap-proposal draft never alters `kiln.roadmap`'s own brief this row (Clarifications, confirmed against `durable/tasks/roadmap.ts`'s unchanged `{ kind: "roadmap", factory }` brief). |
| **VII** Everything recorded | **Yes — three new event types** | `director.draft-created`, `director.draft-checked`, `director.proposal-decided` (research.md R7) cover every state change this row introduces, built with r17's own `builder.ts` pattern. The Q&A surface commits nothing because it *changes* nothing (FR-043) — consistent with, not an exception to, "every state change is recorded." |
| **VIII** Local by default | No change | No new network surface, no new dependency. |
| **IX** One committed state, no polling | **Yes** | The Q&A surface is a one-shot offline read (`director-question.md`), never polling; `accept`/`reject` goes through the same event-driven owner channel every other committed move already uses. |
| **X** Knowledge is context, never authority | **Yes — the row's own other central guarantee** | Every draft's `citations` field is `[]` this row (no knowledge index exists — Clarifications); the field's *shape* exists so a later row's index needs no change here, but nothing this row builds treats a citation as settling anything, because there is nothing to cite yet. |
| **XI** Factory is portable | No change | Not touched. |
| **XII** Workshops are sovereign | No change | Single-workshop scope (spec Assumptions), unchanged from r17. |

**Gate result: PASS.** No violation needs justification in Complexity Tracking. Rules I, VII and X are the row's own stated acceptance lines and are exactly where the design's structural guarantees (a pure check function, a closed proposal-decision vocabulary, an always-empty citation set) do the real work.

*Re-checked after Phase 1 design below (post-design gate).*

## Project Structure

### Documentation (this feature)

```text
specs/016-the-director/
├── plan.md                    # this file
├── research.md                # Phase 0 output
├── data-model.md              # Phase 1 output
├── quickstart.md              # Phase 1 output
├── contracts/                 # Phase 1 output
│   ├── director-draft.md
│   ├── director-proposal.md
│   └── director-question.md
└── tasks.md                   # Phase 2 (/speckit-tasks — not produced here)
```

### Source Code (repository root)

```text
kiln.config/
└── agents/
    └── planner.md                    # NEW — role: planner, kind: planner, tools: [], judges_gate: null, version: 1

kiln/packages/
├── contracts/src/events/catalog/
│   ├── director.ts                   # NEW — director.draft-created / director.draft-checked / director.proposal-decided (builder.ts's entry/obj/contentPair/oneOfStr)
│   └── index.ts                      # EDITED — directorEntries spread into `all`
├── record/src/config/
│   # unchanged — ROLE_KINDS and checkRole already cover kind: planner (research.md R1)
├── workers/src/
│   └── config-roster.ts              # EDITED — entryFor: an unbound kind:"planner" role resolves to "strongest" (research.md R2); bindConversationRole/toolsFor otherwise untouched
├── director/src/                      # NEW — the package's first source files (kiln.json, boundaries.json entry, import-map alias, actor-grammar literal all pre-existed)
│   ├── planner.ts                     # schedules a kiln.unit with role:"planner", never pre-resolves roleVersion (FR-031, research.md R6)
│   ├── draft.ts                        # Draft type, kiln.draft/<id> document, assigns draftId, commits director.draft-created
│   ├── checks.ts                       # checkDraft(draft, snapshot) -> DraftCheckResult — pure (FR-010-012, research.md R5)
│   ├── proposal.ts                     # Proposal type; the accept/reject effect run inside owner.ts's new handler
│   └── questions.ts                    # the 4 fixed templates (state/order/history/cause), each a pure function over a record snapshot (FR-040-043)
├── durable/src/
│   ├── channel/protocol.ts            # EDITED — ChannelRequest/OPS/ChannelResult gain "proposal.decide" (research.md R8)
│   ├── channel/server.ts              # EDITED — dispatch case "proposal.decide"
│   └── owner.ts                       # EDITED — decideProposal handler, same exactly-once ledger as every other committed write
└── cli/src/
    ├── director-commands.ts          # NEW — `kiln director accept|reject` (owner channel, gate-commands.ts's own pattern) and `kiln director ask|ask-draft` (offline read, record-commands.ts's own pattern)
    └── main.ts                       # EDITED — one more dynamic-import dispatch line, next to owner/gate/feature

kiln/fixtures/
└── planner-drafts/
    ├── unresolved-role/              # NEW fixture — a full draft-shaped tree naming a role with no agents/<role>.md
    ├── dependency-cycle/              # NEW fixture
    └── unattributed-change/           # NEW fixture
```

**Structure Decision**: all new orchestration logic lands in `kiln/packages/director/`, the package r17/r16 already reserved by name specifically for this row (`kiln.json`'s own responsibility string, the pre-granted `boundaries.json` import list, the pre-existing import-map alias and actor-grammar literal — research.md R4). No new package is declared, no boundary edge is added: `director`'s already-declared `imports: [contracts, record, durable, lane, workers]` covers every dependency this row's design needs, and nothing outside `director` needs to import `director` for this row to work (the CLI and the owner-channel server call into it the same way `cli` already calls into `durable`/`lane`/`workers` for `owner`/`gate`/`feature`). The one change to an *existing* file outside `director` with real behavioral weight is `workers/src/config-roster.ts`'s `entryFor` (research.md R2) — everywhere else, existing mechanisms (`runCommand`'s ledger, the owner channel's request/dispatch pattern, `builder.ts`'s event-schema helpers, `contracts/flow/engine.ts`'s pure functions) are reused with zero modification, exactly as the spec's own Provenance section requires.

## Complexity Tracking

*No Constitution Check violations to justify — table omitted.*

---

## Post-design Constitution Check (after Phase 1)

Re-evaluated against the finished `data-model.md` and `contracts/`:

- **I**: `contracts/director-draft.md`'s own three-step contract makes the separation structural — Step 2's check is a deterministic function with no say over anything live, and `contracts/director-proposal.md`'s outcomes table shows every path to a changed value passing through a person's own `accept`, never through the draft or the check alone.
- **V**: `contracts/director-proposal.md`'s outcomes table's `"stale"` refusal is the concrete mechanism keeping a delayed or missing accept from ever silently applying over newer state — matching constitution V's "nothing is ever inferred from absence" by the same structural proof r17 used for config changes.
- **VII**: `data-model.md §2`'s `draftRef`/`draftDigest` (via `contentPair`, unmodified from r15/r17) means a draft's full content is never inlined in an event, exactly the existing discipline; `director-proposal.md`'s channel-op addition is additive to a closed, already-enumerated list (`protocol.ts`'s `OPS`), so the record's shape stays as auditable as it already is.
- **IX**: `contracts/director-question.md`'s guarantee section states, and the quickstart's Scenario 6 step 4 verifies, that asking any question — supported or not — changes the record's event count by zero.
- **X**: `data-model.md §2`'s `citations` field is typed `{ claim: string; source: string }[]` but is `[]` for every draft this row can produce (no knowledge index exists) — the empty set is not a placeholder bug, it is the literal, correct value until a later row builds the mechanism.
- **No new violation surfaced during design.** Gate result: **PASS**, unchanged from the pre-design check.
