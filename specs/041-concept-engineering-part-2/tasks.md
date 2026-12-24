---

description: "Task list for Concept Engineering, part 2 (r60)"
---

# Tasks: Concept Engineering, part 2

**Input**: Design documents from `/specs/041-concept-engineering-part-2/`
**Prerequisites**: plan.md, spec.md, research.md, data-model.md, contracts/concept-2.md, quickstart.md

## Format: `[ID] [P?] [Story] Description`

- **[P]**: can run in parallel (different files, no unfinished dependency)
- **[Story]**: US1–US7

Paths are under `kiln/` unless they start with `specs/`, `docs/`, `.specify/` or `kiln.config/`. Tests are included because the success criteria are proven by them; within a story they are written first and must fail first.

The row has three stages, each with its own pull request. Stage 1 is worked out in detail. Stages 2 and 3 began as an outline; T061 and T084 refined them before their code.

# Stage 1: stories 1 to 3

## Phase 1: Setup

- [x] T001 Run the whole suite in parallel parts and `npm run check` on the untouched branch. Record every failure by test name in `specs/041-concept-engineering-part-2/notes.md`, and name what differs from r43's baseline.

## Phase 2: Foundational (blocks every story)

- [x] T002 [P] `packages/contracts/src/events/catalog/concept.ts`, `roadmap.ts` and the log map: the stage 1 events of data-model §9, `emitted: false` until each has a commit site; regenerate the schemas; examples in `packages/record/tests/support/examples.ts` (FR-080).
- [x] T003 Tests, then `packages/durable/src/concept/documents.ts` and `commands.ts`: `view`, `experience`, `departsFrom` and the PRD's `requirements` change, all optional. Records and digests made with r59 read unchanged (data-model §1, FR-082).
- [x] T004 Tests, then `packages/durable/src/concept/pin.ts`: `kiln.concept-pin`, and a pure function from a row's `serves` and the approved versions to a pin. It takes the last version approved no later than the Roadmap gate's decision, and names what is missing (R1; depends on T003).
- [x] T005 Tests, then `packages/durable/src/walk/walk.ts` and `state.ts`: the pin and `concept.pinned` in the commit that admits a feature; a kill before or after gives one pin; no set, no pin (FR-001; depends on T002, T004).
- [x] T006 [P] Tests, then `packages/knowledge/src/concepts/port.ts`: `ConceptsApi`, which turns pinned ids and versions into text and parts per gate (data-model §4). It cuts to a given size and names what it left out. A page whose digest differs from the record is not used, and is named.
- [x] T007 Tests, then `packages/durable/src/walk/walk.ts`, `packages/durable/src/types.ts` and `packages/workers/src/conversation.ts`: `background` on a step holds ids and versions only; the text is fetched just before the model is called, goes between markers with the rule "do not raise findings against this", and takes at most a quarter of the context. Test at 8,192 tokens, and search the store for a planted sentence (R2; depends on T005, T006).
- [x] T008 [P] Tests, then `submit-verdict` in `packages/workers/src/tools.ts` and its schema: optional `findings` with a basis. A malformed list is dropped and said; the verdict counts all the same (R3).
- [x] T009 [P] `packages/bench/src/store.ts` with tests: session kinds `as-is` and `compare`; a draft may belong to a space. An r59 or r43 database opens and keeps its data (data-model §7).

**Checkpoint**: a feature's roles get the pinned text as background, and nothing of it is stored.

## Phase 3: User Story 1 — Change the concept while features are built (P1) 🎯 MVP

**Goal**: A feature keeps its version, a person decides about a newer one, and the right rows are marked.
**Independent test**: quickstart stage 1, parts 1 and 2.

### Tests

- [x] T010 [P] [US1] `packages/cli/tests/concept-walk.test.ts`: revise at every point of a feature; each later step and brief has the pinned version, and the next brief has the notice (SC-001). Adopting reaches later steps only and opens no settled gate (FR-003).
- [x] T011 [P] [US1] `packages/durable/tests/concept/pin.test.ts` and `packages/cli/tests/concept-walk.test.ts`: marks against lists made by hand, with changed, added and retired requirements, a new vision, admitted rows, and no earlier approval (SC-002). Approving is never blocked.
- [x] T012 [P] [US1] `packages/cli/tests/concept-walk.test.ts`: the parts for each of the six gates; background apart from the yardstick; `stateVersion` unchanged by a concept (FR-010, FR-011, FR-013).
- [x] T013 [P] [US1] `packages/cli/tests/concept-walk.test.ts`: findings that rest only on a concept are marked; mixed ones are not; no list says so; the verdict is never changed (SC-007).
- [x] T014 [P] [US1] `packages/director/tests/roadmap/reshape.test.ts`: proposals name requirements; unknown or retired ids are refused; a reply in the wrong form changes nothing; only a person's accept makes a row, and it admits nothing (FR-006).

