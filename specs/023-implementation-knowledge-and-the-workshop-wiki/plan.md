# Implementation Plan: Implementation knowledge and the workshop wiki

**Branch**: `023-implementation-knowledge-and-the-workshop-wiki` | **Date**: 2026-12-10 | **Spec**: [spec.md](./spec.md)

**Input**: Feature specification from `/specs/023-implementation-knowledge-and-the-workshop-wiki/spec.md`

## Summary

r24 gives a factory's own wiki (r23) two things it does not yet have: knowledge the factory writes about *itself*
as it builds, and a second wiki the whole workshop shares. Both reuse r23's own mechanism almost entirely rather
than inventing a second one. A gate's own implementation digest and a feature's growing story are both an
ordinary `runIngest` call (research.md R4) — the keeper's own prompt, not new orchestration code, decides which
page type (feature story, technical overview, explainer, how-to) a given gate's digest should touch. The one
genuinely new mechanism is **how** that ingest gets scheduled automatically: `durable/src/record/consumer.ts`'s
already-general `Consumer` interface, registered on the factory's own backbone exactly where
`cli/src/gate-commands.ts` already registers the read-model consumer today (research.md R5) — no new
walk-engine hook, no invented idle-polling. The SAME mechanism, filtered on a different, already-committed event
set, captures learnings the instant they happen (research.md R6). A reference page is the one page type that is
never a keeper conversation — deterministic, model-free code, the same KIND of thing `lint.ts`'s own mechanical
checks already are (research.md R8). Drift and code-grounded-claims checking need one genuinely new capability:
a read-only git seam into the repository `knowledge` itself lives in, which nothing in this codebase has ever
needed before now (research.md R9). The workshop wiki (KNOW-6) is a second, separate git vault — reusing
`vault.ts`/`lint.ts` completely unmodified (research.md R2) — whose own events still land in the one Pi Durable
record every other event already lives in, since no second, genuinely separate store exists anywhere yet
(research.md R3); `packages/workshop`, a pre-declared but unrelated boundary, is left untouched for r25
(research.md R1).

## Technical Context

**Language/Version**: TypeScript on Node.js (ESM, subpath `imports`) — no new entry to `kiln/package.json`'s
`imports` map; this row adds no new top-level package, only new modules inside the EXISTING `#knowledge/*` entry.

**Primary Dependencies**: none new. The one new git seam (research.md R9) shells to the system's own `git`
binary exactly as `vault.ts` already does (r23 research.md R7) — a second call site of the SAME pattern, bound
to a different working directory, never a new npm dependency.

**Storage**: the SAME single Pi Durable record every other event already lives in (research.md R3) — no second
event-sourced store; a SECOND, separate git repository at `knowledge/workshop/` for the workshop wiki's own
content (research.md R2), alongside the existing `knowledge/factory/`.

**Testing**: `node --test`, the same per-package `tests/` layout as every existing package. New fixtures: a
throwaway KILN-shaped git history (for the code-citation seam's drift check, research.md R9), a fake `Consumer`
delivery batch (for the digest/learning consumer, research.md R5/R6, mirroring `director/tests/planner.test.ts`'s
own `fakeWorkers` precedent `knowledge/tests/ingest.test.ts` already follows), and a second throwaway vault (for
every workshop-wiki test, research.md R2 — the SAME vault-creation helper `ingest.test.ts` already uses, called
twice).

**Target Platform**: unchanged from r19-r23 — a single workstation's loopback web server plus the `kiln` CLI;
per this row's own Assumption (following r23's Clarification 4 precedent), the browser is untouched.

**Project Type**: existing TypeScript monorepo (`kiln/packages/*`) — this row's work lives entirely inside the
EXISTING `packages/knowledge/` (new modules: `digest-consumer.ts`, `reference.ts`, `code.ts`) plus small,
targeted extensions to `vault.ts`, `lint.ts`, `keeper.ts`, `store.ts`, `paths.ts`, and to four other packages'
existing files (`durable/src/walk/full-brief.ts`, `cli/src/gate-commands.ts`, `cli/src/wiki-commands.ts`,
`contracts/src/events/catalog/knowledge.ts`) — no new top-level package, no new entry to `checks/boundaries.json`.

