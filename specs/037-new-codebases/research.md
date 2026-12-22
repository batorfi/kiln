# Research: New codebases

No `[NEEDS CLARIFICATION]` markers remain in spec.md (its one real ambiguity — who approves a charter or design
system — was resolved on 2026-12-22: the workshop's own `decider` role). The decisions below resolve the *technical*
unknowns, each from a direct read of the current codebase.

## R1: Drafting — a framing unit on the existing planner path, not a new `DraftKind`

**Decision**: `director/src/framing.ts` exports `runFramingUnit(f, key, model, workspace, kind, inputs)`, which schedules
the same bare `kiln.unit` with `role: "planner"` that `director/src/planner.ts`'s `schedulePlannerUnit` already does
(no new task kind, no new scheduling path) and waits for it to settle with the same bounded poll. Its output is a
`FramingOutput { kind, markdown, citations[] }`, **not** a `Draft`. `kind` is one of `brief`, `constitution`,
`charter`, `design-system`, `open-choices`, `decision-recommendation`.

**Rationale**: `contracts/src/director/draft.ts`'s `Draft` machinery exists to catch a planner *changing something a
person authored* (`unattributed-change`, `DraftProposal`, `rowOwner`) — a roadmap-row concern. A first-time framing
document changes nothing attributed to anyone; forcing it into `DraftKind` would mean widening a closed union and
`checkDraft`'s row-attribution rules for no benefit. The pieces that *do* apply — one planner unit, structured final
result, a deterministic check before a person sees it (r18 FR-010-012) — are reused by shape: `framing-checks.ts` is
the same "pure function over the output" idea. `artifacts.ts` already says drafting "is `director`'s own domain".

**Alternatives considered**: Extending `DraftKind` with five new members — rejected (above). Calling a model directly
from `server/setup` — rejected, `artifacts.ts` documents there is deliberately no model seam there.

## R2: Where each artifact lives and what "approved" means

**Decision**: Constitution, experience charter, design system stay **committed repository files** under
`.specify/memory/` written by r28's `settleConstitution`/`settleCharter`/`settleDesignSystem` (their `origin:
"drafted"` branch, unchanged) and approved by r28's `commitConstitutionApproved`/`commitCharterApproved`/
`commitDesignSystemApproved`. The **product brief** and each **decision page** are wiki-vault markdown pages
(`pages/product-brief.md`, `pages/decision-<id>.md`) written with `writeVaultFile` + `commitUnitWork`, with a
`kiln.product-brief` / `kiln.decision` document as the queryable index, committed in the same transaction as the event.

**Rationale**: The constitution's own "Experience Charter" section is explicit that charter and design system are
"a committed repository artifact, not a knowledge page", and Principle X forbids a knowledge page from being what a
gate reads as authority. The brief is the opposite case: GREEN-2 says "a knowledge page *from a person*". The split
mirrors `kiln.baseline` (document for the data, event for the fact). A page labelled `origin: person` in frontmatter
carries the "from a person" label; the *approved-ness* gates read is the document + event, never the page text.

**Alternatives considered**: Putting the brief in `.specify/memory/` — rejected, it is not a governing artifact and
the spec calls it a knowledge page. Storing decision text only in the durable doc — rejected, a person must be able to
read and edit it as a page.

## R3: The open-choice list is persisted; decided/undecided is derived

**Decision**: When a person approves the open-choice list, one `kiln.open-choice` document per choice is written
(`id`, `title`, `options[]`). A choice is **decided** iff a current (non-superseded) `kiln.decision` exists for its
`choiceId`; otherwise **open**. Gate0's brief gains `evidence.openChoices = { decided: [...], open: [...] }`; this is
display-only — `judgeExtras` never reads it (FR-015: never blocks admission).

**Rationale**: FR-015 must work from a committed fact with no model call. Re-deriving the list from the brief each time
would make "which are undecided" depend on a non-deterministic planner. Persisting only the *list* (not its status)
keeps one source of truth: status falls out of decisions.

**Alternatives considered**: A single `kiln.open-choices` document — rejected: per-choice documents let a person add or
narrow one choice (spec US2 scenario 1) as an ordinary document edit, matching `kiln.roadmap-row`.

## R4: Charter version reading becomes an injected port (the fix for grounding point 4)

**Decision**: `durable/src/types.ts` gains `CharterApi { charter(): Promise<{id,version,text}|null>; designSystem():
Promise<{id,version}|null> }`, threaded onto `Services` and `FactoryOptions` like `codeOwners`. `full-brief.ts` reads the
yardstick through `s.charter` instead of calling the three `charter-version.ts` functions; **when the port is absent the
yardstick reads "not yet available"** (the existing honest default) — it no longer falls back to KILN's own files.
`cli/src/charter-port.ts` builds the real one over the factory repository root (`dirname(real.configDir)`, the same root
`baseline-port.ts` and `codeowners-port.ts` use). `director/src/roadmap/versions.ts`'s `produceVersionEffect` — the second
call site, `experienceCharterText()` for journey coverage — takes the charter text as a parameter; its two callers
(`rows.ts` `editRoadmapRow`, `first-draft.ts`) receive it from the `RoadmapApi` port, which becomes
`makeRealRoadmapPort(repoPath)` so it can read it.

**Rationale**: Both call sites are the whole of the problem (`grep` confirms exactly these two). The port pattern is the
codebase's single established answer to "durable needs something only the repo/scan knows" (`BaselineApi`, `CodeOwnersApi`,
`PullRequestApi`, `RebaseApi`), and `boundaries.json` forbids `durable` importing `scan`/`server` anyway. Dropping the
fall-back to KILN's own files is the point: a managed factory's yardstick must never silently be this repository's.

**Risk noted for tasks**: existing `durable` tests may rely on the fixed path resolving KILN's own charter; they must be
given a stub `CharterApi` (a mechanical test-fixture change, listed as an explicit task).

**Alternatives considered**: Passing a worktree path argument down the brief-assembly call chain — rejected by
`artifacts.ts`'s own comment as touching the whole chain; a port is one injection point.

## R5: Decider guard — reuse `roleFor`, never a new role system

**Decision**: `server/src/setup/approver.ts` exports `requireDecider(configDir, actor): { ok: true } | { ok: false,
detail }`, a few lines over `readWorkshopConfig` + `rosterEntries` + `roleFor(..., "Decider")` — exactly the check at
`durable/src/gate/move.ts:84-97`. It is a no-op when no `workshop.yaml` exists (the same "absent degrades to never
acting" discipline). It is applied to charter and design-system approval in both `init-commands.ts` (where the actor is
currently unchecked) and the new `framing-commands.ts`. Constitution, brief and decision approvals are **not** guarded
(the constitution's role text names charter/design system only — spec clarification scope).

**Rationale**: `createKilnHome` already writes `roles: ["operator","decider","curator"]` to the workshop's one owner, so a
solo workshop is never blocked (spec edge case).

## R6: Amendment timing — a guard, not a new gate

**Decision**: `framing-commands.ts` refuses a charter amendment, and a design-system rename/removal/meaning change,
unless **gate0 is open** (no feature mid-flight — read from the store's open gates); it allows a design-system
*addition* when gate0 is open **or** the named feature's `2a-experience` gate is open. An amendment is the same
`charter.approved`/`design-system.approved` event at an incremented `version`.

**Rationale**: spec FR-007/008 and the constitution ("amendments are taken at the Roadmap gate"; "a feature pins its
version at admission") need amendments to land *between* features, which "gate0 open" expresses exactly. Building a
real amendment *decision gate* is far larger and not asked for. Naming this as a guard rather than a gate is the honest
description.

## R7: Open-choice listing, decisions and supersession

**Decision**: `kiln decision propose` runs a framing unit (`open-choices`) and writes a draft list file; `kiln decision
approve-list` persists the `kiln.open-choice` documents. `kiln decision decide <choice> --option … --evidence …` writes
the page, a `kiln.decision` document and `decision.recorded` in one transaction. If a current decision for that
`choiceId` exists, it is marked `superseded` and `decision.superseded` is committed in the same transaction (spec edge
case: a second decision on the same choice supersedes the first by default). `bindsConstitution: true` makes the command
also require the constitution's re-approval at the next version (R2) before reporting done. Evidence is a freeform
`evidence: { kind: "note"|"link"|"bench"; text }[]`; `bench` is accepted but unvalidated until r34/r35 exist.

**Rationale**: grounding point 6/FR-041 — additive to the bench, never required. Architecture briefs show decisions by
reading `kiln.decision` documents (current first, superseded marked) via `full-brief.ts`, so no Decisions gate exists.

## R8: The foundation flow and where clean-clone verification attaches

**Decision**: `kiln skeleton init` writes `kiln.config/flows/foundation.yaml` — `extends: standard`, `no_triage_skip:
true`, `verify_from_clean_clone: true`, `version: 1` — through r26's existing flow-file route, adds the first roadmap row
for the skeleton, and prints the `kiln feature start --walk` input naming `flow: "foundation"` (r26's `CUSTOM_FLOW_NAME_PATTERN`
already admits it). `FlowDefinition` gains optional `verifyFromCleanClone`; `readFlowFile` reads the new key beside
`no_triage_skip`. `kiln check flow` needs no change (it validates gates, not booleans).

**Rationale**: Confirmed in `record/src/config/flow-files.ts:140` and `durable/src/walk/input.ts` that a feature's flow is
a name resolved against `kiln.config/flows/`; `no_triage_skip` is already enforced in `contracts/src/flow/engine.ts:79`.
Putting the clean-clone requirement in the same file means it is *pinned at admission with the flow*, visible in every
brief, and applies to exactly the feature that was admitted on this flow — no "is this the skeleton?" heuristic.

**Alternatives considered**: A roadmap-row flag `isSkeleton` — rejected, a second place to say the same thing and not
pinned. A new built-in flow version — rejected, spec FR-020 says reuse the per-feature flow choice.

## R9: Clean-clone verification — a task, an evidence document, and a refusal

**Decision**: When a `7-verification` gate opens in a feature whose pinned flow has `verifyFromCleanClone`, a
`kiln.clean-clone-verify` task is created in the *same commit* as the gate opening (the `kiln.baseline-refresh`
precedent). It calls the injected `CleanCloneApi`: `workshop/src/clean-clone.ts`'s `cloneAndRun` does `git clone`
(a local path, from the factory worktree's committed history), runs the discovered build/test commands via the same
`scan` inventory `baseline-port.ts` uses plus the skeleton's declared thin-path command (`quickstart`'s run line, read
from a `kiln.skeleton.yaml` the skeleton feature writes), records each step, and **always deletes the temp directory**.
The result is written to `kiln.clean-clone` and `skeleton.verified-from-clean-clone {feature, commit, result}` is
committed — on **every** run, pass or fail, so Principle VII holds. `judgeExtras` then refuses `approve` at
`7-verification` when the pinned flow requires it and the latest `kiln.clean-clone` for that feature is not `pass` or its
`commit` is not the current head. The brief shows `evidence.cleanClone`.

**Rationale**: FR-026 says a failure "MUST block Verification from passing"; Principle I says only a person decides.
A *refusal of approve* satisfies both — the gate stays open, the person (or the bounded mitigation round, which already
re-runs work) fixes it and the next run re-checks. Re-running per Verification attempt falls out of re-opening the gate.

**Honest narrowing carried forward from r31**: command discovery is `buildBuildAndTest`'s inventory; `buildWarnings`,
`lintFindings`, `untestedAreas` are not needed here. The thin-path command is the only new input (the skeleton declares it
once), because "walk the thin end-to-end path" cannot be inferred from config files.

**Alternatives considered**: Making the check an added gate in the flow — rejected, added gates need a judge role file and
arming point; this is deterministic evidence like `ui-checker`. Auto-rejecting on failure — rejected (Principle I/V).

## R10: Events

**Decision**: Four new catalog entries in `contracts/src/events/catalog/greenfield.ts`, all `emitted: false` until each
commit site lands, plus `factory-log-map.ts` and `record/tests/support/examples.ts` entries: `brief.approved {by, origin,
digest, hasInterface}`, `decision.recorded {decisionId, choiceId, by, bindsConstitution}`, `decision.superseded
{decisionId, supersededBy}`, `skeleton.verified-from-clean-clone {feature, commit, result}`. No `constitution.amended`
(spec assumption; `constitution.approved` already carries `version`). `practice.enabled` is r41's.

## R11: CLI surface

**Decision**: Three new top-level groups, each `xCommand(args: string[]): Promise<number>` dispatched by `main.ts` via
dynamic import, `--json` supported, one test file per command file (grounding point 10): `kiln brief`, `kiln decision`,
`kiln skeleton`, plus `kiln constitution|charter|design-system draft|approve|amend` in `framing-commands.ts`. Drafting
subcommands reach the running owner over its channel (a `POST /framing/draft` route next to `/roadmap/shape`) because a
model call needs the lane; `approve`/`show`/`list` are store-and-file operations. No web screen (grounding point 11).
