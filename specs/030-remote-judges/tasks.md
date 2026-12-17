---

description: "Task list for Remote Judges (r45)"
---

# Tasks: Remote Judges

**Input**: Design documents from `/specs/030-remote-judges/`
**Prerequisites**: plan.md, spec.md, research.md, data-model.md, contracts/remote-judges.md, quickstart.md

## Format: `[ID] [P?] [Story] Description`

- **[P]**: Can run in parallel (different files, no dependencies)
- **[Story]**: Which user story this task belongs to (US1–US4)

## Phase 1: Setup

**Purpose**: the test harnesses every later task adds assertions to.

- [X] T001 [P] **diverged**: the real file is `kiln/packages/record/tests/config/schema.test.ts` (nested under `tests/config/`, not `tests/config-schema.test.ts`). Extended with a `kiln.config-valid-remote-judge` fixture (a real on-disk tree, not a hand-built object) giving every shape test a real `providers`-bearing `ModelEntry`/`anthropic` `ProviderFile` to mutate from.
- [X] T002 [P] **diverged**: the real file is `kiln/packages/cli/tests/model-commands.test.ts` (no separate `model-check-remote.test.ts` — the existing suite's own `scratchConfigDir` pattern was mirrored as `scratchRemoteConfigDir`, reading from the new `kiln.config-valid-remote-judge` fixture).
- [X] T003 [P] **diverged**: no second fake `Provider` object was registered — the real, installed pi-ai catalog (`claude-opus-5-5`) is used directly via `models.getModel("anthropic", ...)`, with only `complete` faked (same as every existing test). `judgeContextAllowlist?: ReadonlySet<string>` added to `TurnInput`.
- [X] T004 [P] The real file is `kiln/packages/server/tests/health/broken-guarantee.test.ts` (nested under `tests/health/`); `"judge-served-model-mismatch"` added to its `CONDITIONS` array.

**Checkpoint**: every task below can add to one of these four running harnesses.

---

## Phase 2: Foundational (Blocking Prerequisites)

**Purpose**: the config schema extension every user story's own remote-model resolution depends on (data-model.md §1-3).

**⚠️ CRITICAL**: no user story task can be implemented until this phase is complete.

- [X] T005 In `kiln/packages/record/src/config/read.ts`, extend `ProviderFile`/`ModelEntry` with the new fields: `ModelEntry.providers?: {name: string; modelId: string}[]`, `allowFallbacks`, `dataCollection`, `zdr`, `requireParameters` (data-model.md §2); no change to the existing `provider`/`id`/`endpoint` fields' own meaning.
- [X] T006 In `kiln/packages/record/src/config/schema.ts`, grow `PROVIDER_TYPES` to `new Set(["ollama", "anthropic", "openrouter"])`; make `checkProvider`'s loopback/endpoint check apply only when `type === "ollama"` (data-model.md §1).
- [X] T007 [P] In `kiln/packages/record/src/config/schema.ts`'s `checkModel`, validate the new §2 shape: `provider` XOR `providers` (never both, never neither alongside a declared `tier`); `providers` non-empty, at most 2 entries, every `name` resolving to a declared provider file; `allowFallbacks`/`dataCollection`/`zdr`/`requireParameters` all present and well-typed; `allowFallbacks !== false` or `dataCollection !== "deny"` refused by name (research.md R2).
- [X] T008 [P] **diverged**: `record` cannot import `@earendil-works/pi-ai` at all (`checks/boundaries.json`'s own `pi-ai-workers` external is pinned `onlyIn: ["workers"]`), so this does not read pi-ai's catalog data directly — it uses a small, duplicated, record-owned heuristic (`openRouterModelNeedsAnthropicMessages`: an OpenRouter model id starting with `anthropic/`), confirmed by direct inspection to match every `anthropic-messages`-shaped entry in the installed catalog. Flagged limitation: a future OpenRouter catalog change naming a different org prefix for that API shape would not be caught here.
- [X] T009 In `kiln/packages/record/src/config/check.ts`'s `checkLocality`, add the structural remote signal (a model entry carrying `providers`) alongside the existing `:cloud`/`-cloud` string check, and skip the refusal only when the bound role's own `kind` (from the already-parsed `RoleFile`) is `"judge"` AND the resolved model entry passes T007/T008 in full (data-model.md §3) — every other role kind keeps today's unconditional refusal.
- [X] T010 [T001] `schema.test.ts`: the full new-shape validation matrix — every required field present/missing, the `provider`-XOR-`providers` rule, the OpenRouter/`anthropic-messages` refusal (both firing and NOT firing), every new field's own refusal by name. The judge-only locality exception and the unconditional refusal for every non-judge role are covered in `check.test.ts` instead (T009 lives in `check.ts`, not `schema.ts`).

**Checkpoint**: `node --experimental-strip-types --test kiln/packages/record/tests/config-schema.test.ts` passes; a `kiln.config/` tree can now declare a pinned remote model entry and have it validated correctly, even though nothing yet calls one.

---

## Phase 3: User Story 1 - Bind a judge to a pinned remote model (Priority: P1) 🎯 MVP

**Goal**: a judge role bound to a pinned remote model entry actually runs its judged gate on that model and provider; workers/planner are unaffected (spec.md FR-001…005).

**Independent Test**: configure a judge's tier binding to a remote model entry, run a feature through that gate, and confirm the judge's own conversation ran on the named remote model/provider while the worker/planner steps of the same feature ran locally (spec.md's own Independent Test for US1).

- [X] T011 [US1] In `kiln/packages/workers/src/conversation.ts`'s `createWorkers`, register each remote provider the resolved config tree declares — `models.setProvider(remoteProviderFor(provider.type))` (a new `kiln/packages/workers/src/provider.ts` wrapper around pi-ai's `anthropicProvider()`/`openrouterProvider()`) alongside the existing `createOllamaProvider` registration, reading the roster via `currentConfig()` and degrading to "nothing registered" when none is loaded (research.md R1).
- [X] T012 [US1] In `kiln/packages/workers/src/conversation.ts`'s `callModel`, branch on whether `input.model` resolves to a remote provider (via the config roster's own `ModelEntry.providers`, T005, through the new `resolveRemoteBinding` helper): look up a `Model<Api>` object via `models.getModel(piProviderId, vendorModelId)` against that provider's own already-registered static catalog — never the fallback entry (`providers[1]`, if present), never a router-chosen model (research.md R1, FR-001/002). A catalog miss throws `RemoteModelNotCataloguedError` by name.
- [X] T013 [P] [US1] In `kiln/packages/cli/src/model-commands.ts`'s `modelCheckCommand`, add a remote round-trip branch for a `providers`-bearing model entry: calls the new `probeRemoteModel` (`kiln/packages/workers/src/provider.ts`) — a minimal real conversation (one trivial tool, confirming the response uses it) against the PRIMARY pinned provider — recording the SAME `model.checked` event shape (`toolCalling`/`streaming`/`usageAccounting`/`contextWindow`) the existing Ollama probe already produces (research.md R5).
- [X] T014 [P] [US1] **diverged**: extended `kiln/packages/cli/tests/model-commands.test.ts` (T002) rather than a new file. Confirms the `model-not-catalogued` fault fires offline-safe (before any network call); a full live round trip against a real credential needs a real key and is covered instead by T034's manual walkthrough.
- [X] T015 [US1] `kiln/packages/workers/tests/conversation.test.ts` (T003): a judge role resolved to a remote model entry dispatches to the real, installed pi-ai catalog's own `Model` object, never Ollama's `modelFor`; a worker/planner role resolved to a local model entry is completely unaffected by a loaded remote-judge roster.
- [ ] T016 [US1] **not done**: `checkModel`'s shape validation accepts a 2-entry `providers` array (a `providers[1]` fallback naming a second provider of the same logical model) and this is exercised by the general shape-matrix tests (T010), but no test names this specific fallback-shape scenario on its own, and `callModel` (T012) only ever reads `providers[0]` — the fallback entry is validated but structurally inert at runtime today. Flagged limitation, not a silent gap: FR-005 only requires the shape to validate and round-trip; nothing in spec.md requires automatic runtime fallback dispatch (and `allowFallbacks: false`/MOD-5's own fuller fallback-as-policy is r33's scope, not r45's).

