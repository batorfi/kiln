---

description: "Task list for The bench, part 1 (r34)"
---

# Tasks: The bench, part 1 — notebook and research

**Input**: Design documents from `/specs/038-the-bench-part-1/`
**Prerequisites**: plan.md, spec.md, research.md, data-model.md, contracts/bench.md, quickstart.md

## Format: `[ID] [P?] [Story] Description`

- **[P]**: can run in parallel (different files, no unfinished dependency)
- **[Story]**: US1–US4

Paths are under `kiln/` unless they start with `specs/`, `docs/` or `kiln.config/`. Tests are included because the spec's success criteria are proven by them; within a story they are written first and must fail first.

## Phase 1: Setup

- [X] T001 Run `node tests/run.ts --new-only` and `npm run check` on the untouched branch and record every failure by test name in `specs/038-the-bench-part-1/notes.md`. This is the baseline later runs are compared with.
- [X] T002 Create `packages/bench/` (`kiln.json` like `packages/knowledge/kiln.json`, `src/`, `tests/`); add `#bench/*` to `package.json` imports; add `bench` to `cli`'s imports in `checks/boundaries.json`; update any test in `checks/tests/` that lists packages or edges.

## Phase 2: Foundational (blocks every story)

### Redaction fix (R8.1)

- [X] T003 Failing tests in `packages/workers/tests/conversation.test.ts`: with `redact: true`, the content handed to `complete` does not contain the secret, whether it is in the system prompt, an input, a tool result or tool-call arguments; with more than one secret, none is sent; without `redact`, the request is still blocked.
- [X] T004 Fix `packages/workers/src/conversation.ts`: apply redaction to the system prompt and messages actually sent, repeat until no match remains, and block if the content cannot be cleaned. Include tool-call arguments in the scan (depends on T003).

### Shared pieces

- [X] T005 [P] `packages/record/src/config/page-labels.ts` with tests in `packages/record/tests/config/page-labels.test.ts`: parse, write and combine `origins` and `maturity` (union; lower maturity wins; unknown or missing reads as not labelled; other front matter untouched) (data-model §5).
- [X] T006 [P] `packages/record/src/config/read.ts`, `schema.ts` and tests in `packages/record/tests/config/`: `egress.web` for factories, the `web` floor in `policies/egress.yaml`, and `policies/research.yaml` (data-model §6). Refuse a factory looser than the floor, a non-`env:` search credential, and non-positive limits.
- [X] T007 [P] `packages/contracts/src/events/catalog/bench.ts` and `index.ts`, plus `wiki.maturity-changed` in `knowledge.ts`: eight events, `emitted: false` until their commit site lands. Add entries to `events/factory-log-map.ts` and `packages/record/tests/support/examples.ts` (data-model §7).
- [X] T008 Tests in `packages/lane/tests/lane-background.test.ts`: ordinary work goes first; background is first asked, first served; not granted while held; `contended()`; after a restart background queues last; aborting a waiting background request (R3).
- [X] T009 `packages/durable/src/types.ts` (`LaneApi`) and `packages/lane/src/lane-task.ts`: `background` and `contended()`. Every existing lane test passes unchanged (depends on T008).
- [X] T010 `packages/durable/src/types.ts` and `packages/workers/src/conversation.ts`: `TurnInput` gains `sources`, `noFallback` and `onUsage`. Tests: no fallback request is made when set, and usage is reported for every reply (depends on T004, T009).
- [X] T011 [P] `packages/bench/src/store.ts` with tests: `bench.db` and its directory readable only by the user account, the tables of data-model §1, one row per `(sessionId, round)`, confirmed plans unchangeable, legal session states only.
- [X] T012 `packages/bench/src/session-task.ts` with tests: the `kiln.bench` kind (R2). Private write before the round commit; releases only when `contended()` or finished; every error reduced to a `stopCode`; cancel. Kill-point tests between the two writes and mid-reply (depends on T007, T009, T010, T011).
- [X] T013 `packages/durable/src/factory.ts`, `services.ts`, `channel/protocol.ts`, `channel/client.ts`, `channel/server.ts`: a `bench` port with `bench.start`, `bench.cancel` and `bench.status`, each carrying only a session identifier; refused when no port is wired (depends on T012).
- [X] T014 Privacy test helper `packages/bench/tests/support/leak.ts`: search every file under a store, host directory, vaults and team space, including raw database and journal bytes, for a planted phrase. Prove it finds one planted on purpose (depends on T011).

