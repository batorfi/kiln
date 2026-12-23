# Implementation Plan: Concept Engineering, part 1

**Branch**: `039-concept-engineering-part-1` | **Date**: 2026-12-23 | **Spec**: [spec.md](./spec.md)

## Summary

A person and the `concept-maker` work on a private draft. Approved pages go to the factory's knowledge, and the first roadmap is drawn from them. Six design points carry the row:

1. **The model can only suggest.** It has no way to write. Its reply becomes suggestions, and a person's accept is the only path into the draft (research R2). KILN records origins itself (R3).
2. **Sessions reuse r34's private tasks**, so privacy, low priority and crash safety come with them (R1).
3. **What is in force is a recorded approval**, tied to an exact version. Edits made outside KILN never count (R5). The required step reads that record and nothing else (R7).
4. **Permissions gain a role.** Today cloud and web access can only be allowed for a whole factory (R9).
5. **Ideas become finished prose before approval.** The concept-maker proposes the text and the person accepts it by section; origins stay attached (R19). Approval saves the page, its index entry and the concept map together (R20, R21).
6. **Public search is one adapter behind r34's web module.** It sends search words to Parallel's EU address and brings back titles and addresses only (R16, R17).

One existing defect is fixed on the way. r29's `draft` commands cannot work with a real model, and this row depends on them (R8).

## Technical Context

**Language/Version**: TypeScript on Node.js `^22.19.0 || >=24.1.0`, ESM.

**Primary Dependencies**: None new.

**Storage**: Private: four tables in `bench.db` and draft files beside it. Shared: pages in the factory's vault. Factory store: three new document kinds without text, and one optional row field.

**Testing**: `node:test` through `kiln/tests/run.ts`, with a scripted model and recorded search replies. Kill-point tests for replies and approvals. A live run with a real local model is part of the row, not optional (R8). The search trial needs the person's key (R18).

**Target Platform**: The existing command line and factory owner process. No browser screen.

**Project Type**: Additions to `bench`, `knowledge`, `durable`, `director`, `record`, `workers`, `contracts`, `server` and `cli`. No new package.

**Performance Goals**: Everything except a reply works without a model. Feature work waits for at most one reply.

**Constraints**: Nothing leaves before a person's recorded choice. Search goes to one fixed address with no fallback. No conversation or unshared text in the factory store, events or errors. Local models may have only 8,192 tokens of context.

**Scale/Scope**: 63 requirements, 4 stories, 9 events, 1 role, 1 command group.

## Constitution Check

| Principle | Status | Why |
|---|---|---|
| I. Author/judge separation | PASS | The concept-maker drafts. Only a person approves. |
| II. Judges on the strongest model | PASS | Judge binding is unchanged. A cloud model permitted only for the `concept-maker` is not available to judges (R9). |
| III. One lane per factory | PASS | Sessions use r34's background queue. |
| IV. Model affinity | PASS, with a cost | Talking on a local model can cause extra model loads between feature steps, as research does. |
| V. A missing person never approves | PASS | Drafts and suggestions wait. |
| VI. Roadmap gate is human-only | PASS | The guard can only refuse a person's approve; nothing else can make one. |
| VII. Everything is recorded | PASS | Approvals, owners and versions are events. Conversation is left out on purpose. |
| VIII. Local by default | PASS | Nothing leaves before a person accepts. Search is the proposed default; accepting it for the workshop is the recorded choice, written into each new factory for two roles. Each plan still names the provider and is confirmed (R18). |
| IX. One committed state | PASS | The record says what is in force. |
| X. Knowledge is context | PASS | The guard's cause is a person's recorded approval, not a page. Coverage never blocks. |
| XI. Portable factory | PASS, with a limit | Moving a factory leaves private drafts on the old machine. Shared and approved pages move. |
| XII. Sovereign workshops | PASS | The set belongs to one factory. |

**Tier rule**: producers normally run on the cheapest model their next gate can bound. The `concept-maker` runs on the strongest, like the planner: no gate judges its work, only the person.

