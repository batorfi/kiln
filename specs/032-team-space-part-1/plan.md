# Implementation Plan: Team Space, Part 1

**Branch**: `038-team-space-part-1` | **Date**: 2026-12-19 | **Spec**: [spec.md](./spec.md)

**Input**: Feature specification from `/specs/032-team-space-part-1/spec.md`

## Summary

Builds PRD TEAM-1, TEAM-2, TEAM-3, and TEAM-8 in full: a real team-space git repository (research.md R2), real
Ed25519 member signing (R1), subscribe/publish that turns verified signatures into a workshop's own events
(data-model.md §6-§7), and a team roadmap and team rules changed only by a real, counted, time-bounded quorum of
the team's *current* deciders (data-model.md §5). A new `packages/team/` package (R3, already reserved in
`checks/boundaries.json`) owns every bit of this mechanism; a new, optional `TeamApi` port lets a factory's own
gate0 brief show the team roadmap beside its own (R5), and adopting an item into a factory's own roadmap reuses
the EXISTING `editRoadmapRow` mechanism unchanged, with one new additive field (R4). Claims, cross-workshop
decisions, the team-aware Merge gate, team knowledge, hand-over, and both named screens (S10, S18) are
confirmed, by direct reading, to be row r39's own scope — this row reserves the seams (a `TeamApi` port method,
the team-space repository's own reserved `claims/`/`knowledge/`/`digests/`/`requests/` directories, the
fourteen-event catalog file with seven marked `emitted: false`) without building past them.

**Calls resolved by this author, not the user — flagged here and in spec.md's own Assumptions, confirmed or
refined against the actual code and concept docs during this plan**: signing is `node:crypto` Ed25519, no new
dependency (R1); reaching the team space is the system's own `git` binary, shelled out to exactly the way the
factory-wiki vault already does for *local* git operations, now extended to real `clone`/`pull`/`push` for the
first time in this codebase (R2); the new package lives at the name `checks/boundaries.json` already reserves
for it (R3), with `cli` gaining the one new import that layer needs; the team roadmap's own quorum decision is
never routed through gate0's closed move-kind set or through a second, parallel roadmap-editing mechanism — it
is an entirely separate, out-of-process protocol inside the team-space repository, and a factory's own adoption
of an item from it is the SAME `editRoadmapRow` a person's own direct edit already uses (R4); a new `TeamApi`
port, mirroring the already-proven `RoadmapApi`/`WikiApi` shape, is how `durable`'s own gate0 brief reaches a
capability it cannot import directly (R5); `kiln.config/team.yaml` names only a remote and a member id, never a
secret, following the SAME pointer-not-value convention `providers/*.yaml`'s own `credentials` field already
sets (R6); and of the fourteen `Team` events already named in prose, this row commits seven for real and
registers the other seven `emitted: false` for r39 to commit later (R7) — the exact precedent r33 itself set for
its own two deferred events.

## Technical Context

**Language/Version**: TypeScript, this codebase's existing `packages/*` conventions throughout. No new language
or runtime.

**Primary Dependencies**: no new package. `node:crypto` (bundled, Ed25519 key generation/signing/verification,
R1) and the system's own `git` binary via `node:child_process.execFile` (R2) — both already hard prerequisites
of this program, never a new third-party dependency.

**Storage**: a NEW git repository, external to any workshop's own `kiln.config/` or durable store — the
team-space repository itself, entirely owned and managed by `packages/team/` (data-model.md §2). One new,
additive `kiln.config/` file (`team.yaml`, §1). One new, additive field on the existing `RoadmapRowDocData`
document (§10). Seven new committed event types via the existing `appendEvent`/event-catalog mechanism.