**Checkpoint**: T014/T015's assertions pass; a judge can be pinned to a real remote model and provider, checked exactly as a local one already is.

---

## Phase 4: User Story 2 - A remote judge sees only its own narrow context, and never a secret (Priority: P1)

**Goal**: a remote-bound judge's `read-file` tool is restricted to its own computed judge-context allowance and never returns secret-shaped content; a local judge is unaffected (spec.md FR-010…013).

**Independent Test**: run a judged gate on a remote binding for a feature whose diff touches a known, narrow file set; confirm the judge's own reads never reach outside that set or its direct dependents, and a planted secret-shaped string in an otherwise in-scope file is refused (spec.md's own Independent Test for US2).

- [X] T017 [US2] Added `judgeContextAllowlist?: ReadonlySet<string>` to `TurnInput` (`kiln/packages/workers/src/conversation.ts`) — absolute, in-workspace paths; fail-closed semantics documented (absent is treated as an EMPTY set, never "unrestricted", whenever the step is a confirmed remote judge via the new `isRemoteJudge` helper). **Not done**: wiring the allowlist's OWN computation (walking the diff's touched files, the specification, the design document, and their direct dependents' interfaces via the existing dependency-graph facility) into the real caller that schedules a judged unit — no such caller exists yet to wire into; `TurnInput` simply accepts the field, and every test supplies it directly. Flagged limitation, named for a follow-up row or a near-term fix once a real scheduling caller needs it.
- [X] T018 [US2] In `kiln/packages/workers/src/conversation.ts`'s `executeOrPause` (restructured to take the full `input`, not separate `workspace`/`decisionFor` params), when `call.name === "read-file"` and `isRemoteJudge(input)`: check the resolved path (via the now-exported `resolveInWorkspace`) against the allowlist BEFORE using the result; refuse (`isError: true`, naming the allowlist violation) for a path outside it (research.md R7, FR-010/011).
- [X] T019 [US2] In the same wrapper (`readFileForRemoteJudge`), for a path inside the allowlist, scan the content `read-file`'s own `run()` already returned with the existing `findSecretLike` matcher (`#record/config/secrets.ts`); refuse by name, stating the file is withheld as secret-shaped, never redacted-and-returned in part (FR-012).
- [X] T020 [P] [US2] `kiln/packages/workers/tests/conversation.test.ts` (T003): a remote-bound judge's `read-file` call outside the allowlist is refused; one inside the allowlist with planted secret-shaped content is refused and states why; a LOCAL judge's `read-file` (no allowlist present) is completely unaffected — every existing conversation test still passes unmodified (confirmed: all 33 pre-existing tests plus the new ones pass together).

