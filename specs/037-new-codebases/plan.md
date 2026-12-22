# Implementation Plan: New codebases

**Branch**: `037-new-codebases` | **Date**: 2026-12-22 | **Spec**: [spec.md](./spec.md)

**Input**: Feature specification from `/specs/037-new-codebases/spec.md`

**Note**: This template is filled in by the `/speckit.plan` command; its definition describes the execution workflow.

## Summary

Five Musts (GREEN-1…5) that turn an empty repository into a framed, decided, proven product. Grounding confirmed the
row is mostly **new planner-drafted content flowing through plumbing r28 and r31 already built**, plus three
genuinely new capabilities: (1) a **framing pipeline** — brief → constitution → (if an interface) charter → design
system — where a `planner`-role unit drafts each document and a Decider approves it, reusing r28's
`settle*`/`commit*Approved` shape unchanged; (2) **decision pages** with a persisted open-choice list, shown in
Architecture briefs and in the Roadmap gate's readiness; (3) **clean-clone verification**, a deterministic check run
on the foundation flow's Verification gate that clones the repository's committed history to a temp directory,
builds, tests and walks the thin path there. One latent defect becomes load-bearing and is fixed here: the Experience
design / UI review gates read KILN's *own* charter and design system from a path fixed to this repository
(`durable/src/walk/charter-version.ts`) — it moves behind an injected `CharterApi` port, the same port-inversion
`CodeOwnersApi`/`BaselineApi` already use.

Grounding revised four of spec.md's own assumptions, all in the direction of *less* new machinery:

1. **The foundation flow needs no engine change for `no_triage_skip`.** A flow is a `kiln.config/flows/<name>.yaml`
   (`extends: standard`, `no_triage_skip: true`) chosen by `walk.flow` when a feature starts (`kiln feature start
   --walk <file>`, r26). What *is* new is one more optional boolean in the same file — `verify_from_clean_clone` — so
   the clean-clone requirement rides the flow exactly as `no_triage_skip` does. (spec Assumption 6 said "unchanged";
   it is *the same mechanism, one more key*.)
2. **Charter/design-system approval already has a Decider check on every gate move**
   (`durable/src/gate/move.ts:84-97`, `record/config/roster.ts` `roleFor(..., "Decider")`); the framing and setup
   approval paths simply apply the same helper — no new role concept (FR-007/008 as clarified).
3. **`kiln init` is left untouched.** For `new-empty` it already drafts an (unapproved, heuristic) constitution; the new
   framing pipeline *supersedes* it. If a person approved that placeholder at init, the brief-drafted constitution is
   recorded as an **amendment at an incremented version** — the same `constitution.approved` event r28 already has.
   No r28 test or behaviour changes.
4. **Open choices must be persisted**, not re-derived, because FR-015's "which choices are decided and which are not"
   must be readable from the Roadmap gate's brief without a model call. The spec's key-entity list stays; the data
   model adds `kiln.open-choice` and `kiln.decision` documents.

## Technical Context

**Language/Version**: TypeScript on Node.js `^22.19.0 || >=24.1.0`, ESM, `#<layer>/*` subpath imports. No new
package; no new entry in the root `package.json` `imports` map.

**Primary Dependencies**: None new. `git` is shelled to via `node:child_process` (`execFile`) exactly as
`workshop/src/worktree.ts` and `team/src/git.ts` do; the clean-clone check also runs the repository's own build/test
commands through a shell, the same way `durable/src/tasks/baseline.ts` already does (the one place a command *line*
is data).

**Storage**: Two new durable document kinds in the existing `pi-durable` store — `kiln.open-choice` and
`kiln.decision` (data-model.md §3-4) — plus `kiln.product-brief` (§1) and `kiln.clean-clone` (§6, one per feature). Approved
brief and decision *pages* are markdown files in the factory's existing wiki vault via `knowledge/src/vault.ts`
(`writeVaultFile` + `commitUnitWork`); the durable documents are the queryable index, the vault pages are the
person-readable content (the same "document for the data, event for the fact" split `kiln.baseline` already uses).
Constitution / charter / design-system stay committed repository files (`.specify/memory/…`), exactly as r28 wrote
them.