### Implementation

- [x] T015 [US1] `packages/durable/src/concept/pin.ts`: newer versions with what changed, adopting with a reason, and `concept.version-adopted` (FR-002, FR-003; depends on T010).
- [x] T016 [US1] `packages/durable/src/concept/pin.ts`: marked rows and what a change touches, from links and pins alone (FR-004, FR-005; depends on T011, T015).
- [x] T017 [US1] `packages/durable/src/walk/full-brief.ts`: `conceptContext` for each gate, marks at the Roadmap gate, and findings with their basis (depends on T012, T013, T015, T016).
- [x] T018 [US1] `packages/director/src/roadmap/reshape.ts`: `kiln.row-proposal`, asking for JSON and reading it defensively, accept and decline (R6; depends on T002, T014).
- [x] T019 [US1] `packages/cli/src/concept-port.ts` and the wiring of the running factory: `ConceptsApi` from the factory's vault (depends on T006, T007).
- [x] T020 [US1] `packages/cli/src/concept-commands.ts`, `roadmap-commands.ts` and `brief-text.ts` with tests: `pinned`, `adopt`, `roadmap proposals` and `proposal accept | decline`; `check` lists what is touched; the brief shows background, notice, marks and findings; `kiln roadmap shape` uses `reshape.ts` (depends on T015–T018).
- [x] T021 [P] [US1] `kiln.config/agents/` judge roles, and the same defaults for new factories: do not raise findings against a concept; name what each finding rests on (FR-012).
- [x] T022 [US1] **With a real local model**: one feature's step with background, one judge that names a basis, one roadmap shaped again. Record what came back in `notes.md` (depends on T019–T021).

**Checkpoint**: a concept can be revised at any time, and every feature says which version it is built from.

## Phase 4: User Story 2 — Recover the concept of an existing product (P1)

**Goal**: From a scan to an approved as-is set in which every claim can be checked.
**Independent test**: quickstart stage 1, part 3.

### Tests

- [X] T023 [P] [US2] `packages/knowledge/tests/concept-as-is-page.test.ts`: as-is pages read and write back unchanged; the example of data-model §5; as-is and to-be map in one set; r59's pages are to-be without a change (R7).
- [X] T024 [P] [US2] `packages/explore/tests/as-is-draft.test.ts`: on a repository whose structure is known, every claim has one label and a place that opens; a model that says *measured* gives *inferred*; a quotation that does not exist is dropped and counted (SC-003). Without a model only the measured part is drafted.
- [X] T025 [P] [US2] `packages/explore/tests/as-is-again.test.ts`: corrections and additions survive a second scan and draft; a claim a person replaced is not offered again, also with an empty private store; new, changed and gone facts become suggestions (FR-023, SC-004).
- [X] T026 [P] [US2] `packages/explore/tests/as-is-private.test.ts`: the team's repository is the same before and after; secrets are withheld; nothing goes to a cloud model before a yes; a `local-only` factory never offers one (FR-026, FR-081).

### Implementation

