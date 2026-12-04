# Overview: The director (row r18)

Matches r17's own `overview.md` house style — a short map of what landed, for anyone who wasn't in the implementation session.

## What this row delivers

- **The planner role**: `kiln.config/agents/planner.md` (`kind: planner`), validated through r17's unmodified `checkRole` — no new config schema. An unbound planner defaults to the `strongest` tier (`workers/src/config-roster.ts`'s `entryFor`, one targeted addition); an explicitly-bound planner (any tier) is accepted and recorded, never refused the way a judge's weak binding is.
- **A planner drafts, checked before any person sees it**: `kiln/packages/director/src/planner.ts` schedules an ordinary `kiln.unit` (role `"planner"`, no new task kind), `checks.ts`'s pure `checkDraft` runs the three deterministic rules (unresolved role/row/dependency, a dependency cycle, an unattributed change to a person's own row) against a committed-state snapshot, and `store.ts` commits both outcomes (`director.draft-created`, `director.draft-checked`) through the existing exactly-once ledger.
- **Proposals, decided only by a person**: a draft's change to a person-attributed row is a `DraftProposal` (data-model.md §4), never folded in as applied. `kiln director accept|reject` runs through a new owner-channel op (`proposal.decide`, `durable/src/channel/*` + `durable/src/record/proposal.ts`) — a stale target (edited since the draft) is refused by name, never silently overwritten.
- **A record-answered Q&A surface**: `kiln director ask <state|order|history|cause>` answers four fixed templates purely from the record and current task state, offline, citing every claim's source — commits nothing, ever, including the refusal path for an unsupported template.
- **The deterministic core, untouched**: zero lines changed in `contracts/src/flow/*`, `contracts/src/moves.ts`, or `durable/src/walk/*`. A planner unit's `UnitSpec` never carries a pre-resolved `roleVersion` — closing r17's own carried-forward gap by construction, not a new check.

## What this row deliberately does not build

See `spec.md`'s own Assumptions/Clarifications: no draft kind wires into any real gate's live brief; no knowledge index exists (every `citations` field is `[]`); the LLM "explain step" half of DIR-4; `pause-after-step`/`abort-step`; any web surface (CLI-only, matching r17's own convention).

## Where things live

| Concern | Package | File(s) |
|---|---|---|
| Draft/Proposal shapes (shared by `director` and `durable`) | `contracts` | `src/director/draft.ts` |
| Three new event types | `contracts` | `src/events/catalog/director.ts` |
| The planner's tier default | `workers` | `src/config-roster.ts` |
| Scheduling + the deterministic check + committing a draft | `director` | `src/planner.ts`, `src/checks.ts`, `src/store.ts` |
| The Q&A surface | `director` | `src/questions.ts` |
| `proposal.decide`'s commit logic + the new mutable `kiln.draft-target` store | `durable` | `src/record/proposal.ts`, `src/store.ts` (`DocName`), `src/factory.ts` (wiring) |
| The `proposal.decide` channel op | `durable` | `src/channel/{protocol,server,client}.ts` |
| `kiln director accept\|reject\|ask-draft\|ask` | `cli` | `src/director-commands.ts`, `src/main.ts` (dispatch) |

## Test coverage added

`director/tests/{checks,store,planner,questions,deterministic-core}.test.ts`, `durable/tests/record/proposal.test.ts`, `cli/tests/director-commands.test.ts`, plus extensions to `workers/tests/config-roster.test.ts` and the three places that counted `kiln.config-valid`'s role files by a hardcoded "6" (now 7). See `notes.md` for every correction found along the way.