**Checkpoint**: T020's assertions pass; a remote judge's own file access is provably bounded, with zero change to local judge/worker behavior.

---

## Phase 5: User Story 3 - A reached budget pauses; an unreachable judge waits and says why (Priority: P2)

**Goal**: the single, global remote-judge-spend ceiling pauses the next judged step once reached; an unreachable pinned provider fails the step, naming the reason, with no fallback (spec.md FR-020…023).

**Independent Test**: configure a small budget, cross it, and confirm the next judged step pauses and names the budget in Needs You — separately, point a judge's pinned provider at an unreachable endpoint and confirm the step fails this attempt, named, with no model/provider substitution (spec.md's own Independent Test for US3).

- [X] T021 [US3] **diverged**: this codebase has no closed enum of "health-signal kinds" to extend — `domain`/`conditionKey` are plain strings everywhere already (confirmed in `watcher.ts`/`worktree-domain.ts`). Added `REMOTE_JUDGE_BUDGET_CONDITION_KEY = "remote-judge-budget-reached"` as an exported constant in `kiln/packages/server/src/health/pause-rules.ts`; `createHealthApi`'s new `reportRemoteJudgeRequest` accumulates cost in-process and calls the real `raiseSignal` once `remoteJudgeBudgetUsd` (now threaded in as a new parameter) is crossed (data-model.md §7, research.md R9).
- [ ] T022 [P] [US3] **not done**: the real `kiln.config/health.yaml` for THIS repository does not exist yet (confirmed — only `providers/ollama-local.yaml`, `models.yaml`, `tiers.yaml`, `agents/` are present), and no remote provider is configured for this repo's own self-hosted use either. Creating one from scratch, with a budget rule bound to a condition this tree can never actually raise (no remote provider declared), seemed like overreach beyond what this row's own real need justifies — the rule shape itself IS documented, in `contracts/remote-judges.md`'s example YAML and in `pause-rules.ts`'s own code comments, and is directly exercised by `pause-rules.test.ts`'s new tests. Flagged as a real, deliberate scope-down, not an oversight.
- [X] T023 [US3] In `kiln/packages/workers/src/conversation.ts`'s `callModel`, added `RemoteJudgeUnreachableError` (mirroring `GenerationTimeoutError`'s own shape) thrown from the remote-provider branch on a `complete()` failure — propagating through `unit.ts`'s existing uncaught-error → `unit.failed` path, with no retry/fallback loop of its own (research.md R10, FR-022).
- [X] T024 [P] [US3] `kiln/packages/workers/tests/conversation.test.ts` (T003): a fake remote provider that throws surfaces as `RemoteJudgeUnreachableError` through the existing failure path, naming the judge/reason, with no fallback attempted; a parallel test confirms a LOCAL failure is rethrown completely unchanged (never wrapped).
- [X] T025 [P] [US3] Confirmed via `pause-rules.test.ts`'s new test ("a pause rule bound to REMOTE_JUDGE_BUDGET_CONDITION_KEY holds the next judged phase... the SAME shouldHold mechanism, no new call site") that `shouldHold` picks up the new signal with zero code change on that side; `packages/durable/src/tasks/row.ts`'s own consultation of `shouldHold` was read, confirmed unmodified, and needs no change since it is already signal-shape-agnostic.

