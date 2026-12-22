# Implementation Plan: Existing codebases, part 1

**Branch**: `034-existing-codebases-part-1` | **Date**: 2026-12-21 | **Spec**: [spec.md](./spec.md)

**Input**: Feature specification from `/specs/034-existing-codebases-part-1/spec.md`

**Note**: This template is filled in by the `/speckit.plan` command; its definition describes the execution workflow.

## Summary

Nothing in this codebase scans, profiles, or reads an existing repository today (confirmed by grep — only an
unrelated "profile" meaning the setup-time local-only/remote-capable choice exists). This row builds both halves
from scratch: a fast, read-only, correctable **codebase profile** (BROWN-1), and a durable, resumable, seven-pass
**full scan** (BROWN-11) that writes raw facts and cited, labelled pages into the factory's knowledge base. The
technical approach reuses, rather than reinvents, almost everything this row touches: a new package,
`packages/scan`, positioned exactly where `packages/knowledge` already sits in the layering
(`contracts`/`record`/`durable`/`workers` only — confirmed against `checks/boundaries.json`); `knowledge/src/vault.ts`'s
existing `ensureVault`/`writeVaultFile`/`addRawSource`/`commitUnitWork` for writing pages, and `knowledge/src/code.ts`'s
existing `contentAt`/`currentCommit`/`excerptAt` for the exact "cited at a commit" shape BROWN-11 asks for; a new
`kiln.scan` task kind (`durable/src/tasks/unit.ts`'s sibling, following `durable/src/tasks/row.ts`'s own proven
run/collect idiom for pass 5's per-module work — **not** a hand-rolled `completedModules` array, which spec.md's own
Assumptions section proposed before this plan found the closer, already-proven precedent); a new worker role,
`codebase-understanding` (`kind: work`, tools `[read-file, write-file]` — the **only** two tools that exist anywhere
in this codebase today, confirmed by reading `workers/src/tools.ts` in full, so pass 5 reads only files the scan's
own deterministic passes stage into its workspace ahead of time, exactly as `keeper.md`'s own "cite only what
you're given" discipline already works); and a new `cli`-layer `scan-commands.ts` that drives it all, because `cli`
already holds every import `scan`-plus-lane-scheduling needs (confirmed against `boundaries.json`) while `server`
does not (the same asymmetry that already keeps `server/src/setup/knowledge.ts` a pure repository-reading module).
One genuine, confirmed finding changes a reasoned call spec.md's own Assumptions section made: `server/src/setup/artifacts.ts`'s
`settleCharter`/`settleDesignSystem` **already accept `signals: string[]` as a plain parameter** (confirmed by
reading the file and its one real call site, `cli/src/init-commands.ts`) — this row's own real discovered signal
reaches them by the `cli`-layer caller simply passing a richer array, with **zero refactor** to `artifacts.ts`
itself, resolving what spec.md flagged as a possible small refactor.

## Technical Context

**Language/Version**: TypeScript on Node.js `^22.19.0 || >=24.1.0` (repo-wide `package.json` engines field), ESM
throughout (`"type": "module"`), using the `#<layer>/*` subpath-import convention already established for every
other package (a new `#scan/*` entry is added to the root `package.json`'s own `imports` map, alongside the 13
that already exist).

**Primary Dependencies**: None new. Reuses the repository's only four pinned runtime dependencies
(`@earendil-works/chord`, `@earendil-works/pi-ai`, `@earendil-works/pi-durable`, `yaml`) plus Node's own
built-ins — `node:child_process` (`git` invocations, the exact seam `knowledge/src/vault.ts` and
`knowledge/src/code.ts` already wrap via `execFile`/`promisify`, reused rather than duplicated), `node:fs`/`node:path`
for pass 1's own file walk. The constitution's own Dependencies section requires a new runtime dependency to
"carry its weight" through one seam; nothing this row needs clears that bar — a deterministic file walk, a `git log`
parse, and a gitignore-style pattern match are each a small, self-contained piece of code, not a library's worth.

**Storage**: The factory's own knowledge vault (a plain git repository under `wiki/`, the same one `knowledge/src/vault.ts`
already manages) gains two new trees this row writes into: `wiki/raw/scan/<commit>/` (machine facts) and
`wiki/pages/codebase/` (readable pages, including `wiki/pages/codebase/modules/<module>.md`). SQLite via
`@earendil-works/pi-durable` holds the new `kiln.scan` task's own checkpoint (the same store every other durable
task already uses — no second store). `.kilnignore` (new, git-tracked, repository root) is a plain text file,
gitignore-style syntax, read alongside the existing `.gitignore`.

