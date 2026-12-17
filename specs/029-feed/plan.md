# Implementation Plan: The Feed

**Branch**: `029-feed` | **Date**: 2026-12-17 | **Spec**: [spec.md](./spec.md)

**Input**: Feature specification from `/specs/029-feed/spec.md`

## Summary

A person can give KILN anything — text, a link, a screenshot, a file, a voice note, a ticket reference, a
folder — from the web front door's "Feed KILN" action or the CLI's new `kiln feed`, kept exactly as given. A
workshop-level sorting unit (the exact same `kiln.unit` scheduling precedent r23/r24's wiki keeper and r18/r22's
roadmap planner already use) drafts a labelled, checked proposal naming which of a closed set of destinations
the item could go to; a person's own recorded choice is the only thing with any real effect (research.md R1).
Feed items, their drafts, and their routings are new, workshop-level, non-factory state — a plain SQLite
extension of the exact same `WorkshopStore` r25/r27 already built for the factory registry and health signals,
with matching `feed.*` events appended to the same workshop-level `events.jsonl` the registry and health
telemetry already write to (research.md R2). Two of the five real destinations need small, new, narrowly-scoped
mechanisms with no existing equivalent — an additive "gate evidence" fact attached to a named open gate's own
brief (research.md R3), and a new `"worth-knowing"` Needs-you entry for a "suggestion" to the constitution,
charter, or design system's one owner (research.md R4). The other three destinations are thin reuses of
already-real mechanisms: a new, labelled line in the roadmap brief's existing `pointers` field (research.md R5),
the existing keeper-unit round trip for a knowledge page (research.md R1), and the existing `inputs: string[]`
field for a question held for a step (research.md R1). The web front door's existing, fixture-backed S19 Feed
screen (r57) is wired to this row's own real data without any markup change (research.md R6/R7 cover the
scope-downs this wiring accepts: no OCR/transcription extraction, no editor capture).

**Three calls resolved by this author, not the user, flagged here and in spec.md's own Clarifications**: (1)
gate evidence and suggestion are built as new, narrow, additive mechanisms rather than dropped from the closed
list (research.md R3/R4); (2) OCR/transcription extraction is out of scope — every kind is still captured and
stored untouched, but only zero-new-dependency text extraction is attempted (research.md R6); (3) editor capture
is deferred — no editor-integration seam exists anywhere in this codebase to extend (research.md R7).

## Technical Context

**Language/Version**: TypeScript, this codebase's existing `packages/workshop`/`packages/knowledge`/`packages/
director`/`packages/cli`/`packages/web` conventions throughout. No new language or runtime.

**Primary Dependencies**: none new. `node:sqlite` (via `openGuardedSqlite`, already used by `WorkshopStore`),
`#durable/record/simple-log.ts`'s `appendEvent` (already used by `registry.ts`/`health-telemetry.ts`), the
existing `kiln.unit` task-scheduling primitive and `findSecretLike` secret matcher — all already pinned and
already used elsewhere in this codebase for structurally identical jobs (research.md R1/R2/R6).

**Storage**: a new set of tables inside the SAME `workshop.sqlite` `WorkshopStore` already opens per host
(`packages/workshop/src/store.ts`) — `feed_item`, `feed_proposal`, `feed_routing` — plus the item's own raw
content, stored as files under `<hostDir>/feed/<itemId>/`, outside SQLite (data-model.md §1-3). A matching
`feed.*` event is appended to the SAME `events.jsonl` the registry and health telemetry already write to
(research.md R2). No change to any factory's own durable Pi store — Feed items are workshop-level, never part
of what a factory's own store holds or takes with it when moved (constitution Principle XI).

