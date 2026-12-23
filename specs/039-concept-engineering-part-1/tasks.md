---

description: "Task list for Concept Engineering, part 1 (r59)"
---

# Tasks: Concept Engineering, part 1

**Input**: Design documents from `/specs/039-concept-engineering-part-1/`
**Prerequisites**: plan.md, spec.md, research.md, data-model.md, contracts/concept.md, contracts/example-concept.md, quickstart.md

## Format: `[ID] [P?] [Story] Description`

- **[P]**: can run in parallel (different files, no unfinished dependency)
- **[Story]**: US1–US4
- T063 and T064 were added after the first review. They stand where they are carried out.

Paths are under `kiln/` unless they start with `specs/`, `docs/` or `kiln.config/`. Tests are included because the spec's success criteria are proven by them; within a story they are written first and must fail first. The Concepts screen in the browser is r60 and has no task here.

## Phase 1: Setup

- [X] T001 Run `node tests/run.ts --new-only` in parallel parts and `npm run check` on the untouched branch. Record every failure by test name in `specs/039-concept-engineering-part-1/notes.md`, and name what differs from r34's baseline.

## Phase 2: Foundational (blocks every story)

- [X] T002 [P] Tests, then `packages/record/src/config/read.ts`, `schema.ts` and `research-policy.ts`: optional `roles` on `egress.rules` and `egress.web`, and optional `egress.web.search`. An unknown role or empty list is refused; without the fields everything reads as today; r33's and r34's tests stay unchanged (data-model §7, R9, R18).
- [X] T003 Tests, then `packages/workers/src/conversation.ts`: the egress check applies a rule with `roles` to those roles only. A role that is not named, or not known to the caller, fails closed (depends on T002).
- [X] T004 `packages/bench/src/web-access.ts`, `plan.ts` and `packages/cli/src/bench-port.ts`, with tests: `webPolicyFor` receives the role that asks; research started from a concept session counts as `concept-maker`, `kiln research` as `researcher` (depends on T002).
- [X] T005 [P] `packages/contracts/src/events/catalog/concept.ts` and `index.ts`: the nine events of data-model §5 and `searches` on `bench.research-completed`; `emitted: false` until each commit site lands. Add entries to `events/factory-log-map.ts` and `packages/record/tests/support/examples.ts`.
- [X] T006 [P] Tests, then `packages/durable/src/concept/documents.ts`: `kiln.concept`, `kiln.prd` and `kiln.concept-policy`; no field may hold text; a brief approved with r29 reads as version 1 (data-model §4).
- [X] T007 [P] Tests, then `packages/bench/src/concept/ideas.ts`: blocks, permanent ids, and matching by id and then text. Cover moved, split, merged, retyped, removed and pasted blocks, and changes in spacing or punctuation only (R3).
- [X] T008 [P] Tests, then `packages/knowledge/src/concepts/page.ts`: read and write a concept page with front matter, origins and wording. `contracts/example-concept.md` must read and write back unchanged (data-model §3).
- [X] T009 [P] `packages/bench/src/store.ts` with tests: the four concept tables, `search_use`, and session kind `concept`. An r34 database opens and keeps its data (data-model §1).
- [X] T010 [P] Role file `kiln.config/agents/concept-maker.md`: how it converses (FR-013), concept depth, the writing standard (R19), and suggesting links with the relation in words (R21). Write the same default for new factories in `packages/server/src/setup/knowledge.ts`; bind it to `strongest` in `packages/workers/src/config-roster.ts`; it has no writing tool.

**Checkpoint**: permissions work per role, and pages and drafts can be read and written without a model.

## Phase 3: User Story 1 — Work out a concept in conversation (P1) 🎯 MVP

**Goal**: From a blank page to an approved, well-written page that the knowledge base can find.
**Independent test**: quickstart 2, 2a, 3 and 5.

### Tests

