---

description: "Task list for Team space, part 2 (r39)"
---

# Tasks: Team space, part 2

**Input**: Design documents from `/specs/036-team-space-part-2/`
**Prerequisites**: plan.md, spec.md, research.md, data-model.md, contracts/team-space-files.md,
contracts/gate-evidence-and-ports.md, quickstart.md

## Format: `[ID] [P?] [Story] Description`

- **[P]**: Can run in parallel (different files, no dependencies)
- **[Story]**: Which user story this task belongs to (US1–US6)

## Phase 1: Setup

**Purpose**: record the clean baseline this row must not regress; confirm the existing layer boundaries this
row builds inside, rather than assuming them (plan.md's own Structure Decision adds no new package).

- [X] T001 [P] Run `node kiln/tests/run.ts --new-only` and `kiln check` against the current branch HEAD,
  recording the clean baseline this row must not regress.
- [X] T002 [P] Read `kiln/checks/boundaries.json` directly and confirm `team -> [contracts, record, durable]`,
  `durable -> [contracts, record]`, `server -> [...+workshop]`, and `cli`'s own wider import list already permit
  every cross-package call this plan's research.md R1-R10 rely on — no new boundary entries needed.

**Checkpoint**: the baseline this row must not regress is recorded; the boundaries this row builds inside are
confirmed, not assumed.

---

## Phase 2: Foundational (Blocking Prerequisites)

**Purpose**: the event catalog entries, the widened `TeamRule` kind union, and the two new ports every user
story depends on (data-model.md §2/§7, research.md R1/R6/R7).

**⚠️ CRITICAL**: no user story task can be implemented until this phase is complete.

- [X] T003 [P] `kiln/packages/contracts/src/events/catalog/team.ts`: flip the seven existing r38 placeholder
  entries (`team.claim-made`, `team.claim-refined`, `team.claim-released`, `team.claim-expired`,
  `team.overlap-detected`, `team.request-sent`, `team.request-received`, `team.response-signed`) to
  `emitted: true`; add `team.request-expired` and `team.request-revoked`, `emitted: false` until their own
  commit sites land (US3).
- [X] T004 [P] `kiln/packages/contracts/src/events/catalog/roster.ts` (NEW): register `roster.edited` and
  `roster.action-refused` via `entry(...)` from `./builder.ts`, `emitted: false` until US2's own commit sites
  land.
- [X] T005 [P] `kiln/packages/contracts/src/events/catalog/process-fit.ts`: add `pull-request.review-posted`,
  `emitted: false` until US4's own commit site lands.
- [X] T006 [P] (depends on T003, T004, T005) `kiln/packages/contracts/src/events/factory-log-map.ts`: add an
  entry for every new/flipped event type above.
- [X] T007 [P] (depends on T003, T004, T005) `kiln/packages/record/tests/support/examples.ts`: add a committed
  example for every new/flipped event type above.
- [X] T008 [P] `kiln/packages/team/src/repository.ts`: widen `TeamRule`'s own `kind` union with
  `{ kind: "required-review"; paths: string[]; reviewer?: string }` alongside the existing `"protected-path"`
  member (data-model.md §2, research.md R6) — `rules.md`'s own read/write functions stay unchanged, since
  `TeamRule` is already handled as an opaque array element.
- [X] T009 [P] `kiln/packages/durable/src/types.ts`: add `claims()`/`overlapFor(paths)` to `TeamApi`; add
  `postReview`/`requiredChecks`/`queuePosition` to `PullRequestApi` (contracts/gate-evidence-and-ports.md) —
  types and method signatures only, no implementation yet.

**Checkpoint**: every new event type, the widened `TeamRule` union, and the two widened port interfaces exist
and compile; nothing real commits or implements any of them yet.

---

## Phase 3: User Story 1 - Knowing who is building what, and keeping out of each other's way (Priority: P1) 🎯 MVP

**Goal**: signed, visible claims that renew on publish, go stale/expire on schedule, and become exclusive
(enforced at the tool level) on a protected path (spec.md FR-001–007, TEAM-4).

**Independent Test**: two workshops subscribed to the same team space; one adopts a team-roadmap feature and
claims a path, the other's own Roadmap-gate brief shows the overlap; with a protected path configured, the
second workshop's own Work-plan gate is refused by name rather than silently allowed; an unrenewed claim is
shown stale then expired, releasing it without touching either workshop's own work (spec.md's own Independent
Test for US1).

