# Implementation Plan: Team space, part 2

**Branch**: `036-team-space-part-2` | **Date**: 2026-12-22 | **Spec**: [spec.md](./spec.md)

**Input**: Feature specification from `/specs/036-team-space-part-2/spec.md`

**Note**: This template is filled in by the `/speckit.plan` command; its definition describes the execution workflow.

## Summary

Six stories completing r38's own deliberately-left seams: **claims and protected paths** (TEAM-4) — signed files
in the team space's own already-reserved `claims/` directory, verified by signature rather than quorum, enforced
as a third per-call risky trigger alongside r31's territory check; **a real roster** (PPL-1) — a new, optional
field on `workshop.yaml`, finally wiring the long-unused `"not-authorized"` refusal into `submitMove`/
`armDelegation`/wiki edits; **asking a teammate and handing over a decision** (TEAM-5, HITL-4) — one signed
request shape with a `kind` discriminator, committing the SEVEN events r38's own catalog already reserved
`emitted: false` for exactly this row, plus two new ones the 2026-12-22 clarifications added (expiry,
revocation); **the team-aware Merge gate** (TEAM-6) — filling `full-brief.ts`'s own long-standing `ciResult`/
`requiredReviewers` placeholders for real, via three new `PullRequestApi` methods that extend the SAME `server`
port r31 already shells to `gh` from; **team knowledge** (TEAM-7) — one more `Consumer`, mirroring r24's own
`workshop-pin.ts` exactly; and **real data behind S10/S18** (TEAM-screens), the same "replace the fixture" step
r33 already took for S9. Grounding confirmed the single most consequential finding up front: r38's own
`contracts/src/events/catalog/team.ts` already names and shapes every claim/request event this row needs,
`emitted: false`, with a comment stating outright this was written "so r39 extends ONE already-agreed list
rather than inventing a second one" — this plan follows it rather than guessing a fresh one.

## Technical Context

**Language/Version**: TypeScript on Node.js `^22.19.0 || >=24.1.0`, ESM throughout, the same `#<layer>/*`
subpath convention every other package uses.