**Testing**: Node's own built-in `node:test` runner, invoked solely through `kiln/tests/run.ts`. No new test
framework; every new file gets a sibling `*.test.ts` following the existing one-file-per-module convention (e.g.
`packages/scan/tests/inventory.test.ts`, `packages/cli/tests/scan-commands.test.ts`).

**Target Platform**: Cross-platform Node.js CLI (wherever Node and git already run) — no platform restriction
beyond what the repository being scanned itself requires (a working git checkout).

**Project Type**: A new library package (`packages/scan`) plus a new CLI command family (`kiln scan …`) and one new
worker role — the same `cli` → (`scan`/`lane`/`workers`/`director`) layering every other lane-scheduled CLI command
already uses (e.g. `kiln init`'s own knowledge-ingest step), not a new architecture.

**Performance Goals**: SC-001 — the codebase profile returns within minutes (not hours) for a repository under
roughly 200,000 lines. The full scan's own structural passes (1-4, 6-7) are deterministic and local, bounded only
by disk I/O and `git log` parse time; the understanding pass (pass 5) has no fixed time budget of its own — per the
2026-12-21 clarification, the pre-start estimate (FR-010) and the pass's own pausability (FR-031) are its only
pacing mechanism, not a separate performance target this plan must hit.

**Constraints**: Local by default (Constitution Principle VIII) — the structural passes (1-4, 6-7) need no model and
touch no network; pass 5 runs only on the factory's own bound models, under the factory's own egress policy, same
as every other role-bound unit. Read-only against the scanned repository itself (FR-001, FR-013) — nothing this row
writes ever touches the repository being scanned; every write lands in the factory's own knowledge vault or
`kiln.config/`. No per-person ranking (FR-027). Secrets-shaped strings never leave the profile's own report
(FR-002).

**Scale/Scope**: Single repository per scan, single factory. Two Must PRD requirements (BROWN-1, BROWN-11), four
user stories, ~45 functional requirements, one new package, one new task kind, one new worker role, one new CLI
command family, one new event-catalog file (7 event types), one new `.kilnignore` file convention.

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

| Principle / section | Status | Why |
|---|---|---|
| I. Author/Judge separation | PASS | The scan and profile never settle a gate or approve their own output; FR-052's discovered charter/design-system draft still requires the workshop owner's own approval through r28's unchanged `settleCharter`/`settleDesignSystem` mechanism. |
| II. Every judge on the strongest model | N/A | This row introduces no judge role — `codebase-understanding` (pass 5) is a producer, not a judge, and judges nothing. |
| III. One lane per factory; sequential | PASS | Pass 5's own per-module units are scheduled one at a time through the ordinary lane (FR-031), exactly like every other role-bound unit; the structural passes (1-4, 6-7) run inline, off the lane, needing no model. |
| IV. Model affinity | PASS | Pass 5's own units all request the same role/tier in sequence (module after module); nothing in this row forces a mid-scan model swap the lane would not already order for affinity. |
| V. A missing person never approves | PASS | FR-003's own correction mechanism requires a person's committed move to win; a closed browser or a crash during the scan only pauses it (FR-011) — nothing is inferred from absence. |
| VI. Roadmap gate is human-only | N/A | This row's work happens entirely inside an already-admitted factory's own setup/knowledge-building activity; it never touches the Roadmap gate. |
| VII. Everything is recorded | PASS | FR-060/061 name every event this row commits (profile completion/correction; scan estimate/start/pass-completion/module-write/completion), each a domain event with its own cause and actor, per the new `codebase.ts` catalog file. |
| VIII. Local by default | PASS | FR-012 makes the structural passes model-free and local; pass 5 runs only on the factory's own bound models under the egress policy; FR-015 defaults code-host discussion reads to titles/labels/links only, never full content, without a recorded opt-in. |
| IX. One committed state; loopback, authenticated front door | N/A | This row adds no new surface of its own; any later UI reads the scan's own committed events/pages like any other projection, through the existing front door. |
| X. Knowledge is context, never authority | PASS | Every scan-written page cites its source (FR-040/FR-041) and never settles anything on its own — FR-003's correction-wins rule and FR-024's reconciliation both treat a knowledge-page claim as informative, never as a verdict. |
| XI. A factory is portable | PASS | The scan's own durability (FR-011) is the ordinary `defineKilnTask` checkpoint mechanism every other task already uses — a host move or sleep pauses and resumes it exactly like any other task, never settling or re-opening anything. |
| XII. Workshops are sovereign | N/A | This row touches no team-space or cross-workshop act. |
| Experience Charter / design system section | PASS | FR-052 explicitly routes the discovered draft through "the workshop owner, acting as Decider" — already permitted — supplying better signal only, never a second approval path. |

No violations requiring justification — the Complexity Tracking table below stays empty.

**Post-design re-check** (after Phase 1): `data-model.md` and `contracts/codebase-scan.md` introduce nothing that
changes the table above. The one principle that needed real design attention — III/IV's "one lane, sequential,
affinity-ordered" against pass 5's own need to checkpoint per module — is resolved by reusing
`durable/src/tasks/row.ts`'s own proven run/collect idiom (one `kiln.unit` per module, created and waited on one at
a time, never all at once) rather than inventing a second lane-scheduling mechanism. Still PASS throughout.

