# Tasks: The factory knowledge base

**Input**: Design documents from `/specs/022-the-factory-knowledge-base/`
**Prerequisites**: plan.md, spec.md, research.md, data-model.md, contracts/, quickstart.md

**Tests**: included — this project's own standing practice (r16-r22) is real tests against real mechanism, no
mocks; `packages/knowledge/tests/` follows the same `node --test` layout as every other package.

**Organization**: by user story (spec.md's own P1/P1/P2/P2/P3), after one shared Setup + Foundational phase that
every story's work sits on top of.

## Phase 1: Setup

- [ ] T001 Create `kiln/packages/knowledge/` directory with `kiln.json` (responsibility statement, pattern:
  `kiln/packages/workers/kiln.json`) and empty `src/`, `tests/` subdirectories.
- [ ] T002 Add `"knowledge"` to `cli`'s `imports` array in `kiln/checks/boundaries.json` (research.md R1 — the
  package's own outbound rule is already declared; this is the one missing inbound permission).
- [ ] T003 Add `"#knowledge/*": "./packages/knowledge/src/*"` to `kiln/package.json`'s `imports` map.
- [ ] T004 [P] Create `kiln.config/agents/keeper.md` (`kind: keeper`, `tools: [read-file, write-file]`,
  `judges_gate: null`, `version: 1`) — pattern: `kiln.config/agents/planner.md`.
- [ ] T005 [P] Create `kiln.config/agents/wiki-lint.md` (`kind: keeper`, `tools: [read-file]`,
  `judges_gate: null`, `version: 1`).
- [ ] T006 Add `knowledge/factory/` to the repository root `.gitignore` (same pattern as `node_modules/` —
  research.md R6; the vault is its own, separate git repository, never tracked by the parent).

**Checkpoint**: package shell, role files and boundary wiring exist; nothing functional yet.

## Phase 2: Foundational (Blocking Prerequisites)

**⚠️ CRITICAL**: every user story below needs all of this.

- [ ] T007 [P] Create `kiln/packages/contracts/src/events/catalog/knowledge.ts`: the 9 `wiki.*` events
  (data-model.md §4) — `wiki.ingest_started`, `wiki.ingest_completed`, `wiki.page_edited`, `wiki.reverted`,
  `wiki.query_answered`, `wiki.answer_filed`, `wiki.lint_finding`, `wiki.finding_resolved`, `wiki.schema_changed`
  — each with its payload shape and cause/actor fields, same declaration pattern as
  `kiln/packages/contracts/src/events/catalog/roadmap.ts`.
- [ ] T008 [P] Extend `kiln/packages/durable/src/types.ts`: add `WikiFindingDocData` (data-model.md §3).
- [ ] T009 Extend `kiln/packages/durable/src/store.ts`: add `"kiln.wiki-finding"` to `DocName` and `DOC_NAMES`
  (depends on T008).
- [ ] T010 [P] Extend `kiln/packages/workers/src/config-roster.ts`'s `entryFor`: broaden the silent-default
  condition from `roleFile.kind === "planner"` to `roleFile.kind === "planner" || roleFile.kind === "keeper"`
  (research.md R8) — the one line this row changes in an existing file.
- [ ] T011 [P] Create `kiln/packages/knowledge/src/paths.ts`: `FACTORY_VAULT_PATH` constant (research.md R6).
- [ ] T012 Create `kiln/packages/knowledge/src/vault.ts`: the `git` seam (`execFile`-based `init`, `add <paths>`,
  `commit -m <msg>`, `log --all --grep=<pattern>`, `revert --no-edit <commit>` — research.md R7) plus plain-`fs`
  helpers to read/write `raw/*.md`, `pages/*.md`, `index.md`, `AGENTS.md`, `log.md`, and a first-use vault
  initializer (git init + scaffolded `AGENTS.md`/`index.md`/`log.md` templates, UTF-8/LF/no-BOM — FR-032,
  contracts/vault-and-package.md). Depends on T011.
- [ ] T013 Create `kiln/packages/knowledge/src/store.ts`: `commitIngestStarted`, `commitIngestCompleted`,
  `commitPageEdited`, `commitReverted`, `commitQueryAnswered`, `commitAnswerFiled`, `commitLintFinding`,
  `commitFindingResolved`, `commitSchemaChanged` — each a thin, `f.commands.run`-keyed wrapper committing one
  event from T007 (and, where relevant, the `kiln.wiki-finding` document from T009). Depends on T007, T009.
- [ ] T014 Create `kiln/packages/knowledge/src/keeper.ts`: `scheduleKeeperUnit(f, operation, key, model,
  workspace, role)` (`f.tasks.create(key, "kiln.unit", { label, steps: 1, needsLane: true, model, workspace,
  role }, { kind: "factory" })` — research.md R2); output-parsing for `IngestOutput`/`QueryOutput`/`LintOutput`
  (research.md R3, the SAME unsafe-cast-final-message pattern as `director/src/planner.ts`'s
  `draftFromUnitOutput`); the finalize step — `git add <named paths> && git commit -m "<summary>\n\nkiln-unit:
  <unit>"`, with the `--grep="kiln-unit: <unit>"` idempotency check before committing (research.md R4). Depends
  on T012, T013.
- [ ] T015 [P] [Tests] `kiln/packages/knowledge/tests/vault.test.ts`: against a real throwaway `git init`'d temp
  directory (never mocked) — init produces a clean repo with valid scaffolding; `add`+`commit` lands exactly one
  commit; the `--grep` idempotency check correctly detects an already-landed `kiln-unit:` commit and skips a
  second one. Depends on T012.

**Checkpoint**: the shared mechanism (events, document, tier default, vault seam, unit scheduling, output
parsing, finalize) exists and is tested in isolation. Every user story phase below only adds its own CLI surface
and operation-specific logic on top of this.

## Phase 3: User Story 1 - A Curator teaches the wiki a new source (Priority: P1) 🎯 MVP

**Goal**: `kiln wiki ingest --source <path>` lands exactly one vault commit, resumes cleanly from a crash, never
rewrites `raw/`.

**Independent Test**: run `kiln wiki ingest --source docs/concepts/factory-wiki.md` against a fresh vault; confirm
one new commit, at least one new `pages/*.md`, `index.md` updated, `wiki.ingest_started`/`_completed` recorded
(quickstart.md §1).

### Tests for User Story 1

- [ ] T016 [P] [US1] `kiln/packages/knowledge/tests/ingest.test.ts`: a real keeper-less dry run of the finalize
  step (feed it a fixture `IngestOutput`, assert exactly one commit, `raw/` untouched after landing, a second
  finalize for the same unit id is a no-op) — the model call itself is out of this test's scope (r16's own
  existing live-model test gate covers real-model runs); this test proves the deterministic half.

