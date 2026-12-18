---

description: "Task list for Models beyond the machine (r33)"
---

# Tasks: Models Beyond The Machine

**Input**: Design documents from `/specs/031-models-beyond-the-machine/`
**Prerequisites**: plan.md, spec.md, research.md, data-model.md, contracts/models-beyond-the-machine.md, quickstart.md

## Format: `[ID] [P?] [Story] Description`

- **[P]**: Can run in parallel (different files, no dependencies)
- **[Story]**: Which user story this task belongs to (US1–US6)

## Phase 1: Setup

**Purpose**: the test harnesses every later task adds assertions to — all are EXTENSIONS of existing suites, never new files (matching r45's own precedent).

- [X] T001 [P] Add a `kiln.config-valid-hybrid-factory` fixture (`kiln/fixtures/`): a `providers/team-vllm.yaml` (`type: openai-compatible`, `locality: private`, complete `credentials`/`data_handling`), a `factories/billing.yaml` (`profile: hybrid`, `egress.rules`, `budget`, `tierOverrides`), and `policies/egress.yaml`/`policies/budgets.yaml` — the on-disk tree every later fixture-based test mutates from (contracts/models-beyond-the-machine.md).
- [ ] T002 [P] Confirm `kiln/packages/record/tests/config/schema.test.ts` and `check.test.ts` exist and note their current fixture-loading pattern (mirrors r45's own T001/T002) — no new file, every new assertion below is added to these two.
- [ ] T003 [P] Confirm `kiln/packages/workers/tests/conversation.test.ts`'s existing fake-`complete`/fake-provider pattern (r45's own T003) — reused for per-role routing, egress, and fallback assertions below.
- [ ] T004 [P] Confirm `kiln/packages/cli/tests/web-front-door.test.ts`'s existing route-testing pattern (a real `kiln owner` HTTP server, real requests) — reused for the new S9 routes and the Needs-You fold assertions below, never `gate-commands.test.ts` (that file tests the `kiln gate` CLI, not web routes).

**Checkpoint**: every task below can add to one of these four running harnesses plus the new fixture.

---

## Phase 2: Foundational (Blocking Prerequisites)

**Purpose**: the config shape every user story's own behavior depends on (data-model.md §1-§5).

**⚠️ CRITICAL**: no user story task can be implemented until this phase is complete.

- [X] T005 In `kiln/packages/record/src/config/read.ts`, extend `ProviderFile` with `locality: unknown`, `credentials: unknown`, `dataHandling: unknown` (data-model.md §1); extend `ModelEntry` with `cost: unknown` (§2); extend `readTiers`'s return shape to also carry `fallbacks: unknown` (§5) — no change to any existing field's meaning.
- [X] T006 [P] In `kiln/packages/record/src/config/schema.ts`, validate `ProviderFile.locality` is present and one of `"local"|"private"|"remote"` (Clarifications: never inferred from `type`); when `locality !== "local"`, require `credentials` (a well-formed env-var name, out-of-repo path, or `keychain:<name>` locator, research.md R9) and a COMPLETE `dataHandling` (`training`/`retentionDays`/`region` all present) — refuse by name (`provider-data-handling-incomplete`) otherwise (data-model.md §1).
- [X] T007 [P] In `kiln/packages/record/src/config/schema.ts`'s `checkModel`, accept the new optional `cost: {input, output, cached}` field when present, each a number (data-model.md §2) — no new refusal when absent.
- [X] T008 In `kiln/packages/record/src/config/read.ts`, add `readFactories(dir)` parsing every `factories/<name>.yaml` into a new `FactoryFile` interface (`profile`, `egress: {rules, crossFamilyJudging}`, `budget: {factoryUsd, rows}`, `tierOverrides`, `file`) and `readPolicies(dir)` parsing `policies/egress.yaml`/`policies/budgets.yaml` into a new `PoliciesFile` interface (data-model.md §3-§4); fold both into `ParsedConfig` as `factories: Map<string, FactoryFile>` and `policies?: PoliciesFile`.
- [X] T009 [P] [T002] In `kiln/packages/record/src/config/schema.ts`, validate `FactoryFile`: `profile` absent or one of `"local-only"|"hybrid"|"remote-first"`; `profile` absent/`"local-only"` with any `egress`/`tierOverrides` present is refused by name (`factory-egress-under-local-only`, data-model.md §3); every `egress.rules[]`/`budget` entry at least as strict as `policies/egress.yaml`/`budgets.yaml`'s own workshop floor (K5) — refused by name (`factory-looser-than-workshop-floor`) otherwise.
- [X] T010 [P] [T002] In `kiln/packages/record/src/config/schema.ts`, validate `tiers.yaml`'s new `fallbacks` map: every key resolves to a declared role; a `fallbacks` entry naming a role whose `kind === "judge"` is refused by name (`judge-fallback-forbidden`, data-model.md §5, K8's own rule) — checked unconditionally, before any runtime dispatch could ever see it.
- [X] T011 In `kiln/packages/contracts/src/events/catalog/config.ts`, add two new entries alongside the existing `model.checked` (same builder pattern): `model.request-settled` (`{role, requestedModel, servedModel, provider, locality, factory, row, tokens: {input, output}, costUsd, mismatch}`, data-model.md §8) and `model.fallback` (`{role, fromTier, toTier, fromModel, toModel, reason}`, §10).
- [X] T012 [T002] `schema.test.ts`/`check.test.ts`: the full new-shape validation matrix — `locality` present/invalid, `dataHandling` missing/incomplete under `private`/`remote`, `factories/<name>.yaml`'s own refusals (`factory-egress-under-local-only`, `factory-looser-than-workshop-floor`), `tiers.yaml`'s `judge-fallback-forbidden` refusal.
- [X] T013 [P] `kiln/packages/contracts/tests/catalog.test.ts`'s existing generic invariant checks (catalog non-empty, every entry closed, every version has an upcaster) cover the two new entries automatically — confirm they pass with no new test of their own needed (mirrors `model.checked`'s own precedent).

