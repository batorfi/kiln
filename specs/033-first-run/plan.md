# Implementation Plan: First run

**Branch**: `033-first-run` | **Date**: 2026-12-19 | **Spec**: [spec.md](./spec.md)

**Input**: Feature specification from `/specs/033-first-run/spec.md`

**Note**: This template is filled in by the `/speckit.plan` command; its definition describes the execution workflow.

## Summary

`kiln init` and `kiln doctor` do not exist in this codebase today — this row builds both from scratch. `kiln doctor` measures the machine (hardware, Ollama, git, Node, Spec Kit's own `specify`/`uv`/Python, network) using only Node's own built-ins, never installing anything. `kiln init` walks seven steps (machine, models, workshop and storage, first factory + Spec Kit + constitution, knowledge, first roadmap, team-reachable-not-re-triggered) in the browser (a new, separate, short-lived loopback listener — not `kiln owner`'s own long-running one) or the terminal (`--no-browser`), writing the exact same files either way and resuming from the last completed step. The technical approach reuses, rather than reinvents, almost every mechanism this row touches: `#workshop/registry.ts`'s `registerFactory` and `#workshop/worktree.ts`'s `createFactoryWorktree` for the first factory (called in-process, through a new `server`-layer module — `cli` has no permitted import path to `workshop` directly, confirmed by `checks/boundaries.json`); `#team/keys.ts`'s existing Ed25519 key mechanism for the workshop owner's signing key; `#workers/provider.ts`'s existing model-probing for `kiln check model`; `providers/*.yaml`'s existing credential-pointer shape for a remote provider's key; and the existing r57/r58 static mockup (`s11-first-run.html`) as the starting markup for the one setup step it already covers, extended with six sibling views built in the same visual pattern for the other six steps.

## Technical Context

**Language/Version**: TypeScript on Node.js `^22.19.0 || >=24.1.0` (repo-wide `package.json` engines field), ESM throughout (`"type": "module"`), using the `#<layer>/*` subpath-import convention already established for every other package.

**Primary Dependencies**: None new. Reuses the repository's only four pinned runtime dependencies (`@earendil-works/chord`, `@earendil-works/pi-ai`, `@earendil-works/pi-durable`, `yaml`) plus Node's own built-ins — `node:os` (hardware measurement), `node:child_process` (probing `ollama`/`git`/`node`/`specify` versions and running `specify init --here --ai pi --script sh`), `node:crypto` (already used by `#team/keys.ts` for the owner's signing key), `node:fs`/`node:path`. The constitution's own Dependencies section requires a new runtime dependency to "carry its weight" through one seam; nothing this row needs clears that bar — hardware/version probing is a handful of `os.totalmem()`/`spawn(... "--version")` calls, not a library's worth of work.

**Storage**: SQLite via `@earendil-works/pi-durable` for the workshop's own store and each factory's own store (the same storage every other row already uses — `openFactory` lazily creates one on first open). `kiln.config/` (YAML) and `.specify/` (YAML + Markdown) are plain git-tracked files, per the existing `configuration.md` convention; this row adds exactly one new file to that shape, a `setup.yaml` recording each step's status and key choices (data-model.md §1).

**Testing**: Node's own built-in `node:test` runner, invoked solely through `kiln/tests/run.ts` (the repository's one test-running entrypoint, which refuses a run that matches zero files). No new test framework; every new file gets a sibling `*.test.ts` following the existing one-file-per-command convention (e.g. `packages/cli/tests/init-commands.test.ts`).

**Target Platform**: Cross-platform Node.js CLI (wherever Node, git, and Ollama already run) plus a loopback-only HTTP listener for the browser path — no platform restriction beyond what `kiln doctor`'s own checks already require of the underlying tools.

**Project Type**: CLI command pair (`kiln init`, `kiln doctor`) plus an embedded, short-lived loopback web server for the browser path — the same `cli` → `server` → `workshop`/`web` layering every other browser-reachable command already uses (e.g. `kiln owner`'s own front door), not a new architecture.

**Performance Goals**: Not a throughput/latency feature. The one measurable target is SC-001 ("under an hour," most of it model-download wait, not CPU-bound work this row controls) and SC-005 (resuming after an interruption must not redo already-completed work — an O(1) "which steps are already done" check, never a re-scan of everything written so far).

**Constraints**: Offline-capable and local-by-default (Constitution Principle VIII) — the local-only path must complete with zero outbound traffic beyond Ollama's own local API and the pinned-range `specify`/git/Node version probes, which are themselves local commands, not network calls. No auto-deletion at any point (FR-034). No new npm dependency unless it clears the constitution's own "carries its weight" bar (none here do).

**Scale/Scope**: Single machine, single engineer, one new workshop, one first factory — this row has no concurrency or multi-tenant concern. Scope is seven setup steps, ~46 functional requirements, two new CLI commands, one new `server`-layer module, six new browser step-views (one, `s11-first-run.html`, already exists as a static mockup), one new event-catalog file plus four existing placeholder events finally wired for real.

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

| Principle / section | Status | Why |
|---|---|---|
| I. Author/Judge separation | PASS | Every artifact approval this row performs (constitution FR-047, experience charter FR-080, design system FR-081) explicitly requires the engineer's own act; no model ever marks its own draft approved. |
| II. Every judge on the strongest model | PASS | FR-023 refuses to finish the models step without a judge bound to the strongest model checked so far — the same refusal-not-warning rule the constitution requires. |
| III. One lane per factory; sequential | PASS | Background model downloads (FR-021) and knowledge ingest (FR-061) are not competing lane units; first-run.md's own §9 describes ingest as running "on the lane" as the one active unit while the person's own non-lane choices (naming a goal, picking a step) proceed without contention. |
| IV. Model affinity | N/A | This row writes `tiers.yaml` once at setup; it introduces no swap-sequencing logic of its own. |
| V. A missing person never approves | PASS | Resumability (FR-002) preserves completed steps on interruption; it never infers or grants an approval from a closed browser or a crash — every approval in this row still requires a live, recorded act. |
| VI. Roadmap gate is human-only | PASS | FR-073 only opens the first Roadmap gate; the admit/approve decision itself stays outside this row's own scope, exactly as human-only as every other row's Roadmap gate. |
| VII. Everything is recorded | PASS, with a sequencing note | FR-090/091/092 cover step-completion, artifact-approval, and Spec-Kit events. Steps 1-2 (machine, models) necessarily happen before the workshop's own durable store exists (step 3 creates it) — research.md R8 resolves how their real, original choices still reach the record as its own opening entries, not a later, reconstructed backfill. |
| VIII. Local by default | PASS | FR-025/FR-026's equal-weighting is a presentation choice, not a default change — nothing is remote without an explicit, recorded pick naming the provider; the local-only path remains zero-egress. |
| IX. One committed state; loopback, authenticated front door | PASS | FR-001's loopback-only listener with a one-time session secret, reusing `#server/http.ts`'s existing authenticated-session mechanism (research.md R2), is exactly this principle's own requirement. |
| X. Knowledge is context, never authority | PASS | FR-060-063 never has the bootstrap wiki settle anything; it only informs later gates. |
| XI. A factory is portable | N/A | This row introduces no host-move or sleep logic. |
| XII. Workshops are sovereign | N/A | SETUP-8 ("team at setup") is explicitly out of scope (FR-099); no team-space act in this row settles anything. |
| Experience Charter / design system section | PASS | "Approved... by a person — the named experience owner, or a Decider" already permits the workshop-owner-as-Decider path this row's own Clarifications resolved to; no conflict. |

No violations requiring justification — the Complexity Tracking table below stays empty.

**Post-design re-check** (after Phase 1): `data-model.md` and `contracts/first-run.md` introduce nothing that changes the table above. The one principle that needed real design work — VII's "beginning with the very first step" against the mechanical fact that no store exists before step 3 creates one — is resolved by `setup.yaml` (data-model.md §1) plus research.md R8's own sequencing decision: real choices held in a plain file until a store exists, then committed as the record's own true opening entries, never reconstructed after the fact. Every new route in `contracts/first-run.md`'s own table dispatches through the same `checkRequest`/`startWebServer` pair Principle IX already requires, with no new authentication path. Still PASS throughout.

## Project Structure

### Documentation (this feature)

```text
specs/033-first-run/
├── plan.md              # This file (/speckit.plan command output)
├── research.md          # Phase 0 output (/speckit.plan command)
├── data-model.md        # Phase 1 output (/speckit.plan command)
├── quickstart.md        # Phase 1 output (/speckit.plan command)
├── contracts/           # Phase 1 output (/speckit.plan command)
└── tasks.md             # Phase 2 output (/speckit.tasks command - NOT created by /speckit.plan)
```

### Source Code (repository root)

```text
kiln/packages/
├── cli/src/
│   ├── main.ts                     # existing — gains two new dispatch lines (init, doctor)
│   ├── init-commands.ts            # NEW — `kiln init [--no-browser] [--step <name>]`
│   └── doctor-commands.ts          # NEW — `kiln doctor [--json]`
├── cli/tests/
│   ├── init-commands.test.ts       # NEW
│   └── doctor-commands.test.ts     # NEW
├── server/src/
│   ├── http.ts                     # existing — reused as-is for the setup listener's session mechanism
│   ├── supervisor/supervisor.ts    # existing — the precedent this row's own setup/registry.ts follows
│   └── setup/                      # NEW — the layer `cli` cannot reach `workshop` from directly
│       ├── machine.ts              #   kiln doctor's own measurements (os/child_process probes)
│       ├── models.ts               #   recommend/check/bind, local and remote-capable paths
│       ├── registry.ts             #   workshop + first-factory creation (calls #workshop/registry.ts, #workshop/worktree.ts)
│       ├── speckit.ts              #   .specify/ inspect/adopt/add (shells out to `specify`)
│       ├── artifacts.ts            #   constitution/charter/design-system draft+approve
│       ├── knowledge.ts            #   source proposal + ingest kickoff
│       ├── roadmap.ts              #   first-roadmap draft + Roadmap gate open
│       └── listener.ts             #   the separate, short-lived loopback server + its routes
│   └── tests/setup/*.test.ts       # NEW — one per module above
├── record/src/config/read.ts, schema.ts      # existing — found during implementation (`yaml` is restricted to
│                                              #   `record` by checks/boundaries.json): setup.yaml's read/write/check
│                                              #   (data-model.md §1) lives here, following the r38 team.yaml precedent,
│                                              #   not in a standalone server/setup/state.ts as first drafted above.
├── contracts/src/events/catalog/
│   ├── setup.ts                    # NEW — setup.step-completed (hyphenated — found during implementation), speckit.adopted, speckit.initialized, constitution.approved
│   └── experience.ts               # existing — charter.approved/amended, design-system.approved/amended flip to emitted: true
├── contracts/src/events/factory-log-map.ts   # existing — gains an entry per new event type
├── record/tests/support/examples.ts          # existing — gains an example per new event type
└── web/public/
    ├── s11-first-run.html          # existing (r57/r58) — wired to real setup state, not a fixture
    ├── s11-machine.html            # NEW — same visual pattern, step 1
    ├── s11-models.html             # NEW — step 2
    ├── s11-workshop-storage.html   # NEW — step 3
    ├── s11-knowledge.html          # NEW — step 5
    ├── s11-first-roadmap.html      # NEW — step 6
    └── data/s11-*.js               # existing fixture (s11-first-run) replaced by real data; new fixtures removed once wired
```

**Structure Decision**: Single project (this repository's own existing `kiln/packages/*` monorepo layout). No new package is created — `init`/`doctor` are two new files in the already-existing `cli` layer, and the setup orchestration they call lives in a new `setup/` subdirectory of the already-existing `server` layer, because `checks/boundaries.json` permits `server → workshop` but not `cli → workshop` directly (research.md R1). This mirrors the exact precedent `server/supervisor/supervisor.ts` already set for `workshop-commands.ts`.

## Complexity Tracking

*No violations — table intentionally left empty; the Constitution Check above found nothing to justify.*