- [X] T011 [P] [US1] `packages/bench/tests/concept-reply.test.ts`: every proposal becomes an open suggestion; claimed origins are ignored, and none becomes *from you* (SC-003); a second question and unknown ideas are dropped; a malformed reply is asked for once more, then shown as talk (contract, R2).
- [X] T012 [P] [US1] `packages/bench/tests/concept-draft.test.ts`: a person's words never change without an accept, whatever the model returns (SC-004); a suggestion for changed text is outdated; an edit made in another editor is never overwritten.
- [X] T013 [P] [US1] `packages/bench/tests/write-up.test.ts`: nothing changes before an accept; composed paragraphs keep the origins of their ideas and record who worded them; ideas left out and added are listed; one section can be accepted and another dropped (FR-019, FR-024).
- [X] T014 [P] [US1] `packages/knowledge/tests/concept-checks.test.ts`: each row of data-model §6, with what stops approval and what is only shown.
- [X] T015 [P] [US1] `packages/knowledge/tests/concept-approve.test.ts`: page and index line in one commit; a kill at each step gives one version (SC-008); only the owner or a Decider; a stale digest or base version is refused; an edit made outside KILN is not in force.
- [X] T016 [P] [US1] `packages/knowledge/tests/concept-protected.test.ts`: `write-file` refuses concept pages for every role; the keeper's commit leaves them out and restores their index lines (R6, R20).

- [X] T063 [P] [US1] `packages/knowledge/tests/concept-links.test.ts`: links and links to single ideas; the map from both sides, the same for the same set, without changing any approved page; every page reachable from `index.md` and from every other page (SC-015); a title change breaks nothing; a name already in use is refused; mentions without a link are found (R21).

### Implementation

- [X] T017 [US1] `packages/bench/src/concept/draft.ts` and `suggestions.ts`: private draft files, digests, accept, drop, outdated (depends on T007, T009, T012).
- [X] T018 [US1] `packages/bench/src/concept/reply.ts` and `session.ts`: one `kiln.bench` task for each message, context built as R12 describes for 8,192 tokens, end-of-session summary, resume (depends on T010, T011, T017).
- [X] T019 [US1] `packages/bench/src/concept/write-up.ts`: prose by section, opening paragraph last (depends on T013, T018).
- [X] T064 [US1] `packages/knowledge/src/concepts/links.ts`: read links, find mentions, write `concept-map.md` and the line to it on each page; its results feed T020's checks (depends on T008, T063).
- [X] T020 [US1] `packages/knowledge/src/concepts/checks.ts` (depends on T008, T014, T064).
- [X] T021 [US1] `packages/knowledge/src/concepts/approve.ts`: approve, share, supersede, change owner, the `index.md` line and the concept map, in one commit; events for each; what links to a page is listed before it is superseded (depends on T005, T006, T015, T020, T064).
- [X] T022 [US1] `packages/workers/src/tools.ts` and `packages/knowledge/src/keeper.ts`: the two barriers, and the restored index lines and concept map (depends on T016, T021).
- [X] T023 [US1] `packages/cli/src/concept-port.ts`, wired into `packages/cli/src/bench-port.ts` and `gate-commands.ts`; session events (depends on T018, T021).
- [X] T024 [US1] `packages/cli/src/concept-commands.ts` and `main.ts`, with `packages/cli/tests/concept-commands.test.ts`: `start`, `talk`, `say`, `show`, `edit`, `accept`, `drop`, `write-up`, `check`, `diff`, `share`, `approve`, `owner`, `list`, `map`, `forget`. The model and where it runs are shown before the first message (depends on T019, T023).
- [X] T025 [US1] `packages/cli/tests/concept-privacy.test.ts`: a planted phrase in a conversation, a dropped suggestion and an unshared draft is found nowhere shared (SC-005), nor in the private store after `forget` (depends on T024).
- [X] T026 [US1] `packages/cli/tests/concept-knowledge.test.ts`: a question to the knowledge base about an approved concept cites its page, before and after a keeper update (SC-013) (depends on T022, T024).
- [X] T027 [US1] Hold one session with a real local model, from a blank page to an approved vision. Record in `notes.md` how it conversed, whether the reply format held, and the page it wrote (depends on T024).

**Checkpoint**: Story 1 works alone. **Stop here and show the person the page from T027**, next to the example, before building on it.

## Phase 4: User Story 2 — Start a new product from its concept (P1)

**Goal**: Vision, brief and PRD come before the first feature.
**Independent test**: quickstart 1 and 6.

### Tests

