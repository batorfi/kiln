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

- [ ] T001 [P] Extend `kiln/packages/record/tests/config-schema.test.ts` with a harness building a `providers`-bearing `ModelEntry`/an `anthropic`/`openrouter` `ProviderFile` by hand (no real YAML tree needed for the shape tests) — no assertions yet.
- [ ] T002 [P] Create `kiln/packages/cli/tests/model-check-remote.test.ts` (or extend the existing model-check test file if one exists) with a harness injecting a fake remote provider response, mirroring how `conversation.test.ts` already injects a fake `complete` for Ollama — no assertions yet.
- [ ] T003 [P] Extend `kiln/packages/workers/tests/conversation.test.ts`'s own harness to register a second, fake provider (a test-only `Provider` object, not a real network call) alongside the existing fake Ollama path, and to carry a `judgeContextAllowlist` on `TurnInput` — no assertions yet.
- [ ] T004 [P] Extend `kiln/packages/server/tests/broken-guarantee.test.ts`'s own table-driven harness with a slot for `"judge-served-model-mismatch"` — no assertions yet.

**Checkpoint**: every task below can add to one of these four running harnesses.

---

## Phase 2: Foundational (Blocking Prerequisites)

**Purpose**: the config schema extension every user story's own remote-model resolution depends on (data-model.md §1-3).

**⚠️ CRITICAL**: no user story task can be implemented until this phase is complete.

- [ ] T005 In `kiln/packages/record/src/config/read.ts`, extend `ProviderFile`/`ModelEntry` with the new fields: `ModelEntry.providers?: {name: string; modelId: string}[]`, `allowFallbacks`, `dataCollection`, `zdr`, `requireParameters` (data-model.md §2); no change to the existing `provider`/`id`/`endpoint` fields' own meaning.
- [ ] T006 In `kiln/packages/record/src/config/schema.ts`, grow `PROVIDER_TYPES` to `new Set(["ollama", "anthropic", "openrouter"])`; make `checkProvider`'s loopback/endpoint check apply only when `type === "ollama"` (data-model.md §1).
- [ ] T007 [P] In `kiln/packages/record/src/config/schema.ts`'s `checkModel`, validate the new §2 shape: `provider` XOR `providers` (never both, never neither alongside a declared `tier`); `providers` non-empty, at most 2 entries, every `name` resolving to a declared provider file; `allowFallbacks`/`dataCollection`/`zdr`/`requireParameters` all present and well-typed; `allowFallbacks !== false` or `dataCollection !== "deny"` refused by name (research.md R2).
- [ ] T008 [P] In `kiln/packages/record/src/config/schema.ts`'s `checkModel`, add the OpenRouter/`anthropic-messages` refusal: when any named provider is `type: "openrouter"` and its own `modelId` resolves (against `node_modules/@earendil-works/pi-ai`'s own static OpenRouter catalog data) to the `anthropic-messages` API shape, refuse the entry by name (`provider-pinning-not-deliverable`, research.md R3).
- [ ] T009 In `kiln/packages/record/src/config/check.ts`'s `checkLocality`, add the structural remote signal (a model entry carrying `providers`) alongside the existing `:cloud`/`-cloud` string check, and skip the refusal only when the bound role's own `kind` (from the already-parsed `RoleFile`) is `"judge"` AND the resolved model entry passes T007/T008 in full (data-model.md §3) — every other role kind keeps today's unconditional refusal.
- [ ] T010 [T001] `config-schema.test.ts`: the full new-shape validation matrix — every required field present/missing, the `provider`-XOR-`providers` rule, the OpenRouter/`anthropic-messages` refusal, the judge-only locality exception, and the unconditional refusal for every non-judge role.

**Checkpoint**: `node --experimental-strip-types --test kiln/packages/record/tests/config-schema.test.ts` passes; a `kiln.config/` tree can now declare a pinned remote model entry and have it validated correctly, even though nothing yet calls one.

---

## Phase 3: User Story 1 - Bind a judge to a pinned remote model (Priority: P1) 🎯 MVP

**Goal**: a judge role bound to a pinned remote model entry actually runs its judged gate on that model and provider; workers/planner are unaffected (spec.md FR-001…005).

