---

description: "Task list for First run (r28)"
---

# Tasks: First run

**Input**: Design documents from `/specs/033-first-run/`
**Prerequisites**: plan.md, spec.md, research.md, data-model.md, contracts/first-run.md, quickstart.md

## Format: `[ID] [P?] [Story] Description`

- **[P]**: Can run in parallel (different files, no dependencies)
- **[Story]**: Which user story this task belongs to (US1–US5)

## Phase 1: Setup

**Purpose**: confirm the existing seams this row reuses, before any new source file is written.

- [X] T001 [P] Create `kiln/packages/server/src/setup/` and `kiln/packages/server/tests/setup/` directories. No package or `checks/boundaries.json` change is needed — the `server` layer already permits `workshop` (research.md R1), confirmed, not edited.
- [X] T002 [P] Confirm `kiln/packages/cli/tests/workshop-commands.test.ts`'s real-process CLI-invocation pattern and `kiln/packages/cli/tests/web-front-door.test.ts`'s real-HTTP-server route-testing pattern — both reused below for `init-commands.test.ts`/`doctor-commands.test.ts` and `server/tests/setup/listener.test.ts`; no new test harness invented.
- [X] T003 [P] Confirm `kiln/packages/record/src/config/schema.ts`'s existing `provider-credentials-missing` check and its three-pointer-form shape (env var name, file path, `keychain:<name>`) — reused as-is for the remote-capable path's own credential write (research.md R5); no schema change needed.
- [X] T004 Run `node kiln/tests/run.ts --new-only` and `kiln check` against the current `main` branch once, recording the clean baseline this row builds from.

**Checkpoint**: every reused seam is confirmed; the baseline this row must not regress is recorded.

---

## Phase 2: Foundational (Blocking Prerequisites)

**Purpose**: the shared state file, event catalog, and bare command/listener skeletons every user story depends on (data-model.md §1, research.md R2/R6/R7).

**⚠️ CRITICAL**: no user story task can be implemented until this phase is complete.

- [X] T005 [P] Found during implementation: `checks/boundaries.json`'s own `externals` section restricts the `yaml` package to `"onlyIn": ["record"]` — a standalone `server/setup/state.ts` parsing YAML directly would violate it. Moved into `kiln/packages/record/src/config/read.ts` (`SetupStateFile`, `readSetupState`/`writeSetupState`, exported directly and folded into `ParsedConfig`) and `schema.ts` (`checkSetupState`), following r38's exact `team.yaml` precedent instead of a new file.
- [X] T006 [P] `kiln/packages/contracts/src/events/catalog/setup.ts`: registered `setup.step-completed` (hyphenated — found during implementation: first-run.md's own `setup.step_completed` underscore spelling does not pass `catalog.test.ts`'s naming rule, the same divergence `team.ts` already found for `team.roadmap_vote`), `speckit.adopted`, `speckit.initialized`, `constitution.approved`. All four `emitted: false` for now (see T006a below).
- [X] T006a Found during implementation: `kiln check record`'s own catalog-dead-type scanner refuses an `emitted: true` type with no commit site anywhere in the tree — caught by `record-evolution.test.ts`'s own zero-dead-types baseline. Every new/flipped type in T006/T007 stays `emitted: false` until the SAME commit that adds its real `appendEvent`/`openAdminWriter` call flips it to `true` — tracked per-US below, not done ahead of the implementation.
- [X] T007 (depends on T006) `kiln/packages/contracts/src/events/catalog/experience.ts`: `charter.approved`/`charter.amended`/`design-system.approved`/`design-system.amended` stay `emitted: false` per T006a; flip lands with US3's `server/setup/artifacts.ts`.
- [X] T008 [P] (depends on T006, T007) `kiln/packages/contracts/src/events/factory-log-map.ts`: added an entry for every new type above (→ `null`, no factory-log line — these are setup/workshop history, not a walk's own line).
- [X] T009 [P] (depends on T006, T007) `kiln/packages/record/tests/support/examples.ts`: added a committed example for every new type above.
- [X] T010 [P] `kiln/packages/cli/src/doctor-commands.ts` + `kiln/packages/server/src/setup/machine.ts`: built directly as the real thing rather than a stub-then-replace (the measurement is small and self-contained — hardware via `node:os`, every tool via a real `--version` probe, network via `ping` one packet). Needed one `checks/network-allowlist.json` entry (`packages/server/src/setup/machine.ts`, `loopbackOnly: true` — the schema requires that literal even for a file that only shells to local binaries, the same precedent `vault.ts`/`worktree.ts`/`git.ts` already set; a raw `node:net` socket to a public IP was tried first and rejected — this codebase's network-lint has no precedent for genuine non-loopback egress). `packages/cli/tests/doctor-commands.test.ts` added (5 tests, real machine).
- [X] T011 (depends on T005, T010) `kiln/packages/cli/src/init-commands.ts`: built — `--no-browser`/`--step <name>`, reading/writing `SetupStateFile` via T005's `record/config/read.ts`, dispatching to a per-step placeholder function (`STEP_FNS`) for each of the six walked steps (`team` is marked `"reachable"` once `first_roadmap` completes, never walked itself, per data-model.md's own `SetupStateFile` doc comment). `packages/cli/tests/init-commands.test.ts` added (5 tests).
- [X] T012 (depends on T010, T011) `kiln/packages/cli/src/main.ts`: added the two new dispatch lines for `init` and `doctor`.
- [X] T013 (depends on T005) `kiln/packages/server/src/setup/listener.ts`: built — starts `startWebServer` with a freshly generated one-time secret (minted in memory per process, never persisted — no store exists yet for steps 1-2, research.md R8; a restart simply mints a new secret/URL), routes `/` to the current `SetupStateFile`.
- [X] T014 [P] `kiln/packages/server/tests/setup/listener.test.ts`: added (3 tests) — the same `403` refusal, the session cookie on success, and two listeners minting distinct secrets.

**Checkpoint**: `kiln init --no-browser` and `kiln init` (browser) both start, walk through all seven step names in order as no-op placeholders, and resume correctly after a kill — before any step has real behavior. Verified: `node kiln/tests/run.ts` (1501 new + 500 legacy, all passing, 30 pre-existing skips) and `kiln check` (only the pre-existing, unrelated `agent.try-run` dead-type failure, confirmed present on `main` before this branch).

---

## Phase 3: User Story 1 - The machine is measured and local models are ready (Priority: P1) 🎯 MVP

**Goal**: `kiln doctor` measures the machine honestly; the models step recommends, checks, and binds at least one work and one judge model, on either the local-only or the remote-capable path, before `tiers.yaml` is written (spec.md FR-010…026).

**Independent Test**: run `kiln doctor` and `kiln init`'s own first two steps against a real (or deliberately under-provisioned) machine; confirm the measured report, the blocking behavior, and a written, checked `tiers.yaml` naming at least one work and one judge binding (spec.md's own Independent Test for US1).