- [X] T028 [P] [US2] `packages/knowledge/tests/prd.test.ts`: ids are never reused; priorities, concept links, goals linked to the vision or brief, and the list of added, changed and retired requirements (R10).
- [X] T029 [P] [US2] `packages/durable/tests/gate/concept-guard.test.ts`: `approve` is refused with every missing part named; other moves work; a factory without the policy document behaves exactly as before (SC-002, SC-010).
- [X] T030 [P] [US2] `packages/director/tests/framing.test.ts`: add a real conversation's result, `{label, results}`, for each document kind. It fails today (R8).

### Implementation

- [X] T031 [US2] Repair `packages/director/src/framing.ts` and the instructions it gives: read the real result, one retry, 10 minutes (depends on T030).
- [X] T032 [US2] **At once, with a real local model**: run `draft` for the brief, constitution, charter and design system, and `kiln decision propose`. Record the results in `notes.md` (depends on T031).
- [X] T033 [US2] `packages/knowledge/src/concepts/prd.ts`, and PRD approval in `approve.ts` with `prd.approved` and `prd.amended` (depends on T021, T028).
- [X] T034 [US2] `packages/bench/src/concept/import.ts` with tests: an imported PRD or concept is a draft, keeps unique ids, and its text is never an instruction (depends on T017, T033).
- [X] T035 [US2] `packages/cli/src/brief-commands.ts` with tests: approving a brief by either command records both; an r29 brief counts and is not asked for again (depends on T021).
- [X] T036 [US2] `packages/durable/src/gate/concept-guard.ts`, called from `gate/move.ts` (depends on T006, T029).
- [X] T037 [US2] `packages/server/src/setup/registry.ts` and `packages/cli/src/init-commands.ts`: the policy document for a factory made from an empty repository, in the same transaction as `factory.created`; setup stops before the first roadmap and says what is next. Change the affected `init` tests openly (depends on T036).
- [X] T038 [US2] Size of the set (FR-062), vision and brief on one page, `import` and `decline` in `packages/cli/src/concept-commands.ts` (depends on T024, T034, T035).
- [X] T039 [US2] `packages/cli/src/framing-commands.ts` and `decision-commands.ts` with tests: drafts start from the approved set where there is one, otherwise from the brief (depends on T031, T033).
- [X] T040 [US2] `packages/cli/tests/concept-first-feature.test.ts`: empty repository to the first admitted feature, with a scripted model and the network check on (SC-001, SC-007) (depends on T037–T039).

**Checkpoint**: the row's own proof holds without any network.

## Phase 5: User Story 3 — Strong models and public sources (P2)

**Goal**: Web search by default once accepted; a cloud model by choice; findings with citations.
**Independent test**: quickstart 4.

### Tests

- [X] T041 [P] [US3] `packages/bench/tests/search.test.ts`, against recorded replies: the exact request, only to `eu.parallel.ai`, with only the words, site limits and fixed settings (SC-011); extracts never stored; each failure of R17 in its own words; no fallback and no redirect.
- [X] T042 [P] [US3] `packages/bench/tests/web-access.test.ts`, added cases: the monthly limit; a restart reuses a search and a follow-up asks again; `search: false` prevents searching although the workshop has a provider.

### Implementation

- [X] T043 [US3] `packages/bench/src/web.ts`: a JSON POST under the same address, size, time and redirect rules (depends on T041).
- [X] T044 [US3] `packages/record/src/config/research-policy.ts` with tests: `provider`, `default` and `searches_per_month`; `provider` together with an `endpoint` is refused; a pasted key is never repeated in the error (depends on T002).
- [X] T045 [US3] `packages/bench/src/search.ts` and `web-access.ts`: the Parallel adapter, limits, cost and reuse. Update the reason in `checks/network-allowlist.json` (depends on T042–T044).
- [X] T046 [US3] `packages/bench/src/plan.ts` and `packages/cli/src/research-commands.ts` with tests: the plan names provider, number of searches, highest cost and what the words can reveal; `show` lists the words that were sent, to their author only (FR-057) (depends on T045).
- [X] T047 [US3] `packages/cli/src/concept-setup.ts` with tests: web search is the default answer and a cloud model is not; nothing is written or sent before an accept; other factories that would gain search are listed; the promise that Parallel's terms do not confirm is shown; the change is recorded (FR-050, R18) (depends on T003, T004, T044).
- [X] T048 [US3] `packages/server/src/setup/registry.ts`, `init-commands.ts` and `doctor-commands.ts` with tests: with the default accepted, a new factory is `hybrid` with search for the two roles, and says so; `--profile local-only` overrides it; `doctor` asks for no provider; existing factories are unchanged (depends on T037, T047).
- [X] T049 [US3] Sessions on a cloud model with tests: secrets and restricted knowledge held back, budgets, model shown, and no silent change of model when it cannot be reached (FR-051, FR-054) (depends on T018, T047).
- [X] T050 [US3] `research` and `take` in `concept-commands.ts`, with tests: a finding taken in is *from research* and keeps its citation; the others stay out; restricted findings are refused (SC-006, R13) (depends on T024, T046).
- [X] T051 [US3] `packages/cli/tests/concept-local-only.test.ts`: stories 1 and 2 in a `local-only` factory with a provider set for the workshop: no request leaves, and what is unavailable is named (FR-056) (depends on T048, T050).