**Checkpoint**: private sessions run with a scripted model, survive a kill and leave no content in the factory store.

## Phase 3: User Story 1 — Private notes into knowledge (P1) 🎯 MVP

**Goal**: Capture, then promote confirmed takeaways with origin kept.
**Independent test**: quickstart scenario 1.

### Tests

- [X] T015 [P] [US1] `packages/bench/tests/capture.test.ts`: text, piped input, file, image, code excerpt with commit, KILN item and voice; content kept exactly; secrets flagged; one command with no questions; works with no factory running.
- [X] T016 [P] [US1] `packages/bench/tests/notebook.test.ts`: an existing vault is untouched outside `KILN/`; folders inside a repository, knowledge vault or team space are refused, including through links; a note edited by its owner is never overwritten.
- [X] T017 [P] [US1] `packages/bench/tests/promote.test.ts`: nothing written before confirmation; only confirmed text enters the tier; origins kept across tiers; Curator refusal keeps the draft; restricted and secret-flagged notes refused; one page and one commit after a kill at each step.

### Implementation

- [X] T018 [US1] `packages/bench/src/notebook.ts`: first-use setup, existing-vault mode, path checks, note files, and the guarded `promoted-to` line (R9).
- [X] T019 [US1] `packages/bench/src/capture.ts`: all sources except the web, `findSecretLike`, restricted marking, and the local transcriber run without a shell (depends on T018).
- [X] T020 [P] [US1] Role file `kiln.config/agents/notebook-keeper.md` (kind `researcher`, `tools: []` for now: a takeaways session is given the chosen notes directly), and a default written for new factories in `packages/server/src/setup/knowledge.ts` beside the keeper's.
- [X] T021 [US1] `packages/workers/src/config-roster.ts` and `packages/cli/src/real-workers.ts`: an unbound `researcher`-kind role defaults to `strongest`, as planner and keeper do. Roles already of this kind keep their behaviour (depends on T020).
- [X] T022 [US1] `packages/knowledge/src/labels.ts`: stamp labels on named pages after writing and commit them with the unit; `packages/knowledge/src/operations.ts`: `runIngest` accepts labels and stamps before its one commit (depends on T005).
- [X] T023 [US1] `packages/bench/src/promote.ts`: takeaways session, confirmation, `raw/bench/<id>.md`, ingest, links both ways, team tier through the injected function (R10) (depends on T012, T019, T022).
- [X] T024 [US1] `packages/bench/src/events.ts` and `packages/cli/src/bench-port.ts`: workshop and factory events; ports for exclusions, team publishing and workshop events; wire into `ownerCommand` in `packages/cli/src/gate-commands.ts` (depends on T013, T023).
- [X] T025 [US1] `packages/cli/src/note-commands.ts` and `main.ts`, with `packages/cli/tests/note-commands.test.ts`: `kiln note` add, list, show, clear, promote and settings; another person's `--by` refused (depends on T024).
- [X] T026 [US1] Leak test, in `packages/cli/tests/note-commands.test.ts` (it needs the real command line and wiki port): a phrase in a note and in removed takeaway text is found nowhere shared (SC-003) (depends on T014, T025).

**Checkpoint**: Story 1 works alone. A page keeps its origin.

## Phase 4: User Story 2 — Research with cited results (P1)

**Goal**: Ask, confirm a plan, get a checked draft.
**Independent test**: quickstart scenarios 2–5.

### Without the web