**Testing**: `node --test`, in new test files under `kiln/packages/workshop/tests/` (the `feed` store/event
round trip, mirroring `packages/workshop/tests/store-health.test.ts`'s own shape) and `kiln/packages/cli/tests/`
(a real `kiln feed` CLI round trip and the web front door's own real-data S19 Feed wiring, mirroring
`frontend-serving.test.ts`'s own real-process style). Existing suites (`store-health.test.ts`, `registry.test.ts`,
the roadmap/gate/knowledge suites touched by the three new destination mechanisms) are re-run unmodified to
confirm no existing behavior changed.

**Target Platform**: the same single-host workshop process (`kiln owner`) every other workshop-level mechanism
(health, registry, overlap) already runs inside — no new process, no new server.

**Project Type**: existing TypeScript monorepo (`kiln/packages/*`); no new package. Changes are contained in
`packages/workshop` (new `feed.ts`/`feed-store.ts`, extending `store.ts`'s schema), `packages/director` or a new
small module for the sorting unit's scheduling (mirroring `keeper.ts`'s own shape), `packages/durable/src/gate`
(the new gate-evidence fact), `packages/durable/src/types.ts` + wherever `NeedsYouItem` is assembled (the new
`worth-knowing` source), `packages/cli` (new `feed-commands.ts`, main.ts dispatch), and `packages/web/public`
(wiring `s19-feed.html`'s existing data-source module, plus the shared frame's "Feed KILN" action).

**Performance Goals**: none numeric — the Feed's own volume is one person's own casual use, not a throughput
target; sorting already inherits the keeper/planner's own unbounded-but-generous unit-settlement timeout
(research.md R1).

**Constraints**: no screen's own markup is rebuilt (r57 FR-014) — only `s19-feed.html`'s existing data-source
module changes, plus the shared frame markup already present on all 20 screens gains a real "Feed KILN" action
handler. No new pinned dependency (FR-052). No team-aware owner routing (FR-051). No editor integration
(FR-053). No change to any factory's own durable store or event stream — Feed stays workshop-level throughout
(constitution Principle XI).

**Scale/Scope**: one new workshop-level module area (`packages/workshop/src/feed*.ts`, ~3 new SQLite tables, ~5
new event types), one new CLI command, two small additive mechanisms inside existing packages (gate evidence,
Needs-you suggestion), one existing screen rewired to real data, zero screens rebuilt.

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-checked after Phase 1 design — no violation found either pass.*

| Principle | How this row keeps it |
|---|---|
| **I** — author/judge separation | **Reinforced.** The sorting unit only ever drafts a proposal (F4); it never approves, judges, or decides anything — routing is exclusively a person's own act (FR-020). No model here ever judges its own or anyone else's work. |
| **II** — every judge runs on the strongest model | **Reinforced, not weakened.** A fed item routed as "gate evidence" is cited by an *existing* gate's own judge only because a person explicitly routed it there (FR-022) — the same independence rule (a standing hint is never a producer) `kiln.evidence` already honors; this row adds no new judge role and loosens no existing one. |
| **III** — one lane per factory, sequential inside it | **N/A to any factory lane.** The sorting unit is workshop-level (`{kind: "factory"}`-owner `needsLane: true`, the SAME precedent the keeper/planner already use, research.md R1) — it is not a step of any one feature's own lane and does not compete with a factory's own sequential work. |
| **IV** — model affinity | Not implicated: sorting reuses the existing model-tier-binding mechanism (`keeper.ts`'s own `model`/`workspace` parameters) rather than inventing a new one. **N/A.** |
| **V** — a missing person never approves | **Reinforced.** Every destination's real effect happens only on a person's own explicit choice (FR-020); an absent person simply leaves the item `waiting` forever — nothing auto-approves or times out (F5, the-feed.md). |
| **VI** — the Roadmap gate is human-only | **Reinforced.** "Roadmap input" only adds a labelled pointer to the brief (FR-021) — the roadmap itself is still shaped and decided exclusively at the Roadmap gate, by the engineer. |
| **VII** — everything is recorded | **Directly implicated — resolved.** Every capture, sort, sort-failure, route, and un-route commits its own `feed.*` event to the workshop-level `events.jsonl`, the SAME append-only log mechanism `workshop.factory-registered`/`health.signal-raised` already use (research.md R2) — naming its own actor, immutable, exactly like every other committed event. |
| **VIII** — local by default | **Reinforced.** Capture and storage are local to the one host; sorting follows the existing egress policy (local-only vs. hybrid, same as the keeper); a secret-marked item is never sent to a cloud model (FR-003). |
| **IX** — one committed state; surfaces driven by events | **Directly implicated — resolved.** A Feed item's own lifecycle state (`waiting`/`could not be sorted`/routed per-destination) is read from the `feed_item`/`feed_proposal`/`feed_routing` SQLite tables, which are themselves written only alongside a committed `feed.*` event (research.md R2, the exact same discipline `health-telemetry.ts` already uses for health signals) — never a surface with state the event log disagrees with. |
| **X** — knowledge is context, never authority | **Reinforced.** A knowledge page drafted from a fed item is labelled as filed from a person (FR-023); a suggestion never changes its target foundation by itself (FR-025); gate evidence is explicitly only ever context a judge may cite, never a requirement (FR-022). |
| **XI** — a factory is portable | **Directly implicated — resolved.** Feed items live entirely in the workshop's own store (`workshop.sqlite`/`events.jsonl`), never inside any one factory's own durable Pi store — moving a factory to another host neither carries along nor orphans any Feed item, because none was ever part of that factory's own store to begin with. |
| **XII** — workshops are sovereign | **Reinforced.** A fed item is personal to its own workshop by default (F8) — nothing in this row shares an item across workshops; that stays row r54's own, explicit, opt-in "share to the team" act. |

No violation requires an entry in Complexity Tracking: every new mechanism (the SQLite tables, the event
appends, the two new additive facts) follows an existing, already-built precedent in this exact codebase
(research.md R1-R5) — nothing here invents a genuinely new architectural pattern.

## Project Structure

### Documentation (this feature)

```text
specs/029-feed/
├── plan.md                              # this file
├── research.md                          # Phase 0 output
├── data-model.md                        # Phase 1 output
├── contracts/                           # Phase 1 output
│   └── feed.md
├── quickstart.md                        # Phase 1 output
├── checklists/requirements.md           # from /speckit-specify
└── tasks.md                             # Phase 2 output (/speckit-tasks — not produced by this command)
```

### Source Code (repository root: `kiln/`)

```text
kiln/packages/workshop/
├── src/
│   ├── store.ts                        # EXTENDED: feed_item/feed_proposal/feed_routing tables (data-model.md §1-3)
│   └── feed-events.ts                  # NEW: capture/sort/route/unroute wrappers committing feed.* events
│                                        #   (mirrors health-telemetry.ts's own store+appendEvent wrapper shape)
└── tests/
    └── feed.test.ts                    # NEW: capture/sort/route/unroute round trip against a real WorkshopStore

kiln/packages/workshop/src/feed-sort.ts  # NEW: schedules the sorting kiln.unit (mirrors knowledge/src/keeper.ts),
                                         #   checks its output against the closed destination list (FR-012)

kiln/packages/durable/src/gate/
└── feed-evidence.ts                    # NEW: the additive "gate evidence" fact (research.md R3), append-only,
                                         #   surfaced in that gate's own brief, never replacing a prior one

kiln/packages/durable/src/
└── types.ts                            # EXTENDED: NeedsYouItem gains the "worth-knowing" suggestion source
                                         #   wherever Needs-you is assembled (research.md R4)

kiln/packages/director/src/roadmap/
└── session.ts                          # EXTENDED: a feed-routed "roadmap input" appends one labelled entry
                                         #   to the existing pointers field (research.md R5) — no schema change

kiln/packages/cli/
├── src/
│   └── feed-commands.ts                # NEW: `kiln feed "text" | ./file | <piped input>`, channel-only like
│                                        #   wiki-commands.ts/roadmap-commands.ts; dispatched from main.ts
└── tests/
    └── feed-cli.test.ts                # NEW: a real kiln feed round trip against a real workshop

kiln/packages/web/public/
├── s19-feed.html                       # UNCHANGED markup — only its own data-source module is rewired
├── data/s19-feed.js                    # REPLACED by a real data-source module for this row's own closed-list
│                                        #   proposals; r54-owned proposals (feature candidate, keep as note)
│                                        #   stay visually present, non-functional (FR-041)
└── shared.js (or equivalent frame script) # EXTENDED: the "Feed KILN" action, reachable from every screen's frame
```

**Structure Decision**: no new package. The change spans `workshop` (the new storage/event substrate),
`durable` (the two small new additive mechanisms), `director` (the roadmap-pointer reuse), `cli` (the new
command), and `web` (wiring an already-approved screen) — each an incremental extension of an already-real
module, never a new architectural layer. `packages/knowledge` is read, not modified (the sorting unit reuses
its keeper-unit scheduling shape by pattern, not by importing `keeper.ts` itself, since the Feed's sorting unit
is workshop-level while the keeper's is factory-scoped — confirmed during Phase 0 research, data-model.md §4).

## Complexity Tracking

*No violations — table intentionally empty.*