- [X] T027 [US2] `packages/knowledge/src/concepts/page.ts`, `outline.ts` and `set.ts`: `view`, `commit`, `departs-from`, the origin *read from the code*, ids that begin with `as-is-`, and their folder (depends on T003, T023).
- [X] T028 [US2] `packages/knowledge/src/concepts/checks.ts`, `approve.ts` and `links.ts`: checks for as-is pages, approval, and the view shown in the concept map and index. Reserve the `as-is-` name for new to-be pages (FR-024, FR-025; depends on T027).
- [X] T029 [P] [US2] `packages/scan/src/reconciliation.ts` with tests: line numbers for both sides of a contradiction; scans made earlier still read (FR-022).
- [X] T030 [US2] `packages/explore/src/sources.ts`: `Material` from a factory's repository and scan as well as from a space; the tests of r43 stay unchanged (R8).
- [X] T031 [US2] `packages/explore/src/as-is/measured.ts`: the system map and the measured claims of each area, from facts alone (FR-021; depends on T024, T030).
- [X] T032 [US2] `packages/explore/src/as-is/inferred.ts`: areas, purposes and vocabulary from a model, each with a checked quotation; work in parts that fit 8,192 tokens; resume without repeating a saved reply (depends on T009, T031).
- [X] T033 [US2] `packages/explore/src/as-is/again.ts`: suggestions against the approved page; claims whose code has changed, or *cannot tell* when a commit is gone (R9; depends on T025, T032).
- [X] T034 [US2] `packages/bench/src/concept/draft.ts`: drafts in a space, and corrections that keep the sentence they replace (R10; depends on T009, T027).
- [X] T035 [US2] `packages/cli/src/concept-commands.ts`, `explore-commands.ts` and `init`: `as-is`, `--area`, `--from-space`, `--measured-only`, `correct`, `--departs-from`, `--experience`; what will be read and sent is shown first; `init --from-space` moves open drafts; an existing product is not asked for a PRD (FR-020, FR-026; depends on T026, T028, T033, T034).
- [X] T036 [US2] The view and the mark for changed code wherever a page is shown or cited: `list`, `show`, briefs, wiki answers and explore answers, with tests (FR-024, FR-025; depends on T028, T033).
- [X] T037 [US2] **With a real local model**: an as-is draft of KILN's own code, one area and the vocabulary. Record claims kept and dropped, and read every sentence kept (depends on T035).

**Checkpoint**: an existing product has a concept that says what was measured and what was concluded.

## Phase 5: User Story 3 — Settle differences between concept and code (P2)

**Goal**: After a merge a person sees where concept and code disagree, and decides.
**Independent test**: quickstart stage 1, part 4.

### Tests

- [X] T038 [P] [US3] `packages/durable/tests/concept/differences.test.ts`: the three ways and nothing else resolve one; time does not; an accepted one returns only when the sentence or the code changes; one fingerprint, one difference; a kill at each step gives no duplicate (SC-005, SC-015).
- [X] T039 [P] [US3] `packages/explore/tests/built.test.ts`: the files of a feature after a rebase, after an earlier feature on the same branch, with renames and deletions, and with a lost admission commit, which is said (R11).
- [X] T040 [P] [US3] `packages/explore/tests/compare.test.ts`: a planted contradiction is found with sentence, version and lines; an invented quotation, idea or line is dropped and counted; labels and resolutions in the reply are ignored; code containing instructions changes nothing (FR-031).
- [X] T041 [P] [US3] `packages/cli/tests/concept-compare.test.ts`: the merge settles before the comparison starts; feature work goes first; without a model or role it is listed as not done and runs later; the `explorer`'s binding is used, never the concept-maker's (FR-030, R12).

### Implementation

- [X] T042 [US3] `packages/durable/src/concept/differences.ts`: `kiln.difference`, fingerprints, resolutions and events (depends on T002, T038).
- [X] T043 [US3] `packages/durable/src/walk/`: record the worktree's head at admission in the pin and at the approval of the Merge gate (depends on T005, T039).
- [X] T044 [US3] `packages/explore/src/compare.ts`: which concepts and as-is pages to compare, the files of the merge, the request in parts, and the checks (depends on T030, T039, T040, T043).
- [X] T045 [US3] `packages/knowledge/src/concepts/differences.ts`: the page of a difference, protected like other concept pages (R13; depends on T042).
- [X] T046 [US3] `packages/cli/src/gate-commands.ts` and `bench-port.ts`: start a comparison after an approved Merge gate, once, and again after a restart; use the factory's repository, not KILN's own (depends on T041, T044, T045).
- [X] T047 [US3] `packages/cli/src/concept-commands.ts`: `differences`, `resolve` and `compare`. *Revise* opens a session that begins with the difference; *propose* makes a row proposal; *accept* needs a reason (FR-032, FR-033; depends on T018, T042, T046).
- [X] T048 [US3] `packages/durable/src/needs/assemble.ts` and `packages/durable/src/concept/brief.ts` (they have the record at hand; `server/src/needs.ts` does not): one line under *worth knowing*; open differences in the Documentation gate's brief and in `check` (FR-034; depends on T017, T042).

**Checkpoint**: stories 1 to 3 work together, and KILN has changed neither side by itself.