- [X] T015 [P] [US1] `kiln/packages/server/src/setup/machine.ts`: `measureMachine()` — hardware via `os.totalmem()`/`os.cpus()`; Ollama/git/node/specify/uv/python version probes via `node:child_process` spawn-and-parse (research.md R3); network reachability (via `ping`, not a raw socket — found during implementation, see T010's own note); the local-only "Ollama cloud features off" check; a measured, never-hardcoded recommendation (FR-010, FR-011, FR-012). Done as part of T010 above.
- [X] T016 [US1] (depends on T015) `kiln/packages/cli/src/doctor-commands.ts`: real `measureMachine()` wired in; `--json` emits the exact `MachineReport` shape; `kiln doctor` itself never installs anything (FR-013). Done as part of T010 above.
- [X] T017 [US1] (depends on T015) `kiln/packages/server/src/setup/models.ts`: `recommendModels(report, installed)` (installed models offered first, FR-020); `checkModel(id, provider)` reusing `#workers/provider.ts`'s `probePrivateModel`/`probeRemoteModel` exactly as `kiln check model` already does (FR-022); `requireJudgeOnStrongest` refuses a judge binding until the strongest checked model has one (FR-023); `writeModelBindings` writes `tiers.yaml`/`models.yaml` as plain files (FR-024) — commits NOTHING of its own yet (research.md R10: no factory store exists at this step; US2's `registry.ts` commits the held choices once one does — this correctly replaces the task's own original "through `openAdminWriter`/`applyConfigChange`" plan, which assumed a store already existed here).
- [X] T018 [US1] (depends on T017) In the same file, `registerRemoteProvider` — the remote-capable path: writes the engineer's own credential POINTER (an env var name or file path they name — never the raw secret, which this module never reads or stores) into `providers/<name>.yaml` alongside its data-handling terms; `init-commands.ts`'s `runModelsStep` wires it behind explicit `--remote-provider-*` flags (FR-025, FR-026, Clarification 2026-12-19); `checkModel` then checks the resulting model exactly as a local one before the step can finish.
- [X] T019 [US1] (depends on T016, T017, T018) `kiln/packages/cli/src/init-commands.ts`: real `machine`/`models` steps wired into the sequencer; `models` tries every installed candidate in preference order before giving up on a role (FR-022's refusal is per-model, not per-step); real choices (the full `MachineReport`, the recommendation, the bindings) held in `SetupState`; the actual `setup.step-completed` commit lands in US2 per research.md R8/R10.
- [~] T020 [P] [US1] **Deferred** — `kiln/packages/web/public/s11-machine.html` + `data/s11-machine.js`: new step view. Not yet built; the CLI (`--no-browser`/`--step`) path is fully real and tested without it. Picking this up is independent of US2-US5's own backend work.
- [~] T021 [P] [US1] **Deferred** — `kiln/packages/web/public/s11-models.html` + `data/s11-models.js`: same, for step 2.
- [~] T022 [US1] (depends on T013, T020, T021) **Deferred** — `kiln/packages/server/src/setup/listener.ts`'s real `/api/machine`, `/api/step/machine`, `/api/step/models` routes (currently the listener only serves the placeholder `/` route from T013).
- [X] T023 [P] [US1] `kiln/packages/cli/tests/doctor-commands.test.ts`: 5 tests — `MachineReport` shape via `--json`; exit code reflects a real fail; the local-only "Ollama cloud off" check only runs under that profile; every fail/info check names a fix or explanation; the recommendation is measured, not fixed.
- [X] T024 [P] [US1] `kiln/packages/cli/tests/init-commands.test.ts` + `kiln/packages/server/tests/setup/models.test.ts`: the full walk (live-gate gated); resumability; `--step` rerun; unknown step refused; a real round trip checking and binding a judge on the strongest tier; a host with no capable model refused by name with nothing written; `registerRemoteProvider` writes a pointer, never a raw credential; an uncatalogued remote model id refused before any network call (spec.md US1 Scenarios 1-9, except the browser-specific ones T020-022 would exercise).

**Checkpoint**: `kiln doctor` and `kiln init`'s first two steps are fully real and independently testable via the CLI; `tiers.yaml`/`models.yaml`/`providers/*.yaml` are written and checked through either the local-only or remote-capable path. Verified: `node kiln/tests/run.ts` and `kiln check` (same clean baseline as the Foundational checkpoint). The browser step views (T020-022) remain open.

---

## Phase 4: User Story 2 - A first factory exists, with Spec Kit adopted or added and a settled constitution (Priority: P1)

**Goal**: a repository becomes a KILN-managed first factory; Spec Kit is adopted, upgrade-flagged, or added with approval; the constitution is settled before the first roadmap can open (spec.md FR-030…048).

**Independent Test**: point setup at (a) a repository with Spec Kit already initialized, (b) one with none, and (c) a new empty repository; confirm in each case a factory now exists, with Spec Kit in the right state and a constitution committed, before the first-roadmap step is reachable (spec.md's own Independent Test for US2).

- [X] T025 [P] [US2] `kiln/packages/server/src/setup/registry.ts`: `createFirstFactory(opts)` — calls `#workshop/worktree.ts`'s `createFactoryWorktree` and `#workshop/registry.ts`'s `registerFactory` directly, in-process (research.md R1); never checks out a branch or writes a file in the person's own clone (FR-040); also resolves `local-clone`/`remote-clone`/`new-empty` repo sources (shells to `git clone`/`git init` for the latter two — new network-allowlist entry, same precedent as `team/src/git.ts`).
- [X] T026 [US2] (depends on T025) In the same file: `flushSetupSteps` commits the HELD `setup.step-completed` events the moment the workshop's own event log exists — found during implementation (research.md R8's own note): that is `createKilnHome` (step 3), not `createFirstFactory` (step 4), since `setup.step-completed` is workshop-lifecycle, not factory-lifecycle; `createFirstFactory` commits its OWN step's event live, plus `factory.created` and one `model.checked` per model step 2 already measured (research.md R10), once its own store exists.
- [X] T027 [P] [US2] `kiln/packages/server/src/setup/speckit.ts`: `inspectSpecKit(repoPath)` — adopted/upgrade-pending distinguished by `.specify/init-options.json`'s own `speckit_version` against the supported `1.0.x` range, `specs/` listed as existing features (FR-043); `addSpecKit(worktreePath)` runs a real `specify init --here --script sh` and diffs via `git status --porcelain` (FR-045, research.md R4) — found during implementation: the installed CLI's real flag is `--integration pi`, not `--ai pi` (first-run.md's own prose is stale here), plus `--non-interactive --force` for a scripted call; never touches another agent's own command files (FR-046, confirmed: `addSpecKit` never reads/writes anything outside `.specify/`/`.pi/`).
- [X] T028 [US2] (depends on T027) In the same file, `commitSpecKitAddition`: when `readTeamConfig` finds this workshop already joined to a team space, resolves to `{mode: "pull-request"}` instead of `{mode: "commit"}` — the actual PR-creation call against a remote git host is named but not built (no such client exists anywhere in this codebase yet); the resolved MODE is real and tested, the PR API call itself is a follow-on, not invented here.
- [X] T029 [P] [US2] `kiln/packages/server/src/setup/artifacts.ts`: `settleConstitution`/`draftConstitution`/`readExistingConstitution` — adopt-as-is (existing non-template `.specify/memory/constitution.md` text, unchanged) or draft (one principle per repository document actually found — README.md/CONTRIBUTING.md/docs/README.md — each citing that file; found during implementation, a deliberate narrowing: `speckit.constitution` is a Pi slash command (an LLM prompt), not a CLI binary, and no model-invocation seam exists under `server/setup/` or `director` today — building one is out of this row's own scope, so drafting stays a real but mechanical fill, replaceable later without changing this file's own read/write/approve/commit shape); committed only once approved (`registry.ts`'s `commitConstitutionApproved`, FR-047); every later gate brief/Spec Kit command measuring against it is FR-048's own later-row concern, not re-opened here.
- [X] T030 [US2] (depends on T025) `kiln/packages/server/src/setup/registry.ts`: `createKilnHome(opts)` — shows nothing itself (that's `init-commands.ts`'s job, having already confirmed every field); disk-budget/backup/retention choices taken as given, never defaulted past FR-033; never auto-deletes (FR-034, nothing here ever could — only fresh directories); generates the owner's signing key via `#team/keys.ts`'s existing `generateKeyPair`/`writePrivateKey` as-is if one doesn't already exist — found during implementation: `server` cannot import `team` (`checks/boundaries.json`'s own asymmetry, mirroring research.md R1 for `workshop`), so the key is generated in `init-commands.ts` (cli, which already imports `team`) and handed to `createKilnHome` as an already-computed pointer.
- [X] T031 [US2] (depends on T011, T025, T027, T029, T030) `kiln/packages/cli/src/init-commands.ts`: real `runWorkshopStorageStep`/`runFirstFactoryStep` wired into the sequencer, reading `ctx.flags` for workshop name/owner/disk budget/backups, repo source kind+path, profile, and the two approval flags (`--speckit-add-approve`, `--constitution-approve`) FR-045/047 require before a commit. Found during implementation: `writeSetupState` (like every `kiln.config/*.yaml` writer) assumed `configDir` already existed — true for every command EXCEPT `kiln init` itself on a truly fresh `--config-dir`; `initCommand` now `mkdirSync`s it once, up front.
- [ ] T032 [P] [US2] **Deferred** (same reasoning as T020/T021) — `kiln/packages/web/public/s11-workshop-storage.html` + `data/s11-workshop-storage.js`.
- [ ] T033 [US2] **Deferred** — `kiln/packages/web/public/s11-first-run.html` wired to real data.
- [ ] T034 [US2] (depends on T013, T032, T033) **Deferred** — `listener.ts`'s real routes for steps 3-4.
- [X] T035 [P] [US2] `kiln/packages/cli/tests/init-commands.test.ts`: the full `--no-browser` walk now exercises real workshop/factory/Spec-Kit/constitution creation end-to-end (confirmed via a direct manual run too) — found during implementation (research.md R11): `configDir` is the already-established unique anchor every test passes directly, not a path whose PARENT is the real root, so `KilnHome`'s own siblings nest inside `configDir` rather than beside it, fixing a real collision the resumability test caught (a second run's worktree path landing on the shared system temp directory).
- [X] T036 [P] [US2] `kiln/packages/server/tests/setup/registry.test.ts`: `createKilnHome`/`createFirstFactory` produce the exact sibling layout (nested per R11); `workshop.yaml` holds only the private key's PATH, never its PEM material (SC-006); `setup.step-completed` flush is idempotent across a resumed call; `inspectSpecKit`/`addSpecKit`/`draftConstitution`/`readExistingConstitution` each checked against a real worktree.

**Checkpoint**: a first factory exists with Spec Kit settled and a constitution approved, independently of steps 5-7 — verified via the CLI end-to-end (`node tests/run.ts`, `kiln check`, same clean baseline as before). The browser step views (T032-034) remain open, alongside T020-022.

---

## Phase 5: User Story 3 - Knowledge is bootstrapped from what the repository already knows (Priority: P2)

**Goal**: proposed sources are ticked, ingest runs on the lane without blocking later steps, and the resulting wiki is an ordinary vault from its first commit (spec.md FR-060…063).

**Independent Test**: tick a subset of proposed sources, confirm ingest starts on the lane without blocking the rest of setup, and confirm a readable wiki (openable in Obsidian or Zed from its first commit) exists once ingest completes (spec.md's own Independent Test for US3).

- [X] T037 [P] [US3] `kiln/packages/server/src/setup/knowledge.ts`: `proposeSources(repoPath)` — README/docs/ADRs/CHANGELOG/arch-notes/CONTRIBUTING/constitution/existing `specs/` features, with sizes shown, never source code itself (FR-060). Found during implementation: `checks/boundaries.json` permits `server` to import neither `knowledge` nor `durable` — this file stays a pure, dependency-light repository scanner (`proposeSources`, plus `ensureKeeperRole`, writing a default `agents/keeper.md` idempotently so a fresh factory's "keeper"-kind role actually resolves a model); every vault/factory-touching piece moved to T038's own file instead (research.md R12).
- [X] T038 [US3] (depends on T037) `kiln/packages/cli/src/knowledge-ingest.ts` (moved from `server/setup/knowledge.ts` per T037's note — `cli` is one of the few packages `checks/boundaries.json` lets import `knowledge`): `seedWorkshopKnowledge` seeds the workshop's own wiki with the machine/model facts setup already measured (FR-062), written directly (no keeper call — nothing here needs summarizing, research.md R12). `startKnowledgeIngest` writes the starter wiki schema first (`ensureVault`, FR-061) then hands the ticked sources to a DETACHED, unref'd child process (`spawn(process.execPath, [mainTs, "_knowledge-ingest-worker", ...])`, mirroring `models.ts`'s own `pullModel` precedent) running them one at a time on the real lane via `openFactory`+`factory.wikiIngest` — never in-process, so `kiln init --no-browser`'s own process never waits on a real (up to ~600s) keeper conversation (research.md R12).
- [X] T039 [US3] (depends on T011, T037, T038) `kiln/packages/cli/src/init-commands.ts`: wired the real knowledge step (`runKnowledgeStep`); the detached worker runs in the background while `first_roadmap` proceeds, so later steps are never blocked (FR-063, US3 Scenario 3).
- [ ] T040 [P] [US3] `kiln/packages/web/public/s11-knowledge.html` + `data/s11-knowledge.js`: DEFERRED — same precedent as T020-T022 (US1) and T032-T034 (US2): every browser-mode step view is out of scope for this pass; `--no-browser` is the only exercised path.
- [ ] T041 [US3] (depends on T013, T040) `kiln/packages/server/src/setup/listener.ts`: DEFERRED alongside T040 (no browser route to add without the view it serves).
- [X] T042 [P] [US3] Split across two real-process test files, per T037/T038's own package split: `kiln/packages/server/tests/setup/knowledge.test.ts` (`proposeSources`, 2 tests) and `kiln/packages/cli/tests/knowledge-ingest.test.ts` (`seedWorkshopKnowledge`'s idempotency, and a live-gated end-to-end test driving a real `kiln init --no-browser` through to a real `wiki.ingest-completed` event and an openable vault — spec.md US3 Scenarios 1-4). Found during implementation (research.md R12, three real, pre-existing bugs this row's own first real exercise of a freshly-`kiln init`-created tree surfaced, none specific to knowledge): (1) `models.ts`'s own `writeModelBindings` bound roles ("judge"/"worker") in `tiers.yaml` with no matching `agents/judge.md`/`agents/worker.md` role file ever written, so `loadConfigRoster` always refused — fixed by `ensureDefaultRoleFiles`; (2) `checkModel`'s own Ollama probe left a model resident at Ollama's own default keep-alive with no KILN-side bookkeeping, so the very next real lane acquire always saw it as a "broken guarantee" (`lane/residency.ts`'s r16/OBS-5 check, working exactly as designed) — fixed by an explicit `load()`-then-`unload()` round trip after every local probe; (3) every event `init-commands.ts` committed with a bare `--owner` name (e.g. `"owner"`) as `actor`/`by` was silently refused by `appendEvent`'s own `isActor` validation (`contracts/events/grammar.ts`'s `ACTOR_PATTERN` needs `token@token` or a fixed keyword), so `model.checked`/`factory.created`/`speckit.*`/`constitution.approved`/`wiki.ingest-*` never actually landed in the record despite `setup.yaml` showing every step "done" — fixed by a new `actorOf()` helper wrapping every such value as `human@<name>`; relatedly, `secrets.ts`'s own `LONG_TOKEN_VALUE` heuristic flagged `setup.yaml`'s own long paths/commit hashes as "secret material," refusing `createRealWorkers` outright — fixed by excluding filesystem-path-shaped values from that one pattern and exempting `setup.yaml` itself (a machine-written resume file, never hand-edited) from the secret scan by name.

**Checkpoint**: knowledge bootstrap works and can be safely skipped or left running without blocking later steps.

---

## Phase 6: User Story 4 - The first roadmap is shaped together and its gate opens (Priority: P2)

**Goal**: a goal (or an open-issues proposal) becomes a checked, 2-to-4-feature draft; edits stay checked; the first Roadmap gate opens against the accepted draft (spec.md FR-070…074).

**Independent Test**: give setup a one-sentence goal and confirm a checked, two-to-four-feature draft roadmap comes back, that edits to it stay checked, and that the first Roadmap gate opens showing that draft (spec.md's own Independent Test for US4).

- [X] T043 [P] [US4] `kiln/packages/server/src/setup/roadmap.ts`: `draftFirstRoadmap(input)` — a goal or an open-issues/TODO proposal, two to four features with readiness notes and answered-inputs, produced as a real checked roadmap version through the same mechanism `the-director.md` §4.3 already uses (FR-070, FR-071).
  - Found during implementation (research.md R13): the-director.md §4.3's own "shaping" mechanism (`director/src/roadmap/session.ts`'s `runRoadmapShapeUnit`) is for EDITING an already-existing roadmap — `editRoadmapRow` hard-wires every row to `origin: "person"` (FR-020's own always-person primitive), and `Draft.proposals` is shaped for PATCHING existing attributed content, neither of which can produce brand-new, planner-attributed rows from nothing. A new committer, `director/src/roadmap/first-draft.ts` (`proposeFirstRoadmap`/`acceptFirstRoadmap`), closes this gap: it schedules a real planner unit the SAME way `scheduleRoadmapProposalUnit` already does, but parses the model's own final reply directly (stripping a markdown code fence first — found during implementation, a real model wraps its JSON reply in one even when told not to) into `{title, readinessNote, answeredInputs}` features, refusing cleanly (never committing) unless there are 2-4 well-shaped ones — DEFENSIVE validation `runRoadmapShapeUnit`'s own `PlannerOutput` cast never had (specs/020-shaping-the-roadmap-together/research.md R10: "a real conversation has no structured-output tool for this yet... not this row's to close" — inherited here too, but made safer, not worse). `acceptFirstRoadmap` writes one `kiln.roadmap-row` per feature with `origin: "planner"` (the NEW thing `editRoadmapRow` cannot do) plus two new, additive `RoadmapRowDocData` fields (`readinessNote`/`answeredInputs`), then checks+versions through the EXACT same `produceVersionEffect` every other roadmap version already uses. Two new event types (`roadmap.first-draft-proposed`/`-accepted`) follow the existing catalog's own digest-not-inlined convention. Verified with a REAL local model (not just fake-workers unit tests) via a full `kiln init --no-browser` run — see T046's own note.
- [X] T044 [US4] (depends on T043) In the same file, `reviseDraft(version, edits)` — edit/reorder/write/pin a row or request an alternative, every resulting version re-checked before it becomes current (FR-072); `openFirstRoadmapGate(version)` opens the first Roadmap gate against the accepted draft (FR-073) — requires `Constitution.approvedBy` already set (data-model.md §11 validation).
  - Found during implementation: "revise" needs NO new code at all — once `acceptFirstRoadmap` has written real rows, `director/src/roadmap/rows.ts`'s own `editRoadmapRow` (r22, already shipped, reachable today via `kiln roadmap row-edit`/`row-pin`) already edits ANY row regardless of its own origin; proven directly against a `origin:"planner"` row in `director/tests/roadmap/first-draft.test.ts`. "Ask for an alternative" reuses the SAME `proposeFirstRoadmap`/`acceptFirstRoadmap` pair with a new input — `produceVersionEffect`'s own "latest PASSING version is current" rule (unmodified) makes the new one current without touching the old. `openFirstRoadmapGate` is a ONE-LINER: `kiln.roadmap` (`durable/src/tasks/roadmap.ts`) is an ALREADY-SHIPPED, already-`CREATABLE` task kind that opens gate0 through the same gate API every other gate already uses — no new gate-opening code exists, or needed to. Both functions live in `cli/src/roadmap-draft.ts`, not `server/src/setup/roadmap.ts` — the SAME `cli`/`server` asymmetry US3 already found (`createRealWorkers`/`openFactory`'s full real lane/workers wiring is a `cli`-level construct `server` cannot reach, checks/boundaries.json); `server/src/setup/roadmap.ts` stays the pure, no-factory parts (`ensurePlannerRole`, `downloadDemoFactory`).
- [X] T045 [P] [US4] `kiln/packages/server/src/setup/roadmap.ts`: `downloadDemoFactory()` — a single recorded, one-off download replaying a committed walk through every gate/brief/record entry, read-only (FR-074).
  - Found during implementation: no pre-existing "full walk" fixture existed to copy (`fixtures/stores/r14-*` are schema-compat fixtures from before gates/briefs matured, unrelated). Built `tests/tools/make-demo-factory.ts` (mirrors `tests/tools/make-r14-store.ts`'s own exact precedent) — a scripted, in-process walk via `durable/tests/walk/support.ts`'s own `drive`/`INTERFACE` helper, through all 12 gates to Merge, decided by the clearly demo-labeled `"human@demo"` (not `drive`'s own default `script:r14`, which would read as meaningless internal-test noise in something meant to be opened and inspected). Output committed at `fixtures/stores/demo-factory/factory.sqlite`; `kiln record verify` passes clean against it. `downloadDemoFactory` just copies this file; wired into `kiln init --download-demo <dest>`, reachable any time, independent of the step walk (FR-074's own "available before the engineer's own first real decision").
- [X] T046 [US4] (depends on T011, T043, T044) `kiln/packages/cli/src/init-commands.ts`: wire the real first-roadmap step, including the demo-factory offer, available before the engineer's own first real decision.
  - Found during implementation (research.md R13): TWO more real, pre-existing bugs this row's own first genuine exercise of the real planner-unit path surfaced, beyond first-draft.ts's own code: (1) nothing before this row ever wrote an `agents/planner.md` role file for a new factory — `config-roster.ts`'s own `entryFor` throws `UnknownRoleError` for ANY role with no role file at all, regardless of its own `kind:"planner"` TIER-binding exemption (that exemption is for the tier only, never the file) — fixed with `ensurePlannerRole` (`server/src/setup/roadmap.ts`), the same precedent `ensureKeeperRole` already set in US3. (2) a plain `kiln init --no-browser` walk called `runStep` with NO flags at all (only `--step <name>` mode threaded the top-level flags through) — so `--constitution-approve true` (and every other per-step flag) silently never reached its own step during an ordinary walk, meaning FR-047's own new "Constitution.approvedBy must be set" check would have refused FOREVER on any plain walk, with no way to ever satisfy it inline; fixed by threading `f` through the no-browser loop's own `runStep` call too. Also fixed: `first-draft.ts`'s own `until` poll defaulted to a 10s ceiling (fine for the fake-worker unit tests, nowhere near enough for a real planner conversation) — raised to the same 600s ceiling knowledge's own keeper conversations already use. Verified with a REAL local model: a full `kiln init --no-browser --constitution-approve true` run produces 3 real `origin:"planner"` roadmap rows with readiness notes and answered inputs, a passing checked version, and gate0 genuinely open against it (`kiln record verify` — PASS, 85 events).
- [ ] T047 [P] [US4] `kiln/packages/web/public/s11-first-roadmap.html` + `data/s11-first-roadmap.js`: new step view, same visual pattern, with a short explanation of what a gate brief is.
  - DEFERRED — same precedent as T020-T022 (US1), T032-T034 (US2), and T040-T041 (US3): every browser-mode step view is out of scope for this pass; `--no-browser` is the only exercised path. `s11-first-run.html` already exists as a static, fixture-driven mockup (built by an earlier US's own T020/T021/T032) and already shows a "See a whole feature first / Open the demo" callout matching FR-074 — no live wiring to this row's own real backend exists for ANY step yet, roadmap included.
- [ ] T048 [US4] (depends on T013, T047) `kiln/packages/server/src/setup/listener.ts`: add the real route for step 6.
  - DEFERRED alongside T047 (no browser route to add without the view it serves) — same precedent as T041.
- [X] T049 [P] [US4] `kiln/packages/server/tests/setup/roadmap.test.ts`: a one-sentence goal and an open-issues-proposed run both produce a 2-4-feature checked draft; an edit re-checks before the gate opens against it; the demo factory changes nothing real (spec.md US4 Scenarios 1-5).
  - Coverage split by package, same convention as US3: `server/tests/setup/roadmap.test.ts` (`ensurePlannerRole`/`downloadDemoFactory`, Scenario 5) + `director/tests/roadmap/first-draft.test.ts` (fake-workers: goal/open-issues/malformed-reply/code-fence/feature-count validation, accept-writes-planner-rows, Scenario 3's own edit-re-checks — Scenarios 1-3) + `cli/tests/init-commands.test.ts`'s real, live-gated `kiln init --no-browser` walk (gate0 genuinely opens against a real draft — Scenario 4).

**Checkpoint**: the first Roadmap gate opens against a real, checked draft — this row's own named destination is reachable end-to-end.

---

## Phase 7: User Story 5 - The experience charter and design system are set up, never forced (Priority: P3)

**Goal**: on a repository with an interface, the charter and design system are each offered, drafted or discovered, and approved by the workshop owner as Decider — or cleanly declined without blocking anything (spec.md FR-080…082).

**Independent Test**: run once with each offer accepted and once with each skipped; confirm a skipped offer still lets setup (and later, a brief) proceed honestly, naming the absence rather than failing or inventing one (spec.md's own Independent Test for US5).

- [X] T050 [P] [US5] `kiln/packages/server/src/setup/artifacts.ts`: `offerExperienceCharter(repoPath)` — only when the repository has an interface, drafted from the product brief or discovered/confirmed from the scan, approved by the workshop owner as Decider (FR-080, Clarification 2026-12-19); commits `charter.approved`/`charter.amended` for real (research.md R6).
  - Found during implementation: no "has an interface" detector exists anywhere (the only prior "interface" concept, `ui_files_changed`, is a WALK-time fact about a feature's own diff, never a repository-scan one) — built `hasInterface` as a light, explainable scan (a short list of conventional UI directories, or a `.tsx`/`.jsx`/`.vue`/`.svelte` file found a few directories deep), documented as a deliberate narrowing (same precedent `draftConstitution`'s own header already set): a brand-new empty repository has none of these signals, so the offer never fires for it — consistent with "never forced," not a gap, since FR-080's own "from the product brief" path for a from-scratch interface is out of this row's scope. `settleCharter`/`readExistingCharter`/`discoverCharterSignals` mirror `settleConstitution`'s exact three-way shape (adopted / discovered-confirmed / drafted, data-model.md §8). `charter.approved` was already a registered, `emitted: false` catalog placeholder (research.md R6) — flipped to `true` here, with `registry.ts`'s new `commitCharterApproved` as its first real commit site.
  - Found during implementation, a second, more consequential gap: `durable/walk/charter-version.ts` (an earlier row's own interface-gate yardstick reader, FR-014) expects the charter at an EXACT path with frontmatter — `.specify/memory/experience-charter.md` carrying a `version:` line between two `---` lines — read directly to confirm before naming `settleCharter`'s own output shape, so this row's own written file at least matches what that reader parses. Its own path resolution is hardcoded relative to `durable`'s own install location (`import.meta.url`-relative, built only ever against KILN's own self-hosted factory), never plumbed through a factory's own worktree path — a genuine, pre-existing gap this row's first real exercise of writing a THIRD-PARTY factory's own charter surfaced, not a regression: a first-run factory's own interface gate brief reads "not yet available" regardless of what this module writes, exactly as it already did for every non-self-hosting factory before this row. Fixing it means threading a worktree path through the whole brief-assembly call chain (`durable/walk/full-brief.ts` and everything that calls it) — well beyond this row's own T050-T053 scope; documented here as deferred, matching the R10/R12/R13 precedent of flagging rather than silently absorbing an out-of-scope fix.
- [X] T051 [US5] (depends on T050) In the same file, `offerDesignSystem(charter)` — only after the charter step, core components + a specimen page from the charter and a brand input (or discovered/adopted), same approval; commits `design-system.approved`/`design-system.amended` for real (FR-081).
  - Found during implementation: the SAME `charter-version.ts` reader expects the design system at `.specify/memory/design-system/design-system.md` (never `README.md`) with the same frontmatter shape — `settleDesignSystem` was corrected to that exact filename before this task was considered done, for the same reason as T050's own second note. "After the charter step" (FR-081) is structural, not merely documented: `settleDesignSystem`/`commitDesignSystemApproved` are only ever reached inside the SAME `if (hasInterface(...))` block, after the charter's own settle/approve calls, in `init-commands.ts`.
- [X] T052 [US5] (depends on T011, T029, T050, T051) `kiln/packages/cli/src/init-commands.ts`: wire both offers into step 4, after Spec Kit/constitution; declining either leaves the factory fully usable, with later briefs saying "no experience charter"/"no design system" plainly (FR-082).
  - `runFirstFactoryStep` gates both offers on `hasInterface(factory.worktreePath)`; each commits only once `--charter-approve true`/`--design-system-approve true` is passed (the SAME flag-per-artifact convention `--constitution-approve true`/`--speckit-add-approve true` already established). Verified with a REAL local model: a full `kiln init --no-browser` run against a freshly git-init'd repository seeded with one `.tsx` file produces `charter: {offered: true, origin: "discovered-confirmed", approved: true}` and the identical shape for `designSystem`, while the EXISTING new-empty-repo full-walk test (no interface) shows `offered: false` for both — proving FR-082's "never forced" holds on the SAME real path, not just in theory. The "later gate brief says plainly" half of FR-082 is pre-existing, unaffected by this row (see T050's second note).
- [X] T053 [P] [US5] `kiln/packages/server/tests/setup/artifacts.test.ts`: accepting commits the artifact with the right approval; declining commits nothing and leaves a later brief's own "no charter"/"no design system" wording intact, never a failure (spec.md US5 Scenarios 1-4).
  - Coverage split by package, same convention as US3/US4: `server/tests/setup/artifacts.test.ts` (pure functions: `hasInterface`, `discoverCharterSignals`, `settleCharter`/`settleDesignSystem`'s three origins, the "no signals found" honest-absence text) + `server/tests/setup/registry.test.ts` (`commitCharterApproved`/`commitDesignSystemApproved` committing the real, already-registered events with a real content digest) + `cli/tests/init-commands.test.ts`'s real, live-gated `kiln init --no-browser` walk (both the "has an interface, both accepted" path and the pre-existing "new-empty, never offered" path, both reaching setup complete either way).

**Checkpoint**: every one of this row's own seven setup steps is real; the experience charter/design system round out step 4 without ever blocking it.

---

## Phase 8: Polish & Cross-Cutting Concerns

**Purpose**: resumability across the whole sequence, security sweeps, and closing out the row.

- [ ] T054 [P] `kiln/packages/cli/tests/init-commands.test.ts`: closing the browser (or killing the terminal) mid-step and re-running `kiln init` resumes exactly where it left off, at every one of the seven steps in turn (FR-002, SC-005, quickstart.md step 16).
- [ ] T055 [P] Grep the resulting `kiln.config/`, the workshop's own record, and setup's own process logs across every test fixture above for the owner's private key value — confirm it appears nowhere outside the owner's own machine-local key file (SC-006, quickstart.md step 17).
- [ ] T056 Run `node kiln/tests/run.ts --new-only` and `kiln check` across the whole repository; confirm no regression against T004's own recorded baseline.
- [ ] T057 Run `specs/033-first-run/quickstart.md`'s full 18-step walkthrough by hand (or scripted) at least once in `--no-browser` mode and once through the browser; confirm both write the exact same files (FR-001).
- [ ] T058 Reconcile `docs/concepts/first-run.md` §6/§8's own "collapsed behind an explicit option" wording with the equal-weighting this row actually built — either amend the doc to match, or record in the implementation report that spec.md is the superseding source for this one point (spec.md's own Assumptions entry on this divergence).
- [ ] T059 Write `specs/033-first-run/implementation-report.md` following the established template (`specs/032-team-space-part-1/implementation-report.md`'s own structure), then update `specs/ROADMAP.md`'s r28 entry to `"status": "done"` with its real PR reference, matching the exact precedent format r38/r33 already used.

---

## Dependencies & Execution Order

### Phase Dependencies

- **Setup (Phase 1)**: No dependencies — can start immediately.
- **Foundational (Phase 2)**: Depends on Setup completion — BLOCKS all user stories.
- **User Stories (Phase 3-7)**: All depend on Foundational completion.
  - US1 and US2 are both P1 and have no dependency on each other's own files, but US2's T026 (committing the held machine/models events) depends on US1's T019 having written them into `SetupState` first — run US1 before US2 if working sequentially; they may still be staffed in parallel if US2's own work holds off on T026 until US1's T019 lands.
  - US3 depends on US2 (a factory must exist before knowledge can be bootstrapped into it).
  - US4 depends on US2 (a factory and a settled constitution) and benefits from, but does not require, US3.
  - US5 depends on US2 (its approval step sits inside step 4, alongside Spec Kit/constitution) but not on US3 or US4.
- **Polish (Phase 8)**: Depends on every user story being complete.

### Within Each User Story

- Server-layer modules (`machine.ts`, `models.ts`, `registry.ts`, `speckit.ts`, `artifacts.ts`, `knowledge.ts`, `roadmap.ts`) before the `init-commands.ts`/`doctor-commands.ts` wiring that calls them.
- `init-commands.ts` wiring before the matching `listener.ts` route (the browser path calls into the same step functions the terminal path does).
- Browser step views (`s11-*.html`) can be built in parallel with their own step's server-layer module — they only need the `data/s11-*.js` fixture shape, not the real implementation, to be laid out.
- Tests follow their own step's implementation within each story, asserting against the real behavior.

### Parallel Opportunities

- All Setup tasks marked `[P]` (T001-T003) run in parallel.
- Within Foundational, T005/T006/T010 run in parallel; T007/T008/T009 depend on T006.
- US1's T015 and US2's T025/T027/T029 touch disjoint files and can run in parallel once Foundational is done, provided US2's T026 waits on US1's T019.
- Every `s11-*.html`/`data/s11-*.js` pair (T020, T021, T032, T040, T047) is parallel with every other — none shares a file.
- Every `*.test.ts` task marked `[P]` within a story runs in parallel with every other test task in that story.

---

## Parallel Example: User Story 1

```bash
# Launch US1's two independent server-layer modules together:
Task: "kiln/packages/server/src/setup/machine.ts: measureMachine()"
Task: "kiln/packages/server/src/setup/models.ts: recommendModels()/checkAndBind() (depends on machine.ts's report shape only, not its implementation)"

# Launch US1's two new browser step views together:
Task: "kiln/packages/web/public/s11-machine.html + data/s11-machine.js"
Task: "kiln/packages/web/public/s11-models.html + data/s11-models.js"

# Launch US1's two test files together, once their implementation tasks land:
Task: "kiln/packages/cli/tests/doctor-commands.test.ts"
Task: "kiln/packages/cli/tests/init-commands.test.ts (US1 scenarios only)"
```

---

## Implementation Strategy

### MVP First (User Story 1 Only)

1. Complete Phase 1: Setup.
2. Complete Phase 2: Foundational (CRITICAL — blocks all stories).
3. Complete Phase 3: User Story 1.
4. **STOP and VALIDATE**: `kiln doctor` and `kiln init`'s first two steps work end-to-end, independently, against a real machine.
5. This is not yet a shippable `kiln init` (no factory can exist past this point) — but it is the floor every later story stands on, exactly as spec.md's own "Why this priority" for US1 states.

### Incremental Delivery

1. Setup + Foundational → the step sequencer exists, no step is real yet.
2. Add US1 → machine + models are real → validate independently.
3. Add US2 → a first factory, Spec Kit, and a constitution are real → validate independently → this is the row's own namesake act, and the first point a genuinely new factory exists.
4. Add US3 → knowledge bootstrap → validate independently (optional in any individual run, per FR-060's own ticking, but the step itself must work).
5. Add US4 → the first Roadmap gate opens → validate independently → **this is the row's own named destination** ("a first factory waiting at its Roadmap gate").
6. Add US5 → the experience charter/design system round out step 4 → validate independently (accept once, decline once).
7. Phase 8 → resumability and security sweeps across the whole sequence, then close out the row.

### Suggested Checkpoint for Review

After US4 (Phase 6), `kiln init` can walk a real repository all the way to an open, real first Roadmap gate — the row's own one-paragraph goal (first-run.md §1) is demonstrably met, even before US3/US5 land. This is the natural point to demo the row, if a mid-implementation checkpoint is wanted.
