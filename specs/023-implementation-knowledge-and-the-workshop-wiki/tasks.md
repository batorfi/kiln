---

description: "Task list for r24: implementation knowledge and the workshop wiki"
---

# Tasks: Implementation knowledge and the workshop wiki

**Input**: Design documents from `/specs/023-implementation-knowledge-and-the-workshop-wiki/`

**Prerequisites**: plan.md, spec.md, research.md, data-model.md, contracts/, quickstart.md — all present.

**Tests**: included. This codebase's own established style (r16's crash-resume proofs, r23's own
`knowledge/tests/`) tests the new mechanism directly rather than leaving it implicit; test tasks below cover the
genuinely new pieces (consumer idempotency, the drift/code-grounded-claims checks, the restricted-content block,
the workshop vault's reuse) rather than every existing, unmodified helper.

**Organization**: tasks are grouped by the spec's six user stories (P1: US1, US2 · P2: US3, US4 · P3: US5, US6).

## Format: `[ID] [P?] [Story] Description`

- **[P]**: can run in parallel (different files, no dependency on an incomplete task)
- **[Story]**: which user story this task belongs to
- Every task names its exact file path(s)

## Path Conventions

All paths are relative to the repository root (`/Users/batorfi/repos/software-factory-template`); `kiln/` is the
monorepo holding every TypeScript package.

---

## Phase 1: Setup

**Purpose**: the shared, single-file groundwork every later phase reads or writes alongside its own work.

- [X] T001 Add the 6 new event catalog entries (`wiki.digest-proposed`, `wiki.digest-added`, `wiki.page-drifted`,
  `wiki.conformance-failed`, `wiki.learning-recorded`, `wiki.workshop-updated`) to
  `kiln/packages/contracts/src/events/catalog/knowledge.ts`, following the SAME `entry(...)`/`obj(...)` shape
  r23's own 9 events already use (data-model.md §7)
- [X] T002 Map the 6 new events to `null` in `kiln/packages/contracts/src/events/factory-log-map.ts` and
  `kiln/packages/durable/src/record/tests/support/examples.ts`'s completeness tables, exactly as r23 extended
  the same two tables for its own 9 events
- [X] T003 [P] Fix `addRawSource` in `kiln/packages/knowledge/src/vault.ts` to `mkdir(dirname(path), { recursive:
  true })` before its `writeFile` call, so a `record/<slug>.md`-style subdirectory slug no longer throws
  (research.md R7)
- [X] T004 [P] Add `DEFAULT_WORKSHOP_VAULT_PATH` (`knowledge/workshop/`) to `kiln/packages/knowledge/src/
  paths.ts`, beside the existing `DEFAULT_FACTORY_VAULT_PATH`, using the SAME relative `import.meta.url` pattern
  (research.md R2)
- [X] T005 [P] Add `knowledge/workshop/` to the repository root `.gitignore`, next to the existing
  `knowledge/factory/` line

---

## Phase 2: Foundational (Blocking Prerequisites)

**Purpose**: the keeper-prompt and test-fixture groundwork every user story phase below builds on.

**⚠️ CRITICAL**: no user story phase should begin until this phase is complete.

- [X] T006 Begin extending `kiln.config/agents/keeper.md` (version 4→5): add the feature-story page type and
  its "extend, don't replace, the existing page; mark in-progress at the gate reached so far" rule, plus "cite
  only code excerpts already given to you in the digest — never fetch code yourself" (research.md R12, the
  keeper read-file sandbox finding carried into contracts/digests-and-pages.md's "Code citations" section)
- [X] T007 [P] Extend `IngestOutput` in `kiln/packages/knowledge/src/keeper.ts` with an optional field naming
  which page type(s) a digest-ingest's own summary touched, read defensively like every other model-shaped
  field `operations.ts`'s `arr()` helper already treats (research.md R12)
- [X] T008 [P] Add test fixtures under `kiln/packages/knowledge/tests/support/`: a throwaway, KILN-shaped git
  history (for the drift check and `code.ts`), a fake `Consumer` delivery-batch builder (mirroring
  `director/tests/planner.test.ts`'s own `fakeWorkers` precedent), and a second throwaway-vault helper (calling
  r23's existing vault-creation helper twice, at two distinct paths)

**Checkpoint**: foundation ready — user story phases below may now proceed, in priority order or in parallel.

---

## Phase 3: User Story 1 - A feature's story grows itself, gate by gate (Priority: P1) 🎯 MVP

**Goal**: the moment any gate settles, a digest lands in the factory's raw sources automatically, and the
keeper's own ingest of it extends that feature's single, growing story page.

**Independent Test**: walk one feature through several gates, confirm a digest lands the instant each settles,
confirm the SAME story page is extended each time rather than a new one created, and confirm it completes only
at Merge. (Showing this story first in a gate brief is US6's own job, verified there — this phase's own test
reads the vault and record directly.)

- [X] T009 [P] [US1] Write a test in `kiln/packages/knowledge/tests/digest-consumer.test.ts`: given a committed
  `gate.settled` event with known decision/rejected-alternative/judge-finding/fix-round history, assert an
  assembled digest's text contains each one
- [X] T010 [US1] Implement `assembleDigest(gateId, featureId)` in a new `kiln/packages/knowledge/src/digest-
  consumer.ts`, folding a gate's own history the same way `durable/src/walk/full-brief.ts`'s `gateHistoryOf`/
  `work` already fold it for a brief (research.md R4)
- [X] T011 [US1] Implement the digest `Consumer` itself in `digest-consumer.ts` (`mode: "effect"`, `deliver`
  filtering its batch for `gate.settled`), calling r23's existing `lookupIngestState` against source slug
  `record/<gateId>` and skipping any event already classified `"done"` (research.md R5)
- [X] T012 [US1] Wire the digest consumer to commit `wiki.digest-proposed { gateId, featureId, source }` and then
  call `runIngest(f, FACTORY_VAULT_PATH, storeDir, model, \`record/${gateId}\`, digestText, focus, "factory")` —
  r23's own function, unmodified (contracts/digests-and-pages.md steps 2-3)
- [X] T013 [US1] Register the digest consumer on the factory's own backbone in `kiln/packages/cli/src/gate-
  commands.ts`, right alongside the existing `owner.factory.backbone.register(makeReadModelConsumer(...))` call
  at line 382 (research.md R5)
- [X] T014 [P] [US1] Write a redelivery test: deliver the SAME `gate.settled` batch to the consumer twice;
  assert exactly one `wiki.digest-added` event and one vault commit land (idempotency, research.md R5)
- [X] T015 [US1] Commit `wiki.digest-added { gateId, featureId, unit, pagesWritten, commit }` on the ingest's own
  settle, via a new `store.ts` helper mirroring r23's `commitIngestCompleted` (data-model.md §7)
- [X] T016 [P] [US1] Write an integration test walking one feature through 2-3 gates: assert the SAME story page
  is extended each time (one commit per gate against that page), never replaced (quickstart.md step 2)
- [ ] T017 [P] [US1] Write a test confirming a feature's story page is marked "in progress" together with
  whatever gate it has reached, before Merge, and "complete" only once Merge's own digest is ingested (FR-010)
- [X] T018 [US1] Confirm `kiln wiki revert --ingest <unit-id>` (unmodified from r23) reverts a digest's own
  ingest exactly like any other — write a test reverting a digest and asserting the vault returns to its prior
  state (FR-003)

**Checkpoint**: User Story 1 is independently functional and testable.

---

## Phase 4: User Story 2 - A workshop wiki anyone can improve (Priority: P1)

**Goal**: a second, separate vault, open to anyone with no Curator gate, included read-only inside every
factory vault and pinned per feature at admission.

**Independent Test**: from a single-factory workshop, add a source to the workshop wiki as a non-Curator actor,
confirm the ingest succeeds and is attributed, confirm the page appears in a factory's own read-only `workshop/`
copy, and confirm a direct edit to that copy is reported, not kept.

- [X] T019 [US2] Write a test in `kiln/packages/knowledge/tests/workshop-vault.test.ts` creating a SECOND vault
  at `DEFAULT_WORKSHOP_VAULT_PATH` and running r23's own `runIngest`/`runQuery`/`runLint`/`revertCommit` against
  it unmodified, confirming every function is already vault-path-generic (research.md R2)
- [X] T020 [US2] Extend `kiln/packages/cli/src/wiki-commands.ts`: every `kiln wiki ingest|query|lint|revert`
  command gains an optional `--workshop` flag selecting `DEFAULT_WORKSHOP_VAULT_PATH` over the factory vault
  (research.md R13)
- [X] T021 [US2] Extend `kiln/packages/durable/src/channel/protocol.ts`'s `wiki.*` op payload types and `OPS`
  dispatch with a `vault: "factory" | "workshop"` field (default `"factory"`), carried through unchanged
  (research.md R13)
- [X] T022 [US2] Extend `kiln/packages/durable/src/channel/server.ts`'s dispatch for these ops to route to the
  workshop vault path when `vault === "workshop"`
- [X] T023 [US2] Commit `wiki.workshop-updated { unit, pagesWritten, commit, vault: "workshop" }` from the
  workshop-targeted ingest/lint/revert path, via a new `store.ts` helper (data-model.md §7)
- [X] T024 [P] [US2] Implement the admission-time pin: a step, triggered off the Roadmap/admission gate's own
  `gate.settled` (filtered by the admission `gateKey`, the same filter style the digest consumer already uses),
  that recursively copies `knowledge/workshop/`'s current working tree into the admitted feature's own factory
  vault under `workshop/` (contracts/workshop-wiki.md)
- [X] T025 [US2] Implement the `workshop-copy-edited` lint check in `kiln/packages/knowledge/src/lint.ts`: any
  file under a factory vault's `workshop/` whose content no longer matches the pinned commit it was copied from
  → `wiki.conformance-failed { check: "workshop-copy-edited", page }`, file left untouched (contracts/
  workshop-wiki.md)
- [X] T026 [P] [US2] Write an integration test: add a source to `knowledge/workshop/` as a non-Curator actor,
  ingest, confirm attribution; confirm it appears in a factory's `workshop/` copy after the next admission;
  hand-edit that copy and confirm it is reported, not reverted (quickstart.md steps 8-9)

**Checkpoint**: User Stories 1 and 2 (both P1) are both independently functional.

---

## Phase 5: User Story 3 - Deeper knowledge about one feature, grounded in its own code (Priority: P2)

**Goal**: a technical overview, explainer, how-to, and a deterministically generated reference page, each
grounded in a short, labelled code excerpt.

**Independent Test**: walk a feature through Architecture, Code review, Verification, and Merge; confirm an
overview exists after Architecture and is revised after Code review, an explainer and a how-to each exist, and
a reference page is produced from the code itself with no keeper conversation behind it.

- [X] T027 [US3] Create `kiln/packages/knowledge/src/code.ts`: a read-only `git()`-style seam bound to the
  repository root (`new URL("../../../../", import.meta.url).pathname`), exposing `currentContentAt(path)` and
  `contentAt(commit, path)` (research.md R9)
- [X] T028 [P] [US3] Write a unit test for `code.ts` against T008's throwaway git fixture: `contentAt` at an
  older commit differs from `currentContentAt` after a later commit touches the same path
- [X] T029 [US3] Extend `assembleDigest` (T010) to fetch ~15-line code excerpts via `code.ts` for Architecture/
  Code-review/Verification/Merge gates and bake each one, already labelled with path/lines/commit, into
  `raw/record/<gateId>.md` (contracts/digests-and-pages.md "Code citations" — the keeper itself never calls
  `code.ts`, per T006's own sandboxed-`read-file` rule)
- [X] T030 [US3] Continue extending `kiln.config/agents/keeper.md` (T006): describe the technical-overview,
  explainer, and how-to page types and exactly when each applies (Architecture; Code-review+Verification;
  Verification) (data-model.md §3)
- [X] T031 [US3] Create `kiln/packages/knowledge/src/reference.ts`'s `generateReference(featureId, mergeCommit,
  touchedFiles)`: plain static analysis over `touchedFiles` (exported symbols, CLI subcommand names, config
  keys, event names) producing one `pages/<feature>-reference.md` (research.md R8)
- [X] T032 [US3] Wire `generateReference` to run at the Merge gate's own `gate.settled`, writing and committing
  the page the same way `finalizeKeeperWork` commits any other page — through NO `kiln.unit` task and NO model
  call (research.md R8)
- [X] T033 [P] [US3] Write a test: a later merge touching the SAME files regenerates the SAME reference page in
  place (front-matter `updated` bumped, citations refreshed) rather than creating a second one
- [X] T034 [P] [US3] Write an integration test walking Architecture → Code review → Verification → Merge,
  asserting an overview exists and is later revised, an explainer exists, a how-to exists, and the reference
  page's own commit has no `kiln.unit` task tied to it (quickstart.md steps 3-4)

**Checkpoint**: User Stories 1-3 are each independently functional.

---

## Phase 6: User Story 4 - Lint catches knowledge the code has outgrown (Priority: P2)

**Goal**: two new, findings-only lint checks — drift and code-grounded claims.

**Independent Test**: cite code, change it, run lint, confirm a drift finding with the diff shown; separately,
let an explainer make an unsupported claim, run lint, confirm it is reported — neither page edited by either
check.

- [X] T035 [US4] Implement `checkDrift(vaultPath)` in `kiln/packages/knowledge/src/lint.ts`: for every page with
  a `code: [...]` front-matter entry, compare its baked-in excerpt against `code.ts`'s `currentContentAt`/
  `contentAt` (contracts/drift-and-learnings.md)
- [X] T036 [US4] On a mismatch, commit `wiki.page-drifted { page, citedCommit, currentCommit, findingId }` and a
  `kiln.wiki-finding` row, reusing r23's existing document unmodified (data-model.md §5)
- [X] T037 [US4] Implement `checkCodeGroundedClaims(vaultPath)` in `lint.ts`: for each explainer/how-to page, ask
  the strongest model from a family different than the keeper's own whether its prose's claims hold given its
  own already-baked-in cited excerpts (contracts/drift-and-learnings.md; reuses r23's cross-model lint
  precedent, Clarification 3, unchanged)
- [X] T038 [US4] On an unverifiable claim, commit `wiki.conformance-failed { check: "code-grounded-claims", page,
  findingId }` and a `kiln.wiki-finding` row
- [X] T039 [P] [US4] Write a test: cite code, change it, run lint, assert a drift finding with the diff shown
  and the cited page itself left unmodified
- [X] T040 [P] [US4] Write a test: an explainer's claim unsupported by its own cited excerpt, run lint, assert a
  code-grounded-claims finding and the page itself left unmodified

**Checkpoint**: User Stories 1-4 are each independently functional.

---

## Phase 7: User Story 5 - Learnings are captured the moment they happen (Priority: P3)

**Goal**: a learning page written live from the event that revealed it, with an automatic restricted-content
block on anything proposed to the workshop wiki.

**Independent Test**: force a fix round to fail, confirm a learning page is written from that event with no
delay and shown as a workshop-wiki candidate; mark its source restricted and confirm the proposal is refused.

- [X] T041 [US5] Add `kiln.wiki-learning` to `kiln/packages/durable/src/store.ts`'s `DocName`/`DOC_NAMES`
  (data-model.md §4)
- [X] T042 [US5] Add a second filter (or extend T011's consumer) in `digest-consumer.ts` for `walk.fix-round`
  (a failed round), a unit outcome of `"failed"`/`"aborted"`, or a judge's own structured verdict event
  (research.md R6)
- [X] T043 [US5] For each not-yet-ingested one (`lookupIngestState` against `record/learning-<eventId>`), write
  `raw/record/learning-<eventId>.md` and call `runIngest` with a learning-inviting focus hint; on settle, commit
  `wiki.learning-recorded { id, factoryPage, eventRef }` and create a `kiln.wiki-learning` document with
  `status: "recorded"` (contracts/drift-and-learnings.md)
- [X] T044 [US5] Implement `kiln wiki propose --learning <id>` in `wiki-commands.ts`: read the learning's own
  factory page's front-matter, and every page it cites via `sources`/`code`, for `restricted: true`
- [X] T045 [US5] On `restricted: true` anywhere in that chain, refuse outright: `status` → `"refused-
  restricted"`, nothing written to `knowledge/workshop/` (FR-032, Clarification 1)
- [X] T046 [US5] Otherwise, ingest the SAME page content into `knowledge/workshop/`, `status: "proposed"` →
  `"accepted"` once that ingest settles — no human approval gate in either direction (contracts/drift-and-
  learnings.md)
- [X] T047 [P] [US5] Write a test: force a fix-round failure, assert a learning page is written with no delay,
  naming the revealing event (FR-030)
- [X] T048 [P] [US5] Write a test: mark a learning's source page `restricted: true`, propose it, assert
  `status: "refused-restricted"` and nothing lands in `knowledge/workshop/` (FR-032)
- [X] T049 [P] [US5] Write a test: propose an unrestricted learning, assert it lands in `knowledge/workshop/`
  and is queryable via `kiln wiki query --workshop` (FR-031)

**Checkpoint**: User Stories 1-5 are each independently functional.

---

## Phase 8: User Story 6 - A gate brief shows the whole knowledge story so far (Priority: P3)

**Goal**: every gate brief for a feature with implementation knowledge shows its full knowledge story, with
drift/staleness/newer-version flags, never affecting any gate's own move.

**Independent Test**: open a brief for a feature with an in-progress story, a drifted explainer, and a stale
workshop-wiki citation; confirm all three render with correct labels and flags, and confirm a gate move succeeds
unaffected by any of them.

- [X] T050 [US6] Lift the `g.gateKey === "9-pr"` restriction on `evidence.addsToKnowledge` in `kiln/packages/
  durable/src/walk/full-brief.ts`, so it runs for every gate, not only Merge (research.md R11)
- [X] T051 [US6] Extend the SAME function to also fold in `wiki.digest-added`, `wiki.page-drifted`,
  `wiki.conformance-failed`, and `wiki.learning-recorded` events (filtered by `featureId`), alongside r23's
  existing `wiki.query-answered`/`wiki.answer-filed` (data-model.md §9)
- [X] T052 [US6] Render the feature's own story page first, then its other pages, each labelled by page type —
  read from which `raw/record/*` source produced it (data-model.md §3), never a stored field (FR-050)
- [X] T053 [US6] Render a drift/staleness/changed-since-gate-opened flag plainly wherever a flagged page is
  cited, extending r23's own staleness flag (FR-051)
- [X] T054 [US6] Render a "newer version exists" note for a cited workshop-wiki page whose pinned copy's
  `updated` front-matter is older than the live workshop vault's own `index.md` (FR-052, contracts/workshop-
  wiki.md)
- [X] T055 [US6] Write a test (or confirm by inspection) that no gate move, delegation, or check reads any of
  these new citations as its own input — they are assembled strictly for display (FR-053, Constitution X)
- [X] T056 [P] [US6] Write an integration test: open a brief for a feature with an in-progress story, a drifted
  explainer, and a stale workshop-wiki citation; assert all three render with correct labels/flags, and assert a
  gate move succeeds unaffected (quickstart.md step 5)

**Checkpoint**: all six user stories are independently functional.

---

## Phase 9: Polish & Cross-Cutting Concerns

- [X] T057 [P] Run `cd kiln && npm run check` (boundaries, config, flow, record, network-lint) and fix anything
  the new files trip
- [X] T058 Run `cd kiln && npm test` (the full suite, including every new `packages/knowledge/tests/*` file from
  Phases 2-8) and reconcile any failure
- [X] T059 [P] Run the full `quickstart.md` validation (all 10 steps) end to end against a real `kiln owner`
- [X] T060 Confirm `specs/ROADMAP.md` is untouched by this row's own implementation work — closing r24 there
  happens at PR merge, the same convention r23 followed

---

## Dependencies & Execution Order

### Phase Dependencies

- **Setup (Phase 1)**: no dependencies — start immediately.
- **Foundational (Phase 2)**: depends on Setup — BLOCKS every user story phase.
- **User Stories (Phases 3-8)**: each depends on Foundational only, EXCEPT:
  - US3 (Phase 5) extends US1's `assembleDigest`/`digest-consumer.ts` (T010/T011) and `keeper.md` (T006) — it
    can start once US1's T010-T013 land, without waiting for the rest of US1.
  - US4 (Phase 6) depends on US3's `code.ts` (T027) for both its checks.
  - US5 (Phase 7) extends US1's consumer (T011) and reuses US2's workshop vault (T019-T020) for its proposal
    step — needs both US1's T011 and US2's T019-T020 landed first.
  - US6 (Phase 8) reads events every other story commits (`wiki.digest-added` from US1, `wiki.page-drifted`/
    `wiki.conformance-failed` from US4, `wiki.learning-recorded` from US5, `wiki.workshop-updated`/the pin from
    US2) — it is the one phase that benefits from running LAST, though its own code change (T050-T054) is small
    enough to stub against whichever of those events already exist and extend as the rest land.
- **Polish (Phase 9)**: depends on every user story phase that was actually built.

### Within Each User Story

- A test task precedes the implementation task(s) it tests, where both are listed for the same behavior.
- `digest-consumer.ts`'s own pieces (assembly → consumer → wiring → registration) are sequential (T010→T011→
  T012→T013); everything downstream of T013 in later phases only needs T010-T013 done, not the rest of US1.