## Phase 6: Proof and pull request of stage 1

- [X] T049 **With a real local model**: ten merges with a planted contradiction and ten without. Publish found, missed and wrongly reported in `notes.md` (SC-006; depends on T047).
- [x] T050 `packages/cli/tests/concept-part-2-privacy.test.ts` and kill points: planted private phrases are found nowhere shared; stops during an approval, a comparison and a resolution (SC-011, SC-015).
- [x] T051 `packages/cli/tests/concept-unchanged.test.ts`: factories without a set and with r59's set give the same briefs and commands as before, but for the new notes (SC-013).
- [x] T052 Run quickstart stage 1 by hand, in a scratch home, as a person would. Record what happened.
- [x] T053 Security review of stage 1: text in the store and events, code leaving the machine, instructions inside code or pages, paths, protected pages. Check too that nothing outside the row's scope was built (FR-090 to FR-093). Findings and fixes in `notes.md`.
- [x] T054 [P] `docs/concepts/concept-engineering.md`, `the-bench.md`, `code-exploration.md`, `brownfield.md`, and the command help: what stage 1 built, and its limits.
- [x] T055 `emitted: true` for each event with a commit site; whole suite compared by name with T001; `npm run check`. Every new failure is fixed or reported with its cause.
- [ ] T056 **Needs a person**: an engineer who knows an existing product marks each claim of its as-is set right or wrong (SC-014).
- [X] T057 **Needs the user's yes**: push the branch and open the pull request of stage 1. *Merged as pull request 39.*

# Stage 2: stories 4 and 5 (outline)

## Phase 7: Designs and charter

- [X] T058 [P] [US4] Designs in `specs/041-concept-engineering-part-2/design/`, with KILN's own stylesheet: set as map and list, session beside draft, page with versions and trace, approval, differences, pictures, and the empty, waiting and failed states.
- [X] T059 [US4] Proposed text of `.specify/memory/experience-charter.md` 0.4.0: screen S21, its journey, approval of a concept as a permitted decision, editing a source as text (R14). *Proposed in `charter-0.4.0.md`; written into the charter after T060.*
- [X] T060 [US4] **Needs a person**: approval of T058 and T059. **No screen code before it** (FR-056). *Both approved on 2026-12-24.*
- [X] T061 Refine phases 8 to 10 after the approval, and say what changed (depends on T060).

## Phase 8: User Story 5 — Show an idea as a picture (P2)

**Goal**: Four kinds of picture, each with a source and a sentence, drawn on this machine.
**Independent test**: quickstart stage 2, parts 4 and 5.

- [X] T062 [P] [US5] Tests, then `packages/knowledge/src/concepts/picture/source.ts`: the named part of Mermaid and the two outlines; everything else is refused with its line; harmful sources (FR-044, SC-010).
- [X] T063 [US5] Tests, then `packages/knowledge/src/concepts/picture/scene.ts`: boxes, lines and text with positions; the same source gives the same scene; no overlapping text (R17; depends on T062).
- [X] T064 [US5] Tests, then `blocks.ts` and `checks.ts` in `packages/knowledge/src/concepts/`: a source with its sentence is one idea; the three checks; other code blocks stay as they are (FR-041, FR-042; depends on T062).
- [X] T065 [US5] `packages/bench/src/concept/reply.ts` and `suggestions.ts`, and the concept-maker's role: propose a picture; it enters only by an accept; no image model is offered; `concept.visual-added` (FR-040, FR-046; depends on T064).
- [X] T066 [US5] `packages/durable/src/walk/full-brief.ts` with tests: mock-ups say *illustrative* everywhere and never count as a design (FR-043; depends on T064).
- [X] T067 [US5] **With a real local model**: one picture of each kind; open the approved page in an ordinary editor (FR-045; depends on T065).

## Phase 9: User Story 4 — Work on concepts in the browser (P2)

**Goal**: Everything `kiln concept` does, on a screen, with the same checks.
**Independent test**: quickstart stage 2, parts 2, 3 and 6.

