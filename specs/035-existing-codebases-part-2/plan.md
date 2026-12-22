# Implementation Plan: Existing codebases, part 2

**Branch**: `035-existing-codebases-part-2` | **Date**: 2026-12-22 | **Spec**: [spec.md](./spec.md)

**Input**: Feature specification from `/specs/035-existing-codebases-part-2/spec.md`

**Note**: This template is filled in by the `/speckit.plan` command; its definition describes the execution workflow.

## Summary

Four Musts (BROWN-2/3/5/8) that sit directly on top of r30's own output: a repeated-run **baseline** that tells
failing from flaky; a **territory** boundary that refuses an out-of-territory write at the tool level and flags one
at Code review; **fitting the team's process** (conventions, CI-as-evidence, real `CODEOWNERS`, a real pull request
at Merge); and **base drift** surfaced from a rebase at two defined points. Grounding confirmed almost everything
this row needs is a small addition to an EXISTING mechanism, not a new one: territory's own risky-write refusal
reuses r21's `risky-slots.ts` `waitForDecision`/`decideRisky` plumbing as a second, per-call trigger alongside
`contracts/src/tools.ts`'s existing static per-tool `risky` flag; the baseline reuses r30's own `scan/src/build-ci.ts`
inventory as its input; opening a pull request and detecting drift both belong next to `workshop/src/worktree.ts`
and `workshop/src/overlap.ts` — the package that already owns the factory's own worktree/git-remote lifecycle
(distinct from `team/src/git.ts`, which pushes to the TEAM SPACE's own separate repository, not the factory's own
target codebase). One genuine, confirmed finding revises spec.md's own Assumptions: **no new event is needed for
"territory set/edited"** (the existing `roadmap.row-edited` event, used by `short`/`deps` today, already covers any
new field on the same `RoadmapRowDocData`) and **no new event is needed for "a write refused or allowed outside
territory"** either (the existing `tool-approval.decided` event r21 already commits inside `decideRisky` already
carries this, since the territory check is a second TRIGGER for the same existing decision path, not a new one) —
cutting spec.md's own guessed 5-event list down to 3 real new events: `baseline.refreshed`, `pull-request.opened`,
`rebase.completed`.

## Technical Context