**Independent Test**: configure a judge's tier binding to a remote model entry, run a feature through that gate, and confirm the judge's own conversation ran on the named remote model/provider while the worker/planner steps of the same feature ran locally (spec.md's own Independent Test for US1).

- [ ] T011 [US1] In `kiln/packages/workers/src/conversation.ts`'s `createWorkers`, register each remote provider the resolved config tree declares — `models.setProvider(anthropicProvider())`/`models.setProvider(openrouterProvider())` (from `@earendil-works/pi-ai`) alongside the existing `createOllamaProvider` registration (research.md R1).
- [ ] T012 [US1] In `kiln/packages/workers/src/conversation.ts`'s `callModel`, branch on whether `input.model` resolves to a remote provider (via the config roster's own `ModelEntry.providers`, T005): build/look up a `Model<Api>` object naming that provider's own id and the primary entry's own `modelId` (from the provider's already-registered static catalog, e.g. `ANTHROPIC_MODELS`/`OPENROUTER_MODELS`) instead of calling the Ollama-only `modelFor` — never the fallback entry, never a router-chosen model (research.md R1, FR-001/002).
- [ ] T013 [P] [US1] In `kiln/packages/cli/src/model-commands.ts`'s `modelCheckCommand`, add a remote round-trip branch for a `providers`-bearing model entry: a minimal real conversation (one trivial tool, confirming the response uses it) against the PRIMARY pinned provider, recording the SAME `model.checked` event shape (`toolCalling`/`streaming`/`usageAccounting`/`contextWindow`) the existing Ollama probe already produces (research.md R5).
- [ ] T014 [P] [US1] `kiln/packages/cli/tests/model-check-remote.test.ts` (T002): the remote round trip records the same event shape; a judge role bound to this model entry passes `checkJudgeTier`'s existing `hasTrustedCapabilities` gate once this command has run.
- [ ] T015 [US1] `kiln/packages/workers/tests/conversation.test.ts` (T003): a judge role resolved to a remote model entry dispatches to the fake remote provider, never the fake Ollama one; a worker/planner role resolved to a local model entry is completely unaffected.
- [ ] T016 [US1] `kiln/packages/record/tests/config-schema.test.ts`: the "second provider of the same model" fallback shape (FR-005) round-trips through `checkModel` correctly — present, well-formed, naming the identical logical model.

**Checkpoint**: T014/T015's assertions pass; a judge can be pinned to a real remote model and provider, checked exactly as a local one already is.

---

## Phase 4: User Story 2 - A remote judge sees only its own narrow context, and never a secret (Priority: P1)

**Goal**: a remote-bound judge's `read-file` tool is restricted to its own computed judge-context allowance and never returns secret-shaped content; a local judge is unaffected (spec.md FR-010…013).

**Independent Test**: run a judged gate on a remote binding for a feature whose diff touches a known, narrow file set; confirm the judge's own reads never reach outside that set or its direct dependents, and a planted secret-shaped string in an otherwise in-scope file is refused (spec.md's own Independent Test for US2).

- [ ] T017 [US2] Add `judgeContextAllowlist?: ReadonlySet<string>` to `TurnInput` (`kiln/packages/workers/src/conversation.ts`) — absolute, in-workspace paths; populated only when the role resolving this step is `kind: "judge"` and bound to a remote model entry (data-model.md §4). Wiring the allowlist's own computation (the diff's touched files, the specification, the design document, and their direct dependents' interfaces) into whichever caller schedules a judged unit is this task's own scope — reuse this codebase's existing import/dependency-graph facility rather than writing a new one.
- [ ] T018 [US2] In `kiln/packages/workers/src/conversation.ts`'s `executeOrPause`, when `call.name === "read-file"` and `judgeContextAllowlist` is present on the input: check the resolved path against the allowlist BEFORE using the result; refuse (`isError: true`, naming the allowlist violation) for a path outside it (research.md R7, FR-010/011).
- [ ] T019 [US2] In the same wrapper, for a path inside the allowlist, scan the content `read-file`'s own `run()` already returned with the existing `findSecretLike` matcher (`#record/config/secrets.ts`); refuse by name, stating the file is withheld as secret-shaped, never redacted-and-returned in part (FR-012).
- [ ] T020 [P] [US2] `kiln/packages/workers/tests/conversation.test.ts` (T003): a remote-bound judge's `read-file` call outside the allowlist is refused; one inside the allowlist with planted secret-shaped content is refused and states why; a LOCAL judge's `read-file` (no allowlist present) is completely unaffected — every existing conversation test still passes unmodified.

**Checkpoint**: T020's assertions pass; a remote judge's own file access is provably bounded, with zero change to local judge/worker behavior.

---

## Phase 5: User Story 3 - A reached budget pauses; an unreachable judge waits and says why (Priority: P2)

**Goal**: the single, global remote-judge-spend ceiling pauses the next judged step once reached; an unreachable pinned provider fails the step, naming the reason, with no fallback (spec.md FR-020…023).

**Independent Test**: configure a small budget, cross it, and confirm the next judged step pauses and names the budget in Needs You — separately, point a judge's pinned provider at an unreachable endpoint and confirm the step fails this attempt, named, with no model/provider substitution (spec.md's own Independent Test for US3).