- [X] T068 [US4] Move the logic of `packages/cli/src/concept-commands.ts` to `concept-service.ts`. The commands' tests stay unchanged and pass before anything else is built on it (R15).
- [X] T069 [US4] Tests, then `packages/cli/src/concept-routes.ts` and `packages/server/src/http.ts`: the routes of the contract, named commands only, the secret, the digest check with both texts, and the content policy (FR-052, FR-053; depends on T068).
- [X] T070 [US4] Tests, then `packages/durable/src/concept/trace.ts`: from an idea to rows, features and code, and back (FR-054).
- [X] T071 [US4] `packages/web/public/s21-concepts.html`, `.js` and `.css`: set, session and draft, page and versions, approval, PRD and coverage, differences. Text is set, never inserted as markup (R16, FR-050, FR-051; depends on T060, T069, T070).
- [X] T072 [US4] Pictures on the screen from the scene, each with its sentence and source (depends on T063, T071).
- [X] T073 [US4] `packages/server/src/needs.ts` and the front door's navigation: only an approval or a review somebody asked for is *waiting on you* (FR-055).
- [X] T074 [US4] Update `packages/web/tests/frontend-pages.test.ts` for the 21st screen. Ask the user before adding a well-known accessibility checker, because it is a download (R19).
- [X] T075 [US4] Tests in an installed Chrome: names and roles, focus, keyboard, contrast; every request of a page with harmful pictures is counted (FR-057, SC-009, SC-010; depends on T072).

## Phase 10: Proof and pull request of stage 2

- [X] T076 All of story 4 in the browser with a real model, once with the keyboard alone; compare with `kiln concept list` (SC-008).
- [X] T077 Security review of stage 2: routes, who acts, private drafts, pictures.
- [X] T078 [P] Documents: `docs/concepts/concept-engineering.md` and the front door's page.
- [X] T079 Whole suite compared by name with T001; `npm run check`.
- [X] T080 **Needs the user's yes**: push and open the pull request of stage 2.

# Stage 3: stories 6 and 7

Refined on 2026-12-24 (T084). **What changed against the outline**: phase 11 was one repair and is six, because the team's signatures do not protect what they should (R23, R24); it can be a pull request of its own. The reading of either set moved to one place before the team's part. Designs come before the screen. The second opinion first needs the model of each session on record.

## Phase 11: Repair of the team space (own pull request, from `main`)

**Goal**: What a workshop believes of the team rests on what it accepted before, not on what the team's repository says of itself.
**Independent test**: quickstart stage 3, parts 1 to 3.

- [X] T081 Tests that fail today, through the real commands with two workshops and a real repository, in `packages/cli/tests/team-trust.test.ts` and `team-knowledge-publish.test.ts`: the six trials of R23, publishing after an admission (R21), two publishing at once (R24).
- [X] T082 `packages/knowledge/src/team-pin.ts`: no repository inside the team's repository; an existing one is reported; no symbolic link is followed or copied; `knowledge/concept/` is left out (depends on T081).
- [X] T083 `packages/team/src/trust.ts` and `subscribe.ts`: the accepted state; a change is followed from it step by step; keys do not change; what failed is reported at every fetch (R23 points 1, 3, 4; depends on T081).
- [X] T084 Refine phases 12 to 14 after stage 2, and say what changed.
- [X] T085 `packages/team/src/quorum.ts` and `repository.ts`: proposals of form 2, votes that sign id, target, base and a computed digest; old votes count for nothing new (R23 point 2; depends on T083).
- [X] T086 `packages/cli/src/team-port.ts`, `team-space-screen.ts` and `team-commands.ts`: every reader takes the accepted state; new acts of a revoked member are refused; `kiln team trust` and `knowledge check` (R23 points 4, 5; depends on T083, T085).
- [X] T087 `packages/team/src/git.ts` and `publish.ts`: after a conflict fetch, put on top, check, push; a commit not pushed is pending; one file changed twice is a person's decision (R24; depends on T081).
- [X] T088 Security review of the repair, the tests of r38 and r39, the whole suite against the baseline, `docs/concepts/team-space.md`, notes.
- [X] T089 Pushed and merged as pull request #42 (2026-12-24).

**Built on the branch `fix-team-trust`** (2026-12-24). Different from the plan, or found on the way:

