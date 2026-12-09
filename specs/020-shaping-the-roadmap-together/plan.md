# Implementation Plan: Shaping the roadmap together

**Branch**: `020-shaping-the-roadmap-together` | **Date**: 2026-12-08 | **Spec**: [spec.md](./spec.md)

**Input**: Feature specification from `/specs/020-shaping-the-roadmap-together/spec.md`

## Summary

r22 turns the Roadmap gate's own long-standing placeholder (`evidence.proposal = "not yet available"`, `full-brief.ts:180`) into a real, decided artifact: a per-factory roadmap brief the planner reads first, a shaping session built from r18's existing one-shot planner steps, direct edits and pins the planner can only ever propose against (never silently apply), versioned, checked snapshots, and a Roadmap gate whose brief names one specific version and whose approve is refused if that version has since gone stale — exactly r20's own stateVersion discipline, applied to gate0 for the first time. The single consequential finding this plan is built around (research.md R1): **`specs/ROADMAP.md` the git-tracked file is never touched by this row.** r18's own `kiln.draft-target` document is explicitly commented as "a MUTABLE stand-in for 'wherever an engineer's row actually lives'... This row never wires a proposal's target into a real gate's brief or `specs/ROADMAP.md`" — this row gives that stand-in its first real referent, a NEW roadmap-row document family living entirely inside Pi Durable's own store. Reconciling an approved version into the actual, git-committed `specs/ROADMAP.md` stays the same manual, human/build transcription step every roadmap decision this program has ever recorded already goes through. `checkDraft`, `DraftProposal`/`decideProposal`, `schedulePlannerUnit`/`draftFromUnitOutput`, and the four record-answered question templates (all r18) are reused completely unmodified; this row's only new logic folds pins into the snapshot those functions are called with. No new top-level package, no new runtime dependency.

## Technical Context

**Language/Version**: TypeScript on Node.js (ESM, subpath `imports` — `#durable/*`, `#contracts/*`, `#director/*`, `#server/*`, `#cli/*` — exactly as every existing package; no new language or runtime).

**Primary Dependencies**: none new. This row extends `contracts`, `durable`, `director`, `record`, `cli`, `server`, `web` — the same packages r18-r21 already touch. No new runtime dependency; the planner's own model call is the existing `schedulePlannerUnit`/`kiln.unit` mechanism (r18), unchanged.

**Storage**: Pi Durable's own document/event store, reached only through `Services`/`Tx` (constitution IX) — two new document families (`kiln.roadmap-row`, `kiln.roadmap-version`; data-model.md §1, §3), zero new ones for proposals or checks (`kiln.draft`/`kiln.draft-target`, r18, reused verbatim against a real referent for the first time — research.md R1, R4). `specs/ROADMAP.md` (a git file, never a store document) is explicitly out of this row's write path (research.md R1).

**Testing**: `node --test` (`kiln/tests/run.ts`), same per-package `tests/` layout as r19-r21. A negative suite for `checkDraft`'s existing three fault rules, now exercised with a pinned row folded into `rowOwner`, proves R3's reuse is real rather than assumed; journey coverage is tested against the experience charter's actual, current text (no fixture charter needed — the real file already has journey `J3` with the exact step ids this row's acceptance scenarios cite).

**Target Platform**: a single workstation's loopback web server plus the `kiln` CLI, unchanged from r19-r21.