## Project Structure

### Documentation (this feature)

```text
specs/034-existing-codebases-part-1/
├── plan.md              # This file (/speckit.plan command output)
├── research.md          # Phase 0 output (/speckit.plan command)
├── data-model.md        # Phase 1 output (/speckit.plan command)
├── quickstart.md        # Phase 1 output (/speckit.plan command)
├── contracts/           # Phase 1 output (/speckit.plan command)
│   └── codebase-scan.md
└── tasks.md             # Phase 2 output (/speckit.tasks command - NOT created by /speckit.plan)
```

### Source Code (repository root)

```text
kiln/packages/
├── scan/src/                           # NEW package — imports only contracts/record/durable/workers (knowledge's own set)
│   ├── profile.ts                      #   the codebase profile (BROWN-1): shape, build/test, conventions, guidance, history, risk
│   ├── kilnignore.ts                   #   .kilnignore parsing + built-in generated/vendored/binary heuristics
│   ├── inventory.ts                    #   pass 1
│   ├── structure.ts                    #   pass 2 (modules, entry points, symbols, dependency graph, interfaces, deps/licences)
│   ├── repository.ts                   #   pass 3 (git history, churn, co-change, owners — extends knowledge/src/code.ts)
│   ├── build-ci.ts                     #   pass 4 (build/CI/test config inventory — zero execution)
│   ├── reconciliation.ts               #   pass 6 (docs/ADRs/agent files vs. what 1-5 found)
│   ├── synthesis.ts                    #   pass 7 (overview, architecture map, glossary, open questions, scan report)
│   ├── pages.ts                        #   the measured/inferred page-writing wrapper around knowledge/src/vault.ts
│   ├── discovery.ts                    #   screens/routes/flows/tokens/components → the charter/design-system signal shape
│   └── task.ts                         #   the `kiln.scan` TaskKind (defineKilnTask) — phases + pass-5's own run/collect sub-loop
├── scan/tests/*.test.ts                # NEW — one per module above
├── cli/src/
│   ├── main.ts                         # existing — gains one new dispatch line (scan)
│   └── scan-commands.ts                # NEW — `kiln scan profile|start|status|report|correct`
├── cli/tests/scan-commands.test.ts     # NEW
├── server/src/setup/
│   └── init-commands-caller (cli/src/init-commands.ts, existing) # changed call site only: real scan signals replace discoverCharterSignals() when a scan has already run; settleCharter/settleDesignSystem themselves untouched
├── contracts/src/events/catalog/
│   └── codebase.ts                     # NEW — codebase.profiled, codebase.profile-corrected, scan.estimated, scan.started, scan.pass-completed, scan.module-written, scan.completed
├── contracts/src/events/factory-log-map.ts   # existing — gains an entry per new event type
├── record/tests/support/examples.ts          # existing — gains an example per new event type
└── kiln.config/agents/
    └── codebase-understanding.md       # NEW — kind: work, tools: [read-file, write-file], the pass-5 worker role

.kilnignore                              # NEW convention, repository root (gitignore-style, additive-only)
```

**Structure Decision**: A new package, `packages/scan`, added to `checks/boundaries.json` with the exact same
import set `packages/knowledge` already has (`contracts`, `record`, `durable`, `workers` — not `lane` or
`director`), confirmed against the current `boundaries.json` rather than assumed. All lane-scheduling, role
binding, and the one call site this row changes in `server/src/setup/artifacts.ts`'s caller live in a new
`cli`-layer module, `cli/src/scan-commands.ts`, because `cli` already imports everything this needs
(`durable`, `lane`, `workers`, `director`, `knowledge`, and now `scan`) while `server` cannot reach `knowledge`
today and would not be able to reach `scan` either, by the identical structural rule — confirmed, not assumed,
against `boundaries.json`. This mirrors `cli/src/knowledge-ingest.ts`'s own exact precedent for driving a
knowledge-vault-writing, lane-scheduled background operation from the `cli` layer.

## Complexity Tracking

*No violations — table intentionally left empty; the Constitution Check above found nothing to justify.*