- The deciders agree on a new decider's key together with the name (`keys` in the roadmap head), so a key exchanged before a workshop first saw it is found out. `from` in the head names the proposal that put it in force, so no old proposal fits a later state.
- Answers to requests were never checked, a grant from any workshop counted at one's own gates, a required review could be given by anybody to anybody, and a rule without paths was for no feature instead of every one. All four are repaired.
- KILN would have written through a link in the team space. Links are now kept as text (`core.symlinks=false`), and every read and write is held to ordinary files.
- `kiln team trust` shows a code, and `kiln team trust confirm <code>` confirms exactly what was shown; there is no `--yes`. `trust restore` puts the agreed version back, `--keep mine|theirs` decides about a file changed on both sides.
- The tests of T081 are in `packages/cli/tests/team-trust.test.ts` and `packages/team/tests/{trust,git,roadmap-quorum}.test.ts`; there is no separate `team-knowledge-publish.test.ts`.

**Checkpoint**: every trial of R23 is refused. Phase 12 does not begin before.

## Phase 12: User Story 6 — Share one concept set in a team (P3)

**Goal**: One set for a team, with owners and agreement, and no reach into another workshop.
**Independent test**: quickstart stage 3, parts 4 to 6.

- [X] T090 [P] Tests, then the stage 3 events of data-model §9 with schemas and examples; `emitted: false` until each has a commit site.
- [X] T091 [US6] Tests, then `packages/durable/src/concept/documents.ts` and `pin.ts`: own set or the team's in one place, keys of their own, `source` in a pin. A factory without a team reads as before; a feature pinned to one set keeps its text after a change to the other (R20, FR-073, SC-013).
- [X] T092 [P] [US6] Two-workshop tests in `packages/team/tests/concepts.test.ts`: signatures, a changed page, two revisions at once, an unreachable team space, an owner who has left; no gate or feature changes (SC-012); planted private phrases are not found (SC-011).
- [X] T093 [US6] `packages/team/src/concepts.ts`: signed approvals and pages, announcements, owners, and reviews that the rules ask for (FR-071, FR-072; depends on T092).
- [X] T094 [US6] `packages/team/src/quorum.ts`: proposals for a vision, a PRD and a new owner (depends on T085, T092).
- [X] T095 [US6] `packages/cli/src/concept-team.ts`: a fetch checks versions, commits their pages under `team/concepts/` and records them, once, also after a stop halfway (SC-015; depends on T091, T093, T094).
- [X] T096 [US6] `packages/cli/src/concept-team.ts` and `concept-service.ts`: `team share`, `use`, `leave`, `list`, `agree`, `owner`. What goes is shown first, with links that lead nowhere for others; restricted content and possible secrets are refused; contributors are named and never counted (FR-070, FR-074, FR-075; depends on T095).
- [X] T097 [US6] `packages/cli/src/concept-service.ts`: `approve`, `start` and `drop` in a factory that reads the team's set: sign, publish, announce; refuse a text made from an older version (depends on T096).

Built 2026-12-24, and simpler than planned: every change of a shared concept is a signed proposal, so one check covers all of them; data-model §8 says how. The end-to-end tests are in `packages/cli/tests/concept-team.test.ts`. Limits: a review rule agreed after a version was signed does not reach back to it, but a workshop that fetches both at once cannot tell; workshops with an older KILN in the same team were not tried.

## Phase 13: User Story 7 — Ask a different model for a second opinion (P3)

**Goal**: Advice from a model that took no part in the draft.
**Independent test**: quickstart stage 3, parts 7 and 8. It does not need phases 11 and 12.

- [X] T098 [P] [US7] `packages/bench/tests/concept-opinion.test.ts`: another model than the draft's, or KILN says there is none; shown with its place before it runs; the rules for what may leave; an approval never needs or mentions it; private (FR-060, FR-061).
- [X] T099 [P] [US7] Tests, then `packages/bench/src/concept/reply.ts` or a file beside it: remarks with ids and a kind, at most ten; an unknown id is dropped and counted.
- [X] T100 [US7] `packages/bench/src/store.ts` and `session-task.ts`: a concept session records the model that answered. An older database opens and keeps its data.
- [X] T101 [US7] `packages/bench/src/concept/opinion.ts` and `kiln concept opinion` (R22; depends on T098 to T100).
- [X] T102 [US7] **With two real local models**: ten drafts with a planted contradiction and ten without. Record what was found and what was reported wrongly (depends on T101). With a cloud model only after the user's yes.

Measured 2026-12-24 (T102), with KILN's own prompt, lane and checks and no cloud model: ten short drafts, each sound and with one planted contradiction, five of them against an approved page.