### Implementation for User Story 1

- [ ] T017 [US1] Add `"wiki.ingest"` to `kiln/packages/durable/src/channel/protocol.ts`'s op union and `OPS`
  array (research.md R10 — pattern: `roadmap.shape`), plus its `server.ts`/`client.ts` dispatch.
- [ ] T018 [US1] Wire `wiki.ingest`'s real handler in `kiln/packages/durable/src/factory.ts`'s `serve()`: copy
  the given source into `raw/<slug>.md` (not yet committed), commit `wiki.ingest_started`, call
  `scheduleKeeperUnit(f, "ingest", ...)` with role `"keeper"`, await settle, run the finalize step, commit
  `wiki.ingest_completed`. Depends on T014, T017.
- [ ] T019 [US1] Create `kiln/packages/cli/src/wiki-commands.ts` with `kiln wiki ingest --source <path> [--focus
  <text>]`, sending `wiki.ingest` over the channel; create matching `wiki-usage.ts` usage text. Depends on T017.
- [ ] T020 [US1] Wire `wiki-commands.ts` into `kiln/packages/cli/src/main.ts`'s command dispatch (pattern:
  `roadmap-commands.ts`'s own wiring).
- [ ] T021 [US1] Raw immutability guard in `vault.ts`/`keeper.ts`: any attempt (direct or keeper-originated) to
  rewrite an existing `raw/*.md` file is detected at finalize time and reported as a `wiki.lint_finding`
  (contracts/ingest.md step 6), never silently allowed and never a hard failure of the ingest itself.

**Checkpoint**: User Story 1 is fully functional and independently testable (quickstart.md §1, §6).

## Phase 4: User Story 2 - Anyone asks the wiki a question and gets a cited answer (Priority: P1)

**Goal**: `kiln wiki query --question <text>` always returns citations or refuses; `--file-as` writes a page.

**Independent Test**: ask a question the vault can answer (cited pages exist and are named) and one it cannot
(refused, not guessed) — quickstart.md §2; file an answer back and confirm the new page + commit — quickstart.md
§3.

### Tests for User Story 2

- [ ] T022 [P] [US2] `kiln/packages/knowledge/tests/query.test.ts`: a fixture `QueryOutput` with empty
  `citedPages` is refused by the deterministic wrapper before it ever reaches the owner's response (contracts/
  query.md step 3); a `--file-as` collision with an existing page name is refused, naming the existing path
  (contracts/query.md step 4).