- [ ] T021 [US3] Add the `remote-judge-budget-reached` signal kind wherever r27's own health-signal kinds are enumerated, and raise it (via the existing `raiseSignal` wrapper) the moment cumulative `cost` across every committed remote-judge-request record (Phase 6's own T026) crosses the single, global ceiling `kiln.config/health.yaml` declares (data-model.md §7, research.md R9).
- [ ] T022 [P] [US3] Document the `health.yaml` rule shape binding this signal to a pause — `{name: "remote judge budget", when: "remote-judge-budget-reached", action: "pause"}` — in `kiln.config/health.yaml`'s own example/fixture (no `checkHealth` change needed; the existing shape already accepts this unchanged).
- [ ] T023 [US3] In `kiln/packages/workers/src/conversation.ts`'s `callModel`, add a `RemoteJudgeUnreachableError` (mirroring `GenerationTimeoutError`'s own shape) thrown from the remote-provider branch on a connection failure, a non-2xx response, or a provider-side pinning refusal — propagating through `unit.ts`'s existing uncaught-error → `unit.failed` path, with no retry/fallback loop of its own (research.md R10, FR-022).
- [ ] T024 [P] [US3] `kiln/packages/workers/tests/conversation.test.ts` (T003): a fake remote provider that throws surfaces as `RemoteJudgeUnreachableError` through the existing failure path, naming the judge/reason, with no fallback attempted.
- [ ] T025 [P] [US3] Confirm (integration-level, against `packages/durable/src/tasks/row.ts`'s existing `shouldHold` consultation — read, not modified) that an open `remote-judge-budget-reached` signal pauses the next judged phase with no new call site; resolving the signal resumes it.

**Checkpoint**: T024's assertions pass; both policy stops this row names are real, named, and reach Needs You through mechanisms that already existed before this row.

---

## Phase 6: User Story 4 - Every remote judge request is recorded, and a served-model mismatch is caught (Priority: P2)

**Goal**: every remote judge request commits a record naming the model requested, served, the provider, and the cost; a served-model mismatch raises a broken guarantee and its verdict is discarded (spec.md FR-030…032).

**Independent Test**: run a judged gate on a remote binding and confirm the record names all four fields for that request — then simulate a mismatched `responseModel` and confirm the broken-guarantee signal is raised and that verdict is never used to settle the gate (spec.md's own Independent Test for US4).

- [ ] T026 [US4] In `kiln/packages/workers/src/conversation.ts`'s `callModel`, after a remote-bound judge's own response returns, commit a new event (mirroring `model.checked`'s own `appendEvent`/commit path) naming `{requestedModel: reply.model, servedModel: reply.responseModel ?? reply.model, provider: reply.provider, cost: reply.usage.cost.total, mismatch}` (data-model.md §5, research.md R8).
- [ ] T027 [US4] In `kiln/packages/server/src/health/broken-guarantee.ts`, add `"judge-served-model-mismatch"` to `BrokenGuaranteeCondition` (data-model.md §6).
- [ ] T028 [US4] In the same `callModel` branch, when T026's own `mismatch` is `true`, call `config.health?.reportBrokenGuarantee({condition: "judge-served-model-mismatch", ...})` — the SAME call-site pattern `"judge-off-strongest"` already uses in `runTurn` — and discard that response's own verdict rather than returning it as the unit's `done` result (research.md R8, FR-031).
- [ ] T029 [P] [US4] `kiln/packages/server/tests/broken-guarantee.test.ts` (T004): `"judge-served-model-mismatch"` is raised and recorded exactly like every other condition in the union — critical, permanent, never snoozable.
- [ ] T030 [P] [US4] `kiln/packages/workers/tests/conversation.test.ts` (T003): a fake remote provider response with a differing `responseModel` triggers the mismatch path; a matching one records normally and the verdict is used; every recorded field (model/served/provider/cost) is present on a non-mismatched request too.
- [ ] T031 [P] [US4] Confirm (read, not modified) that the gate's own existing brief-assembly code surfaces T026's own record the same way it already surfaces `model.checked`/other per-step evidence (FR-032) — a rendering gap here is a flagged limitation, not silently left unverified.

**Checkpoint**: T029/T030's assertions pass; every remote judge request is auditable, and a mismatched one can never settle a gate.

---

## Phase 7: Polish & Cross-Cutting Concerns

**Purpose**: the example configuration and end-to-end validation every prior phase's own unit tests don't individually cover.

- [ ] T032 [P] Add `kiln.config/providers/anthropic-direct.yaml` (`type: anthropic`) and a `models.yaml` entry binding `tier: strongest` to it with the full pinning shape, as the real, checked example `contracts/remote-judges.md` documents — not wired into any role's own tier by default (an administrator's own opt-in).
- [ ] T033 [P] Update `kiln.config/health.yaml`'s own fixture/example with the `remote-judge-budget-reached` → `"pause"` rule (T022).
- [ ] T034 Run `quickstart.md`'s full manual walkthrough (steps 1-10) against a real workshop with a real vendor credential set, confirming each of the ten acceptance points by hand at least once.
- [ ] T035 Re-run every existing suite this row touched (`config-schema.test.ts`, `model-commands` tests, `conversation.test.ts`, `broken-guarantee.test.ts`) unmodified-path assertions to confirm no existing local-only behavior changed.
- [ ] T036 `kiln check config`/`kiln check model` against a tree with NO remote provider declared at all: confirm both commands behave identically to before this row (the never-vacuous, local-only default is unchanged for a tree that opts into nothing new).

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