- [X] T010 [P] [US1] `kiln/packages/team/src/claims.ts` (NEW): `makeClaim`, `refineClaim`, `releaseClaim` (write
  `claims/<id>.json`, signed via `keys.ts`'s existing `sign`); `isExpired(claim, now)` (3-day stale / 7-day
  expire advisory, 48-hour expire exclusive, pure); `overlapsWith(claims, paths)` (pure, using
  `contracts/src/glob.ts`'s `matches`/`parsePattern`); `renewOwnClaims(repoPath, workshop, now)` (touches
  `renewedAt` on every still-active claim this workshop owns, data-model.md §1, research.md R1/R1a).
- [X] T011 [US1] (depends on T010) `kiln/packages/team/src/subscribe.ts`: a fourth change-detection pass for
  `claims/` — verify each added/changed/removed file's own `signature` against its `signedBy` member's known
  `publicKeyPem` (`listMembers`); report `claimsChanged: {added, updated, removed}`; a signature that fails to
  verify is a named mismatch, never silently accepted (research.md R1, the same discipline `backedByQuorum`
  already applies to `roadmap.md`/`rules.md`).
- [X] T012 [US1] (depends on T010, T011) `kiln/packages/cli/src/team-commands.ts`: add `claim make <item-id>`,
  `claim refine <claimId> --paths`, `claim release <claimId>`, `claim list` subcommands
  (contracts/team-space-files.md) — `refine` refuses by name (naming the other workshop) when a path intersects
  an unexpired exclusive claim on a path the team's own rules protect; commits `team.claim-made`/
  `-refined`/`-released`/`-expired` (the last, lazily, the first time any of these commands observes a
  previously-unexpired claim has crossed its own threshold) and `team.overlap-detected` when an advisory
  overlap is found.
