# Contract: a planner draft, from step to checked artifact

Covers FR-001–005 (the planner role), FR-010–012 (the deterministic check), FR-030–032 (the deterministic core unchanged), FR-031 (roleVersion resolved live).

## Who calls this

`director/src/planner.ts`, invoked wherever the director (or, in this row, a test harness standing in for the web/CLI surfaces r19+ eventually add) decides a planner step should run — scheduling a `kiln.unit` task with `role: "planner"`, exactly like any other producer role unit (FR-003). It never constructs the unit's `roleVersion` field (research.md R6) — that is left `undefined` so `workers`'s existing real-conversation path resolves it live, at the moment the unit's own `"work"` phase actually starts, via `config-roster.ts`'s unchanged `bindConversationRole`.

## Step 1 — the unit runs, produces a draft

When the planner unit completes, its output is parsed into exactly one `Draft` (data-model.md §2) of exactly one `kind`. `director/src/draft.ts` assigns `draftId`, stores the draft document at `kiln.draft/<draftId>`, and commits `director.draft-created` through the existing `runCommand`/owner-channel write path the unit's own completion already goes through (no new commit primitive — the event is one more thing `unit.settled`'s own commit batch includes).

**Refusal surface:** none at this step — a planner step that produces no parseable draft, or more than one, fails the unit itself (the same way any producer role's malformed output already fails its unit, unchanged by this row).

## Step 2 — the deterministic check runs, before any person sees the draft

Immediately after `director.draft-created` commits, `director/src/checks.ts`'s `checkDraft(draft, snapshot)` runs against a committed-state snapshot taken once at that moment (never re-read mid-check — this is what makes it pure, research.md R5). `director.draft-checked` commits with `result` and, on failure, every `faults[]` entry by code (FR-011).

| Rule | Fault code on failure |
|---|---|
| every named role, row, dependency resolves to something real | `unresolved-role` / `unresolved-row` / `unresolved-dependency` |
| no dependency cycle | `dependency-cycle` |
| a change to a person-attributed row/step is a `Proposal`, never folded in as applied | `unattributed-change` |

**Guarantee:** the same draft, checked twice with nothing else in the factory's committed state changed, reaches the same `result` and the same `faults[]` both times (FR-012, User Story 1 AC4) — because the snapshot is an argument, not a re-read.

## Step 3 — a person asks to see it

Through `kiln director ask-draft <draftId>` (read-only, offline — the draft document plus its `checked` field, no owner channel needed): a draft that failed its check is shown labelled **failed check** with the specific fault(s), never silently omitted and never presented as though it had passed (FR-011, User Story 1 AC3). A draft that passed is shown labelled a **draft**, never as decided (User Story 1 AC2) — only a `Proposal` inside it (contract: `director-proposal.md`) can ever change anything live, and only by a person's own accept.

## What this contract does not cover

Wiring a `roadmap-proposal` draft into `kiln.roadmap`'s own brief, or a `split` draft into `contracts/flow/engine.ts`'s `consequence()`'s `"split"` case (r14's, unchanged) — both explicitly out of scope this row (Clarifications; `director-proposal.md` covers only a proposal's own accept/reject, never a gate's brief).