### Implementation for User Story 2

- [ ] T023 [US2] Add `"wiki.query"` to the channel protocol/server/client (pattern: T017).
- [ ] T024 [US2] Wire `wiki.query`'s real handler in `factory.ts`: `scheduleKeeperUnit(f, "query", ...)`, role
  `"keeper"`, `tools` limited to `read-file` for this operation's own system prompt; enforce the non-empty-
  citation refusal (T022); if `filedAs` was given, write the page via the finalize step and commit
  `wiki.answer_filed`; always commit `wiki.query_answered` (carrying `featureId` if `--feature` was given).
  Depends on T014, T023.
- [ ] T025 [US2] Add `kiln wiki query --question <text> [--feature <id>] [--file-as <page-slug>]` to
  `wiki-commands.ts`/`wiki-usage.ts`. Depends on T023.

**Checkpoint**: User Stories 1 and 2 both work independently (quickstart.md §1-§3).

## Phase 5: User Story 3 - Lint keeps the wiki honest (Priority: P2)

**Goal**: `kiln wiki lint` always produces findings, never edits; `kiln wiki findings [--resolve <id>]` manages
their open/resolved state.

**Independent Test**: break a mechanical rule by hand-editing a vault file, lint it, confirm a finding appears
with no model call needed for that one; resolve it and confirm the state flips (quickstart.md §4).

### Tests for User Story 3

- [ ] T026 [P] [US3] `kiln/packages/knowledge/tests/lint.test.ts`: fixture vaults with each deliberately broken
  mechanical rule (duplicate file name across `raw/`+`pages/`, non-UTF-8/BOM/CRLF file, a front-matter value
  outside Obsidian's simple property types) each produce exactly one finding from the model-free checker; a
  clean fixture vault produces none.

### Implementation for User Story 3

- [ ] T027 [US3] Create `kiln/packages/knowledge/src/lint.ts`: the deterministic, model-free vault-contract
  checker (contracts/vault-and-package.md) — file-naming uniqueness, encoding/line-ending/BOM, front-matter
  shape. Depends on T012.
- [ ] T028 [US3] Add `"wiki.lint"`, `"wiki.findings.list"`, `"wiki.finding.resolve"` to the channel
  protocol/server/client.
- [ ] T029 [US3] Wire `wiki.lint`'s real handler in `factory.ts`: run T027's checker first (each violation →
  `commitLintFinding` immediately), then `scheduleKeeperUnit(f, "lint", ...)`, role `"wiki-lint"`, `tools:
  [read-file]` only (enforced by the role file itself — T005); each finding in `LintOutput` → `commitLintFinding`.
  Depends on T014, T027, T028.
- [ ] T030 [US3] Wire `wiki.finding.resolve`'s handler: `commitFindingResolved`, flips the `kiln.wiki-finding`
  document's `status`. Depends on T028.
- [ ] T031 [US3] Add `kiln wiki lint`, `kiln wiki findings [--resolve <id>]` to `wiki-commands.ts`/`wiki-usage.ts`.
  Depends on T028.

**Checkpoint**: User Stories 1-3 all work independently (quickstart.md §1-§4).

## Phase 6: User Story 4 - The wiki is a real Obsidian vault anywhere it's opened (Priority: P2)

**Goal**: every vault-producing path (init, ingest, query file-back) produces files that are simultaneously valid
git content and a valid Obsidian vault — this story proves the GUARANTEE, not a new feature; it reuses US3's own
checker as its enforcement arm.

**Independent Test**: open the vault's directory structure directly (no Obsidian install required for the test —
assert the same properties Obsidian itself would need) after each of ingest/query-file-back/lint, confirming
wikilink syntax, globally-unique names and front-matter shape hold at every step, not just right after `lint`
runs.

### Implementation for User Story 4

- [ ] T032 [P] [US4] `kiln/packages/knowledge/tests/vault-contract.test.ts`: run T027's checker directly after
  T016's ingest finalize and after T022/T024's file-back path (not only as its own standalone `lint` invocation)
  — proves the contract holds continuously, not only when `kiln wiki lint` happens to be run. Depends on T016,
  T024, T027.
- [ ] T033 [US4] Scaffold templates in `vault.ts` (T012) for `AGENTS.md`/`index.md`/`log.md`'s first-use content:
  confirm they themselves pass T027's checker (a vault that has NEVER been ingested into is still contract-
  valid). Depends on T012, T027.

**Checkpoint**: the vault contract (FR-030-035) holds across every code path that touches the vault, verified
by tests that exercise it from each story's own entry point rather than only from `lint`.