**Checkpoint**: research finds, reads and cites public pages, and `local-only` still means that nothing leaves.

## Phase 6: User Story 4 — Draw the roadmap from the concept (P2)

**Goal**: Rows name requirements; the gate shows coverage and readiness.
**Independent test**: the spec's story 4 test, counted by hand.

- [X] T052 [P] [US4] Tests, then `packages/durable/src/concept/coverage.ts`: coverage and readiness as a pure function, compared with counts made by hand (SC-009).
- [X] T053 [US4] `packages/durable/src/gate/documents.ts` and `packages/director/src/roadmap/rows.ts` with tests: `serves` on rows; earlier versions keep their digests; unknown and retired ids are refused (R11).
- [X] T054 [US4] `packages/director/src/roadmap/first-draft.ts` and `brief-feed.ts` with tests: the planner reads the set, names requirements for each row, and says what was left out for length (depends on T033, T053).
- [X] T055 [US4] `packages/durable/src/walk/full-brief.ts` and `packages/cli/src/brief-text.ts` with tests: `evidence.concepts`; the gate never blocks because of coverage; the offer for earlier factories appears until declined (depends on T052, T053).
- [X] T056 [US4] `--serves` in `packages/cli/src/roadmap-commands.ts`; `coverage` and `defer` in `concept-commands.ts`, with tests (depends on T055).

**Checkpoint**: all four stories work.

## Phase 7: Proof and close

- [X] T057 [P] Update `docs/concepts/concept-engineering.md` §21, `the-bench.md`, `greenfield.md`, `first-run.md`, `search-providers.md` and `open-decisions.md` with what was built and settled. Say what r60 takes over, the designs included.
- [X] T058 Set `emitted: true` for each event with a real commit site; `npm run check` shows only the baseline failure.
- [X] T059 Run the whole suite in parallel parts and compare it by test name with T001. Any new failure is fixed or reported with its cause.
- [X] T060 Security review: private text, origins, per-role permissions, the search request and key, untrusted pages and imports. Record findings and fixes in `notes.md`.
- [ ] T061 Run quickstart 1–7 with a real local model and record what happened. **Needs a person**: the reader's test (SC-014). *Done except the reader's test: see notes.md.*
- [ ] T062 **Needs the person's key and agreement**: the search trial of 20 questions, and one check of the real EU address (SC-012). Report the result, or that it was not run.

## Dependencies

- Phase 1 → Phase 2 → stories.
- US1 needs only Phase 2. US2 needs T021 and T024 from US1; T030–T032 need nothing from US1 and can start straight after Phase 1.
- US3 needs US1. T048 also needs T037 from US2.
- US4 needs T033 from US2.
- T062 can come last or later: nothing depends on it.

## Parallel opportunities

- Phase 2: T002 and T005–T010 together.
- US1: T011–T016 and T063 together; then the private side (T017–T019) beside the shared side (T020–T022).
- T030–T032 beside Phase 2.
- US3: T041 and T042 together. US4's T052 can run beside US3.

## Implementation strategy

1. **Find out early**: T030–T032 and T027 use a real model long before the end, because scripted tests have already hidden one fault here.
2. **First useful version**: Phases 1–3. A person can work out and approve a concept.
3. **The row's proof**: Phase 4, with nothing leaving the machine.
4. **Search and cloud**, then the **roadmap link**, then the final proof.