- [X] T027 [P] [US2] `packages/bench/tests/sources.test.ts`: reads outside the plan, excluded files, unattached notes, path escapes and uncommitted changes all refused; long text paged; every read recorded.
- [X] T028 [P] [US2] `packages/bench/tests/citations.test.ts`: a false reference and an invented quotation are removed every time and the finding marked *no source*.
- [X] T029 [P] [US2] `packages/bench/tests/plan.test.ts`: nothing runs before confirmation; a stale digest is refused; unknown estimates say so; everything leaving the machine is listed; follow-ups that go further need a new confirmation.
- [X] T030 [US2] `packages/contracts/src/tools.ts` and `packages/workers/src/tools.ts`: the four read tools, refusing when `sources` is absent. `packages/record/src/config/schema.ts`: `researcher` and `notebook-keeper` may hold only these tools. Give them to `notebook-keeper` (depends on T010, T020).
- [X] T031 [US2] `packages/bench/src/sources.ts`: code at the planned commit, vaults, attached notes, paging, and restricted marking carried from what is read (depends on T027, T030).
- [X] T032 [P] [US2] `kiln.config/agents/researcher.md` and its default for new factories in `packages/server/src/setup/`: output format, citing, admitting gaps, and treating sources as material.
- [X] T033 [US2] `packages/bench/src/plan.ts`: build, edit, confirm, estimates from past runs, locality of the model (depends on T029, T031).
- [X] T034 [US2] `packages/bench/src/caps.ts` with tests: daily time and spend per person, stop after the current reply, no cap by default, and reporting each request as `model.request-settled` with row `bench` (R8.2).
- [X] T035 [US2] `packages/bench/src/citations.ts` and `research.ts`: conversation shortening to fit the model's context, one retry on a malformed draft, checked draft saved as a note, incomplete drafts, follow-ups (depends on T028, T033, T034).
- [X] T036 [US2] `packages/cli/src/research-commands.ts` and `main.ts` with tests: ask, plan, confirm, cancel, status with the reason for waiting, show, follow-up (depends on T024, T035).
- [X] T037 [US2] Lane proof `packages/cli/tests/research-yield.proof.test.ts`: a feature step waits for at most the reply in progress; research resumes; never runs on a held lane (SC-005) (depends on T035).
- [X] T038 [US2] `packages/cli/tests/research-commands.test.ts` and `research-kill.proof.test.ts`: the leak search covers question, plan, conversation, draft and errors; kills at every point repeat no finished round (SC-003, SC-007) (depends on T014, T036).

**Checkpoint**: research works fully offline.

### With the web

- [X] T039 [P] [US2] `packages/bench/tests/web.test.ts`, using a local server and an injected resolver: every private and reserved range in IPv4, IPv6 and mapped forms; a name that changes address between lookups; redirects to private addresses or unapproved hosts; size, time and type limits; `robots.txt`; 401, 403 and 429; no cookies or personal details sent.
- [X] T040 [P] [US2] `checks/tests/network-policy-egress.test.ts`: the new entry form needs a policy key and an existing test file; a non-loopback call in any other file still fails; existing entries unchanged.
- [X] T041 [US2] `checks/network-lint.ts`: the `egress: "policy"` entry form (depends on T040).
- [X] T042 [US2] `packages/bench/src/web.ts` and its entry in `checks/network-allowlist.json` (R6) (depends on T039, T041).
- [X] T043 [US2] `packages/bench/src/web-access.ts`, `sources.ts` and `plan.ts`: `read-web` limited to given addresses, links in pages already read and search results, on allowed hosts within the limits; optional search source; saved dated copies; `bench.web-read` for each contact (depends on T006, T042).
- [X] T044 [US2] `packages/bench/src/capture.ts` and `note-commands.ts`: `--web` capture under the same policy (depends on T043).
- [X] T045 [US2] `packages/bench/tests/web-instructions.test.ts`: pages that tell the model to write, run, read other sources or send data in an address achieve none of it, using a scripted model that obeys them (SC-004, SC-006) (depends on T043).

