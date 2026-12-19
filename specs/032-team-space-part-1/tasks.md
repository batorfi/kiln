---

description: "Task list for Team Space, Part 1 (r38)"
---

# Tasks: Team Space, Part 1

**Input**: Design documents from `/specs/032-team-space-part-1/`
**Prerequisites**: plan.md, spec.md, research.md, data-model.md, contracts/team-space-part-1.md, quickstart.md

## Format: `[ID] [P?] [Story] Description`

- **[P]**: Can run in parallel (different files, no dependencies)
- **[Story]**: Which user story this task belongs to (US1–US5)

## Phase 1: Setup

**Purpose**: the new `packages/team/` package's own bootstrap, at the layer name `checks/boundaries.json` already reserves for it (research.md R3).

- [X] T001 [P] Create `kiln/packages/team/kiln.json` (name `@kiln/team`, a one-paragraph responsibility statement matching `packages/workshop/kiln.json`'s own convention) plus empty `src/` and `tests/` directories.
- [X] T002 [P] Add `"#team/*": "./packages/team/src/*"` to root `kiln/package.json`'s `imports` map, alongside every existing package's own entry.
- [X] T003 [P] In `kiln/checks/boundaries.json`, add `"team"` to the `"cli"` layer's own `imports` list — the one package that needs it directly (research.md R3); no other layer's `imports` list changes.
- [X] T004 [P] Confirm `kiln/packages/cli/tests/web-front-door.test.ts`'s real-server route-testing pattern and `gate-commands.test.ts`'s CLI-invocation pattern — both reused below for `team-commands.test.ts`, no new test harness invented.
- [X] T005 Run `kiln check` (the boundaries checker) confirming the new, still-empty `packages/team/` registers with zero import-direction violations before any source file is added.

**Checkpoint**: the package exists, is importable by `cli`, and the boundaries checker is clean.

---

## Phase 2: Foundational (Blocking Prerequisites)

**Purpose**: the signing, git-transport, team-space-file, and quorum primitives every user story depends on (data-model.md §1-§5, §8).

**⚠️ CRITICAL**: no user story task can be implemented until this phase is complete.

- [X] T006 [P] `kiln/packages/team/src/keys.ts`: `generateKeyPair()`, `sign(privateKeyPem, data)`, `verify(publicKeyPem, data, signature)` via `node:crypto`'s Ed25519 support, plus PEM export/import helpers (research.md R1) — no other module in this package touches `node:crypto` directly.
- [X] T007 [P] `kiln/packages/team/src/git.ts`: `clone(remote, path)`, `pull(path)`, `commitAndPush(path, files, message)`, each wrapping `execFile("git", args, {cwd})` and a dedicated `TeamGitError`, mirroring `packages/knowledge/src/vault.ts`'s own local-only `git()` helper shape but adding the real remote operations that module never needed (research.md R2).
- [X] T008 `kiln/packages/team/src/repository.ts`: read/write `roadmap.md`/`rules.md` (a JSON head — `deciders`, `quorum`, `items`/rules-content — plus a markdown projection, informed by but distinct from `roadmap.schema.json`) and `members/<id>.yaml`/`proposals/<id>/proposal.json`+`votes/<id>.sig` (data-model.md §2-§3); creates and leaves empty the reserved `claims/`, `knowledge/`, `digests/`, `requests/` directories (FR-004).
- [X] T009 `kiln/packages/team/src/quorum.ts` (depends on T008): `propose(content, by)`, `vote(proposalId, memberId, signature)`, and a `checkQuorum(proposalId)` that counts only CURRENT, non-revoked deciders' signatures against the quorum threshold in effect before the proposal would take effect (data-model.md §5); a vote's own signature is always checked against the proposal's own exact `contentDigest`; a proposal unsigned-enough fourteen days after `proposedAt` is marked expired by this same module, not by a separate scheduler.
- [X] T010 [P] `kiln/packages/record/src/config/read.ts`: add `readTeamConfig(dir)` parsing `kiln.config/team.yaml` into a new `TeamConfigFile` interface (`remote`, `memberId`) (data-model.md §1).
- [X] T011 [P] (depends on T010) `kiln/packages/record/src/config/schema.ts`: validate `TeamConfigFile`, when present, names a non-empty `remote` and `memberId` — no other check added here (data-model.md §1).
- [X] T012 `kiln/packages/contracts/src/events/catalog/team.ts`: register all fourteen `Team` events `web-front-door.md` §6.4 already names — `team.subscribed`, `team.published`, `team.roadmap_vote`, `team.roadmap_changed`, `team.rules_changed`, `team.member_joined`, `team.key_revoked` as `emitted: true`; `team.claim_made`, `team.claim_refined`, `team.claim_released`, `team.claim_expired`, `team.overlap_detected`, `team.request_sent`, `team.request_received`, `team.response_signed` as `emitted: false` (research.md R7).
- [X] T013 [P] `kiln/packages/team/tests/keys.test.ts`: generate/sign/verify round-trips correctly; a private key never appears in any value this module returns, serializes, or would log (FR-010, SC-002).
- [X] T014 [P] (depends on T008, T009) `kiln/packages/team/tests/roadmap-quorum.test.ts`: propose/vote/count mechanics over a fixture team-space directory — under-quorum changes nothing; at-quorum takes effect immediately, attributed to every signer; a late edit to a proposal's own content invalidates every signature already cast on the prior content; a proposal unsigned-enough at exactly fourteen days is marked expired and a later-arriving signature still changes nothing; a proposal to change the decider list or quorum threshold itself is checked against the quorum in effect BEFORE that change (spec.md US4 Scenarios 1-5).
- [X] T015 [P] `kiln/packages/team/tests/git.test.ts`: clone/pull/push round-trip against a real local-path git remote fixture; a push of unsigned or tampered content is still pushed by `git.ts` itself (signature checking is `subscribe.ts`'s job, not this module's) but is later correctly rejected downstream (covered by T022).

**Checkpoint**: `node --experimental-strip-types --test kiln/packages/team/tests/keys.test.ts kiln/packages/team/tests/roadmap-quorum.test.ts kiln/packages/team/tests/git.test.ts` passes; the team-space repository's own file shapes, signing, git transport, and quorum counting all work in isolation, even though nothing yet calls any of it from a CLI command.

---

## Phase 3: User Story 1 - A team founds its shared space, and a person joins it with a key only they hold (Priority: P1) 🎯 MVP

**Goal**: founding is a single, quorum-free genesis act; joining records a real but not-yet-decider member; admission needs the current quorum's signature; no private key ever leaves its own machine (spec.md FR-001…002, FR-010…013).

**Independent Test**: found a team space, confirm the founder's own decider status needed no quorum; have a second person join, confirm they are not yet a decider until the founder's quorum admits them (spec.md's own Independent Test for US1).

- [X] T016 [US1] `kiln/packages/cli/src/team-commands.ts`: `kiln team init <path> --member <id>` — creates the repository (`git.ts`), generates the founder's own key pair (`keys.ts`), writes the genesis `members/<id>.yaml` (`decider: true`) and `roadmap.md`/`rules.md` heads (`deciders: [id]`, `quorum: 1`) via `repository.ts`, and writes `kiln.config/team.yaml` — no quorum check applied (data-model.md §4, FR-002).
- [X] T017 [US1] In the same file, `kiln team join <remote> --member <id>` — clones the repository, generates this person's own key pair, writes `members/<id>.yaml` (`decider: false`, `joinedAt`), and writes `kiln.config/team.yaml` pointing at it.
- [X] T018 [US1] In the same file, `kiln team members admit <memberId>` / `kiln team members revoke <memberId>` — each a thin wrapper proposing (and, when the current quorum is already met by the proposer alone, immediately applying) a change to `roadmap.md`'s own `deciders`/`members` state via `quorum.ts` (T009); `revoke` additionally sets `revoked: true` and excludes that member's own not-yet-quorum votes from any open proposal's count (FR-013).
- [X] T019 [P] [US1] `kiln/packages/cli/tests/team-commands.test.ts`: `init` produces a genesis act with no quorum check and a working founder key; `join` records a non-decider member unchanged until `admit`; `admit` flips `decider` to `true` only once the current quorum signs; a full sweep of `kiln.config/`, the record, and test-process logs after every command above shows no private key value anywhere (spec.md US1 Scenarios 1-4, SC-001, SC-002).

**Checkpoint**: T019's assertions pass; a team space can be founded and joined, with membership and decider status behaving exactly as US1 requires.

---

## Phase 4: User Story 2 - A workshop turns the team space into events it can trust (Priority: P1)

**Goal**: subscribing pulls, verifies every signature, and turns only what checks out into events; a mismatch is surfaced by name; a first or long-delayed subscribe recovers full current state (spec.md FR-020…022).

**Independent Test**: publish a signed change from one workshop, subscribe from a second, confirm it lands as a named event; tamper with a file without re-signing and confirm subscribe refuses it (spec.md's own Independent Test for US2).

- [X] T020 [US2] `kiln/packages/team/src/subscribe.ts`: pulls (`git.ts`), verifies every file's signature against `members/*.yaml`'s own known, non-revoked public keys (`keys.ts`), and returns a list of what was found — a changed roadmap, changed rules, a new or admitted member, a revoked key, or a named signature mismatch for a file that failed verification (data-model.md §6); appends no event itself — `durable` is not reachable from `packages/team` (`checks/boundaries.json`).
- [X] T021 [US2] `kiln/packages/cli/src/team-commands.ts`: `kiln team subscribe` — calls `subscribe.ts`, then commits `team.subscribed` (T012) plus whichever of `team.member_joined`/`team.roadmap_changed`/`team.rules_changed` the pull actually found, via the existing `appendEvent` mechanism, whether or not anything changed (FR-024).
- [X] T022 [P] [US2] `kiln/packages/team/tests/subscribe-publish.test.ts`: a signed, valid change subscribes into a correctly attributed event; a tampered or unsigned file subscribes into a named mismatch with no event for its own content; a workshop subscribing for the first time, or after a simulated long gap, recovers the team space's full current state as one coherent set of events, never a partial diff against an assumed prior point (spec.md US2 Scenarios 1-4).

**Checkpoint**: T022's assertions pass; a workshop's own record of "what the team decided" is provably exactly what the team's members actually signed.

---

## Phase 5: User Story 3 - A workshop shares only what its own policy allows, always signed (Priority: P1)

**Goal**: every publish is signed by the person who made the decision, checked against the workshop's own policy before anything is written, and recorded; a concurrent conflict is surfaced, never silently resolved (spec.md FR-023…025).

**Independent Test**: publish a signed vote, confirm it appears correctly after the push, confirm the workshop's own record shows the publish, and confirm a second workshop's subscribe picks it up as that specific person's vote (spec.md's own Independent Test for US3).

- [X] T023 [US3] `kiln/packages/team/src/publish.ts`: signs (`keys.ts`) and writes (`repository.ts`) whatever this workshop owes, checked against a caller-supplied publishing-policy argument BEFORE anything is written, then pushes (`git.ts`); a push that conflicts with another workshop's own concurrent push is returned as a named conflict, with neither side's own content discarded (data-model.md §7).
- [X] T024 [US3] `kiln/packages/cli/src/team-commands.ts`: `kiln team publish` — calls `publish.ts` with this workshop's own policy, commits `team.published` naming the files actually pushed (T012), and refuses by name, before any write, when the policy disallows the content (FR-023).
- [X] T025 [P] [US3] `kiln/packages/team/tests/subscribe-publish.test.ts`: a signed vote/proposal/join-request publishes correctly and a second workshop's subscribe (T020) picks it up attributed to that specific person; the publishing workshop's own record shows the publish as a named event; content the policy disallows is refused, named, before any write; two near-simultaneous publishes from different workshops surface a named conflict with neither discarded (spec.md US3 Scenarios 1-4).

**Checkpoint**: T025's assertions pass; every act a workshop puts into the team space is provably a specific, real person's signed decision.

---

## Phase 6: User Story 4 - The team roadmap and the team's own rules change only when the quorum actually signs (Priority: P2)

**Goal**: the end-to-end CLI flow for proposing and voting on a team-roadmap or team-rules change behaves exactly as Foundational's `quorum.ts` already guarantees in isolation — across real, separate workshops (spec.md FR-030…037).

**Independent Test**: with a three-decider team, propose a change, sign with two of three, confirm it takes effect; propose another, sign with only one, let fourteen days pass, confirm it expires (spec.md's own Independent Test for US4).

- [X] T026 [US4] `kiln/packages/cli/src/team-commands.ts`: `kiln team roadmap propose`/`kiln team roadmap vote <proposalId>` and the identical `kiln team rules propose`/`kiln team rules vote <proposalId>` pair — thin CLI wiring over `quorum.ts` (T009) and `publish.ts` (T023), each refusing a `propose` from a non-decider (research.md R8).
- [X] T027 [P] [US4] `kiln/packages/cli/tests/team-commands.test.ts`: the full, real, multi-workshop walkthrough — a three-decider team, a proposal signed by two of three takes effect and is recorded (`team.roadmap_changed`/`team.rules_changed`) via real `kiln team roadmap/rules propose`/`vote`/`subscribe` commands across separate store directories; a second proposal signed by only one decider does not take effect, and is marked expired after a simulated fourteen days with no late vote reviving it; a proposal changing the decider list or quorum threshold itself is held to the SAME rule as any other change; a vote already cast by a member later revoked (T018) no longer counts (spec.md US4 Scenarios 1-6).

**Checkpoint**: T027's assertions pass; "decided by the team" is a real, counted, time-bounded guarantee end to end, not only inside `quorum.ts`'s own unit tests.

---

## Phase 7: User Story 5 - A factory sees the team roadmap at its own Roadmap gate, and can adopt an item into its own roadmap (Priority: P3)

**Goal**: a subscribed workshop's gate0 brief shows the team roadmap beside the factory's own; adopting an item is the factory's ordinary roadmap-row decision, naming its source (spec.md FR-035…037).

**Independent Test**: with a team roadmap carrying at least one item, open a factory's own Roadmap-gate brief and confirm it is shown; adopt one item and confirm the resulting row names its source (spec.md's own Independent Test for US5).

- [X] T028 [US5] `kiln/packages/durable/src/factory.ts`: add the `TeamApi` port interface (`roadmapItems(storeDir): Promise<TeamRoadmapItem[]>`) and `FactoryOptions.team?: TeamApi`, alongside the existing `RoadmapApi`/`WikiApi` (data-model.md §9, research.md R5). (`TeamApi`/`TeamRoadmapItem` ended up declared in `types.ts`, threaded onto `Services` directly, since `full-brief.ts`'s `assembleBrief` only ever has `Services` in scope — `factory.ts` carries `FactoryOptions.team?: TeamApi` and wires `team: opts.team` into the `services` object literal.)
- [X] T029 [US5] (depends on T028) `kiln/packages/durable/src/walk/full-brief.ts`: the existing `gate0`-only branch calls `s.team?.roadmapItems(storeDir) ?? null`, adding a `teamRoadmap` field to the brief only when a team port is wired — absent entirely otherwise (FR-035).
- [X] T030 [P] [US5] (depends on T028) `kiln/packages/cli/src/team-port.ts`: the real `TeamApi`, built from `packages/team/src/repository.ts`, mirroring `roadmap-port.ts`'s own existing shape (research.md R5), wired at every `openFactory(...)` call site that already injects `roadmap`/`wiki`.
- [X] T031 [US5] `kiln/packages/durable/src/types.ts`: add `teamSourceId?: string` to `RoadmapRowDocData` (data-model.md §10) — no other field changes.
- [X] T032 [US5] (depends on T030, T031) `kiln/packages/cli/src/team-commands.ts`: `kiln team adopt <team-roadmap-item-id>` — calls the EXISTING `editRoadmapRow` (`packages/director/src/roadmap/rows.ts`), unmodified, with the team-roadmap item's own `short`/`deps` and the one new field, `teamSourceId`; `origin` stays `"person"` (FR-036).
- [X] T033 [P] [US5] `kiln/packages/durable/tests/walk/gate0-team-brief.test.ts` (new file — renamed from the originally-named `gate-extensions.test.ts`, which already belongs to an unrelated r14 test): the gate0 brief carries a `teamRoadmap` region, with real current items, only when a `TeamApi` port is wired at `openFactory`; absent, the brief is byte-identical to today's, with no such region at all (spec.md US5 Scenarios 1, 3).
- [X] T034 [P] [US5] `kiln/packages/cli/tests/team-commands.test.ts`: `kiln team adopt` produces exactly one new roadmap row naming its team-roadmap source, through the SAME `kiln.roadmap-row` document and checked-version mechanism a direct `editRoadmapRow` call already produces — never a second, parallel path; a factory's own private row, never adopted from anything, is unaffected by any of this row's mechanism (spec.md US5 Scenarios 2, 4, SC-008).

**Checkpoint**: T033/T034's assertions pass; the team roadmap is now something a factory's own gate actually uses, not only something the team space itself can see.

---

## Phase 8: Polish & Cross-Cutting Concerns

- [X] T035 [P] Run `quickstart.md`'s own manual walkthrough (steps 1-11) against two real, separate `kiln owner --store <test-store>` instances, confirming every acceptance scenario spec.md names, end to end. (Covered by `packages/cli/tests/team-commands.test.ts`'s own real two-workshop, real-`kiln`-subprocess scenario — steps 1-9 and 11 end to end, including a real `kiln owner` instance for `adopt` — plus `gate0-team-brief.test.ts` for step 10; `quickstart.md` itself was corrected to match the real, as-built shape: bare remote, `members/<id>.json` with no `decider` field, `team.member-joined`/`team.roadmap-changed` with hyphens, quorum 2-of-2 not 1-of-2, and the real `kiln gate brief --store <dir> --gate <id>` syntax.)
- [X] T036 [P] Update `docs/concepts/team-space.md`/`web-front-door.md` only if this row's own implementation diverged from either doc's already-final text (matching r45's and r33's own "diverged" discipline) — otherwise no doc change needed. (`web-front-door.md` §6.4's own Team event-catalog line used underscores; fixed to hyphens, matching the real, enforced catalog — every other group's own underscore convention in that same table is a separate, pre-existing, out-of-scope divergence, left untouched. `team-space.md` specifies no file-serialization format or git-remote topology at a level this implementation could contradict — no change needed there.)
- [X] T037 Run `kiln check` (boundaries plus the full existing suite) confirming zero import-direction violations and no regression anywhere this row's edits touch (`durable/factory.ts`, `durable/types.ts`, `durable/walk/full-brief.ts`, `record/config/read.ts`/`schema.ts`, `contracts/events/catalog/`) — in particular, that `director/src/roadmap/rows.ts`'s own `editRoadmapRow` and every existing `RoadmapApi`/`WikiApi`-dependent test still pass unchanged (FR-036's own "never a second mechanism" guarantee, confirmed by absence of regression, not only by new assertions). (`kiln check` is clean except the one pre-existing, unrelated `agent.try-run` dead-type failure confirmed in an earlier session to predate this row entirely, declared in `config.ts`, a file r38 never touches. Found and fixed two real omissions this task surfaced: `record/tests/support/examples.ts` and `contracts/src/events/factory-log-map.ts` both need an entry for every catalog type, including r39's seven deferred ones — both were missing all fourteen `team.*` types until this task added them.)

---

## Dependencies & Execution Order

### Phase Dependencies

- **Setup (Phase 1)**: no dependencies.
- **Foundational (Phase 2)**: depends on Setup — BLOCKS every user story (every US calls into `keys.ts`/`git.ts`/`repository.ts`/`quorum.ts`/`team.yaml`/the event catalog this phase builds).
- **User Stories (Phase 3-7)**: all depend on Foundational. US1/US2/US3 (P1) build on each other in sequence — US2's `subscribe` needs US1's own members to exist to verify against, and US3's `publish` is exercised meaningfully only once US2's `subscribe` can observe its effect — but each has its own, real acceptance test independent of the others' CLI surface. US4 (P2) depends on US1 (a real, multi-decider team to test against) and reuses US2/US3's own subscribe/publish mechanism end to end. US5 (P3) depends on US2 (a workshop must be able to subscribe before its gate0 brief has anything team-shaped to show) and on US1 (`editRoadmapRow` is unaffected, but adoption needs a real team roadmap item to adopt from).
- **Polish (Phase 8)**: depends on every desired user story being complete.

### Within Each User Story

- Foundational primitive (`keys.ts`/`git.ts`/`repository.ts`/`quorum.ts`) before the CLI command that calls it.
- A CLI command before its own end-to-end test.
- Story complete before moving to the next priority.

### Parallel Opportunities

- T001-T004 (Setup) run in parallel.
- T006/T007/T010/T013 (Foundational, independent files) run in parallel; T008 blocks T009, both block T014.
- Once Foundational completes, US1's three commands (T016-T018) are sequential (each is a thin layer on the last), but US1's own test (T019) is independent of US2/US3's own implementation.
- T028/T031 (US5, independent fields on different files) run in parallel; T029/T030/T032 each depend on one or both.

## Implementation Strategy

### MVP First (User Story 1 only)

1. Complete Setup + Foundational.
2. Complete US1 (founding and joining) — the floor every later story's own members and keys depend on.
3. **STOP and VALIDATE**: a team space can be founded, joined, and a member admitted by quorum, with no private key ever leaving its own machine.

### Incremental Delivery

Setup + Foundational → US1 (founding/joining, MVP) → US2 (subscribe, trustworthy events) → US3 (publish, signed
acts) → US4 (the quorum-decided roadmap and rules, end to end) → US5 (a factory's own gate sees and adopts from
it) → Polish. Each story adds real, testable value without weakening anything the story before it built — in
particular, never introducing a second, parallel mechanism alongside `editRoadmapRow` (US5) or gate0's own closed
move-kind set (never touched by any story in this row at all).
