# Implementation Plan: The factory knowledge base

**Branch**: `022-the-factory-knowledge-base` | **Date**: 2026-12-09 | **Spec**: [spec.md](./spec.md)

**Input**: Feature specification from `/specs/022-the-factory-knowledge-base/spec.md`

## Summary

r23 gives the factory its first knowledge base: a factory wiki living at `knowledge/factory/` — a plain git repo
and a valid Obsidian vault at once (FR-030-035) — built from raw, immutable sources through ingest, queried with
citations, and kept honest by a lint pass that only ever reports findings, never edits (Principle X: knowledge
informs, never settles). The one consequential finding this plan is built around (research.md R1): **`packages/
knowledge` is not a new package decision — `checks/boundaries.json` already declares its outbound imports
(`contracts`, `record`, `durable`, `workers`), unused since before this row**, exactly as `kind: "keeper"` already
sits unused in `record/src/config/schema.ts`'s `ROLE_KINDS`. Ingest, query and lint are each an ordinary
`kiln.unit` task — the SAME mechanism r16 built and r18 reused for the planner, never a new task kind
(research.md R2); their structured output is the model's own plain final message, parsed exactly like
`PlannerOutput` already is (research.md R3) — no new tool, no reuse of the gate-judge `submit-verdict`
interception, which is reserved for a flow's own judge roster. The vault's own git history (not a new Durable
document) is what makes ingest resumable and a direct Curator edit distinguishable from a keeper's own commit
(research.md R4); the ONE new Durable document is `kiln.wiki-finding`, for lint's open/resolved state only
(research.md R5). Per Clarification 4, this row adds no browser screen — every new channel op reaches only the
`kiln` CLI, through the SAME channel-op pattern r19-r22 already established.

## Technical Context

**Language/Version**: TypeScript on Node.js (ESM, subpath `imports` — `#knowledge/*` is the one new entry this
row adds to `kiln/package.json`'s `imports` map, alongside the existing `#contracts/*`, `#record/*`, `#durable/*`,
`#workers/*`, `#cli/*`; no new language or runtime).

**Primary Dependencies**: none new. `node:child_process`'s `execFile` shells to the system's own `git` binary
(research.md R7) — `git` is already a hard prerequisite of this repository, so this adds no npm package and no
new entry to `checks/boundaries.json`'s `externals` (that section tracks npm specifiers, not Node builtins or
external processes). `knowledge` imports exactly `contracts`, `record`, `durable`, `workers` — all pre-declared.

**Storage**: Pi Durable's own document/event store for everything event-shaped (one new document,
`kiln.wiki-finding` — research.md R5; nine new catalog events — data-model.md §4); a SEPARATE, self-contained git
repository at `knowledge/factory/` (research.md R6) for the vault's own content — the first row where a factory's
state lives partly outside Pi Durable, by design (a wiki must be a real, independently-usable git/Obsidian
artifact, not a projection of one).