## Phase 7: User Story 5 - A gate brief shows what the wiki contributed (Priority: P3)

**Goal**: a feature's gate brief surfaces a "Context from the wiki" entry for any query tagged `--feature <id>`
to it, as read-only context that never affects the gate's own decision.

**Independent Test**: tag a filed-back query to a real feature, pull that feature's gate brief, confirm the
citation entry appears and that the gate's own pending move/decision is unaffected (quickstart.md §3).

### Tests for User Story 5

- [ ] T034 [P] [US5] `kiln/packages/durable/tests/full-brief.wiki.test.ts`: a brief for a feature with one
  tagged `wiki.query_answered` event shows exactly one "Context from the wiki" entry naming the cited page(s); a
  brief for a feature with none shows no such entry (never a placeholder); the brief's existing move-eligibility
  output is byte-identical whether or not a citation is present.

### Implementation for User Story 5

- [ ] T035 [US5] Extend `kiln/packages/durable/src/walk/full-brief.ts`: one new, purely additive branch reading
  `wiki.query_answered`/`wiki.answer_filed` events filtered by the brief's own `featureId`, rendered as "Context
  from the wiki" entries (research.md R9, data-model.md §6) — `durable` imports only `contracts` for the event
  shapes (T007), never `knowledge`. Depends on T007, T024.

**Checkpoint**: all 5 user stories are independently functional (quickstart.md §1-§6 end to end).

## Phase 8: Polish & Cross-Cutting Concerns

- [ ] T036 [US1] `kiln wiki revert --ingest <unit-id>` (contracts/ingest.md "Revert"): `--grep` lookup +
  `git revert --no-edit`, commits `wiki.reverted`. Add to `wiki-commands.ts`, `"wiki.revert"` channel op.
- [ ] T037 Curator-attribution detection (contracts/lint-and-curator.md): on each `wiki.*` CLI invocation,
  `vault.ts` checks for any vault commit since the last known one that carries no `kiln-unit:` trailer, and
  commits `wiki.page_edited`/`wiki.schema_changed` (if it touched `AGENTS.md`) for it, attributed to that
  commit's own git author.
- [ ] T038 [P] Run `cd kiln && npm run check` (boundaries, config, flow, record, network-lint) — confirm T002-T010's
  edits keep every existing check green, and that the new `knowledge` package and `cli` edits introduce no new
  failure.
- [ ] T039 [P] Run `cd kiln && npm test` — full suite including every test from T015, T016, T022, T026, T032, T034.
- [ ] T040 Walk quickstart.md §1-§7 end to end manually against a real running `kiln owner`, including the crash-
  resume scenario (§6) with an actual `kill -9` mid-ingest.

## Dependencies & Execution Order

- **Setup (Phase 1)**: no dependencies.
- **Foundational (Phase 2)**: depends on Setup; BLOCKS every user story.
- **US1 (Phase 3)**: depends on Foundational only.
- **US2 (Phase 4)**: depends on Foundational only (shares `keeper.ts`/`vault.ts` with US1 but needs neither
  US1's channel op nor its CLI command — independently testable per spec.md's own US2 Independent Test).
- **US3 (Phase 5)**: depends on Foundational only.
- **US4 (Phase 6)**: depends on US1 and US3 having landed (T032 exercises their own finalize/lint paths) —
  the one story that is explicitly a cross-check of the others rather than new runtime surface.
- **US5 (Phase 7)**: depends on Foundational (T007) and US2 (T024, for a real `wiki.query_answered` event to
  read).
- **Polish (Phase 8)**: depends on every story being complete; T036/T037 extend US1/US3's own surfaces.

### Parallel Opportunities

- T004, T005 in parallel (different files).
- T007, T008, T010, T011 in parallel (different files, no shared edits).
- T015, T016, T022, T026, T034 (tests) can be written in parallel with each other once their phase's
  non-test tasks are drafted, per this project's own TDD convention (write failing, then implement).
- Within Polish, T038 and T039 run in parallel.

## Implementation Strategy

**MVP first**: Setup → Foundational → US1 (ingest) alone is a complete, demoable slice — a Curator can already
teach the wiki something and see it land as a real, inspectable git commit.

**Incremental delivery**: US1 → US2 (query becomes useful once something has been ingested) → US3 (lint becomes
meaningful once pages exist) → US4 (the contract-holds-everywhere proof, naturally sequenced after US1/US3 exist)
→ US5 (citation needs US2's own query path first). This also matches spec.md's own priority order (P1, P1, P2,
P2, P3) exactly.