| Model | Planted, found | Sound drafts with a doubtful contradiction | Remarks on ideas that do not exist | Seconds for one, median (longest) |
|---|---|---|---|---|
| `qwen3.8:27b-mlx` | 10 of 10 | 2 of 10 | 0 | 42 (63) |
| `gemma4:31b-mlx` | 10 of 10 | 2 of 10 | 0 | 63 (124) |

Both stumbled over the same two sound drafts: one can argue about "sent once" beside "tries again", and about names that leave an export before they have to be deleted. Both also took a hidden reporter for a hidden moderator, in one planted draft. The plants are plain and the drafts short, and the one who built this wrote them: subtler contradictions and long concepts were not measured. Whether the premises and missing parts they named are worth reading is a person's to judge.

## Phase 14: On the screen

- [X] T103 Designs in `design/`: the team's set with owners and who revises; a proposal and who is still asked; what goes before sharing; a second opinion beside the draft. Charter 0.4.0 allows approving a version on S21; say if agreeing in a team needs a sentence more.
- [X] T104 **Needs a person**: approve the designs, and the charter's text if it changes. No screen code before. **Approved by human@batorfi on 2026-12-24**: designs 9 to 13 and charter 0.5.0, which is written in. No "Reject" button was asked for: a proposal is signed or lapses after fourteen days.
- [X] T105 [US6] [US7] `packages/web/public/s21-concepts.*`, `concept-routes.ts`, `concept-view.ts`: the same as the commands, with the same checks and refusals (depends on T096, T097, T101, T104). Built: `concept-team-view.ts` has what the screen is shown of a team; tests in `packages/cli/tests/concept-team-screen.test.ts`. The screen looks for news by itself, at most once a minute, and changes nothing under the reader's hands.
- [X] T106 [US6] `packages/durable/src/needs/`: a proposal that needs this person's vote and a review asked of them wait on them; an announcement does not (FR-055). `teamNeeds` in `packages/cli/src/concept-team-view.ts` through the port `waitingOnYou`, because `durable` cannot read the team's space. It knows what was fetched last: a proposal appears there after the next fetch.
- [X] T107 Browser tests: the new views in light and dark, wide and narrow, by keyboard alone, and with a harmful page from another member. `packages/cli/tests/concept-team-browser.test.ts`. They found double ids and left-out heading levels on the share page, and news that was lost when a person left the page while it was fetched. Looking at the pages found that the closing sentence of a concept was sent and signed without being shown. Nobody tried them with a screen reader.

## Phase 15: Proof and close

- [X] T108 Security review of stage 3: signatures, restricted content, private text in the team space, and a member who means harm. *Nine findings, repaired; see `notes.md`.*
- [X] T109 [P] Documents: concept engineering, teams and PRD, with what stays open.
- [X] T110 Whole suite compared by name with T001; `npm run check`; quickstart stage 3 by hand.
- [X] T111 `specs/ROADMAP.md`: close r60 in the same pull request, with its limits (T056 and SC-014 among them). *Written with the number the next pull request gets, #43: check it when it is open.*
- [ ] T112 **Needs the user's yes**: push and open the pull request of stage 3.

## Dependencies

- Phase 1 → Phase 2 → stories 1 to 3.
- US1 needs only Phase 2. US2 needs T003 and T009, and can run beside US1.
- US3 needs the pin (T005), row proposals (T018), the brief (T017) and `Material` (T030).
- Stage 2 begins after stage 1 is merged. T062–T064 need neither the designs nor the charter, and may begin beside T058.
- The screen (T071) needs T060, without exception.
- Stage 3 begins after stage 2 is merged. Phase 11 → phase 12 → phase 14. Phase 13 needs neither 11 nor 12, and can run beside them.
- The team views (T105) need T104, without exception.
- T056 can come later: nothing depends on it.

## Parallel opportunities

- Phase 2: T002, T006, T008 and T009 together.
- US1: T010–T014 together. US2: T023–T026 and T029 together. US3: T038–T041 together.
- US2's pages (T027, T028) beside its reading of the code (T030–T032).
- Stage 3: phase 13 beside phase 11. T082, T083 and T087 after T081.

## Implementation strategy

1. **First useful version**: Phases 1 to 3. A concept can be revised while features are built.
2. **The row's proof**: Phases 4 to 6, then a pull request.
3. **Find out early**: T022, T037, T049 and T067 use a real model as soon as each part works, because scripted tests have hidden faults here before.
4. **Stop at T060** until a person has approved the designs and the charter.