- [X] T013 [US1] (depends on T010, T011) `kiln/packages/cli/src/team-port.ts`: implement `TeamApi.claims()` and
  `overlapFor(paths)` (T009's own widened interface) by reading `claims/` from the already-pulled team-space
  working copy, exactly as `roadmapItems()` already reads `roadmap.md`.
- [X] T014 [US1] (depends on T013) `kiln/packages/durable/src/tasks/unit.ts`: build and inject an
  `isBlockedByClaim` closure into the `runTurn` call, the SAME way `isOutsideTerritory` (r31) already is —
  reads `s.team.overlapFor` for the call's own target path, true only on an EXCLUSIVE claim not owned by this
  workshop (research.md R2).
- [X] T015 [US1] (depends on T014) `kiln/packages/workers/src/conversation.ts`: `TurnInput` gains
  `isBlockedByClaim?: (toolName, args) => boolean`; `executeOrPause` gains the third risky trigger, alongside
  the existing static `decl.risky` and `isOutsideTerritory`, reusing the same `waitForDecision`/`decideRisky`
  pause (no new event — `tool-approval.decided` already covers it, the same reasoning r31 applied to territory).
- [X] T016 [US1] (depends on T013) `kiln/packages/durable/src/walk/full-brief.ts`: add `evidence.claims`/
  `evidence.overlap` to `gate0` and `"4-plan"`; add the SAME pair to `"9-pr"`; feed the code-reviewer judge's
  own existing territory-flag finding a sibling claim-overlap finding (contracts/gate-evidence-and-ports.md).
- [X] T017 [P] [US1] `kiln/packages/team/tests/claims.test.ts`: `isExpired` at each of the three thresholds;
  `overlapsWith` detects an intersecting path and ignores a non-intersecting one; `renewOwnClaims` only touches
  this workshop's own claims.
- [X] T018 [P] [US1] `kiln/packages/workers/tests/conversation.test.ts` (new cases): an exclusive-claim-blocked
  write pauses; a write on a path nobody else claims never pauses for this reason; the SAME call on a path this
  workshop itself claims never pauses either.

**Checkpoint**: claims are real, enforced, renewed, and shown in briefs — independently testable, no dependency
on any other story.

---

## Phase 4: User Story 2 - A real person, with real roles, behind every decision (Priority: P1)

**Goal**: a real, checked roster — one person in a solo workshop, the team's own members once one joins —
refusing a gate move, delegation arm/disarm, or wiki edit by an actor not named for the role it needs; a roster
itself editable only by a current Decider (or the solo owner's own first entry) (spec.md FR-010–015, PPL-1).

**Independent Test**: a roster naming one person as Decider only; a move under that name succeeds, under an
unrecognized name is refused by name; joining a team space and granting a second member the Decider role makes
a move under their own name succeed too (spec.md's own Independent Test for US2).

- [X] T019 [P] [US2] `kiln/packages/record/src/config/read.ts`: `WorkshopConfigFile` gains an optional
  `roster?: { person: string; roles: string[] }[]` field, read/written alongside the existing `roles`
  (`readWorkshopConfig`/`writeWorkshopConfig`); `roster` is `undefined` until the first edit (data-model.md §4,
  research.md R3).
- [X] T020 [P] [US2] `kiln/packages/record/src/config/roster.ts` (NEW): `rosterEntries(workshop)` (derives the
  synthetic single-owner entry from `owner`/`roles` when `roster` is absent); `roleFor(entries, actor, role)`;
  `canEditRoster(entries, actor)` (true when `actor` holds Decider, or when the roster is still the synthetic
  single-owner shape and `actor === owner`) — pure, no I/O beyond what `workshop` already carries in memory.
- [X] T021 [US2] (depends on T020) `kiln/packages/durable/src/gate/move.ts`: `submitMove` reads the workshop's
  own config via `s.configDir`, calls `roleFor` against the target gate's own decider role, and
  `return refused("not-authorized")` first, before any other check, when it is false (research.md R4 — the
  already-declared, never-fired `RefusalReason` literal).
- [X] T022 [US2] (depends on T020) `kiln/packages/durable/src/gate/delegation.ts`: `armDelegation`/
  `disarmDelegation` gain the identical check, against the Decider role.
- [X] T023 [US2] (depends on T020) Locate the wiki-edit command's real call site and add the identical check
  against the Curator role.
- [X] T024 [US2] (depends on T020) `kiln/packages/cli/src/roster-commands.ts` (NEW): `kiln roster show`,
  `grant <person> --role`, `revoke <person> --role` — `grant`/`revoke` call `canEditRoster` first, refuse by
  name otherwise, commit `roster.edited` on success or `roster.action-refused` (naming
  `action: "roster-edit"`) on refusal (contracts/team-space-files.md).
- [X] T025 [US2] (depends on T021, T022, T023) Each of `move.ts`/`delegation.ts`/the wiki-edit path commits
  `roster.action-refused` (naming which `action`) on a role-gated refusal.
- [X] T026 [P] [US2] `kiln/packages/record/tests/config/roster.test.ts`: the synthetic single-owner derivation;
  `roleFor` true/false; `canEditRoster` true for a listed Decider, true for the solo owner with no roster
  configured yet, false otherwise.
- [X] T027 [P] [US2] `kiln/packages/durable/tests/gate/move.test.ts` (new cases): a move by an actor not on the
  roster for the needed role is refused `not-authorized`; a move by one who is succeeds unchanged.

**Checkpoint**: an unrecognized actor is refused, by name, everywhere a role is checked; a workshop that has
joined no team space and never edited its roster behaves exactly as before this row — independently testable,
no dependency on US1.

---

## Phase 5: User Story 3 - Asking a teammate, and handing over a decision (Priority: P2)

**Goal**: opinion requests, required-review requests, and delegated-decider grants as one signed request shape;
a currently-waiting gate handed over, in-workshop with no grant needed or cross-workshop with one; expiry and
revocation both real (spec.md FR-020–026, TEAM-5, HITL-4).

**Independent Test**: an opinion request's answer appears as attributed evidence, settling nothing; a
required-review rule's own brief shows it outstanding until a signed approval arrives, through KILN or mirrored
from the real pull request; a delegated decider's own decision settles the gate within its own bound; a
hand-over continues the wait under the new person's name, recorded (spec.md's own Independent Test for US3).

- [X] T028 [P] [US3] `kiln/packages/team/src/requests.ts` (NEW): `sendRequest` (writes `requests/<id>.json`,
  one of the four `kind`s, signed); `respond` (writes `requests/<id>.response.json`, signed); `revoke` (only the
  original `from` workshop, only before a response exists, sets `revokedAt`); `isExpired` for an `opinion`
  request (3/7-day timers, mirroring `claims.ts`'s own `isExpired`, research.md R1a/R5).
- [X] T029 [US3] (depends on T028) `kiln/packages/team/src/subscribe.ts`: a fifth change-detection pass for
  `requests/`, verified by signature exactly as claims are (never by quorum).
- [X] T030 [US3] (depends on T028, T029) `kiln/packages/cli/src/team-commands.ts`: add `request send --kind
  <opinion|required-review|delegated-decider|hand-over>`, `request respond`, `request revoke`, `request list`
  subcommands (contracts/team-space-files.md); commits `team.request-sent` (sender's own host) /
  `team.request-received` (receiver's own host, at their next `subscribe`) / `team.response-signed` /
  `team.request-revoked`; the first `subscribe`/`request list` call past an opinion request's own 7-day mark
  commits `team.request-expired`.
- [X] T031 [US3] (depends on T020) `kiln/packages/durable/src/gate/hand-over.ts` (NEW): the in-workshop case —
  `handOver(gateId, from, to, by)` checks `roleFor` (T020) against the waiting gate's own needed role, refuses
  by name otherwise, writes a small local (never team-space, never signed) record naming who handed the wait to
  whom, and commits a workshop-local hand-over event (reusing an existing gate event if one already fits, else
  a new one named at implementation time).
- [X] T032 [US3] (depends on T021, T030) `kiln/packages/durable/src/gate/move.ts`: `submitMove`'s own roster
  check (T021) additionally treats an accepted cross-workshop `delegated-decider`/`hand-over` grant (an
  unrevoked, unexpired `requests/` entry with a matching `response.json` approval) as equivalent to a roster
  entry for the span it covers.
- [X] T033 [US3] (depends on T030) `kiln/packages/durable/src/walk/full-brief.ts`: surface a feature's own
  pending/answered opinion requests as attributed evidence (settling nothing); surface an outstanding
  required-review request the same way (US4 wires its OWN gate-condition reading of the same data at `"9-pr"`;
  this task covers the generic "shown as evidence" case only).
- [X] T034 [P] [US3] `kiln/packages/team/tests/requests.test.ts`: `sendRequest`/`respond`/`revoke` round-trip
  for each `kind`; `isExpired` at 3/7 days; `revoke` refused once a response already exists.
- [X] T035 [P] [US3] `kiln/packages/durable/tests/gate/hand-over.test.ts`: in-workshop hand-over to a listed
  Decider succeeds and is recorded; to someone not on the roster is refused by name; a one-person workshop with
  no second roster entry and no team space offers neither hand-over form at all.

**Checkpoint**: all three ask forms and both hand-over forms work, signed and recorded on both sides when they
cross workshops — independently testable, depends on US2's own roster to mean anything (a permitted Decider
needs a real roster check behind it), no dependency on US1.

---

## Phase 6: User Story 4 - The Merge gate knows it is merging into a shared `main` (Priority: P2)

**Goal**: the Merge gate's own brief shows every required review/check outstanding or satisfied, the feature's
own real merge-queue position where one exists, and base drift unchanged (spec.md FR-030–033, TEAM-6).

**Independent Test**: a required-review team rule's own outstanding/satisfied state and a required check's own
outstanding state both show by name in the brief; a real merge-queue position mirrors the host exactly; base
drift shows exactly as it already did before this row (spec.md's own Independent Test for US4).

- [X] T036 [P] [US4] `kiln/packages/server/src/pull-request-port.ts`: implement `postReview` (shells to `gh pr
  review --approve`, mirroring a KILN-signed `required-review` approval onto the real pull request), commits
  `pull-request.review-posted` naming success/failure; implement `requiredChecks` (`gh pr checks`); implement
  `queuePosition` (the host's own real merge-queue state, or `"no-queue"`) — the SAME file that already shells
  to `gh` for `open`/`teammateEdits` (research.md R7).
- [X] T037 [US4] (depends on T036, T008) `kiln/packages/durable/src/walk/full-brief.ts`'s `"9-pr"` block:
  replace the literal `evidence.ciResult = "not yet available"` and `evidence.requiredReviewers = "not yet
  available"` with real `requiredChecks()`/matching-`required-review`-rule calls when `s.pullRequest` is
  present, falling back to the same literal when absent; add `evidence.requiredReviews` (every matching rule,
  outstanding or satisfied, by name) and `evidence.queuePosition` (research.md R8).
- [X] T038 [US4] (depends on T037) The Merge gate's own approve move, once a `required-review` approval is
  signed through KILN (US3's `request respond --decision approve`), calls `postReview` in the same commit path
  that already triggers other Merge-gate side effects — never a second settlement path (FR-021).
- [X] T039 [P] [US4] `kiln/packages/server/tests/pull-request-port.test.ts` (new cases): `postReview`/
  `requiredChecks`/`queuePosition` against a mocked `gh` call surface, matching `open`'s own existing test
  convention (no real network, no real GitHub credentials).

**Checkpoint**: the Merge gate's own brief shows real team conditions, satisfied or outstanding, with base drift
unchanged — independently testable, depends on US3 for how a required-review approval becomes signed, but the
EVIDENCE-SHOWING half (T037) is testable against a directly-written `requests/` fixture without US3's own CLI.

---

## Phase 7: User Story 5 - What the team learns, every member can read (Priority: P3)

**Goal**: a team-wide knowledge tier, pinned read-only into every member's own factory vault as `team/`,
offered for publishing at a feature's own merge (spec.md FR-040–043, TEAM-7).

**Independent Test**: a published page appears, read-only, under `team/` in another member's own vault at their
next feature admission; a merged feature's own brief offers publishing its story, defaulting to not yet
(spec.md's own Independent Test for US5).

- [X] T040 [P] [US5] `kiln/packages/knowledge/src/team-pin.ts` (NEW): `makeTeamPinConsumer(vaultPath,
  teamKnowledgePath): Consumer` — mirrors `workshop-pin.ts` exactly (plain recursive copy into `team/` at gate0
  admission, research.md R9).
- [X] T041 [US5] (depends on T040) Register the new `Consumer` alongside the existing workshop-pin registration,
  at the SAME gate0-admission commit point.
- [X] T042 [US5] (depends on T041) `kiln/packages/durable/src/walk/full-brief.ts`'s `addsToKnowledgeOf`: add
  `teamNewerVersionExists`, computed the same way `workshopNewerVersionExists` already is.
- [X] T043 [US5] The Merge gate's own brief, for a feature that merges, offers publishing its story/
  implementation-notes to team knowledge, defaulting to not yet (FR-042) — wired through the existing
  publish-to-knowledge command surface, writing to the team space's own reserved `knowledge/` directory when
  accepted.
- [X] T044 [P] [US5] `kiln/packages/knowledge/tests/team-pin.test.ts`: a published page is copied into `team/`
  on pin; an unpublished edit is not; `teamNewerVersionExists` flips true only once the live team knowledge has
  changed since the pin.

**Checkpoint**: team knowledge is real, pinned, and offered at merge — independently testable, no dependency on
any other story.

---

## Phase 8: User Story 6 - Seeing the team, for real (Priority: P3)

**Goal**: the Team space (S10) and People (S18) screens show real state, replacing their own former static
fixtures (spec.md FR-050–051, TEAM-screens).

**Independent Test**: every region of both screens shows real state against a workshop subscribed to a team
space with at least one other member, one claim, one pending proposal, and one asked-for opinion; a refresh
after a change (a new member, a new claim) shows it correctly (spec.md's own Independent Test for US6).

- [X] T045 [P] [US6] `kiln/packages/cli/src/team-space-screen.ts` (NEW): reads `TeamApi.claims()`/
  `overlapFor()`, `TeamRule`s, pending `requests/`, and `TeamApi.roadmapItems()`, shaped into
  `data/s10-team-space.js`'s own already-approved fixture shape (research.md R10).
- [X] T046 [P] [US6] `kiln/packages/cli/src/people-screen.ts` (NEW): reads `rosterEntries()` alone, shaped into
  `data/s18-people.js`'s own already-approved fixture shape — independent of whether a team space exists
  (FR-013, research.md R10).
- [X] T047 [US6] (depends on T045, T046) Wire both modules into whichever route/handler currently serves S10's
  and S18's own mock data (the same wiring `models-and-policy-screen.ts` already uses for S9), replacing the
  fixture entirely.
- [X] T048 [P] [US6] `kiln/packages/cli/tests/team-space-screen.test.ts` and `people-screen.test.ts`: each
  region/field present and correctly shaped against a fixture team-space/roster state; a solo workshop with no
  team space shows the single-person People screen unchanged in shape.

**Checkpoint**: both screens show real data end to end — independently testable, depends on every other story
for there to be anything real to show, but each screen's own wiring is itself mechanical once that data exists.

---

## Phase 9: Polish & Cross-Cutting Concerns

- [X] T049 [P] Edge cases reviewed against the actual implementation (spec.md's own nine Edge Cases): no team
  space joined degrades every story to today's single-workshop behavior; a claim's own workshop going offline
  mid-feature; an exclusive claim's own workshop offline past 48 hours; one person holding both a required
  reviewer's role and the deciding role; a delegated decider's own bound expiring mid-decision; a hand-over to
  someone the roster/team space does not recognize; a merge-queue position changing between two brief renders;
  two workshops proposing the identical new protected-path rule concurrently.
- [X] T050 [P] `node kiln/tests/run.ts --new-only` (full repo) and `kiln check`, confirming no new dead-type or
  boundary-check failures beyond whatever T001 already recorded as pre-existing.
- [X] T051 Run `quickstart.md`'s six scenarios end to end against two real workshops subscribed to the same team
  space, with a real `gh`-authenticated remote for US4's own merge-queue/CI mirroring.
- [X] T052 [P] `docs/concepts/team-space.md` needs no edit — this row implements §7/§8/§9/§10/§11's own
  already-decided shape; confirm no real divergence was found during implementation beyond the scope narrowings
  already flagged in spec.md's own Assumptions.

---

## Dependencies & Execution Order

### Phase Dependencies

- **Setup (Phase 1)**: no dependencies — can start immediately.
- **Foundational (Phase 2)**: depends on Setup — BLOCKS all user stories.
- **User Stories (Phase 3-8)**: all depend on Foundational completion.
  - US1 (Phase 3) and US2 (Phase 4) have no dependency on each other or on any later story.
  - US3 (Phase 5) depends on US2's own roster (`roleFor`) to mean anything, no dependency on US1.
  - US4 (Phase 6) depends on US3 for how a required-review approval is signed, but its own evidence-showing
    half is independently testable against a fixture.
  - US5 (Phase 7) has no dependency on any other story.
  - US6 (Phase 8) depends on US1/US2/US3 for there to be real data to show, but its own wiring is mechanical.
- **Polish (Phase 9)**: depends on every user story actually wanted being complete.

### Within Each User Story

- The pure/data-producing module (`claims.ts`/`roster.ts`/`requests.ts`) before the gate- or command-path wiring
  that calls it.
- `subscribe.ts`'s own verification pass before any command that depends on trusting its own output.
- Gate-commit-path wiring before the brief additions that read its own output.
- Implementation before its own tests.

### Parallel Opportunities

- All Setup tasks marked [P] can run in parallel.
- T003/T004/T005/T008/T009 (the five independent Foundational primitives) can all run in parallel; T006/T007
  each depend on all three catalog tasks.
- US1 and US2 can be fully built and tested in parallel with each other — neither shares a file with the other.
- US5 can start as soon as Foundational lands — it does not need to wait for US1/US2/US3/US4.
- Within US3, T028 (requests.ts) and T031 (hand-over.ts, depends only on US2's T020) can run in parallel.

---

## Parallel Example: User Story 1's claim mechanism

```bash
# Launch the two independent write-ups for User Story 1:
Task: "claims.ts in kiln/packages/team/src/claims.ts"
Task: "claims.test.ts in kiln/packages/team/tests/claims.test.ts"
```

---

## Implementation Strategy

### MVP First (User Stories 1 and 2 Only)

1. Complete Phase 1: Setup.
2. Complete Phase 2: Foundational (CRITICAL — blocks all stories).
3. Complete Phase 3: User Story 1 — claims and protected paths.
4. Complete Phase 4: User Story 2 — the real roster.
5. **STOP and VALIDATE**: both of TEAM-4/PPL-1's own safety foundations work end to end, independently, before
   any cross-workshop asking, team-aware merge, team knowledge, or screen work exists.

### Incremental Delivery

1. Setup + Foundational → foundation ready.
2. Add US1 (claims) → test independently → overlap and exclusivity already real.
3. Add US2 (roster) → test independently → an unrecognized actor is already refused everywhere.
4. Add US3 (asking + hand-over) → test independently → opinions/required-review/delegation/hand-over all real.
5. Add US4 (team-aware Merge gate) → test independently → the Merge gate's own brief shows real conditions.
6. Add US5 (team knowledge) → test independently → a shared knowledge tier is real.
7. Add US6 (screens) → test independently → S10/S18 show real state.

## Notes

- Tests are included because the codebase this row ships into already follows a one-file-per-module,
  `node:test`-via-`tests/run.ts` testing convention throughout — matching `specs/035-existing-codebases-part-2/
  tasks.md`'s own precedent, not because spec.md explicitly requested TDD.
- `[P]` tasks touch different files with no dependency between them.
- `[Story]` labels map every user-story-phase task to US1-US6 for traceability.
- Seven of this row's own nine new event types were already named and shaped by r38's own forward-looking
  placeholder in `contracts/src/events/catalog/team.ts` (T003) — no task above invents a duplicate of one that
  already exists; only `team.request-expired`/`team.request-revoked` (T003), `roster.edited`/
  `roster.action-refused` (T004), and `pull-request.review-posted` (T005) are genuinely new.
- No task adds an event for "overlap shown," "CI status shown," or "queue position shown" on their own — all
  three stay read-only evidence inside an existing brief (T016/T037), the same reasoning r30/r31 already applied
  to their own read-only evidence fields.