**Project Type**: existing TypeScript monorepo (`kiln/packages/*`) — this row adds no new top-level package; its own new modules live under `durable/src/roadmap/` (new directory, mirroring r21's own `gate/delegation.ts` precedent of a new module inside an existing package rather than a new package).

**Performance Goals**: none numeric — the PRD names no latency SLA for this row (DIR-7 is a Must on correctness/guarantees, not speed; EXP-5 is explicitly "deterministic, never blocking").

**Constraints**: `checkDraft` (`director/src/checks.ts`) and `decideProposal`/`kiln.draft-target` (`durable/src/record/proposal.ts`) MUST NOT be modified — every new fault or guarantee this row needs is produced by feeding those existing, already-tested functions a snapshot/target that now has real content, never by changing their own code (research.md R3, R4). `gate/move.ts`'s existing staleness refusal (r20, WEB-6) MUST NOT gain a second, roadmap-specific code path — gate0's own staleness MUST work through the SAME `stateVersion`/`liveFactsOf` pipeline every other gate already uses (research.md R2).

**Scale/Scope**: single workshop, single factory (unchanged); a shaping session has no concurrency concern beyond r17's own existing "single person, no permissions system" assumption, continued unchanged.

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

| Principle | How this row keeps it |
|---|---|
| **I** — author/judge separation; the planner drafts, the engineer decides | A planner's proposed change to a pinned or person-owned roadmap row is recorded ONLY as a `DraftProposal` (r18, unmodified) — it never takes effect until the engineer's own accept. A direct edit is always the engineer's own command, never inferred from a planner step. |
| **VI** — the Roadmap gate is human-only, always | `kiln.roadmap`'s own `delegable: "never"` (r14/r21, unchanged) already makes arming gate0 structurally impossible; this row adds no path around it. Approving gate0 is still a person's own move through `submitMove`/`gate/move.ts`, unmodified beyond R2's `liveFactsOf` extension — a planner's drafted roadmap-proposal is never itself a move, and accepting its proposals never settles the gate by itself (FR-023, r18, still true). |
| **V** — nothing is ever inferred from absence; a missing person never approves | A version with pending proposals is still approved only by an EXPLICIT person's move (FR-045) — the pending proposals are not silently resolved either way, they simply stay pending; absence of a decision on them never becomes an implicit accept or reject. |
| **VII** — everything is recorded | `roadmap.planner-asked`, `roadmap.synthesis-answered`, `roadmap.alternative-requested` are each their own catalog event, never folded into or indistinguishable from a `director.draft-created`/`director.proposal-decided` they sit alongside. |
| **VIII** — local by default; every connection beyond loopback authenticated | No new egress of any kind; every new web route is loopback-only, behind the same `X-Kiln-Secret` session check every existing route already enforces. |
| **IX** — one committed state; the front door is never a source of truth | Every new document is read fresh on every render; the browser's new S7 controls are new callers of the SAME channel-op pattern r19-r21 established (`proposal.decide` already exists as a channel op since r18 — reused, not duplicated), never a second intake. |
| **X** — knowledge is context, never authority | Not touched — the knowledge index stays empty (r18's own decision, continued); journey coverage reads the experience charter directly, never a knowledge lookup. |

No violation requires an entry in Complexity Tracking.

## Project Structure

### Documentation (this feature)

```text
specs/020-shaping-the-roadmap-together/
├── plan.md                              # this file
├── research.md                          # Phase 0 output
├── data-model.md                        # Phase 1 output
├── contracts/                           # Phase 1 output
│   ├── roadmap-brief-and-rows.md
│   ├── shaping-session.md
│   ├── versions-and-journey-coverage.md
│   └── gate0-binding.md
├── quickstart.md                        # Phase 1 output
├── checklists/requirements.md           # from /speckit-specify + /speckit-clarify
└── tasks.md                             # Phase 2 output (/speckit-tasks — not produced by this command)
```

### Source Code (repository root: `kiln/`)

```text
kiln/packages/
├── contracts/src/
│   └── events/catalog/
│       └── roadmap.ts                   # NEW: roadmap.planner-asked, roadmap.synthesis-answered, roadmap.alternative-requested
├── durable/src/
│   ├── types.ts                         # EXTENDED: RoadmapRowDocData, RoadmapVersionDocData, JourneyCoverageEntry (data-model.md §1, §3, §5)
│   ├── store.ts                         # EXTENDED: DocName gains "kiln.roadmap-row", "kiln.roadmap-version"
│   ├── roadmap/                         # NEW directory (mirrors r21's gate/delegation.ts precedent)
│   │   ├── rows.ts                      # NEW: editRoadmapRow (contract: roadmap-brief-and-rows.md)
│   │   ├── versions.ts                  # NEW: produceVersion (checkDraft-calling wrapper), diffVersions
│   │   ├── coverage.ts                  # NEW: computeCoverage (contract: versions-and-journey-coverage.md, research.md R9)
│   │   └── brief.ts                     # NEW: roadmap-brief.md read/write, delegating validation to record/config
│   ├── walk/full-brief.ts               # EXTENDED: liveFactsOf's gate0 branch (research.md R2); assembleBrief's existing gate0 branch (evidence.proposal/coverage, replacing "not yet available")
│   ├── record/proposal.ts               # READ, UNCHANGED: decideProposal/kiln.draft-target reused verbatim against real `roadmap-row:<id>` targets
│   ├── channel/{protocol,server,client}.ts   # EXTENDED: + roadmap.brief.edit, roadmap.row.edit, roadmap.ask-planner, roadmap.ask, roadmap.alternative ops (`proposal.decide`, r18, reused unmodified)
│   └── factory.ts                       # EXTENDED: wires the new ops' real implementations into serve()
├── director/src/
│   ├── planner.ts                       # READ, UNCHANGED: schedulePlannerUnit/draftFromUnitOutput reused verbatim for roadmap-proposal drafts
│   ├── checks.ts                        # READ, UNCHANGED: checkDraft reused verbatim (research.md R3) — this row never edits this file
│   ├── questions.ts                     # READ, UNCHANGED: answerQuestion reused verbatim (research.md R6)
│   └── store.ts                         # EXTENDED: + commitPlannerAsked/commitSynthesisAnswered, alongside the existing commitDraftCreated/commitDraftChecked, same CommandApi.run pattern
├── record/src/config/
│   └── schema.ts (or an added sibling)  # EXTENDED: roadmap-brief.md's shape validated through the same checkRole-style discipline (research.md R8)
├── cli/src/
│   ├── roadmap-commands.ts              # NEW: `kiln roadmap brief edit`, `row add/edit/pin`, `shape ask-planner/alternative`, `ask`, `proposal accept/reject` (delegates to proposal.decide), `version diff`, + matching POST routes
│   └── roadmap-usage.ts                 # NEW: usage text for the new subcommands
├── server/src/
│   └── read-model.ts                    # EXTENDED: S7 "Roadmap" projections (brief, rows, versions, coverage) for the browser
└── web/public/
    └── index.html                       # EXTENDED: S7 Roadmap screen — regions R1 Page header, R2 Your inputs, R3 The planner asks, R4 The roadmap shaped together, R5 Journey coverage, R8 Moves (R6 Flow per feature, R7 How the factory runs are read-only projections this row surfaces, not computes — spec Assumptions)
```

**Structure Decision**: continue r19-r21's structure exactly — one owner process, one web server inside it, one static page serving every in-scope region, one thin CLI layer that only ever talks to the owner's channel. This row's new work is new *modules* inside existing packages (`durable/src/roadmap/*`, two new CLI files), never a new package, a new server process, or a second storage layer.

## Complexity Tracking

> No entries: the Constitution Check above found no violation requiring justification.