**Performance Goals**: none numeric, same as r23 — a keeper unit's own wall-clock is bounded by the SAME existing
tool-round budget and `awaitKeeperOutput` timeout r23 already tuned against a real local model.

**Constraints**: `durable/src/hooks.ts`'s kill points stay test-only (research.md R5) — this row MUST NOT wire
any product code to them. `durable` MUST NOT import `knowledge` (research.md R11, unchanged from r23's own
layering rule) — the gate-brief extension reads raw events only. The digest/learning consumer MUST be
idempotent under redelivery (`Consumer`'s own `mode: "effect"` contract) — satisfied by reusing `runIngest`'s
existing `lookupIngestState` classification, never a second idempotency mechanism (research.md R4/R5).

**Scale/Scope**: single workshop, single factory, now TWO vaults (unchanged "single person, no permissions
system" assumption, r17) — a digest/learning ingest and the workshop wiki's own ingest are each ordinary
`kiln.unit` tasks on the SAME one lane Principle III already serializes for free; no new concurrency concern.

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

| Principle | How this row keeps it |
|---|---|
| **I** — author/judge separation | The keeper writes digests, stories, overviews, explainers, how-tos and proposed learnings — a pure producer, settling nothing. Lint's two new checks (drift, code-grounded claims) are the judge of that work, exactly as r23's own lint already judges ingest/query output — findings only, never a fix, never self-graded within the same unit. The reference-page generator (research.md R8) is neither author nor judge in this sense — deterministic code with no model call, nothing to separate. |
| **II** — every judge runs on the strongest model | The code-grounded-claims check is not a flow-bound judge (same reasoning r23's own Clarification 3/research.md R8 already established for lint generally) — it inherits the SAME silent `kind === "keeper"` strongest-tier default (research.md R12), never a second enforcement path. |
| **III** — one lane per factory, sequential inside it | Every digest, learning, and workshop-wiki ingest is an ordinary `kiln.unit` on the factory's one lane (research.md R4-R6) — Principle III's existing exclusivity serializes them for free, exactly as it already does for r23's own ingest/query/lint. |
| **IV** — durable, resumable work; no half-done step survives a crash | The digest/learning consumer's own idempotency (research.md R5) rests entirely on `runIngest`'s already-proven crash-resume discipline (r23's own T040 finding) — no new resumability mechanism, no new crash-safety surface. |
| **V** — nothing inferred from absence | A drift or code-grounded-claims finding stays open until an explicit resolution, same as any other lint finding (r23's own FR-032 unchanged); a learning that touches restricted content is refused outright, never silently proposed-and-ignored (FR-032, research.md R10). |
| **VII** — everything is recorded | Six new catalog events (data-model.md §4), each with cause and actor, committed through the SAME `appendEvent`/`commands.run` plumbing `store.ts` already establishes — never a second, undocumented side channel; a digest's own provenance (which gate, which record) is carried in its `raw/record/<gateId>.md` content, not a separate document. |
| **VIII** — local by default | No new egress — the new git seam (research.md R9) reads the SAME local repository this package already lives in; the workshop wiki is a second LOCAL vault, not a remote service. |
| **IX** — one committed state; the front door is never a source of truth | No new browser route this row (this author's own call, following r23's Clarification 4 precedent — flagged in spec.md Assumptions for the user's own review); every new CLI/channel op (research.md R13) follows the SAME dispatch pattern r19-r23 already use. |
| **X** — knowledge is context, never authority | Every digest, story, overview, explainer, how-to and learning cites its own source event or code excerpt (FR-015); a drift or stale flag is read-only context in a gate brief (FR-051-053); `gate/move.ts`'s own decision logic is untouched by this row, exactly as r23's own Constitution Check already confirmed for the factory wiki. |

No violation requires an entry in Complexity Tracking.

## Project Structure

### Documentation (this feature)

```text
specs/023-implementation-knowledge-and-the-workshop-wiki/
├── plan.md                              # this file
├── research.md                          # Phase 0 output
├── data-model.md                        # Phase 1 output
├── contracts/                           # Phase 1 output
│   ├── digests-and-pages.md
│   ├── drift-and-learnings.md
│   └── workshop-wiki.md
├── quickstart.md                        # Phase 1 output
├── checklists/requirements.md           # from /speckit-specify + /speckit-clarify
└── tasks.md                             # Phase 2 output (/speckit-tasks — not produced by this command)
```

### Source Code (repository root: `kiln/`, plus the two vaults themselves at repo root)

```text
knowledge/
├── factory/                             # UNCHANGED (r23): the factory's own vault
└── workshop/                            # NEW: the workshop wiki's own vault — a second, separate git repo
    └── (AGENTS.md, index.md, log.md, raw/, pages/ — research.md R2/R3; created on first workshop-wiki ingest)

kiln.config/agents/
├── keeper.md                            # EXTENDED (version 4→5): the new page types and when each applies
│                                         #   (research.md R4/R12) — no new role, no new kind
└── wiki-lint.md                         # EXTENDED: drift and code-grounded-claims checks named in the prompt

kiln/packages/
├── contracts/src/
│   └── events/catalog/
│       └── knowledge.ts                 # EXTENDED: 6 new wiki.* events (data-model.md §4)
├── durable/src/
│   ├── store.ts                         # UNCHANGED: no new document kind this row (data-model.md §3)
│   └── walk/full-brief.ts               # EXTENDED: addsToKnowledgeOf runs for every gate, not only "9-pr"
│                                         #   (research.md R11) — still reads raw events, never imports knowledge
├── knowledge/
│   ├── src/
│   │   ├── paths.ts                     # EXTENDED: DEFAULT_WORKSHOP_VAULT_PATH (research.md R2)
│   │   ├── vault.ts                     # EXTENDED: addRawSource gets a recursive mkdir (research.md R7)
│   │   ├── lint.ts                      # EXTENDED: checkDrift, checkCodeGroundedClaims (research.md R9)
│   │   ├── keeper.ts                    # EXTENDED: IngestOutput's optional page-type field (research.md R12)
│   │   ├── operations.ts                # EXTENDED: restricted-content check on a learning proposal (R10)
│   │   ├── store.ts                     # EXTENDED: commit helpers for the 6 new events
│   │   ├── digest-consumer.ts           # NEW: the Consumer reacting to gate.settled + learning-worthy events
│   │   │                                #   (research.md R5/R6) — the ONE new automatic-trigger mechanism
│   │   ├── reference.ts                 # NEW: the deterministic, model-free reference-page generator (R8)
│   │   └── code.ts                      # NEW: the read-only git seam into the repo root (research.md R9)
│   └── tests/
├── cli/src/
│   ├── gate-commands.ts                 # EXTENDED: one line registering the digest/learning consumer, right
│   │                                     #   alongside the existing read-model consumer registration (R5)
│   └── wiki-commands.ts                 # EXTENDED: every existing `kiln wiki *` command gains `--workshop`
│                                         #   (research.md R13) — no new command tree
└── (web/, server/ — NOT touched this row: this author's own Assumption, following r23's Clarification 4)

.gitignore                                # EXTENDED: knowledge/workshop/ added, same pattern as knowledge/factory/
kiln.config/tiers.yaml                    # NOT touched: keeper/wiki-lint stay absent, by design (unchanged from r23)
```

**Structure Decision**: continue r23's own structure exactly — no new top-level package, no new role, no new
`kiln.unit` kind, no new Durable document. Every change is either a small, targeted extension to a file r23
already built, or a new module inside the SAME `packages/knowledge/` package that fills work r23's own existing
seams (a vault-path-generic `vault.ts`/`lint.ts`, a model-free `lint.ts`-style check, a `Consumer`-based
automatic trigger r23 never needed) already anticipated. The one new top-level directory, `knowledge/workshop/`,
is a vault, not a package — exactly like `knowledge/factory/` before it.

## Complexity Tracking

> No entries: the Constitution Check above found no violation requiring justification.