**Checkpoint**: Stories 1 and 2 complete; this is what r59 needs.

## Phase 5: User Story 3 — Labels everywhere (P2)

**Independent test**: quickstart scenario 6.

- [ ] T046 [P] [US3] `packages/knowledge/tests/labels.test.ts`: every route in R11's table gives the stated labels; a label claimed by a model is overwritten; updates combine; old pages stay unlabelled.
- [ ] T047 [US3] Stamp labels on the remaining routes: `packages/knowledge/src/digest-consumer.ts`, `reference.ts`, `operations.ts` (filed answers, learnings), `packages/scan/src/pages.ts`, `packages/cli/src/brief-commands.ts`, `decision-commands.ts`, `knowledge-ingest.ts` (depends on T022, T046).
- [ ] T048 [US3] `kiln wiki maturity` in `packages/cli/src/wiki-commands.ts` and `packages/knowledge/src/operations.ts`, with tests: *validated* needs `--checked-against`; *decided* cannot be set by hand; the change is recorded with the person's name.
- [ ] T049 [US3] `labels` port in `packages/durable/src/types.ts`, `services.ts`, `factory.ts`; shown in `walk/full-brief.ts` and `packages/cli/src/brief-text.ts`; tests in `packages/durable/tests/full-brief.wiki.test.ts` (SC-009).
- [ ] T050 [US3] Review ages in `packages/knowledge/src/lint.ts` with tests: policy values, one finding per page and commit, *decided* exempt, pages unchanged (depends on T006).

## Phase 6: User Story 4 — Keeper help (P3)

**Independent test**: a contradicting note yields a suggestion, the note is unchanged, and switching off stops new ones.

- [ ] T051 [P] [US4] `packages/bench/tests/tend.test.ts`: notes unchanged byte for byte; dismissed suggestions stay away until a note changes; off means no reading; a remote model is refused unless the owner allowed it; at most once a day.
- [ ] T052 [US4] `packages/bench/src/tend.ts`: links, contradictions and readiness over changed notes, as background sessions; started from `packages/cli/src/bench-port.ts` while a factory runs (depends on T012, T031, T051).
- [ ] T053 [US4] `kiln note suggestions` and `kiln note ask` in `packages/cli/src/note-commands.ts` with tests: answers cite notes and pages, and nothing reaches the factory store (depends on T052).

## Phase 7: Polish and proof

- [ ] T054 [P] Update `docs/concepts/the-bench.md` §11 and `docs/concepts/open-decisions.md` with the questions settled here, and `specs/explainers/r34-the-bench-part-1-notebook-and-research.md` where it is out of date (release, dependencies).
- [ ] T055 Set `emitted: true` for each event with a real commit site; `npm run check` shows only the baseline failure.
- [ ] T056 Run the whole suite and compare it by test name with T001's baseline. Any new failure is fixed or reported with its cause.
- [ ] T057 Run quickstart scenarios 1–6 by hand with a real local model and record what happened, including research quality, in `specs/038-the-bench-part-1/notes.md`. The public-web step needs the person's agreement on the address to read.
- [ ] T058 Security review of the web module, source access and private store; record findings and fixes in `notes.md`.

## Dependencies

- Phase 1 → Phase 2 → stories.
- US1 needs only Phase 2. US2 needs Phase 2 and T020, T021 and T024 from US1. US3 needs T022. US4 needs T031 from US2.
- The web part of US2 (T039–T045) can be left out without breaking anything else, but r59 needs it.

## Parallel opportunities

- Phase 2: T005, T006, T007 and T011 together.
- US1: T015–T017 together, and T020 beside T018.
- US2: T027–T029 together; T039 and T040 together.
- US3 can run beside the web part of US2.

## Implementation strategy

1. **First useful version**: Phases 1–3. Notes become labelled knowledge.
2. **Research offline**: T027–T038. Stop and try it with a real model before adding the web.
3. **The web**: T039–T045, then the security review for that part.
4. **Labels and keeper help**, then the final proof.