**Testing**: `node --test` (`kiln/tests/run.ts`), same per-package `tests/` layout as every existing package.
`packages/knowledge/tests/` exercises `vault.ts` against a real throwaway git repo (temp dir, `git init`'d by the
test itself — never mocked, matching this project's own standing preference for real mechanism over mocks), the
finalize step's resume-idempotency (`--grep` check) under a simulated crash, and the mechanical lint rules against
fixture vaults with deliberately broken front-matter/encoding/naming.

**Target Platform**: a single workstation's loopback web server plus the `kiln` CLI, unchanged from r19-r22; the
browser is untouched this row (Clarification 4).

**Project Type**: existing TypeScript monorepo (`kiln/packages/*`) — this row's ONE new top-level package,
`packages/knowledge/`, is a pre-declared boundary (research.md R1), not a new architectural decision; its own
`cli/src/wiki-commands.ts` is a new module inside the existing `cli` package, mirroring `roadmap-commands.ts`.

**Performance Goals**: none numeric — the PRD names no latency SLA for ingest/query/lint; a keeper unit's own
wall-clock is bounded by r16's existing tool-round budget, unchanged.

**Constraints**: `director/src/checks.ts`'s `checkDraft`, `workers/src/conversation.ts`'s `VERDICT_TOOL`
interception, and `contracts/src/roles.ts`'s `bindRole`/`isJudge` MUST NOT be modified or reused for this row's
roles — ingest/query/lint deliberately mirror the planner's plain-final-message pattern instead of the gate-judge
pattern, because neither keeper role ever joins a flow's judge roster (research.md R3, R8). `durable/src/walk/
full-brief.ts`'s new citation branch MUST read raw events directly and MUST NOT cause `durable` to import
`knowledge` (research.md R9) — the one layering rule this plan is built to keep.

**Scale/Scope**: single workshop, single factory, one vault (unchanged "single person, no permissions system"
assumption, r17); a lint/ingest/query unit has no concurrency concern beyond Principle III's existing one-lane
exclusivity, which already serializes them for free.

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

| Principle | How this row keeps it |
|---|---|
| **I** — author/judge separation | The keeper (ingest/query) is a pure producer — it writes pages, it never settles anything. Lint is the judge of the keeper's own work (FR-030: findings only, never a fix) but settles nothing either — a finding is resolved only by an explicit person's command (`kiln wiki findings --resolve`), never by the lint role itself. Neither role is ever asked to judge its OWN conversation's output within the same unit. |
| **II** — every judge runs on the strongest model | `wiki-lint` is not a flow-bound judge (research.md R8), so Principle II's `bindRole` hard-refusal never applies to it directly — this row instead extends the ONE existing silent-default (`config-roster.ts`'s `kind === "planner"` branch) to also cover `kind === "keeper"`, so `wiki-lint` (left out of `tiers.yaml`, like `planner`) resolves to `"strongest"` by the same mechanism, honoring the SPIRIT of II without inventing a second enforcement path for a role outside any gate. |
| **III** — one lane per factory, sequential inside it | Ingest/query/lint are ordinary `kiln.unit` tasks on the factory's own single lane (research.md R2) — Principle III's existing exclusivity is what serializes concurrent ingests (Edge Case), not new code. |
| **V** — nothing inferred from absence | A lint finding stays open until an explicit `--resolve`; an uncited query is refused, never guessed-and-returned (contracts/query.md step 3); a Curator's direct edit is recorded by attribution, never treated as an implicit approval of anything. |
| **VII** — everything is recorded | Nine new catalog events (data-model.md §4), each with cause and actor, committed atomically with the one new document (`kiln.wiki-finding`) or alongside the vault's own git commit (whose hash the event names, data-model.md §4) — never a second, undocumented side channel. |
| **VIII** — local by default | No new egress of any kind — `git` runs entirely against the local `knowledge/factory/` path; nothing added this row reaches beyond loopback. |
| **IX** — one committed state; the front door is never a source of truth | Every new channel op (research.md R10) goes through the SAME op-dispatch pattern r19-r22 already use; no new intake exists. Per Clarification 4, the browser gains no new region this row — a later row adding one reuses these ops unchanged. |
| **X** — knowledge is context, never authority | This is the row Principle X was written for: every page cites its sources (FR-052, enforced at query time — step 3 of contracts/query.md); a gate-brief citation is read-only context, and `gate/move.ts`'s own decision logic is untouched by this row (contracts/query.md, "Gate-brief citation"). |

No violation requires an entry in Complexity Tracking.

## Project Structure

### Documentation (this feature)

```text
specs/022-the-factory-knowledge-base/
├── plan.md                              # this file
├── research.md                          # Phase 0 output
├── data-model.md                        # Phase 1 output
├── contracts/                           # Phase 1 output
│   ├── vault-and-package.md
│   ├── ingest.md
│   ├── query.md
│   └── lint-and-curator.md
├── quickstart.md                        # Phase 1 output
├── checklists/requirements.md           # from /speckit-specify + /speckit-clarify
└── tasks.md                             # Phase 2 output (/speckit-tasks — not produced by this command)
```

### Source Code (repository root: `kiln/`, plus the vault itself at repo root)

```text
knowledge/factory/                       # NEW: the vault itself — a separate git repo, gitignored by the parent
└── (AGENTS.md, index.md, log.md, raw/, pages/ — data-model.md §1; created on first `kiln wiki ingest`)

kiln.config/agents/
├── keeper.md                            # NEW: kind "keeper", tools [read-file, write-file] (research.md R3)
└── wiki-lint.md                         # NEW: kind "keeper", tools [read-file] only (research.md R3, R8)

kiln/packages/
├── contracts/src/
│   └── events/catalog/
│       └── knowledge.ts                 # NEW: the 9 wiki.* events (data-model.md §4)
├── record/src/config/
│   └── schema.ts                        # READ, UNCHANGED: ROLE_KINDS already has "keeper" (research.md R1)
├── durable/src/
│   ├── store.ts                         # EXTENDED: DocName/DOC_NAMES gains "kiln.wiki-finding"
│   ├── types.ts                         # EXTENDED: WikiFindingDocData (data-model.md §3)
│   └── walk/full-brief.ts               # EXTENDED: one new, purely additive "Context from the wiki" branch
│                                         #   (research.md R9) — reads raw events, never imports knowledge
├── workers/src/
│   └── config-roster.ts                 # EXTENDED: entryFor's silent-default condition gains "keeper"
│                                         #   (research.md R8) — the ONE line this row changes in an existing file
├── knowledge/                           # NEW package (pre-declared boundary — research.md R1)
│   ├── kiln.json                        # NEW: responsibility statement
│   ├── src/
│   │   ├── paths.ts                     # NEW: FACTORY_VAULT_PATH
│   │   ├── vault.ts                     # NEW: the one seam to `git` (research.md R7) + plain fs helpers
│   │   ├── keeper.ts                    # NEW: scheduleKeeperUnit, output parsing, the finalize step
│   │   ├── lint.ts                      # NEW: the deterministic, model-free vault-contract check
│   │   └── store.ts                     # NEW: commit* helpers for the 9 new events + kiln.wiki-finding
│   └── tests/
├── cli/src/
│   ├── wiki-commands.ts                 # NEW: `kiln wiki ingest/query/lint/findings/revert`
│   └── wiki-usage.ts                    # NEW: usage text for the new subcommands
└── (web/, server/ — NOT touched this row: Clarification 4)

kiln/checks/boundaries.json               # EXTENDED: cli's own imports array gains "knowledge" (research.md R1)
kiln.config/tiers.yaml                    # NOT touched: keeper/wiki-lint stay absent, by design (research.md R8)
.gitignore                                # EXTENDED: knowledge/factory/ added, same pattern as node_modules/
```

**Structure Decision**: continue r19-r22's structure exactly — one owner process, one web server inside it (unused
by this row), one thin CLI layer that only ever talks to the owner's channel. This row's only new TOP-LEVEL
package is `packages/knowledge/`, and even that is not a new architectural decision — it fills a boundary the
project's own `checks/boundaries.json` already reserved. Every other change is a small, targeted extension to an
existing file (`store.ts`, `types.ts`, `full-brief.ts`, `config-roster.ts`, `boundaries.json`) or a new module
inside an existing package (`cli/src/wiki-commands.ts`), never a rewrite of an existing one.

## Complexity Tracking

> No entries: the Constitution Check above found no violation requiring justification.