**After design**: unchanged, and no amendment is needed. Adding `roles` to the permission rules only narrows them.

## Project Structure

```text
specs/039-concept-engineering-part-1/
├── spec.md  plan.md  research.md  data-model.md  quickstart.md
├── contracts/concept.md  contracts/example-concept.md
└── tasks.md                            # next step

kiln/packages/
├── bench/src/search.ts                 # NEW: provider adapters; Parallel
├── bench/src/web.ts  web-access.ts     # a JSON request; limits, results per research
├── bench/src/concept/                  # NEW, private side
│   ├── draft.ts  ideas.ts              # file, blocks, origins
│   ├── suggestions.ts  reply.ts        # the model's reply → suggestions
│   ├── write-up.ts                     # ideas → prose, by section
│   ├── session.ts  import.ts           # turn, context, import
├── knowledge/src/concepts/             # NEW, shared side
│   ├── page.ts  prd.ts  checks.ts      # pure
│   └── approve.ts                      # vault, record, events
├── durable/src/concept/                # NEW: documents, coverage, readiness
├── durable/src/gate/concept-guard.ts   # NEW
├── durable/src/walk/full-brief.ts      # evidence.concepts
├── director/src/                       # framing.ts repaired; rows and first draft gain `serves`
├── record/src/config/                  # `roles`; `web.search`; named search provider
├── workers/src/                        # per-role egress check; protected pages
├── server/src/setup/                   # policy at creation; role file
└── cli/src/concept-*.ts                # commands; init and framing changes

kiln.config/agents/concept-maker.md
```

**Structure Decision**: the private half lives in `bench` because it needs that store, the shared half in `knowledge`. `cli` joins them, as in r34.

## Order of work

1. Foundations: per-role permissions, page and idea format, documents and events.
2. Story 1: draft, suggestions, session, write-up, approval with its index entry.
3. Story 2: PRD, import, the guard, setup, and the repaired `draft` commands.
4. Story 3: the setup choice, cloud model, public search, research into a draft.
5. Story 4: rows, coverage, the planner's input.
6. Live run with a reader's test, search trial (when a key is set), security review, documents.

The `draft` repair is proven with a real model as soon as it is written, not at the end.

## Risks

| Risk | Handling |
|---|---|
| Small local models are weak partners or break the reply format | One retry, then plain talk. The live run will show how good they are; the row does not promise quality. |
| Smooth prose hides a changed meaning | Each section shows the ideas it replaces beside it, and what was left out or added; the person accepts it |
| A small local model writes poor prose | Section by section, one rewrite on request, the person can edit; the live run reports the quality |
| Origins lost when a person edits freely | Ids first, then text; tests with moved, split, merged and retyped blocks |
| With search as the default, new factories are `hybrid`, not `local-only` | Only after the workshop accepted it; setup says so; `--profile local-only` still gives a factory from which nothing leaves; models stay local |
| `kiln init` changes for empty repositories | Only there. Setup says plainly what is next, and existing tests for it are changed openly |
| Per-role permission done wrong would open a factory | An unmatched role fails closed; r33's and r34's tests stay unchanged and must pass |
| Parallel's no-retention promise is in its documentation, not its terms | KILN says so when search is accepted; the person asks for written confirmation |
| Search quality on the EU address is unmeasured | A trial of 20 questions; then `basic` mode, then another provider as a new decision |
| Provider changes its price or reply | The price is a dated setting; an unexpected reply is refused, never guessed at |
| The row is large | Stories 1 and 2 are the proof and come first; each story works without the next |

## Complexity Tracking

| Addition | Why needed | Simpler option rejected because |
|---|---|---|
| Permanent ids in the text of a page | origins must survive free editing (FR-020) | matching by text alone loses the origin of any idea that is moved and changed |
| `roles` on permission rules | FR-050: this role only | a factory-wide rule would also allow every other role |
| A second form of search setting (`provider`) | Parallel needs a JSON request, which r34's form cannot describe | a general request template in the settings is harder to check and could send anything |
| Repairing r29's drafting | FR-064 needs it | a second drafting path beside a broken one |