**Language/Version**: TypeScript on Node.js `^22.19.0 || >=24.1.0`, ESM throughout, the same `#<layer>/*` subpath
convention every other package uses (no new entry needed in the root `package.json`'s `imports` map — every file
this row touches lives inside an existing package's own `#<layer>/*` prefix).

**Primary Dependencies**: None new as an npm package. One new EXTERNAL BINARY dependency: the system's own `gh` CLI
(GitHub's official command-line tool), shelled to via `node:child_process` — the same `execFile`/`promisify` seam
`knowledge/src/vault.ts`, `workshop/src/worktree.ts`, and `team/src/git.ts` already use for `git`/`specify`. This is
the FIRST file in the codebase whose own network-allowlist entry is not `loopbackOnly` (confirmed: `gh pr create`
genuinely reaches a non-loopback host), and the first to depend on a binary beyond `git`/`specify`/`ollama`;
`kiln doctor`'s own existing machine-check convention (`server/src/setup/machine.ts`) is the right place to add a
"gh is on PATH, or PR-opening will be unavailable" check, following the same honest-degrade pattern `kiln doctor`
already uses for Ollama.

**Storage**: `RoadmapRowDocData` (`durable/src/types.ts`) gains one new field, `territory?: string[]` — committed
and read through the SAME durable store every other roadmap-row field already uses; no second store. The baseline
is a new durable document (`kiln.baseline`, one per factory, refreshed in place at each gate0 approval) holding the
3-run classification, warnings, and untested areas — the SAME `pi-durable` SQLite store every other durable
document already uses. No new SQLite database, no new vault tree in `wiki/` (the baseline is a durable document,
not a knowledge page — it is read by gate briefs, never cited as knowledge per Constitution Principle X).

**Testing**: Node's own built-in `node:test` runner via `kiln/tests/run.ts`; one sibling `*.test.ts` per new/changed
module, matching the existing one-file-per-module convention.

**Target Platform**: Cross-platform Node.js CLI, wherever `git` and (for Story 3's own PR-opening path only) `gh`
already run.

**Project Type**: Small additions to five existing packages (`durable`, `workers`, `contracts`, `workshop`,
`director`) plus one new module inside the existing `packages/scan` — no new package.

**Performance Goals**: SC-001 — classification correctness, not raw speed; the baseline's own 3 repeated runs of
the existing test suite are bounded by whatever that suite already costs (3x its own single-run time), not a fixed
budget this row sets. SC-003 — an outside-territory write pauses with no measurable added latency beyond the
existing risky-call pause mechanism r21 already has (this row adds a second TRIGGER to an existing pause, not a
second pause mechanism).

**Constraints**: Local by default (Constitution VIII) remains true for Stories 1 (baseline, no network), 2
(territory, no network), and 4 (drift, local `git rebase` only); Story 3's own pull-request-opening is the one
genuinely new, policy-gated egress point this row introduces — gated solely on a real git remote being configured
(the 2026-12-22 clarification), not on `workers/src/conversation.ts`'s own `checkEgress` (that function's own
`{role, content, locality}` shape is scoped to MODEL-provider calls checking content for secrets; opening a PR sends
no model-generated content and has no role, so reusing it would force-fit a shape that does not match — a plain,
separate "is a real remote configured" check is the right, smaller mechanism here, not a parallel policy engine).

**Scale/Scope**: Single factory, single repository, one feature at a time (Constitution III). Four Must PRD
requirements (BROWN-2/3/5/8), four user stories, ~45 functional requirements, zero new packages, three new event
types, one new external binary dependency (`gh`, Story 3 only).

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

| Principle / section | Status | Why |
|---|---|---|
| I. Author/Judge separation | PASS | Nothing this row adds settles a gate; the territory-outside Code review flag (FR-014) is evidence fed to the existing `code-reviewer` judge, not a second decider; the territory-outside tool pause is decided by a person, same as every other risky call. |
| II. Every judge on the strongest model | N/A | This row adds no judge role; it feeds existing judges (`code-reviewer`, `verifier`) more input, never a new judge. |
| III. One lane per factory; sequential | PASS | The baseline's own 3 runs happen inline (no model, no lane); nothing this row adds schedules a second concurrent unit inside one factory. |
| IV. Model affinity | N/A | This row introduces no model-bound work of its own. |
| V. A missing person never approves | PASS | FR-012/FR-013's own outside-territory pause is the SAME `waitForDecision` mechanism r21 already proved against this exact principle — a missing person leaves it paused, never silently allowed. |
| VI. Roadmap gate is human-only | PASS | FR-010 ties territory to gate0's own existing row-edit mechanism, already human-only; the baseline refresh (FR-003) is triggered by gate0's own approve settling, never itself a gate decision. |
| VII. Everything is recorded | PASS | `baseline.refreshed`, `pull-request.opened`, and `rebase.completed` are each a new, distinct domain event with cause and actor; territory's own set/edit reuses `roadmap.row-edited` and an outside-territory decision reuses `tool-approval.decided` — both already-proven, atomically-committed events, not a silent side effect. |
| VIII. Local by default | PASS | Only Story 3's own PR-opening reaches beyond loopback, and only when a real remote is configured (2026-12-22 clarification) — gated, recorded (`pull-request.opened` names the remote and outcome), never silent. |
| IX. One committed state; loopback front door | N/A | This row adds no new surface; existing gate briefs read the new territory/baseline/drift data as ordinary projections. |
| X. Knowledge is context, never authority | PASS | The baseline and territory are durable DOCUMENTS gate briefs read, never knowledge-wiki pages — nothing here is "cited" as knowledge, and nothing here settles a gate on its own (a pre-existing baseline failure never blocks alone, FR-005). |
| XI. A factory is portable | PASS | The baseline document and territory field move with the factory's own durable store like any other document; a host move mid-rebase simply pauses `rebase.completed` until resumed, same as any other paused step. |
| XII. Workshops are sovereign | PASS | A teammate's edit to an open KILN pull request (FR-025) is recorded as a person's evidence shown at the Merge gate — it never settles the gate itself; only the owning workshop's own Merge-gate decider does. |
| Experience Charter / design system section | N/A | This row touches neither. |

No violations requiring justification — the Complexity Tracking table below stays empty.

**Post-design re-check** (after Phase 1): `data-model.md` and `contracts/territory-baseline-process.md` introduce
nothing that changes the table above. The one principle needing real design attention — VII's "every state change is
a recorded event" against the temptation to invent an event per new concept — is resolved by confirming, against
the actual existing catalog (`roadmap.ts`'s `roadmap.row-edited`, `tool-approval.ts`'s `tool-approval.decided`),
that two of spec.md's five guessed events already exist; only 3 are genuinely new. Still PASS throughout.

## Project Structure

### Documentation (this feature)

```text
specs/035-existing-codebases-part-2/
├── plan.md              # This file (/speckit.plan command output)
├── research.md          # Phase 0 output (/speckit.plan command)
├── data-model.md         # Phase 1 output (/speckit.plan command)
├── quickstart.md         # Phase 1 output (/speckit.plan command)
├── contracts/            # Phase 1 output (/speckit.plan command)
│   └── territory-baseline-process.md
└── tasks.md              # Phase 2 output (/speckit.tasks command - NOT created by /speckit.plan)
```

### Source Code (repository root)

```text
kiln/packages/
├── contracts/src/
│   ├── glob.ts                              # NEW — a pure, no-I/O path-pattern matcher, extracted out of scan/src/kilnignore.ts's
│   │                                        #   own internal matching logic so both kilnignore (deny-semantics) and territory
│   │                                        #   (allow-semantics) share one implementation instead of two
│   └── events/catalog/
│       ├── process-fit.ts                   # NEW — baseline.refreshed, pull-request.opened, rebase.completed
│       └── factory-log-map.ts                # existing — gains an entry per new event type
├── durable/src/
│   ├── types.ts                              # existing — RoadmapRowDocData gains `territory?: string[]`; editRoadmapRow's
│   │                                        #   patch type gains `territory?: string[]`; a new BaselineDocData type
│   ├── factory.ts, channel/client.ts, channel/protocol.ts   # existing — propagate the widened patch type (mechanical)
│   ├── gate/move.ts                          # existing — gate0's own approve-settling branch gains a call to trigger a
│   │                                        #   baseline refresh (fire-and-forget against the SAME commit, following
│   │                                        #   this file's own existing pattern for other gate0 side effects)
│   └── tasks/
│       ├── territory.ts                      # NEW — isPathOutsideTerritory(territory, path), using contracts/src/glob.ts
│       ├── baseline.ts                       # NEW — runBaseline(repoPath, testCommands): BaselineResult (3 runs; reuses
│       │                                    #   scan's own build-ci.ts inventory as its input, read via the existing
│       │                                    #   cross-package call `cli`'s own caller already makes, never a direct
│       │                                    #   durable→scan import, which boundaries.json would refuse)
│       └── unit.ts                           # existing — gains an `isOutsideTerritory` closure, built and injected the
│                                            #   SAME way `decisionFor` already is (line ~97)
├── workers/src/conversation.ts               # existing — TurnInput's own locally-duplicated shape gains
│                                            #   `isOutsideTerritory?: (toolName, args) => boolean`; executeOrPause's
│                                            #   risky check becomes `decl.risky || (call.name === "write-file" &&
│                                            #   input.isOutsideTerritory?.(...))`
├── director/src/
│   └── territory-flag.ts                     # NEW — feeds the code-reviewer judge's own context a finding for any
│                                            #   touched file outside the feature's territory, reusing
│                                            #   record/config/diff-facts.ts's own DiffFacts rather than a second diff
├── workshop/src/
│   ├── codeowners.ts                         # NEW — real CODEOWNERS path-pattern → owner-list parsing (distinct from
│   │                                        #   scan/src/profile.ts's own raw-lines field and scan/src/repository.ts's
│   │                                        #   own history-derived heuristic)
│   ├── pull-request.ts                       # NEW — hasRealRemote(worktreeDir), openPullRequest(...) via `gh pr create`
│   │                                        #   (the system binary, no npm client); teammate-edit detection
│   └── rebase.ts                             # NEW — rebaseAt(worktreeDir, point), reusing record/config/diff-facts.ts's
│                                            #   own DiffFactsOf for "drift in touched files," never a second diff shape
├── scan/src/build-ci.ts                      # existing (r30) — unchanged; baseline.ts (above) reads its own inventory
│                                            #   as plain input, not by importing it directly (layering: durable
│                                            #   cannot import scan; the cli-layer caller passes the inventory through)
├── cli/src/
│   ├── gate-commands.ts                      # existing — gate0's own approve path already dispatches here; gains the
│   │                                        #   one call wiring baseline.ts's own inventory input from scan through
│   │                                        #   to durable's gate/move.ts side effect (the cli-layer bridge boundaries.json
│   │                                        #   requires, matching r30's own scan-commands.ts precedent exactly)
│   └── main.ts                               # unchanged — no new CLI subcommand (per spec.md's own Assumption)
├── record/tests/support/examples.ts          # existing — gains one example per new event type
└── kiln.config/ — unchanged (no new role; this row adds no model-bound work)
```

**Structure Decision**: No new package. Territory lives on the existing `RoadmapRowDocData` in `durable` (the
layer that already owns every other roadmap-row field); the territory CHECK itself is a second trigger inside
`workers/src/conversation.ts`'s own existing `executeOrPause`, wired from `durable/src/tasks/unit.ts` the same
structural-duck-typing way `decisionFor` already is (confirmed: `durable -> [contracts, record]` never imports
`workers`, and `workers -> [contracts, record, lane]` never imports `durable` — the existing pattern is closures
passed down, never a cross-import, and this row follows it rather than inventing a second wiring style). The
baseline, pull-request, and rebase/drift work are new modules inside the packages that already own the closest
matching domain — `durable/src/tasks/` for the baseline (a durable document refreshed at gate0, the same layer
`risky-slots.ts` and `unit.ts` already live in) and `workshop/src/` for pull-request/rebase/CODEOWNERS (the package
that already owns the factory's own worktree and git-remote-adjacent lifecycle via `worktree.ts`/`overlap.ts` —
deliberately NOT `team/src/git.ts`, which pushes to the team space's own separate repository, a different remote
entirely). A new, shared `contracts/src/glob.ts` extracts the pure path-pattern-matching logic `scan/src/kilnignore.ts`
already has inline, so `durable`'s own new territory check (allow-semantics) and `scan`'s existing kilnignore check
(deny-semantics) share one implementation rather than two independently-written glob matchers.

## Complexity Tracking

*No violations — table intentionally left empty; the Constitution Check above found nothing to justify.*