**Testing**: `node:test` via `kiln/tests/run.ts`, one sibling `*.test.ts` per new module; clean-clone verification
gets a real-git integration test against a temp repository (a deliberately uncommitted file proves the block, SC-006).

**Target Platform**: Cross-platform Node.js CLI plus the existing local front door; no new screen (grounding point
11 — S-numbered screens belong to rows that the 2026-12-16 amendment named; r29 has none).

**Project Type**: Additions to six existing packages (`director`, `server`, `durable`, `contracts`, `record`, `cli`)
plus one new module in `workshop`; no new package.

**Performance Goals**: Not latency-bound. The clean-clone check costs one clone plus one build/test run — bounded by
the new codebase's own (tiny, skeleton-sized) suite; it runs once per Verification attempt, not per event.

**Constraints**: Local by default (Constitution VIII) — clean clone is `git clone` of a **local path** (`--no-hardlinks`
off; plain local clone), never a network call, so the new git module's `network-allowlist.json` entry is
`loopbackOnly: true`. Constitution I — the planner only drafts; every approval is a person's, and the new
clean-clone refusal only ever *refuses* an approve, never makes or implies one.

**Scale/Scope**: One factory, one repository, one skeleton feature. Five PRD Musts, three user stories, ~35 FRs,
4 new event types, 4 new durable document kinds, 1 new flow-file key, 3 new CLI command groups.

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

| Principle / section | Status | Why |
|---|---|---|
| I. Author/Judge separation | PASS | The `planner` drafts brief/constitution/charter/design-system/open-choices/recommendations; nothing it drafts settles anything. Every approval (`brief.approved`, `constitution.approved`, `charter.approved`, `design-system.approved`, `decision.recorded`) names a person. The clean-clone check is deterministic evidence (like `ui-checker`), not a judge, and can only *refuse* an approve. |
| II. Judges on the strongest model | N/A | No new judge role; the `planner` is a producer. |
| III. One lane per factory | PASS | Each drafting call is an ordinary one-step `kiln.unit` (`schedulePlannerUnit`), through the lane like every planner step. Clean-clone runs inline in the Verification step, no second unit. |
| IV. Model affinity | PASS | Drafting reuses the roster's planner tier; no new tier or swap rule. |
| V. A missing person never approves | PASS | A draft is a file awaiting `… approve`; no clock or restart ever approves. The clean-clone refusal leaves the gate open, never settles it. |
| VI. Roadmap gate is human-only | PASS | Skeleton admission, flow choice and readiness stay at gate0 and its existing human-only move; readiness is *shown*, never gating (FR-015). |
| VII. Everything is recorded | PASS | 4 new events (`brief.approved`, `decision.recorded`, `decision.superseded`, `skeleton.verified-from-clean-clone`), each with actor and cause, committed atomically with its document write; constitution/charter/design-system amendments reuse their r28 events at a new `version`. |
| VIII. Local by default | PASS | No egress added. Clean clone is a local-path `git clone`. |
| IX. One committed state | PASS | Briefs read the new documents as projections; no polling surface added. |
| X. Knowledge is context, never authority | PASS | The brief and decision pages are *wiki pages feeding briefs as context*; the approved-ness that gates read comes from the `kiln.product-brief`/`kiln.decision` documents and events, never from page text. Charter/design system stay committed repo artifacts that knowledge may cite and never overrides (constitution's own Experience Charter section). |
| XI. Portable factory | PASS | All new state is store documents or repo/wiki files that move with the factory; clean clone uses a temp dir and deletes it. |
| XII. Workshops sovereign | PASS | Approvals name the owning workshop's Decider; nothing from a team space settles a framing artifact (team-mode PR governance of the constitution is r39/r41, out of scope per FR-032/FR-040). |
| Experience Charter / design system section | PASS | Approval requires the Decider role (clarification 2026-12-22); amendments are guarded to *between features* (gate0 open) for the charter and for design-system renames/removals/meaning changes, and to *gate0 or that feature's open Experience-design gate* for design-system additions; a feature pins versions at admission (existing). |

No violations — Complexity Tracking stays empty.

**Post-design re-check** (after Phase 1): `data-model.md` and `contracts/framing-decisions-skeleton.md` change nothing
above. The one principle needing real design attention — Principle I against FR-026's "a failure MUST block
Verification" — is resolved by making the block a *refusal of `approve`* (a move precondition, `judgeExtras`'s own
mechanism), never an automatic fail, reject or settle. Still PASS.