**Primary Dependencies**: None new as an npm package. `gh` (already an external-binary dependency since r31)
gains three new subcommands shelled to from the SAME `server/src/pull-request-port.ts` that already shells to
it: `gh pr review --approve`, `gh pr checks`, and the host's own merge-queue-status surface (resolved to the
exact `gh` invocation at `/speckit-tasks` time — GitHub's own CLI exposes queue state through `gh pr view
--json ...`, confirmed at implementation time against the actual `gh` version in use). `team/src/keys.ts`'s
already-existing `sign`/`verify` (Node's own `node:crypto`, no new dependency) is reused for claim/request
signatures — no new cryptography.

**Storage**: Three kinds of new state, each landing in the layer that already owns its closest neighbor, never
a new store:
- Claims and requests: plain signed JSON files in the team-space repository's own `claims/`/`requests/`
  directories (already reserved, empty, by r38's `ensureSkeleton`) — pushed/pulled by the SAME `git`-backed
  `publish()`/`subscribe()` every other team-space file already uses, no SQLite row of their own.
- The roster: one new optional field, `roster?: {person, roles}[]`, on `kiln.config/workshop.yaml` — read/
  written by `record/src/config/read.ts`, the SAME file every other workshop-level config fact already lives
  in. No migration: absent `roster` derives a synthetic single-owner entry from fields already there today.
- Everything else (required-review rules, team knowledge pages) extends shapes r38 already owns (`TeamRule`'s
  own `kind` union; the team space's own reserved `knowledge/` directory) — zero new storage of their own.

**Testing**: Node's own built-in `node:test` runner via `kiln/tests/run.ts`; one sibling `*.test.ts` per new/
changed module, matching the existing one-file-per-module convention.

**Target Platform**: Cross-platform Node.js CLI, wherever `git`/`gh` already run — unchanged from r31/r38.

**Project Type**: Additions to seven existing packages (`contracts`, `record`, `durable`, `workers`, `team`,
`server`, `knowledge`, `cli`) — no new package. `team`'s own boundary (`team -> [contracts, record, durable]`)
is respected throughout: every mechanism that needs to shell out, reach `workshop`, or read real host state
(mirroring a review, reading CI/queue state) lives in `server`, never inside `packages/team` itself.

**Performance Goals**: SC-001/SC-002 — correctness of claim/overlap detection, not raw speed; claim staleness/
expiry is computed live on every read (R1a), bounded by however many claims a single team space holds, which
this program's own scale (Constitution III, single factory, single feature at a time) keeps small. SC-004 — a
roster check adds one pure, in-memory lookup to `submitMove`/`armDelegation`, no measurable added latency.

**Constraints**: Local by default (Constitution VIII) stays true for every mechanism except the three new
`PullRequestApi` methods (R7), which reach the real code host exactly the way `open`/`teammateEdits` already
do — gated the same way (absent port degrades to "not yet available," never attempted when no real remote is
configured). Claims/requests themselves stay local to the team space's own already-established git remote
(r38's own egress point, not a new one).

**Scale/Scope**: Single team space, several workshops, one feature at a time per workshop (Constitution III).
Six Must/Should PRD requirements (TEAM-4, TEAM-5, TEAM-6, TEAM-7, HITL-4, PPL-1) plus two screens, ~55
functional requirements, zero new packages, nine new event types (seven of them already named and shaped by
r38's own forward-looking placeholder, R5/data-model.md §7), three new `PullRequestApi` methods, two new
`TeamApi` methods, one new pure config-reading module (`record/src/config/roster.ts`).

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

| Principle / section | Status | Why |
|---|---|---|
| I. Author/Judge separation | PASS | A teammate's opinion/review is evidence fed to the owning workshop's own existing judges and deciders (FR-025), never a second decider; required-review satisfaction is a condition on the Merge gate's OWN approve move, never a second settlement path (FR-021). |
| II. Every judge on the strongest model | N/A | This row adds no judge role; the code-reviewer judge's existing feed gains one more finding (claim overlap), never a new judge. |
| III. One lane per factory; sequential | PASS | Claims/requests/roster checks are all synchronous, in-process reads/writes against existing commit paths — nothing here schedules a second concurrent unit inside one factory. |
| IV. Model affinity | N/A | No model-bound work of its own. |
| V. A missing person never approves | PASS | An unanswered opinion/required-review/hand-over request settles nothing (FR-025) and, past expiry, is shown expired rather than silently treated as consent (FR-020); a missing Decider on the roster leaves a move refused, never defaulted to allowed (FR-011). |
| VI. Roadmap gate is human-only | PASS | Claim creation/refinement (FR-001/FR-002) rides the SAME human-only adoption/Work-plan commit paths r38/r25 already gate; nothing here lets a model settle a Roadmap-gate decision. |
| VII. Everything is recorded | PASS | Nine new, distinct event types (data-model.md §7) cover every new fact a later brief or person needs to see happened; no event duplicates one r38 already emits (FR-061), and no event is invented for a purely read-only evidence field (overlap/CI/queue shown — R8). |
| VIII. Local by default | PASS | Every new mechanism stays inside the team space's own already-established remote or the real pull request r31 already reaches — no new egress point; the three new `PullRequestApi` methods reuse r31's own existing, already-gated seam. |
| IX. One committed state; loopback front door | N/A | No new surface; gate briefs and the two screens read new state as ordinary projections of already-committed facts. |
| X. Knowledge is context, never authority | PASS | Team knowledge (TEAM-7) is pinned read-only into `team/`, cited as context exactly like the workshop tier already is, never compared against to settle anything on its own. |
| XI. A factory is portable | PASS | The roster lives on `workshop.yaml`, which already moves with a factory/workshop like any other config file; claims/requests live in the team space's own separately-portable repository, unaffected by a host move. |
| XII. Workshops are sovereign | PASS | Re-checked directly against the constitution's own text: a claim, a mirrored review, a quorum vote, or a required-review approval are each a person's own evidence or a named condition — only the owning workshop's own deciders (or a person it explicitly names via delegated-decider/hand-over) ever settle that workshop's own gate (FR-021, FR-023, FR-024). |
| Experience Charter / design system section | N/A | This row touches neither directly; §11a of team-space.md (shared foundations) is confirmed out of scope (spec.md's own Assumptions) — FR-005's generic protected-path-with-owner mechanism already covers it once someone names those paths, not this row's own job to do so. |

No violations requiring justification — the Complexity Tracking table below stays empty.

**Post-design re-check** (after Phase 1): `data-model.md` and both `contracts/*.md` files introduce nothing
that changes the table above. The one principle needing real design attention — VII's "every state change is a
recorded event" against the temptation to invent redundant ones — is resolved by confirming, against the actual
existing catalog (`contracts/src/events/catalog/team.ts`), that seven of this row's nine new events were
ALREADY named and shaped by r38's own forward-looking placeholder; only two (`team.request-expired`,
`team.request-revoked`) plus two roster-specific ones and one PR-mirroring one are genuinely new. Still PASS
throughout.

## Project Structure

### Documentation (this feature)

```text
specs/036-team-space-part-2/
├── plan.md              # This file (/speckit.plan command output)
├── research.md          # Phase 0 output (/speckit.plan command)
├── data-model.md        # Phase 1 output (/speckit.plan command)
├── quickstart.md        # Phase 1 output (/speckit.plan command)
├── contracts/           # Phase 1 output (/speckit.plan command)
│   ├── team-space-files.md
│   └── gate-evidence-and-ports.md
└── tasks.md             # Phase 2 output (/speckit.tasks command - NOT created by /speckit.plan)
```

### Source Code (repository root)

```text
kiln/packages/
├── contracts/src/events/catalog/
│   ├── team.ts                               # existing (r38) — flips its own seven placeholder entries to
│   │                                         #   emitted: true, adds team.request-expired, team.request-revoked
│   ├── roster.ts                              # NEW — roster.edited, roster.action-refused
│   └── process-fit.ts                        # existing (r31) — gains pull-request.review-posted
├── team/src/
│   ├── repository.ts                          # existing — TeamRule's own kind union gains "required-review"
│   └── claims.ts                              # NEW — makeClaim/refineClaim/releaseClaim/isExpired/overlapsWith/
│                                              #   renewOwnClaims, pure + signed-file I/O, no quorum
├── record/src/config/
│   ├── read.ts                                # existing — WorkshopConfigFile gains roster?: RosterEntry[]
│   └── roster.ts                              # NEW — rosterEntries/roleFor/canEditRoster, pure
├── durable/src/
│   ├── types.ts                               # existing — TeamApi gains claims()/overlapFor(); PullRequestApi
│   │                                         #   gains postReview()/requiredChecks()/queuePosition()
│   ├── gate/move.ts                           # existing — submitMove gains the roster check (R4)
│   ├── gate/delegation.ts                     # existing — armDelegation/disarmDelegation gain the roster check
│   ├── gate/hand-over.ts                      # NEW — in-workshop hand-over (local, no grant, routing only)
│   ├── walk/full-brief.ts                     # existing — gate0/"4-plan"/"9-pr" evidence additions (R8)
│   └── tasks/unit.ts                          # existing — gains isBlockedByClaim closure, injected alongside
│                                              #   isOutsideTerritory (R2), the SAME way
├── workers/src/conversation.ts                # existing — executeOrPause gains the third risky trigger (R2)
├── knowledge/src/team-pin.ts                   # NEW — makeTeamPinConsumer, mirrors workshop-pin.ts exactly
├── server/src/pull-request-port.ts             # existing — gains postReview/requiredChecks/queuePosition
├── cli/src/
│   ├── team-commands.ts                        # existing — gains claim/request/hand-over subcommands
│   ├── roster-commands.ts                      # NEW — kiln roster show/grant/revoke
│   ├── team-port.ts                            # existing — makeRealTeamPort gains claims()/overlapFor()
│   ├── team-space-screen.ts                    # NEW — S10's own real data-source module
│   └── people-screen.ts                        # NEW — S18's own real data-source module
└── record/tests/support/examples.ts            # existing — gains one example per new event type
```

**Structure Decision**: No new package. Claims and requests live in `packages/team` (the package that already
owns the team-space repository's own files) as plain signed-file I/O, never routed through quorum — the one
genuine mechanism split this row makes is keeping claim/request verification (signature-based) structurally
separate from `quorum.ts`'s own proposal verification (vote-based), since they answer different trust questions.
The roster lives on `workshop.yaml` in `record` (the layer that already owns every other workshop-level config
fact) and is read directly by `durable` with no port, since `durable -> [contracts, record]` already permits it
— unlike every team-space-sourced fact, which DOES need a port (`TeamApi`) because `durable` cannot reach
`team` directly. Host-reaching work (mirroring a review, reading CI/queue state) extends `server/src/pull-
request-port.ts`, never `packages/team`, respecting `team -> [contracts, record, durable]`'s own boundary. The
two screens follow r33's own exact "a data-source module per screen, read in-process" precedent, kept as two
separate modules because their own underlying data genuinely differs in shape and in whether a team space needs
to exist at all for either one to have something to show.

## Complexity Tracking

*No violations — table intentionally left empty; the Constitution Check above found nothing to justify.*
