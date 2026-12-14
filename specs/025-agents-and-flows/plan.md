# Implementation Plan: Agents and flows

**Branch**: `025-agents-and-flows` | **Date**: 2026-12-14 | **Spec**: [spec.md](./spec.md)

**Input**: Feature specification from `/specs/025-agents-and-flows/spec.md`

## Summary

r26 fills a gap prior rows left deliberately open for it by name: `packages/contracts/src/flow/types.ts` and
`validate.ts` already carry `origin: "added"` and `after:` fields whose own doc-comments say "r26's" (research.md
R1) — the engine and the all-or-nothing checker were built generically from the start, and this row's real job is
the one thing that was still missing, the FILE LOADER that turns `kiln.config/gates/*.md` and `kiln.config/
flows/*.yaml` into the exact data shapes those modules already expect. `kiln check flow`'s own rule set gains
exactly one new fault it did not already have — a required gate missing from a matching flow (research.md R3) —
reusing the same all-or-nothing, every-fault-at-once discipline every other `validateFlow` rule already follows.
Per-feature flow choice turns out to need widening ONE narrow seam, not a new subsystem: `flowOf`'s closed
`"v1"|"v2"` lookup and `durable/src/gate/flow.ts`'s matching hardcoded check (research.md R5) become a small
`FlowRef` union that falls through to the existing lookup unchanged for every built-in case. The judge try-run
requirement (CFG-7, the one genuinely new piece of enforcement this row adds to an EXISTING role file mechanism
r17 already shipped) reuses `workers/src/conversation.ts`'s own existing split between "run the conversation" and
"commit it to a real gate" (research.md R7) — a try-run is simply the first half run alone, which is also what
makes "changes nothing about the feature it runs against" (FR-032) nearly free rather than something that needs a
sandboxed fork of the walk engine. The Agents screen (S12) is built the exact way S1 and S2 already are — there is
no framework or router to extend, only `packages/web/public/index.html`'s own single static file and
`server/src/*.ts`'s own flat read-model-per-screen pattern (research.md R10), so this row adds one more section
and one more route rather than inventing anything new.

**Three calls resolved by this author, not the user, flagged in spec.md's own Clarifications and repeated here**:
(1) S12 "Agents" is built, read-only, with a try-run action; S13 "Flows" stays unclaimed — gates and flows are
inspected through `kiln check flow` and the CLI. (2) Team-required gates get their ENFORCEMENT mechanism now
(research.md R2/R3, scoped to one workshop); the cross-workshop team quorum FLOW-9 ultimately describes stays
r38/r39's job, unreachable before team space exists. (3) CFG-2's layering requirement needs no further work here
— `kiln.config/` has lived strictly per workshop since r17 with no team floor above it yet to be stricter than.

## Technical Context

**Language/Version**: TypeScript on Node.js (ESM, subpath `imports`) — no new top-level package and no new
`imports` map entry; every change lands inside an EXISTING package's own entry (`contracts`, `record`, `durable`,
`cli`, `server`, `web`).

**Primary Dependencies**: none new. Gate files are markdown with YAML frontmatter — the SAME `js-yaml`/frontmatter
parsing idiom `record/src/config/read.ts` already uses for `kiln.config/agents/*.md` (r17); flow files are plain
YAML, the same library already a dependency for `tiers.yaml`/`models.yaml`.

**Storage**: `kiln.config/gates/*.md` and `kiln.config/flows/*.yaml` are new, hand-edited files, read the same way
every other `kiln.config/` file already is — no store, no database. Try-run records (data-model.md §4) live in
the workshop's own `kiln.host/` store and event log, both already built by r25; no new storage technology, one new
event type (`agent.try_run`) in an existing catalog file.