## Project Structure

### Documentation (this feature)

```text
specs/037-new-codebases/
├── plan.md                                  # This file
├── research.md                              # Phase 0 output
├── data-model.md                            # Phase 1 output
├── quickstart.md                            # Phase 1 output
├── contracts/
│   └── framing-decisions-skeleton.md        # Phase 1 output
└── tasks.md                                 # Phase 2 output (/speckit.tasks — NOT created here)
```

### Source Code (repository root)

```text
kiln/packages/
├── contracts/src/
│   └── events/catalog/
│       ├── greenfield.ts                    # NEW — brief.approved, decision.recorded, decision.superseded,
│       │                                    #   skeleton.verified-from-clean-clone (all start emitted:false)
│       └── factory-log-map.ts               # existing — an entry per new event
│   └── flow/types.ts                        # existing — FlowDefinition gains `verifyFromCleanClone?: boolean`
├── record/src/config/
│   ├── flow-files.ts                        # existing — readFlowFile reads `verify_from_clean_clone`, next to no_triage_skip
│   └── roadmap-brief.ts                     # existing — unchanged; a new pure helper in director merges into it
├── record/tests/support/examples.ts         # existing — one example per new event
├── director/src/
│   ├── framing.ts                           # NEW — runFramingUnit(): a planner-role unit whose output is a
│   │                                        #   FramingOutput (markdown + per-item citations); deterministic checks
│   ├── framing-checks.ts                    # NEW — pure: brief has all 7 parts; every constitution principle cites a
│   │                                        #   source; charter/design-system have their required sections
│   └── roadmap/brief-feed.ts                # NEW — pure merge of an approved brief's outcomes/non-goals/constraints into
│                                            #   roadmap-brief.md's goals/mustNots/constraints, without clobbering edits
├── server/src/setup/
│   ├── artifacts.ts                         # existing — unchanged signatures; settle* already accept origin "drafted"
│   └── approver.ts                          # NEW — requireDecider(configDir, actor): the move.ts roleFor check, shared
├── knowledge/src/vault.ts                   # existing — reused as-is (writeVaultFile/commitUnitWork/pageExists)
├── durable/src/
│   ├── types.ts                             # existing — BriefDocData, OpenChoiceDocData, DecisionDocData,
│   │                                        #   CleanCloneDocData; CharterApi, CleanCloneApi port types
│   ├── services.ts, factory.ts              # existing — thread the two new optional ports (charter, cleanClone)
│   ├── walk/charter-version.ts              # existing — becomes a thin shim over an injected CharterApi (see R4)
│   ├── walk/full-brief.ts                   # existing — yardstick reads s.charter; gate0 gains readiness + brief
│   │                                        #   evidence; 2-architecture gains `decisions`; 7-verification gains
│   │                                        #   `cleanClone`
│   ├── gate/move.ts                         # existing — judgeExtras: refuse `approve` at 7-verification when the pinned
│   │                                        #   flow verifies from a clean clone and the latest kiln.clean-clone is not pass
│   └── tasks/clean-clone-task.ts            # NEW — kiln.clean-clone-verify task, created with the 7-verification gate's
│                                            #   opening (same "create in the SAME commit" pattern kiln.baseline-refresh uses)
├── workshop/src/
│   └── clean-clone.ts                       # NEW — cloneAndRun(repoPath, commit, commands): git clone to a temp dir,
│                                            #   run build/test/thin-path, always remove the temp dir
├── cli/src/
│   ├── main.ts                              # existing — three new dispatches: brief, decision, skeleton
│   ├── brief-commands.ts                    # NEW — kiln brief draft|approve|show
│   ├── framing-commands.ts                  # NEW — kiln constitution|charter|design-system draft|approve (decider-guarded)
│   ├── decision-commands.ts                 # NEW — kiln decision list|propose|decide|supersede|show
│   ├── skeleton-commands.ts                 # NEW — kiln skeleton init|verify (writes foundation flow + row; manual re-run)
│   ├── charter-port.ts                      # NEW — makeRealCharterPort(repoPath): reads .specify/memory/ at the factory repo
│   ├── clean-clone-port.ts                  # NEW — makeRealCleanClonePort(repoPath): scan's command discovery + workshop's clone
│   ├── roadmap-port.ts                      # existing — takes the charter text through to produceVersionEffect (R4)
│   └── init-commands.ts                     # existing — charter/design-system approve guarded by requireDecider only
├── director/src/roadmap/versions.ts         # existing — produceVersionEffect takes charterText instead of reading a fixed path
└── kiln/checks/network-allowlist.json       # existing — one entry for workshop/src/clean-clone.ts (loopbackOnly: true)
```