### Parallel Opportunities

- All Setup tasks marked [P] (T003-T005) run in parallel once T001-T002 land.
- Foundational T007-T008 run in parallel with each other and with T006.
- Once Foundational is done, **US1 and US2 can proceed fully in parallel** (both P1, no file overlap until
  US5/US6 later touch both).
- Every test task marked [P] within a phase runs in parallel with the other [P] tasks in that same phase.

---

## Parallel Example: Foundational + User Story 1 kickoff

```bash
# Once T001-T002 land, run these together:
Task: "T003 Fix addRawSource's mkdir gap in kiln/packages/knowledge/src/vault.ts"
Task: "T004 Add DEFAULT_WORKSHOP_VAULT_PATH in kiln/packages/knowledge/src/paths.ts"
Task: "T005 Add knowledge/workshop/ to .gitignore"

# Once Foundational (T006-T008) completes, start both P1 stories together:
Task: "T009 Digest-assembly test in kiln/packages/knowledge/tests/digest-consumer.test.ts"   # US1
Task: "T019 Workshop-vault reuse test in kiln/packages/knowledge/tests/workshop-vault.test.ts" # US2
```

---

## Implementation Strategy

### MVP First (User Stories 1 and 2 only)

1. Complete Phase 1: Setup.
2. Complete Phase 2: Foundational (blocks everything).
3. Complete Phase 3 (US1) and Phase 4 (US2) — together, these ARE this row's reason to exist per spec.md's own
   "Why this priority" for both.
4. **STOP and VALIDATE**: run quickstart.md steps 1-2 and 8-9 independently.

### Incremental Delivery

1. Setup + Foundational → foundation ready.
2. US1 + US2 (P1) → feature stories grow automatically; the workshop wiki exists and is shared. Deploy/demo.
3. US3 + US4 (P2) → deeper, code-grounded pages; drift and claim checks keep them honest. Deploy/demo.
4. US5 + US6 (P3) → learnings captured live; the whole story visible in a gate brief. Deploy/demo.
5. Each phase adds value without breaking an earlier one — every Independent Test above still passes after every
   later phase lands.

## Notes

- [P] tasks touch different files with no dependency on an incomplete task.
- Every new mechanism (the digest/learning consumer, the two lint checks, the restricted-content block, the
  reference-page generator, the workshop vault's reuse) has its own test task — no test task was invented for
  code this row leaves genuinely unmodified (e.g. `vault.ts`'s other functions, already proven by r23's own
  suite).
- Commit after each task or logical group, following this repository's own commit-message convention
  (`r24 T0NN: ...` or a grouped `r24: <story> — ...`, matching r23's own `implementation-report.md` history).