**Testing**: `node --test`, the same per-package `tests/` layout as every existing package. New fixtures: a
throwaway `kiln.config/gates/` + `flows/` tree (for the loader and `validateFlow`'s new rule, mirroring
`checks/tests/flow-negative.ts`'s own "one deliberately invalid flow per rule" idiom); a throwaway factory store
with at least one already-merged feature (for try-run replay tests, reusing the same `Factory`-fixture helper
`durable` tests already share).

**Target Platform**: unchanged — a single workstation, one factory, optionally alongside r25's own workshop
supervisor for try-run records; this row introduces no second process of its own.

**Project Type**: existing TypeScript monorepo (`kiln/packages/*`) — no new package. Targeted extensions to
`contracts` (two additive type fields, one new fault code, one new event), `record` (one new file loader, one
widened `FlowRoster` computation), `durable` (one widened lookup function), `cli` (one new command, `gates try`;
one new pre-check inside the existing `--apply` path), `server` (one new read-model file and route), `web` (one
new `<section>` in the existing single HTML file).

**Performance Goals**: none numeric, same as every prior row. A try-run's own latency is bounded by the SAME
real-worker conversation cost any live gate already has — this row adds no new model call shape, only a new way
to invoke an existing one without committing its result.

**Constraints**: a try-run MUST commit nothing to the feature it replays (FR-032, constitution IX's "one
committed state" read the strict way: a try-run is explicitly NOT a second source of truth about that feature,
and is never read as one). A workshop with no gate or flow files configured MUST see zero behavioural difference
(FR-062) — every new check, loader, and lookup path is reached only when a file actually exists to trigger it.

**Scale/Scope**: one workshop, any number of added gates and flows a person chooses to write by hand — no limit
this row enforces beyond what `validateFlow`'s own cycle/placement checks already catch.

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-checked after Phase 1 design — no violation found either pass.*

| Principle | How this row keeps it |
|---|---|
| **I** — author/judge separation | Untouched for added gates: an added gate's `author` and `judges` are different roles by the same `kiln check flow` rule a built-in gate's roles already pass through (`flow-judge-not-judge`, existing). A try-run never lets a role judge its own artifact either — it replays the SAME author/judge split a live gate already enforces (research.md R7), never a shortcut around it. |
| **II** — every judge runs on the strongest model | Reinforced, not relaxed: an added gate's judge is checked against the SAME strongest-tier rule (`checkJudgeTier`) a built-in gate's judge already is, via the widened `FlowRoster` (research.md R11) — without that widening, a custom judge could silently escape this principle, which is exactly why R11 is in this plan rather than left for later. |
| **III** — one lane per factory, sequential inside it | Not implicated: a try-run is explicitly ungated and commits nothing, so it never competes for the factory's own lane the way a real gate's conversation does — it still uses the SAME conversation machinery, but outside the walk's own exclusivity, since nothing it produces is ever committed back into that walk. |
| **IV** — model affinity is the cost lever | Not implicated: a try-run's own model call uses whatever tier the role it replays is already bound to — no new affinity rule, no new swap behaviour. |
| **V** — a missing person never approves | Reinforced for judges: a judge version with no try-run is REFUSED at the configuration-change moment, never silently "applies by default until someone notices" (research.md R8) — the same "nothing inferred from absence" discipline this principle already states, applied to a new kind of absence (a missing try-run) this row introduces. |
| **VI** — the Roadmap gate is human-only, always | Untouched and reinforced: the per-feature flow CHOICE (FLOW-6) is decided by the person deciding the Roadmap gate, same as every other choice gate already makes; no added gate may ever be an arming point (FR-011, `flow-arming-added-gate`, already enforced by `validateFlow` per research.md R1), so delegation's own reach is never widened by anything this row adds. |
| **VII** — everything is recorded | Every gate event for a pinned feature now also carries its `FlowRef` and gate version (FR-023); every try-run commits its own event (`agent.try_run`, research.md R9); every added gate stays a durable task settled only by a committed move, recorded exactly as a built-in gate's own events already are (FR-005). |
| **VIII** — local by default | Not implicated: no new egress of any kind — a try-run calls the SAME local model a real gate's conversation already would. |
| **IX** — one committed state; the front door is never a source of truth | A try-run's own record lives ONLY in the workshop's own store, never the feature's (FR-032) — it is explicitly not a second source of truth about that feature; the Agents screen (S12) reads projections exactly as S1/S2 already do, deciding nothing itself. |
| **X** — knowledge is context, never authority | Not implicated: no wiki page, no knowledge citation changes; a try-run's brief is evidence a person reads, never something that settles a gate on its own. |
| **XI** — a factory is portable | Not implicated: no change to how a factory's own state or record works; `FlowRef` travels with the feature's own record exactly as every other field already does when a factory moves (out of scope regardless — r37). |
| **XII** — workshops are sovereign | Reinforced by the Clarifications' own scoping: "team-required" in this row means required WITHIN one workshop's own configured flows (research.md R2) — no act from outside the owning workshop can require, add, or validate a gate for it; the cross-workshop team quorum stays entirely unbuilt until r38/r39. |

No violation requires an entry in Complexity Tracking: every new field, function, and file this row adds slots
into a seam a prior row already left open for it by name (research.md R1, R5), rather than introducing an
unplanned abstraction.

## Project Structure

### Documentation (this feature)

```text
specs/025-agents-and-flows/
├── plan.md                              # this file
├── research.md                          # Phase 0 output
├── data-model.md                        # Phase 1 output
├── contracts/                           # Phase 1 output
│   ├── gate-and-flow-files.md
│   ├── judge-try-runs.md
│   └── agents-screen.md
├── quickstart.md                        # Phase 1 output
├── checklists/requirements.md           # from /speckit-specify
└── tasks.md                             # Phase 2 output (/speckit-tasks — not produced by this command)
```

### Source Code (repository root: `kiln/`)

```text
kiln.config/
├── gates/                               # NEW, optional: added gate definitions (data-model.md §1)
└── flows/                               # NEW, optional: flow definitions (data-model.md §2)

kiln/packages/
├── contracts/src/
│   ├── flow/
│   │   ├── types.ts                     # EXTENDED: GateDefinition gains teamRequired?; new DiffFacts (data-model.md §6)
│   │   ├── validate.ts                  # EXTENDED: one new rule, flow-required-gate-missing (research.md R3)
│   │   ├── applies.ts                   # EXTENDED: diff-facts evaluation alongside the existing three UI-review facts (research.md R4)
│   │   └── diff-facts.ts                # NEW: the real, deterministic git-diff check behind DiffFacts (research.md R4)
│   └── events/catalog/
│       └── config.ts                    # EXTENDED: "agent.try_run" added beside "agent.version-changed" (research.md R9)
├── record/src/config/
│   ├── flow-files.ts                    # NEW: the gate/flow file loader (research.md R1)
│   └── check.ts                         # EXTENDED: flowRoster passed to checkConfig now unions loaded custom flows' roles (research.md R11)
├── durable/src/
│   ├── gate/
│   │   └── flow.ts                      # EXTENDED: vocabularyOf/noteRequiredOf resolve a FlowRef, not just "v1"|"v2" (research.md R5)
│   └── walk/
│       └── input.ts                     # EXTENDED: carries a feature's own FlowRef (data-model.md §3)
├── workers/src/
│   └── conversation.ts                  # UNCHANGED: reused as-is in replay mode (research.md R7)
├── cli/src/
│   ├── gate-try-commands.ts             # NEW: `kiln gates try <gate> --on <feature>` (contracts/judge-try-runs.md)
│   └── config-commands.ts               # EXTENDED: --apply's pre-check refuses an untried judge-version bump (research.md R8)
├── server/src/
│   ├── agents.ts                        # NEW: the Agents screen's read model (data-model.md §5, contracts/agents-screen.md)
│   └── http.ts                          # EXTENDED: one new route for agents.ts
└── web/public/
    └── index.html                       # EXTENDED: one new <section aria-label="Agents"> (research.md R10)
```

**Structure Decision**: no new package. Every file above either extends an existing module along a seam a prior
row already reserved for it (`origin: "added"`, `after:`, the `FlowRef`-shaped gap in `flowOf`) or adds a new,
small file inside a package that already owns that concern (`contracts/flow/`, `record/config/`, `cli/`,
`server/`). The single-HTML-file front end gets exactly one more section, following S1/S2's own precedent rather
than introducing a framework for the first time at S12.

## Complexity Tracking

> No entries: the Constitution Check above found no violation requiring justification — every extension point
> this row uses was already reserved, by name, for it (research.md R1, R5).