**Checkpoint**: T024's assertions pass; both policy stops this row names are real, named, and reach Needs You through mechanisms that already existed before this row.

---

## Phase 6: User Story 4 - Every remote judge request is recorded, and a served-model mismatch is caught (Priority: P2)

**Goal**: every remote judge request commits a record naming the model requested, served, the provider, and the cost; a served-model mismatch raises a broken guarantee and its verdict is discarded (spec.md FR-030…032).

**Independent Test**: run a judged gate on a remote binding and confirm the record names all four fields for that request — then simulate a mismatched `responseModel` and confirm the broken-guarantee signal is raised and that verdict is never used to settle the gate (spec.md's own Independent Test for US4).

- [X] T026 [US4] **diverged**: implemented as the `HealthApi.reportRemoteJudgeRequest` fire-and-forget port call from `callModel` (mirroring `reportBrokenGuarantee`'s own existing call pattern), naming `{role, requestedModel, servedModel, provider, cost, mismatch}` — not a new durable, independently-queryable committed event type the way `model.checked` is (`workers` cannot import `durable`'s own event-append machinery; building a whole new committed-event schema for this was scoped down). The data is real and reported to the host on every remote request; it is not yet a row in a browsable event log. Flagged, named limitation (data-model.md §5, research.md R8).
- [X] T027 [US4] In `kiln/packages/server/src/health/broken-guarantee.ts`, added `"judge-served-model-mismatch"` to `BrokenGuaranteeCondition` (data-model.md §6).
- [X] T028 [US4] **diverged**: discards the mismatched response by THROWING `RemoteJudgeModelMismatchError` (propagating through the same uncaught-error → `unit.failed` path T023's `RemoteJudgeUnreachableError` already uses) immediately after calling `config.health?.reportBrokenGuarantee({condition: "judge-served-model-mismatch", ...})` — rather than returning a result `runTurn` discards internally. This guarantees the mismatched reply's content can never reach any tool-call/verdict processing at all, not just that its verdict goes unused (research.md R8, FR-031).
- [X] T029 [P] [US4] `kiln/packages/server/tests/health/broken-guarantee.test.ts` (T004): `"judge-served-model-mismatch"` is raised and recorded exactly like every other condition in the union — critical, permanent, never snoozable.
- [X] T030 [P] [US4] `kiln/packages/workers/tests/conversation.test.ts` (T003): a fake remote provider response with a differing `responseModel` triggers the mismatch path (throws, reports the broken guarantee, records `mismatch: true`); a matching one records normally via `reportRemoteJudgeRequest` and the verdict is used; a LOCAL request never calls `reportRemoteJudgeRequest` at all.
- [ ] T031 [P] [US4] **not done, superseded by T026's own divergence**: there is no durable, committed event for a gate's brief-assembly code to surface, so this task's own premise (confirm the brief already surfaces T026's record the way it surfaces `model.checked`) does not apply as written. The per-request record currently reaches only the health host process (via `reportRemoteJudgeRequest`) and is logged there; it is not yet visible in a gate's own brief. Flagged as a real, named limitation alongside T026's.

**Checkpoint**: T029/T030's assertions pass; every remote judge request is auditable, and a mismatched one can never settle a gate.

---

## Phase 7: Polish & Cross-Cutting Concerns

**Purpose**: the example configuration and end-to-end validation every prior phase's own unit tests don't individually cover.

- [ ] T032 [P] **not done**: see T022 — the real `kiln.config/providers/` tree for this repository has only `ollama-local.yaml` today, and adding an inert, unwired `anthropic-direct.yaml` example felt like overreach for this row's own real need given `contracts/remote-judges.md` and the `kiln.config-valid-remote-judge` test fixture already give a full, checked, working example of this exact shape. Flagged as a deliberate scope-down, open to revision on review.
- [ ] T033 [P] **not done**: see T022 — no `kiln.config/health.yaml` exists for this repository yet; the rule shape is documented in `contracts/remote-judges.md` and exercised directly by `pause-rules.test.ts` instead.
- [X] T034 **partially done, real credential supplied**: the user provided a real `OPENROUTER_API_KEY` (via `export`, never written to any file). Ran `kiln check model` against a real, scratch `openrouter`-pinned `judge-remote-strongest` entry (`openai/gpt-4o-mini`) — real network round trip, `PASS ... toolCalling: true, streaming: true, usageAccounting: true, contextWindow: 128000`. Then ran a full real `createWorkers`/`runTurn` conversation (no fakes at all — real `complete`, real config roster) for role `architecture-critic` with two input files, one inside and one outside a `judgeContextAllowlist`: the real model called `read-file` on both; the in-allowlist read succeeded with real content; the out-of-allowlist read was genuinely refused ("judge-context egress refused: ... is outside this judge's allowed context"), the secret-looking file's content never reached the model or left the machine; the model's own final verdict text visibly adapted to the refusal. `reportRemoteJudgeRequest` recorded real cost (~$0.0001-0.0003/request) and `mismatch: false` for every request; no broken guarantee fired (correctly — nothing mismatched). **Still not exercised for real**: the budget-pause (US3) and served-model-mismatch (US4's other branch) conditions — both are inherently synthetic (triggering a mismatch requires a provider to misbehave on purpose; triggering budget exhaustion for real would mean repeatedly spending real money just to cross a threshold), so they remain covered only by the existing deterministic unit tests, which is the right way to test them. `quickstart.md`'s full 10-step manual walkthrough was not followed step-by-step, but its core claims (US1 real dispatch, US2 real egress enforcement, US4 real recording) were independently verified for real.
- [X] T035 Re-ran every suite this row touched — `packages/record/tests/config/*.test.ts`, `packages/cli/tests/model-commands.test.ts`, `packages/workers/tests/conversation.test.ts`, `packages/server/tests/health/*.test.ts` — together (277 tests, 0 failures) multiple times across the row's own phases; every pre-existing test (including the LIVE Ollama end-to-end test) still passes unmodified.
- [X] T036 Ran `kiln check config` and `kiln check model gemma4:12b` against this repository's own real `kiln.config/` tree (no remote provider declared at all): both commands pass identically to their pre-row behavior (`PASS config`, `PASS model gemma4:12b — toolCalling: true, streaming: true, usageAccounting: true, contextWindow: 262144`) — the local-only default is unchanged for a tree that opts into nothing new. Also ran the project's own full `kiln check` (network/boundaries/legacy/flow/record/config) and confirmed the only failure is the pre-existing, unrelated `agent.try-run` dead-type fault — nothing new.

---

## Dependencies & Execution Order

### Phase Dependencies

- **Setup (Phase 1)**: no dependencies — can start immediately.
- **Foundational (Phase 2)**: depends on Setup — BLOCKS every user story (the config schema extension every remote resolution reads).
- **User Story 1 (Phase 3)**: depends on Foundational only — the MVP; a judge can run on a pinned remote model.
- **User Story 2 (Phase 4)**: depends on Foundational AND User Story 1 (the remote call path T011/T012 build) — the allowlist wraps a call path that must already exist.
- **User Story 3 (Phase 5)**: depends on Foundational AND User Story 1 — the budget/unreachable paths wrap the same remote call path.
- **User Story 4 (Phase 6)**: depends on Foundational AND User Story 1 — recording/mismatch detection reads the SAME `AssistantMessage` User Story 1's own call path already produces.
- **Polish (Phase 7)**: depends on every user story above.

User Stories 2, 3, and 4 are mutually independent once User Story 1 exists (each wraps `callModel`/`executeOrPause` in its own way, touching different fields of the same response) and may proceed in parallel if staffed.

### Parallel Opportunities

- T001-T004 (Setup) in parallel.
- T007/T008 (Phase 2, different validation rules in the same file — sequential within `schema.ts` if one engineer, parallelizable as separable logical changes otherwise).
- Once Phase 2 + User Story 1 are done, Phases 4/5/6 may proceed in parallel (different concerns layered on the same call path, confirmed independent in plan.md's own Constitution Check).
- T032/T033 (Phase 7 fixtures) in parallel with each other and with T034-T036.

## Implementation Strategy

### MVP First (User Story 1 only)

1. Complete Phase 1 (Setup) + Phase 2 (Foundational — the config shape every later phase reads).
2. Complete Phase 3 (User Story 1) — a judge can be bound to, and actually run on, a pinned remote model.
3. **STOP and VALIDATE**: `quickstart.md` steps 1-4 independently.

### Incremental Delivery

1. Setup + Foundational → the config tree can describe a pinned remote model, checked correctly.
2. User Story 1 → a judge actually runs on it (MVP).
3. User Story 2 → that judge's own file access is bounded and secret-safe.
4. User Story 3 → budgets and unreachability are real, visible policy stops.
5. User Story 4 → every request is recorded and a mismatch is caught — the row's own audit guarantee complete.