**Testing**: `node --test`, new suites under `packages/team/tests/` (key generation/signing round-trips, real
git clone/pull/push against a local-path remote, the full propose/vote/quorum/expiry/revocation mechanic,
end-to-end two-workshop subscribe/publish), extended `packages/record/tests/config/check.test.ts` (`team.yaml`'s
own validation), `packages/durable/tests/walk/gate-extensions.test.ts` (the gate0 brief's new `teamRoadmap`
region, present only when a `TeamApi` port is wired), and a new `packages/cli/tests/team-commands.test.ts`
(every `kiln team *` command end to end, including `kiln team adopt`'s real `editRoadmapRow` call).

**Target Platform**: the same single-host `kiln owner` process every other mechanism in this codebase already
runs inside — no new server, no new process. Two or more *separate* `kiln owner` processes (one per person's own
workshop, on their own machine) coordinate ONLY through the team-space git repository — no new host-to-host
network protocol of any kind (team-space.md §4's own shape; this row's own row text, "no shared host required").

**Project Type**: existing TypeScript monorepo (`kiln/packages/*`); ONE new package, `packages/team/`, at the
name `checks/boundaries.json` already reserves for it (research.md R3). Changes elsewhere: `packages/cli`
(the new `team-commands.ts` group, `team-port.ts`, and one new entry in `checks/boundaries.json`'s own `cli`
imports list), `packages/contracts` (one new event-catalog file, `team.ts`), `packages/durable` (one new,
optional `TeamApi` port on `Factory`, one new branch in `full-brief.ts`'s gate0 assembly, one new additive field
on `RoadmapRowDocData`), `packages/record` (`team.yaml`'s own read/schema extension). `packages/director`'s own
`editRoadmapRow` is called, unmodified, by the new CLI command — not itself changed (research.md R4, R9).

**Performance Goals**: none numeric — a team of a handful of named deciders, proposals counted in single digits
at a time, and a git repository measured in files, not rows; nothing about this row's own scale approaches a
performance-sensitive regime.

**Constraints**: no act from the team space ever settles a gate (Constitution XII) — the quorum mechanism
changes only the team roadmap's and team rules' OWN state, never anything inside any workshop directly; adopting
a team-roadmap item is, and must remain, the exact same ordinary decision a person's own direct roadmap edit
already is (FR-036). No claim, cross-workshop decision, team-aware Merge gate, team knowledge, or hand-over
(FR-090 through FR-092) — all four are row r39's own scope. No real identity-provider login/registration flow
(FR-094) — keys alone are a complete, valid membership.

**Scale/Scope**: one new package, one new `kiln.config/` file, one new git-repository-shaped external store with
its own four file/directory shapes (`roadmap.md`, `rules.md`, `members/`, `proposals/`, plus four directories
reserved empty for r39), seven new committed event types (plus seven registered-but-`emitted: false` for r39),
one new optional `Factory` port, one new additive field on an existing document, one new CLI command group, zero
new web routes, zero new top-level architectural layers beyond the one the boundaries file already anticipated.

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-checked after Phase 1 design — no violation found either pass.*

| Principle | How this row keeps it |
|---|---|
| **I** — author/judge separation | **N/A, unaffected.** No model authors or judges anything this row touches — every act (founding, joining, voting, proposing, adopting) is a person's own, signed decision. |
| **II** — every judge runs on the strongest model | **N/A, unaffected.** No model binding of any kind is touched by this row. |
| **III** — one lane per factory, sequential inside it | **N/A, unaffected.** Nothing in this row schedules or holds a lane — `kiln team *` commands run outside any feature's own gate flow entirely. |
| **IV** — model affinity | **N/A, unaffected.** No model residency concept is touched. |
| **V** — a missing person never approves | **Directly implicated — reinforced.** A proposal that never reaches quorum changes nothing, ever, regardless of how long it waits (FR-033) — exactly the "a missing person never approves" principle, applied to a quorum of several people rather than one. |
| **VI** — the Roadmap gate is human-only | **Directly implicated — reinforced, kept structurally separate.** The team roadmap's own quorum decision is never a `kiln owner` gate0 move (research.md R4); a factory's own adoption of a team-roadmap item is the SAME human-only `editRoadmapRow` decision a person's own direct edit already is — this row adds no new way for anything but a person to decide it. |
| **VII** — everything is recorded | **Directly implicated — resolved.** Every subscribe, every publish, every vote, every roadmap/rules change, every membership change commits a real, durable event (data-model.md §8) — never an act only the team-space repository's own git history remembers. |
| **VIII** — local by default | **N/A, unaffected.** This row adds no model call, no egress of any kind beyond a workshop's own deliberate `kiln team publish`/`subscribe` against a git remote it explicitly configured — a workshop with no `kiln.config/team.yaml` at all behaves exactly as today, unconditionally (FR-035's own "no such region at all"). |
| **IX** — one committed state; surfaces driven by events | **Reinforced.** The gate0 brief's own new `teamRoadmap` region is a direct read through the `TeamApi` port (data-model.md §9), never a second, independently-held copy; every workshop-side fact this row produces is an event, read back for any surface that needs it. |
| **X** — knowledge is context, never authority | **N/A.** No knowledge mechanism is touched by this row (team knowledge is TEAM-7, r39's own scope). |
| **XI** — a factory is portable | **N/A, unaffected.** `kiln.config/team.yaml` and the `TeamApi` port are workshop-level, not factory-level — a factory's own move between hosts (r37) is untouched by anything this row adds. |
| **XII** — workshops are sovereign | **Directly implicated — the row's own namesake guarantee, built exactly as worded.** "No act from a team space or another workshop settles a gate — not a claim, a quorum... only the owning workshop's deciders... do" is this row's own central design constraint (research.md R4): the team roadmap's quorum changes the team roadmap, never a gate; adopting an item is the owning workshop's own ordinary decision, never something the team space does to it. |

No violation requires an entry in Complexity Tracking: the one new package (`packages/team/`) sits at a layer
name `checks/boundaries.json` already reserved for exactly this row; every new mechanism (Ed25519 signing via
`node:crypto`, real git transport via the system's own binary, the quorum-counted proposal/vote shape, the
`TeamApi` port, the additive `teamSourceId` field) is either a direct, minimal-dependency extension of a
pattern this codebase already proves elsewhere, or — where genuinely new (real remote git transport, R2;
cryptographic signing, R1; a cross-workshop quorum mechanism, R4) — the smallest shape the PRD's own already-
decided requirements (TEAM-1, TEAM-2, TEAM-3, TEAM-8) actually need, with no speculative generality built ahead
of r39's own, separately-scoped requirements.

## Project Structure

### Documentation (this feature)

```text
specs/032-team-space-part-1/
├── plan.md                                   # this file
├── research.md                               # Phase 0 output
├── data-model.md                             # Phase 1 output
├── contracts/
│   └── team-space-part-1.md
├── quickstart.md                             # Phase 1 output
├── checklists/requirements.md                # from /speckit-specify
└── tasks.md                                  # Phase 2 output (/speckit-tasks — not produced by this command)
```

### Source Code (repository root: `kiln/`)

```text
kiln/packages/team/                     # NEW package — checks/boundaries.json already reserves this layer
├── kiln.json                           # { "name": "@kiln/team", "responsibility": "..." }
├── src/
│   ├── keys.ts                         # generateKeyPair/sign/verify (node:crypto Ed25519, research.md R1)
│   ├── git.ts                          # clone/pull/commit-and-push against a remote (research.md R2),
│   │                                   #   mirroring knowledge/src/vault.ts's own local-only git() helper
│   ├── repository.ts                   # read/write roadmap.md, rules.md, members/*.yaml, proposals/*
│   │                                   #   (data-model.md §2-§5); the team-roadmap/rules JSON-head schema
│   ├── quorum.ts                       # propose/vote/count/expire (data-model.md §5) — pure over `repository.ts`'s
│   │                                   #   own read/write, no git or crypto calls of its own
│   ├── subscribe.ts                    # pull + verify-every-signature + translate into event payloads
│   │                                   #   (data-model.md §6) — returns what happened; does not append events
│   │                                   #   itself (durable cannot be imported from here, checks/boundaries.json
│   │                                   #   allows team -> durable, not the reverse; events are appended by the
│   │                                   #   CLI layer that calls this, exactly like every other command)
│   └── publish.ts                      # sign + write + push, checked against a policy argument (data-model.md §7)
└── tests/
    ├── keys.test.ts
    ├── git.test.ts
    ├── roadmap-quorum.test.ts
    └── subscribe-publish.test.ts

kiln/packages/contracts/src/events/catalog/
└── team.ts                             # NEW file — all fourteen Team events (web-front-door.md §6.4);
                                         #   seven emitted: true (this row), seven emitted: false (r39,
                                         #   research.md R7)

kiln/packages/durable/src/
├── factory.ts                          # EXTENDED: new optional TeamApi port + FactoryOptions.team?: TeamApi
│                                       #   (data-model.md §9, research.md R5)
├── walk/full-brief.ts                 # EXTENDED: gate0 branch calls s.team?.roadmapItems(storeDir) ?? null,
│                                       #   adds `teamRoadmap` to the brief
└── types.ts                            # EXTENDED: RoadmapRowDocData gains teamSourceId?: string (data-model.md §10)

kiln/packages/record/src/config/
├── read.ts                             # EXTENDED: readTeamConfig() for kiln.config/team.yaml (data-model.md §1)
└── schema.ts                           # EXTENDED: team.yaml's own minimal validation (remote/memberId present)

kiln/packages/cli/src/
├── team-commands.ts                    # NEW: kiln team init|join|subscribe|publish|roadmap propose/vote|
│                                       #   rules propose/vote|adopt|members admit/revoke (research.md R8)
├── team-port.ts                        # NEW: the REAL TeamApi, built from packages/team (research.md R5)
└── main.ts                             # EXTENDED: registers the new team-commands.ts group

checks/boundaries.json                  # EXTENDED: "cli" gains "team" in its own imports list (research.md R3)
package.json                            # EXTENDED: "#team/*": "./packages/team/src/*" in the imports map
```

**Structure Decision**: one new package, `packages/team/`, at the layer name `checks/boundaries.json` already
reserves for it — owning every genuinely new mechanism this row builds (signing, git transport, the team-space
repository's own file shapes, the quorum mechanic). Every other change is a small, additive extension of an
already-proven seam (`durable`'s own port pattern for `team`, `record`'s own additive-config-file pattern for
`team.yaml`, `director`'s own unmodified `editRoadmapRow` for adoption, `contracts`'s own event-catalog pattern
for the new events). `packages/workers`, `packages/lane`, and `packages/server` are untouched entirely — this
row adds no model call, no lane/residency concern, and no web route.

## Complexity Tracking

> **Fill ONLY if Constitution Check has violations that must be justified**

*No violations — table intentionally empty.*