**Checkpoint**: `node --experimental-strip-types --test kiln/packages/record/tests/config/schema.test.ts kiln/packages/record/tests/config/check.test.ts kiln/packages/contracts/tests/catalog.test.ts` passes; a `kiln.config/` tree can now declare a private provider, a factory's profile/egress/budget/fallbacks, and the two new event types exist in the catalog — even though nothing yet calls any of it.

---

## Phase 3: User Story 1 - The model catalog tells the truth about where a model runs (Priority: P1) 🎯 MVP

**Goal**: a `private` provider is catalogued, checked, and probed exactly as a `local`/`remote` one already is; no credential value ever appears in config, record, or logs (spec.md FR-001…006).

**Independent Test**: declare one provider of each locality, run `kiln check config`/`kiln check model` against all three, confirm each is checked correctly and no credential leaks (spec.md's own Independent Test for US1).

- [X] T014 [US1] In `kiln/packages/workers/src/provider.ts`, add `openAICompatibleProviderFor` wrapping pi-ai's own `openai-compatible` provider factory, registered in `createWorkers` (`conversation.ts`) alongside the existing Ollama/Anthropic/OpenRouter registrations whenever a `kiln.config/` provider declares `type: "openai-compatible"` (research.md R1's own precedent, extended).
- [X] T015 [US1] In `kiln/packages/cli/src/model-commands.ts`'s `modelCheckCommand`, extend the remote round-trip branch (r45's own, for `anthropic`/`openrouter`) to also cover `type: "openai-compatible"`, recording the SAME `model.checked` event shape (research.md R5's own precedent, extended to a `private` endpoint).
- [X] T016 [P] [US1] In `kiln/packages/record/src/config/locality.ts`, keep `localityOf` exactly as-is (the `:cloud`/`-cloud` override, research.md R1) — add a new, separate helper `providerLocalityOf(provider: ProviderFile): Locality` reading the new explicit `locality` field (T005/T006), used everywhere a role's own effective locality is resolved (§6, US3) instead of guessing from the model id alone.
- [X] T017 [P] [US1] `schema.test.ts`: a provider declaring `locality: private`/`remote` with a complete `credentials`/`dataHandling` passes; one with either missing is refused by name; a `grep`-style assertion over the fixture tree and every test-generated config confirms no literal credential value ever appears in a parsed field (only the pointer string).
- [X] T018 [P] [US1] `model-commands.test.ts` (r45's own file): a `type: "openai-compatible"` provider's `kiln check model` records the same `toolCalling`/`streaming`/`usageAccounting`/`contextWindow` shape a local/remote probe already does.

**Checkpoint**: T017/T018's assertions pass; a `private` provider is a first-class, checked catalog citizen.

---

## Phase 4: User Story 2 - A factory's hybrid posture is a human decision, made once, that sticks (Priority: P1)

**Goal**: a factory's profile is decided at admission (or by a later recorded command) and takes effect from its next unit, never mid-unit; a `local-only` factory stays exactly as provable as today (spec.md FR-010…013).

**Independent Test**: admit a factory with no profile named, confirm `local-only` behavior; record an explicit profile change for a running factory, confirm it applies from the next unit only (spec.md's own Independent Test for US2).

- [X] T019 [US2] In `kiln/packages/durable/src/types.ts`, extend `Admit` with an optional `factorySettings?: {profile?: string; egress?: unknown; budget?: unknown; tierOverrides?: unknown}`, carried on an `approve` move exactly like `require`/`overrideTriage`/`fixRounds` already are (data-model.md §3, research.md R2).
- [X] T020 [US2] In `kiln/packages/durable/src/gate/move.ts` (or the gate0-specific handler it calls), when an `approve` move at `gate0` carries `admit.factorySettings`, write the named fields into `kiln.config/factories/<factory>.yaml` and run the SAME `checkConfig` → apply → `config.changed` pipeline `config-commands.ts`'s `--apply` already uses (research.md R2) — refusing the move itself if the resulting config would fail the check.
- [X] T021 [P] [US2] Add a CLI command (or extend an existing config command) for "a recorded command" outside any gate — `kiln factory set-profile <name> <profile>` — calling the exact same write-then-check-then-apply path T020 uses, so there is one seam, not two (research.md R2).
- [X] T022 [P] [US2] `check.test.ts`: a factory with no `factories/<name>.yaml` at all behaves as `local-only`; a `gate0` approve move carrying `factorySettings` results in the correct `factories/<name>.yaml` content and a `config.changed` event; a later `kiln factory set-profile` command changes it again, recorded identically.

**Checkpoint**: T022's assertions pass; a factory's profile is a real, durable, attributed decision — not a theoretical field.

---

## Phase 5: User Story 3 - Any role may be routed per the factory's own policy, including across model families (Priority: P2)

**Goal**: a non-judge role may bind to a `private`/`remote` model once its factory's profile allows it; a judge's own guarantees (pinned-only, no fallback, served-model-mismatch) hold under every profile; cross-family judging is checked against the catalog's own `family` field (spec.md FR-020…023).

**Independent Test**: configure a `hybrid` factory routing a worker to a private model and a judge cross-family; confirm each role ran on its own configured model, the judge's guarantees held, and a non-hybrid factory's routing is unaffected (spec.md's own Independent Test for US3).

- [ ] T023 [US3] Rewrite `kiln/packages/record/src/config/check.ts`'s `checkLocality`: for a `local-only` factory (default), refuse ANY role resolving `private`/`remote` unconditionally, including a judge (data-model.md §6, research.md R4 — strictly stronger than r45's own incidental guarantee); for `hybrid`/`remote-first`, accept any role kind whose resolved locality (T016) the factory's profile allows, leaving the request-content-level egress decision to US4's own check (§7) rather than this static one.
- [ ] T024 [US3] In `kiln/packages/record/src/config/judge-tier.ts` (or a new, adjacent `cross-family.ts`), add `checkCrossFamilyJudging`: for a judge role whose factory policy names it (directly, or via `egress.crossFamilyJudging: true` factory-wide, T008), resolve the judge's own bound model `family` and its gate's author role's own bound model `family` (via the flow contract's existing gate→producer-role mapping); refuse by name (`judge-same-family-as-author`) when policy requires difference but they match (data-model.md §3, research.md R3).
- [ ] T025 [P] [US3] `check.test.ts`: a `local-only` factory refuses a judge AND a worker bound `private`/`remote`, unconditionally; a `hybrid` factory accepts a worker bound `private` and a judge bound cross-family; the SAME `hybrid` factory refuses a judge bound to the SAME family as its author role, by name.
- [ ] T026 [P] [US3] `conversation.test.ts`: under a `hybrid`-factory roster, a worker role resolved to a `private` model entry dispatches to the real registered provider (T014); a judge role's own existing guarantees (pinned-only routing, no automatic model choice, served-model-mismatch) are exercised unchanged, confirming no regression from r45's own test suite.

**Checkpoint**: T025/T026's assertions pass; per-role routing is a real, profile-driven decision, with every judge guarantee intact.

---

## Phase 6: User Story 4 - Nothing leaves the machine except what the factory's own egress policy allows, checked every time (Priority: P2)

**Goal**: every role's outgoing request to a `private`/`remote` binding is checked against the factory's own egress rules and the secret scanner before it is sent; a violation blocks outright; a remote judge's own narrower default still applies first (spec.md FR-030…035).

**Independent Test**: author a factory's egress policy, run several roles' remote-bound steps, confirm an allowed request succeeds, a disallowed one is blocked and raises a signal, and a secret-shaped match is withheld — for every role the policy covers (spec.md's own Independent Test for US4).

- [ ] T027 [US4] In `kiln/packages/workers/src/conversation.ts`, add `checkEgress(input, content, locality)`: for any role's request whose resolved locality is `private`/`remote`, match the outgoing content's own category against `factories/<name>.yaml`'s `egress.rules` (T008); scan with the existing `findSecretLike` matcher; redact only where the matching rule names `redact: true`; an unmatched or `allow: false` rule blocks the request outright (data-model.md §7).
- [ ] T028 [US4] Wire `checkEgress` into `callModel`'s own request path, called for EVERY role's request whose locality is non-local — running in ADDITION to, never instead of, the existing `readFileForRemoteJudge`/`judgeContextAllowlist` check (r45, unchanged), which still runs first and unconditionally for a remote-bound judge (data-model.md §7, research.md R5, FR-035).
- [ ] T029 [US4] On a `checkEgress` block, raise an `egress.blocked` health signal (via the existing `raiseSignal` wrapper, research.md R8) naming the rule and the role, and throw a new, named `EgressBlockedError` through the existing uncaught-error path — never a silently trimmed send.
- [ ] T030 [P] [US4] In `kiln/packages/record/src/config/schema.ts`, refuse (at config-check time, by name) a role binding to a provider whose own `dataHandling` terms fail the factory's `egress` policy (data-model.md §7's own FR-034) — before any request is ever made.
- [ ] T031 [P] [US4] `conversation.test.ts`: a role's request matching an `allow: false` rule is blocked, named, with an `egress.blocked` signal raised; a secret-shaped match in an otherwise-allowed category is withheld, never redacted-and-sent; a remote-bound judge's own existing allowlist refusal (outside its narrower default) still fires even when the factory's broader `egress.rules` would otherwise allow that category.

**Checkpoint**: T031's assertions pass; egress is checked for every role, every time, with the judge's own stricter default never widened.

---

## Phase 7: User Story 5 - A reached budget pauses; a role may fall back only by policy; a judge never does (Priority: P2)

**Goal**: a durable, per-factory-and-per-row budget pauses the right step on being reached and survives a restart; a non-judge role's policy-named fallback fires only on unreachability and is always recorded; a judge never falls back; every one of these stops is visible in Needs You (spec.md FR-040…051).

**Independent Test**: cross a small per-row budget and confirm the pause survives a restart; configure a work-role fallback and confirm it fires and is recorded while the same unreachability on a judge waits instead (spec.md's own Independent Test for US5).

- [ ] T032 [US5] In `kiln/packages/workers/src/conversation.ts`'s `callModel`, commit a `model.request-settled` event (T011) for EVERY request — local or not, judge or not — via `appendEvent`, naming `factory`/`row` from the current unit's own context (data-model.md §8, research.md R6).
- [ ] T033 [US5] In `kiln/packages/server/src/health/pause-rules.ts`, replace `cumulativeCost`'s in-memory accumulation with a query summing `costUsd` over `model.request-settled` events scoped to the factory and, separately, the row (data-model.md §9) — two independently-tracked ceilings (Clarifications); `shouldHold`/`raiseSignal`'s own existing call sites are unchanged.
- [ ] T034 [US5] In `kiln/packages/record/src/config/read.ts`/`schema.ts` (T005/T009), confirm `factories/<name>.yaml`'s `budget.factoryUsd`/`budget.rows` are read and validated as the two ceilings T033 queries against.
- [ ] T035 [US5] In `kiln/packages/workers/src/conversation.ts`'s `callModel` failure-handling branch, add a fallback lookup GATED on `input` role's own `kind !== "judge"` (checked BEFORE any `tiers.yaml.fallbacks` lookup, research.md R7): on failure, retry once against the fallback tier's resolved model and commit a `model.fallback` event (T011); a judge's own existing branch (`RemoteJudgeUnreachableError`/wait) is reached only when `kind === "judge"`, untouched.
- [ ] T036 [P] [US5] In `kiln/packages/server/src/needs.ts`'s `worthKnowing()`, add a fold over `store.listSignals()` (open signals only) for this row's own conditions (reached budget, `egress.blocked`, an unreachable provider with no fallback configured): `section: "waiting-on-you"` when the matching `health.yaml` rule's `action` is `"pause"`/`"hold"`, `section: "worth-knowing"` otherwise (data-model.md §11, research.md R8).
- [ ] T037 [P] [US5] `pause-rules.test.ts`: a factory-level and a row-level budget are tracked independently; crossing either pauses only the step that would spend against the one reached; the pause survives a simulated restart (a fresh `createHealthApi` call reading the same event log).
- [ ] T038 [P] [US5] `conversation.test.ts`: a work role's configured fallback fires once on primary failure and commits `model.fallback`; the SAME failure on a judge role (no fallback configured, by T010's own refusal) still throws `RemoteJudgeUnreachableError` with no fallback attempted.
- [ ] T039 [P] [US5] `web-front-door.test.ts`: `GET /needs` shows a reached budget and a blocked-egress signal as named, attributed entries, alongside the existing waiting-on-you/worth-knowing gate items — confirming the new fold integrates without disturbing r20's own existing assertions.

**Checkpoint**: T037/T038/T039's assertions pass; budgets are durable and correctly scoped, fallback is real and judge-safe, and every policy stop is visible where the roadmap row's own text promises it.

---

## Phase 8: User Story 6 - An Operator can see and change all of this from the browser (Priority: P3)

**Goal**: the already-approved S9 "Models & policy" screen shows real, current state for every region and lets an Operator change profile/egress/budget/routing, each a recorded decision (spec.md FR-060…065).

**Independent Test**: open S9 against a workshop running a hybrid factory, confirm every region shows real state, make one change from the screen, confirm it appears correctly on refresh and in the changes log (spec.md's own Independent Test for US6).

- [ ] T040 [US6] In `kiln/packages/cli/src/gate-commands.ts`, add `GET /models-and-policy` assembling: per-factory profile/locality summary and open `egress.blocked` count (T036) for region R2; the parsed config tree's role→model bindings plus their policy notes (T023/T024/T027) for R3; T033's own durable spend per factory for R4; `model.checked` events' checked/by-policy status for R5; `config.changed` events (unchanged mechanism, T020/T021) rendered via a small per-file-path title lookup for R6 (data-model.md §12).
- [ ] T041 [US6] In the same file, add `POST /factory/profile`, `POST /factory/egress`, `POST /factory/budget`, `POST /factory/routing` — each writing into `factories/<name>.yaml` and calling the EXACT `checkConfig`-then-apply-then-`config.changed` path T020/T021 already use, refusing by name anything a direct config edit would also refuse (research.md R10, FR-065).
- [ ] T042 [P] [US6] `web-front-door.test.ts`: `GET /models-and-policy` against the `kiln.config-valid-hybrid-factory` fixture (T001) matches the already-approved `s9-models-and-policy.js` fixture's own field shape, with real values; a `POST /factory/budget` raising a ceiling succeeds, appears on a subsequent `GET`, and is refused when the new value would violate a workshop floor (T009).
- [ ] T043 [P] [US6] `web-front-door.test.ts`: a `POST /factory/profile` attempting `local-only` → `hybrid` while leaving an existing `egress`/`tierOverrides` that would now need a workshop-floor check is refused exactly as `check.test.ts`'s own T022/T025 already refuse the equivalent direct edit — confirming "one seam, not two."

**Checkpoint**: T042/T043's assertions pass; S9 is real, not a static fixture.

---

## Phase 9: Polish & Cross-Cutting Concerns

- [ ] T044 [P] Run `quickstart.md`'s own manual walkthrough (steps 1-11) against a real `kiln owner --store <test-store>`, confirming every acceptance scenario spec.md names, end to end.
- [ ] T045 [P] Update `docs/concepts/configuration.md`/`web-front-door.md` only if this row's own implementation diverged from either doc's already-final text (matching r45's own "diverged" discipline) — otherwise no doc change needed, since both were already authoritative going in.
- [ ] T046 Confirm no judge guarantee regressed: re-run every pre-existing `conversation.test.ts`/`check.test.ts`/`broken-guarantee.test.ts` assertion from r45 unchanged, alongside this row's new ones (FR-090).

---

## Dependencies & Execution Order

### Phase Dependencies

- **Setup (Phase 1)**: no dependencies.
- **Foundational (Phase 2)**: depends on Setup — BLOCKS every user story (every US reads/writes the new config shapes T005-T011 add).
- **User Stories (Phase 3-8)**: all depend on Foundational. US1/US2 (P1) have no dependency on each other. US3 depends on US1 (locality resolution, T016) and US2 (a factory's own profile, T019-T022) existing to route against. US4 depends on US3's own routing being real (something must resolve non-locally before its content can be checked). US5's budget/fallback depends on US3's routing and, for its Needs-You fold, on nothing else new. US6 depends on US2/US3/US4/US5's own data existing to project.
- **Polish (Phase 9)**: depends on every desired user story being complete.

### Within Each User Story

- Config shape (Foundational) before any check or dispatch logic.
- A check (`checkLocality`/`checkEgress`/cross-family/fallback-forbidden) before the runtime path it gates.
- Runtime dispatch before its own test.
- Story complete before moving to the next priority.

### Parallel Opportunities

- T001-T004 (Setup) run in parallel.
- T006/T007/T009/T010/T013 (Foundational, different files or independent additions to the same file) run in parallel.
- Once Foundational completes, US1 and US2 can proceed in parallel (no shared files); US3 waits on both.
- Test tasks marked [P] within a story run in parallel once their own story's implementation tasks land.

## Implementation Strategy

### MVP First (User Story 1 + 2 only)

1. Complete Setup + Foundational.
2. Complete US1 (the catalog tells the truth) and US2 (a factory's profile sticks) — together, these are the
   floor every later story checks against.
3. **STOP and VALIDATE**: `kiln check config` on the new fixture (T001) passes; a factory's profile survives a
   restart and a later recorded change.

### Incremental Delivery

Setup + Foundational → US1 + US2 (MVP) → US3 (routing) → US4 (egress) → US5 (budgets/fallback/Needs-You) → US6
(S9) → Polish. Each story adds real, testable value without weakening anything the row before it built —
including, unconditionally, every guarantee r45 shipped.