**Structure Decision**: No new package. Drafting lives in `director` (grounding point 5: `artifacts.ts`'s own comment
says "that is director's own domain"); the *deterministic* validity checks are pure and separate so a hand-written
document passes the same checks as a drafted one. Approval and the Decider guard stay in `server/setup` (where r28's
`commit*Approved` already live) and are called from new `cli` commands. The clean-clone mechanics live in `workshop`
beside `worktree.ts` (git lifecycle), reach `durable` through an injected `CleanCloneApi` port (durable cannot import
`workshop`/`scan`), and the `cli`-layer port is the one place that joins `scan`'s command discovery to `workshop`'s
clone — the identical bridge `baseline-port.ts` and `codeowners-port.ts` already are. The charter fix is one more
injected port, so it follows the codebase's single existing pattern rather than a second wiring style.

## Complexity Tracking

*No violations — table intentionally left empty; the Constitution Check above found nothing to justify.*

## Implementation notes — where the build departed from this plan (recorded 2026-12-22)

Each of these was found by reading the code while implementing; none changes what the spec asks for.

1. **Document name.** `kiln.brief` already exists (the gate brief), so the product brief's index document is **`kiln.product-brief`** (type `ProductBriefDocData`). `kiln.open-choice`, `kiln.decision` and `kiln.clean-clone` are unchanged and registered in `durable/src/store.ts`.
2. **Event name.** The catalog's name grammar has no underscores, so the fourth event is **`skeleton.verified-from-clean-clone`** (greenfield.md §15 spells it with underscores).
3. **No `POST /framing/draft` route.** Drafting opens a real factory exactly as `kiln scan start` does (`cli/src/framing-common.ts` `draftWithPlanner`) — no new owner route, no channel change. T021/T029 were revised accordingly.
4. **Decision pages are flat** (`pages/decision-<id>.md`): the wiki vault's file listing is flat and its names globally unique, so a nested `pages/decisions/` directory would break `listVaultFiles`.
5. **Listing documents.** The store has no "list every document of a kind", so `kiln.open-choice` and `kiln.decision` each keep one `_index` document (a key no slug can take) — `durable/src/framing/docs.ts`.
6. **Clean-clone wiring.** `cli` may not import `workshop`, so the real port is `server/src/clean-clone-port.ts` (over `workshop/src/clean-clone.ts`), composed in `cli/src/clean-clone-port.ts` with `scan`'s command discovery. The `thin_path` is read by `record/src/config/skeleton-file.ts` (the `yaml` import is `record`-only). `CleanCloneApi` gained `head()` so a stored pass can be compared with the current commit. `scan` reports commands as `npm run test (node …)` for display; the port strips the parenthesised suffix before running them.
7. **Amendment timing.** Only the charter and design system are timing-guarded (FR-007/FR-008); a constitution amendment is versioned (FR-005) but not time-gated — it must be possible to supersede a `kiln init` placeholder before any Roadmap gate exists.
8. **`kiln skeleton init`** adds the roadmap row through the ownerless admin writer (no live owner needed).
9. **Roadmap port is per repository** (`makeRealRoadmapPort(repoPath)`); `realRoadmapPort` remains as the no-repository default. `produceVersionEffect`, `editRoadmapRow`, `acceptFirstRoadmap`, `produceVersion` and `requestAlternative` take a trailing `charterText` parameter.
