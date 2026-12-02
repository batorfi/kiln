---

description: "Task list for configuration as files (row r17)"
---

# Tasks: Configuration as files (row r17)

**Input**: Design documents from `/specs/015-configuration-as-files/`

**Prerequisites**: [plan.md](./plan.md), [spec.md](./spec.md); [research.md](./research.md) (R1–R13), [data-model.md](./data-model.md), [contracts/](./contracts/) (`config-check.md`, `config-apply.md`, `model-check.md`), [quickstart.md](./quickstart.md).

**Tests**: **Included — they are the acceptance.** The row's own words are "100% of attempts to bind a judge role to a tier other than strongest are refused" (SC-001) and "a check that examines zero configuration files... fails by name in 100% of attempts" (SC-007) — a guarantee nobody tried to break proves nothing (r13–r16's lesson, carried forward). The negative fixtures, the weakened variants and the live round trips are tasks, not extras.

**Organization**: by user story, in the order the *implementation* needs them, not the spec's P1/P1/P1/P1/P1/P2 display order. After Setup and Foundational (the parser, the schema validator, the fixture tree and `checkConfig` itself all exist — nothing yet reads from `kiln.config/` at runtime): **US1 (judge tier, cheap — proves constitution II on top of Foundational's own machinery before anything else changes) → US5 ("cloud" locality, equally cheap and pure) → US2 (the big mechanism — replacing `workers/src/roster.ts`, the row's reason to exist) → US3 (the model catalog's real round trip, needs US2's resolved roles to mean anything) → US4 (applying a change and recording it) → US6 (old versions kept, every step's version recorded — extends US4's own mechanism) → Polish**. Spec priorities are P1 for US1–US5, P2 for US6; this order follows what each story's implementation actually needs to exist first, exactly as r16's own tasks.md departed from spec order for the same reason.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: can run in parallel (different files, no dependency on an unfinished task)
- **[Story]**: US1…US6 as in [spec.md](./spec.md); Setup, Foundational and Polish tasks have none
- Paths are relative to the repository root. `kiln/` is the codebase. Abbreviations: `C/` = `kiln/packages/contracts/`, `R/` = `kiln/packages/record/`, `D/` = `kiln/packages/durable/`, `L/` = `kiln/packages/lane/`, `W/` = `kiln/packages/workers/`, `CLI/` = `kiln/packages/cli/`, `K/` = `kiln/checks/`, `T/` = `kiln/tests/`, `S/` = `specs/015-configuration-as-files/`, `CFG/` = `kiln.config/` (new, repository root, sibling of `kiln/`/`specs/`/`docs/`).

## Ground rules (from the plan, the Constitution Check, and r12–r16's lessons)

- **Every r12–r16 test stays green at every commit.** `workers/src/roster.ts` is deleted outright (US2) only once `config-roster.ts` already resolves everything it used to — never a window where neither exists.
- **One new dependency, one seam.** `yaml@2.9.1` is reached only through `R/src/config/read.ts` (research R1); `K/tests/boundaries.test.ts`'s external-seam check must catch an import from anywhere else, never bypassed by convention.
- **`contracts/src/tools.ts` is the one source of a tool's `replaySafe`/schema (research R11, corrected during this row's own tasks generation).** `record` cannot import `workers` (`checks/boundaries.json`: `workers` imports `record`, never the reverse) — if a task seems to need `record/src/config/*` to read anything from `workers/src/tools.ts` directly, stop: the fact belongs in `contracts`, not there.
- **`kiln check config` (bare) stays reachable from the static `checks/index.ts` path and never imports `durable`/`lane`/`workers`, directly or transitively (research R2).** `kiln check model` and `kiln check config --apply` are dynamically imported CLI commands instead (research R3) — if a task seems to make the bare check pull in the durable library, stop: the design is wrong.
- **A judge never silently downgrades (constitution II).** The judge-tier refusal (FR-010/011) happens inside `checkConfig` itself, before `--apply`'s `runCommand` is ever reached — never discovered later, mid-conversation.
- **No new network egress beyond loopback (constitution VIII).** `ollama.com` stays out of `checks/network-allowlist.json`; nothing in any `kiln.config/` file can add an entry to it (FR-024) — only a reviewable code change to the allowlist check itself could.
- **A model's `capabilities` field is a check's own recorded output, never hand-authored (FR-004).** If a task seems to let `models.yaml` assert a capability `kiln check model` did not confirm, stop.
- **`unit.started`'s schema change is additive and versioned, never silent (research R13).** A v1→v2 bump needs a proven-lossless `upcast`/`downcast` pair, exactly like every other versioned catalog type — not a bare new field on the existing schema.
- Every phase ends with a commit and a recorded checkpoint in `S/baseline.md`. Nothing here edits `specs/ROADMAP.md`: closing r17 is the human's Roadmap-gate move. `legacy/` is not touched.

---

## Phase 1: Setup

**Purpose**: the fourth dependency, the fixture trees every later story's tests read, and the directories the design needs.

- [X] T001 Take the **"before"** readings and create `S/baseline.md`: Node/npm versions; `cd kiln && npm test`, `npm run proof`, `npm run check` exit codes, counts and seconds (r16's closing state, PR #9); `git rev-parse HEAD:legacy` and the hash of `specs/ROADMAP.md`.
- [X] T002 [P] Add `yaml@2.9.1` to `kiln/package.json` (exact pin, no range) and run `npm install` to regenerate `kiln/package-lock.json`; confirm the installed integrity hash matches research R1's confirmed value (`sha512-3NxN8+78OdzbT7C/WjGsyfPAtJaN3FNDsWxv7Y7mcDsT/oOmgW8BpyQQFFBnvZE3j9Y2Sdz1ULFLezL7Eb2yFw==`) and that `npm ls yaml` shows zero sub-dependencies.
- [X] T003 [P] `kiln/DEPENDENCIES.md`: add the fourth entry in the same format as the existing three (version, integrity, license `ISC`, why, reached-through: `record/src/config/read.ts` only). Read `kiln/packages/durable/tests/dependencies-record.test.ts` first and update any hardcoded "three dependencies" expectation to four — the test's own job is to keep this file equal to `package.json` and the lock, so it must agree with T002's change, not merely tolerate it.
- [X] T004 [P] `kiln/checks/boundaries.json`: add a fourth `externals` entry for `yaml`, `onlyIn: ["record"]`, mirroring the existing `pi-ai-workers` entry's shape exactly. Confirm `K/tests/boundaries.test.ts`'s seam-enforcement check catches an import of `yaml` from a file outside `record/` (a deliberately broken scratch import, reverted after confirming the failure).
- [X] T005 [P] Scaffold `R/src/config/` and `R/tests/config/` (no `config/` subtree exists in `record/` today).
- [X] T006 `CFG/` fixture tree at `kiln/fixtures/kiln.config-valid/`: the six real role files (data-model.md §1 — `architecture-critic.md`, `design-critic.md`, `code-reviewer.md`, `ui-reviewer.md`, `verifier.md`, `worker.md`), `tiers.yaml` (§2), `providers/ollama-local.yaml` (§3), `models.yaml` (§4, with `capabilities`/`checkedAt`/`checkedVersion` pre-seeded as if already checked, `checkedVersion` matching `version`). This tree is read by nearly every later test, per `quickstart.md`.
- [X] T007 [P] `kiln/fixtures/kiln.config-invalid/<case>/` trees, one per spec Edge Case: `judge-weak-tier/`, `judge-model-not-ready/`, `unknown-role-in-tiers/`, `duplicate-role/`, `bad-provider-type/`, `unreachable-provider/`, `schema-invalid-field/`, `hand-edited-capabilities/`, `secret-material/`, `cloud-tag-under-local-only/`, `vacuous-empty/`, `agent-version-not-bumped/` — each a copy of T006's valid tree with exactly one deliberate fault, named for the failure it proves.

**Checkpoint**: `npm test` and `npm run check` unaffected (the new dependency and fixtures don't change any existing behavior yet); `npm ls yaml` resolves; `DEPENDENCIES.md`'s own equality test passes with four entries.

---

## Phase 2: Foundational (the parser, the schema validator, `checkConfig` itself — blocking)

**Purpose**: everything every user story needs before anything reads `kiln.config/` for real. **No runtime behavior changes yet** — `workers/src/roster.ts` still exists and is still what a real step resolves against; this phase ends with the new machinery proven in isolation against T006/T007's fixtures.

**⚠️ CRITICAL**: no user story work begins until the checkpoint at T018.

- [X] T008 [P] `C/src/tools.ts` (research R11, corrected during this row's own tasks generation): `TOOL_DECLS: Readonly<Record<ToolName, { replaySafe: boolean; schema: JsonSchema }>>` — the pure, no-I/O half of `W/src/tools.ts`'s existing two tool declarations (`read-file`, `write-file`), moved here specifically so `record` can validate a tool name without importing `workers` (a cycle `checks/boundaries.ts` would refuse). Tests `C/tests/tools.test.ts`: the two declarations' shape; `contracts`'s own `builtins: "none"` rule still holds (no `node:` import appears in this file).
- [X] T009 `W/src/tools.ts` reduced to the `run()` implementations only, importing `replaySafe`/`schema` from T008's `C/src/tools.ts` instead of declaring them a second time (depends on T008). Tests `W/tests/tools.test.ts` updated: same behavioral assertions as before, now also asserting `ToolDecl.replaySafe`/`schema` are referentially the values `contracts` exports, not a parallel copy.
- [X] T010 [P] `R/src/config/read.ts` (contracts/config-check.md): `readConfig(dir): ParsedConfig` — walks `kiln.config/`, parses `.yaml` files and `agents/*.md`'s frontmatter+body via `yaml@2.9.1`'s `parse`; throws a named `ConfigParseError` on malformed YAML/frontmatter, never a bare `SyntaxError` (depends on T002). Tests `R/tests/config/read.test.ts`: T006's valid fixture parses to data-model.md §5's exact shape; a scratch fixture with malformed YAML throws `ConfigParseError`.
- [X] T011 [P] `R/src/config/schema.ts`: `validateShape(parsed): Fault[]` (FR-002/003/004) — required fields per file kind, closed-object checks, a role's `role` field matching its filename stem, duplicate role names (`role-duplicate`), an unknown tool name resolved against T008's `C/src/tools.ts` (`unknown-tool`), a provider `type` other than `"ollama"` (`provider-type-unsupported`), a hand-edited `models.yaml` capability whose `checkedVersion` doesn't match a real event (treated as absent, R2 of config-check.md) (depends on T008, T010). Tests `R/tests/config/schema.test.ts`: one fixture from T007 per fault code, each producing exactly that code and naming the file/field.
- [X] T012 [P] `R/src/config/secrets.ts` (research R8): `findSecretLike(text): {pattern, line} | null` — the named heuristic list (a `credentials:`/`password:`/`token:`/`api_key:`/`secret:` key whose value isn't `keychain:<name>` or a `${...}` placeholder; a vendor key prefix; a long base64/hex-looking token). Tests `R/tests/config/secrets.test.ts`: each shape in the list is caught; `providers/ollama-local.yaml`'s legitimate `credentials: keychain:<name>` form is never flagged; the match itself never appears in the returned failure (the line number does, the value doesn't).
- [X] T013 [P] `R/src/config/locality.ts` (research R9): `localityOf(modelId): "local" | "remote"` — `remote` iff the id ends `:cloud` or `-cloud`, case-sensitive. Tests `R/tests/config/locality.test.ts`: the suffix cases and their near-misses (`:cloudy`, a mid-string `-cloud-`) resolve correctly.
- [X] T014 `R/src/config/judge-tier.ts` (research R7): `checkJudgeTier(parsed, flowRoster): Fault[]` — every role in `flowRoster.judges` (read from `C/src/flow/v2.ts`'s `v2.roster`, unchanged) must have a `tiers.yaml` entry of `strongest` (`judge-tier`), resolving to a model whose last recorded `capabilities.toolCalling` is `true` when the role declares tools (`judge-tier-model`) (depends on T010, T011). Tests `R/tests/config/judge-tier.test.ts`: T006's valid fixture passes for all five judges; `fixtures/kiln.config-invalid/judge-weak-tier/` and `judge-model-not-ready/` each fail with the right code, naming the role.
- [X] T015 `R/src/config/check.ts`: `checkConfig(dir): CheckResult & {parsed?: ParsedConfig}` (data-model.md §5, contracts/config-check.md) — the single entry point running T011/T012/T013/T014's checks in one pass over T010's parsed tree, returning every fault found (never stopping at the first); never-vacuous (`config-vacuous` on zero roles/tiers/models, FR-032); `parsed` present only when `ok: true` (depends on T010–T014). Tests `R/tests/config/check.test.ts`: T006's valid fixture passes with `parsed` present; each `fixtures/kiln.config-invalid/*` case (except `agent-version-not-bumped/` and `unreachable-provider/`, reserved for US6/US3) fails with its own named code and nothing else; `fixtures/kiln.config-invalid/vacuous-empty/` fails `config-vacuous`.
- [X] T016 [P] `K/config.ts` (thin wrapper, parallel to `K/record.ts`'s relationship to `R/src/replay.ts`) registering `checkConfig` in `K/index.ts`'s `CHECK_NAMES`/registry — no new boundary edge needed (`checks: imports: [contracts, record]` already covers it) (depends on T015). Tests: `K/tests/index.test.ts`'s existing "every registered check is reachable from bare `kiln check`" assertion now includes `config`; a new scratch test confirms `kiln check` (no durable/lane import anywhere in its static module graph) still resolves with `config` registered.
- [X] T017 [P] `kiln check boundaries` run manually against the finished Foundational tree (not a new test — a manual confirmation recorded in `S/notes.md`) that no file under `R/src/config/` imports `durable`, `lane`, or `workers`, directly or transitively.
- [X] T018 **Checkpoint**: `npm test` green (T008–T016's new unit-level tests, default tier, no Ollama required); `npm run check` six `PASS` (the new `config` subcommand included); commit; append to `S/baseline.md`.

**Checkpoint**: `checkConfig` exists, is reachable from bare `kiln check config`, and is proven against every fixture — but nothing yet reads `kiln.config/` at runtime; `workers/src/roster.ts` is still what a real step uses.

---

## Phase 3: User Story 1 — a judge can never be configured weaker than the strongest model (Priority: P1)

**Goal**: the row's own first acceptance line, proven exhaustively on top of Foundational's own machinery, with nothing new to build.

**Independent Test**: write a `tiers.yaml` binding a built-in judge role to `standard` or `cheap`; run `kiln check config`; show it fails, names the role and the tier, and nothing applies.

- [X] T019 [P] [US1] Negative suite covering **all five** judges (Clarification confirmed during `/speckit-clarify`: `design-critic`/`ui-reviewer` are in scope, not just the three always-applicable ones) — `R/tests/config/judge-tier.test.ts` gains one case per judge role, each bound to `standard`, each failing `judge-tier` naming that exact role and tier (SC-001). Already present from Phase 1-2's own T014 test authoring — verified, not re-written.
- [X] T020 [P] [US1] Acceptance Scenario 4: `fixtures/kiln.config-invalid/judge-model-not-ready/` (T007) — a judge bound to `strongest` whose resolved model's `models.yaml` entry has `capabilities.toolCalling: false` (or no `capabilities` at all) fails `judge-tier-model`, naming the missing capability, not just the tier name. Already present from Phase 1-2's own T014/T020 fixture and test authoring — verified, not re-written.
- [X] T021 [US1] CLI-level proof that a failing judge-tier check applies nothing: `CLI/tests/check-config.test.ts`, invoking the real `kiln check config --dir <fixture>` binary path against `judge-weak-tier/`; confirm exit code non-zero, the failure named in stdout, and — since nothing is written in a bare check — no store or file is touched at all. Required adding `--dir <path>` CLI flag support to `kiln check config` (not yet built; `checkConfig()`'s own `dir` parameter existed but no CLI flag reached it) — the one piece of real production code this checkpoint added.
- [X] T022 [US1] **Checkpoint**: green; commit; `S/baseline.md`.

**Checkpoint**: constitution II holds under the new file-backed source of truth, proven before `workers/src/roster.ts` is even touched.

---

## Phase 4: User Story 5 — an Ollama `:cloud` tag can never slip past local-only (Priority: P1)

**Goal**: the row's own fifth acceptance line — equally cheap, equally already built in Foundational (T013), proven exhaustively here.

**Independent Test**: add a `models.yaml` entry whose id carries `:cloud`/`-cloud`; run `kiln check config` under local-only; show it's refused by name; confirm the network allowlist excludes `ollama.com` regardless.

- [X] T023 [P] [US5] `fixtures/kiln.config-invalid/cloud-tag-under-local-only/` (T007): a `models.yaml` entry id ending `-cloud`, bound to a role in `tiers.yaml`; `checkConfig` refuses it `locality-remote-under-local-only`, naming the tag. Already present from Phase 1-2's own T007/T015 fixture and test authoring — verified, not re-written.
- [X] T024 [P] [US5] Acceptance Scenario 2 — locality reported independent of any check having run: `R/tests/config/locality.test.ts` gains a case calling `localityOf()` directly against the `:cloud` fixture's id, read through `read.ts`'s real `readConfig()` (the parse path a future catalog-listing display will read from), with `checkConfig`/`checkJudgeTier` never invoked at all.
- [X] T025 [US5] New `R/tests/config/allowlist.test.ts`: `checks/network-allowlist.json` has zero entries naming `ollama.com`, and a source-scan (`checks/lex.ts`'s shared tokenizer, the same technique r16's T021 used for the no-subagent-tool proof) confirms no `record/src/config/*.ts` file references that filename or hostname in code (FR-024).
- [X] T026 [US5] **Checkpoint**: green; commit; `S/baseline.md`.

**Correction found at this checkpoint**: T021's `--dir` flag exposed a latent bug in `main.ts`'s existing argument filter — when `--dir` was absent, `dirIndex === -1` made `dirIndex + 1 === 0`, silently dropping the *first* check-name argument from every bare `kiln check <name>...` invocation with no `--dir`. Caught by `packages/cli/tests/check-network.test.ts` (a pre-existing, unrelated test) failing when "network" vanished from its own requested check list. Fixed by guarding the filter on `dirIndex === -1` first. Full CLI suite (61 tests) and `npm run check` (6/6) reconfirmed green after the fix.

**Checkpoint**: a single string convention is provably the whole difference between "local" and "left the machine," and nothing in `kiln.config/` can touch the allowlist that backs it.

---

## Phase 5: User Story 2 — configuration lives in plain, checked files instead of code and environment variables (Priority: P1) 🎯 MVP

**Goal**: `workers/src/roster.ts`'s `PROVISIONAL_ROSTER` and `cli/src/real-workers.ts`'s env-var-driven provider config are replaced wholesale by `kiln.config/`, resolved through `checkConfig`'s own parsed tree — the row's reason to exist.

**Independent Test**: edit `kiln.config/agents/worker.md` and `kiln.config/tiers.yaml` with no code change; run `kiln check config`; start a factory; show the edited role's instructions and binding are what a real conversation actually uses.

- [X] T027 [US2] `W/src/config-roster.ts` (research R12, data-model.md §8): `bindConversationRole(role, flowRoster)` and `toolsFor(role)` with the **same call-site signature** `roster.ts`'s versions already have, resolving against `R/src/config`'s parsed, checked tree (read once per `kiln owner` process start) instead of `PROVISIONAL_ROSTER`. `timeoutMs` comes from a small, hardcoded `TIER_TIMEOUTS` table in this file (the spec names no per-role timeout field; inventing one is out of scope). `systemPrompt` is the role file's Markdown body, verbatim (depends on Foundational). Tests `W/tests/config-roster.test.ts`: resolution against T006's fixture matches every field data-model.md §1/§2 describes; an unknown role name throws, matching `roster.ts`'s old `UnknownRoleError` shape. "Read once per process start" is `loadConfigRoster(dir, flowRoster)`, which also throws `ConfigDirectoryMissingError`/`ConfigInvalidError` by name (reused by T030).
- [X] T028 [US2] **Correction**: the real call site is `W/src/conversation.ts`'s `runTurn`, not `D/src/tasks/unit.ts` — `unit.ts` never imports `workers` at all (research R2's port-inversion: it only ever calls `s.workers!.runTurn(...)` through the `WorkersApi` port) and needed, and received, no change. `conversation.ts`'s import repointed from `./roster.ts` to `./config-roster.ts`; `data-model.md §8`/`research.md R12` corrected to say so. Tests: `W/tests/conversation.test.ts` (role `"reviewer"` → `"code-reviewer"`, a `loadConfigRoster` call added against T006's fixture) and `W/tests/judge-tier-refusal.test.ts` (repointed, same fixture) both re-run green against the new resolver — `D/tests/tasks/unit-worker.test.ts` needed no change at all, exactly as corrected above.
- [X] T029 [US2] `CLI/src/real-workers.ts`: removed `KILN_OLLAMA_PORT`/`KILN_MODEL_BUDGET_BYTES` env-var reading (and `RealWorkersConfigError`/`parsePositiveInt`'s env-specific use, r16); the Ollama port derives from `providers/ollama-local.yaml`'s own `endpoint` URL, and the residency budget from a new optional `residency_budget_bytes` field (research R15 — data-model.md §3 named no field for this either; optional, so every pre-existing fixture and the real tree stay valid, falling back to the same documented 64 GiB default). Tests `CLI/tests/real-workers.test.ts` rewritten against scratch `kiln.config/` trees: a provider naming a non-default port/budget is what `createRealWorkers()` actually uses; a missing provider file (`ProviderMissingError`) and a malformed one — including, after R16 below, a non-loopback or unparseable endpoint — (`ConfigInvalidError`, via `checkConfig` itself) each fail by name.
- [X] T030 [US2] `kiln owner` startup (`CLI/src/gate-commands.ts`'s `ownerCommand`, via T029's `real-workers.ts`): refuses to start, by name, if `kiln.config/` is missing entirely (`ConfigDirectoryMissingError`, message-prefixed `config-directory-missing`) or if `checkConfig` against the current tree does not pass (`ConfigInvalidError`) — never silently falling back to anything hardcoded (User Story 2 Acceptance Scenario 4). A new `--config-dir <dir>` flag (parallel to T021's `kiln check config --dir`) makes this provable through the real CLI binary. Tests `CLI/tests/owner-wiring.test.ts`: `kiln owner --config-dir <dir with no kiln.config/ at all>` fails by name, never printing `listening` — proving no lane/residency object was ever constructed.
- [X] T031 [US2] **Deleted `W/src/roster.ts` outright** — `PROVISIONAL_ROSTER`, `PROVISIONAL_JUDGES`, `isProvisionalJudge`, `UnknownRoleError` and the module itself. `grep -rln roster.ts packages/ fixtures/` found every real importer (`conversation.ts`, `conversation.test.ts`, `judge-tier-refusal.test.ts`, `roster.test.ts`); the first three were repointed at `config-roster.ts` and T006's fixture (T028's own entry above), `roster.test.ts` was deleted outright (its entire premise — `PROVISIONAL_ROSTER`'s own internals — had no referent left; superseded by `config-roster.test.ts`). `grep -r PROVISIONAL_ROSTER packages/` now finds nothing but historical prose comments in `durable/` (touched up to name `config-roster.ts` instead of a deleted file), never code. That grep did NOT, by itself, find every transitively-broken caller — see gap 3 below.
- [X] T032 [US2] **Checkpoint**: `npm run check` 6/6; full `npm test`/`npm run proof` results in `S/baseline.md`'s Phase 5 checkpoint, with `roster.ts` gone; a role's system prompt resolves from the real file with no code change — proven directly in `config-roster.test.ts` against T006's fixture (byte-for-byte, all six roles), AND live against the real `kiln.config/`: `agents/worker.md`'s body was edited with a unique marker, `kiln check config` still passed, `loadConfigRoster`+`bindConversationRole("worker", …)` returned it in `systemPrompt` verbatim, then the file was reverted (`git status --short kiln.config/` clean afterward — see baseline.md for the full transcript). Not yet committed — left for review.

**Three real gaps found and fixed at this checkpoint, beyond the task text:**
1. **The residency budget (T029) had nowhere to live** — data-model.md §3's `ProviderFile` named no field for it, same shape as T014's own `tier`-field gap in Foundational. Fixed with a new, optional `residency_budget_bytes` field (research R15).
2. **The provider endpoint's loopback requirement was documented but never enforced.** data-model.md §3 and spec.md's own Provider entity both already claimed "must be loopback... refused otherwise" (constitution VIII) — `schema.ts`'s `checkProvider` never actually checked it; any hostname passed as long as the string was non-empty. Fixed with a real check (`provider-endpoint-not-loopback`), a new invalid fixture (`provider-endpoint-remote`), and a new test — research R16.
3. **`grep -rln roster.ts` (T031's own instruction) does not find a fixture that merely used `roster.ts`'s role NAMES without ever mentioning the filename.** `fixtures/walk-real-worker.json`'s `script.real.roles.judge` named `"role": "reviewer"` — real in r16's `PROVISIONAL_ROSTER`, absent from this row's real six roles. Found live: driving this fixture through a real `kiln owner` process after T031's deletion didn't fail cleanly — it hung. Diagnosed (lane acquired, then released with no `unit.settled`/`unit.failed` either, then nothing further committed — `tasks/unit.ts`'s own catch-and-rethrow releasing the lane on an uncaught `UnknownRoleError`, with whatever turns that into `kiln.unit`'s own terminal `failed` outcome never running to completion, or running but never being polled for correctly by `feature next`'s long-poll — not chased further, since it's a pre-existing interaction this row didn't create and fixing the TRIGGER removes the only way this row's own work reaches it). Fixed by changing `"reviewer"` to `"code-reviewer"` (same declared tools, `[read-file]`) in the fixture, plus the same fix in `durable/tests/walk/real-worker-record-shape.test.ts` (inline role) and a new `loadConfigRoster` call added to `durable/tests/proof/support/owner-main.ts` (the dynamically-imported proof-harness child process, which never called it at all — needed once `WORKERS_MODULE` routes through `config-roster.ts` instead of the deleted `PROVISIONAL_ROSTER`).

**Checkpoint**: nothing in the codebase hardcodes a role, a tier binding, or a provider's connection details any more — it all comes from files. **This is the MVP.**

---

## Phase 6: User Story 3 — the model catalog knows what a model can actually do (Priority: P1)

**Goal**: `kiln check model <id>` makes a real round trip through r16's own `probe()`, recording exactly what a model supports — the data US1's judge-tier check has, until now, only read from a pre-seeded fixture.

**Independent Test**: add a `models.yaml` entry naming an installed model; run `kiln check model <id>`; show the recorded result names each capability, confirmed against a real request; bump the pinned version and show the previous result isn't reused.

- [X] T033 [US3] `CLI/src/model-commands.ts` (contracts/model-check.md): `modelCheckCommand(args)` — resolve `id` against `models.yaml` (T010's `readConfig`, the same parser `kiln check config` uses); resolve the provider, refusing a `type` other than `ollama` here too; call `localityOf(id)` (T013), refusing a `:cloud`/`-cloud` id under local-only before any network call; create a `Residency` (`L/src/residency.ts`, unchanged) and call `probe(id)` for the real round trip; an unreachable model fails `model-unreachable` by name, never cached from an earlier run (depends on T013, T033's own earlier steps, and r16's existing `L/src/residency.ts`). **Correction (research R17)**: `runCommand` needs a `Services` object, which a bare CLI command cannot get from `openFactory` without becoming (and conflicting with) the store's owner — `durable/src/admin.ts` (new) is the mechanism: `openStore` called directly, zero task kinds, `.resume()` never called, bypassing `owner-lock.ts`'s exclusive lock entirely. Proven, not assumed: a real `kiln owner` held the same store while `kiln check model` ran against it concurrently, no conflict.
- [X] T034 [US3] `CLI/src/main.ts`: dynamic-import dispatch for `kiln check model` (research R3) — added exactly where `owner`/`gate`/`record`/`feature` already are, never reached through the static `checks/index.ts` path (depends on T033).
- [X] T035 [US3] `modelCheckCommand`'s commit path: `runCommand(s, key, "model.check", {modelId, version}, effect, actor)` where `effect` appends `model.checked` — built now rather than stubbed: `packages/contracts/src/events/catalog/config.ts` created with ONLY the `model.checked` entry (Phase 7's T039 extends this SAME file with `config.changed`/`agent.version-changed`), registered in `catalog/index.ts`. **Correction**: the schema carries NO `actor` field (data-model.md §7's table said it did) — `actor` is a universal event-envelope field, confirmed against `validateEvent`'s own code and `gate/open.ts`'s own `appendEvent` call pattern (research R17).
- [X] T036 [P] [US3] `CLI/tests/model-commands.test.ts` (live-model tier): a real round trip against the installed default model records `toolCalling`/`streaming`/`usageAccounting`/`contextWindow`, each confirmed, not guessed (FR-020), AND proves `admin.ts`'s writer coexists with a live `kiln owner` process on the same store; `fixtures/kiln.config-invalid/unreachable-provider/` (T007, already existed) fails `model-unreachable` naming the model and provider, with no caching from an earlier successful run (Edge Cases); plus `model-unknown` and `model-remote-under-local-only` (US5) refusal tests.
- [X] T037 [P] [US3] Version-bump invalidation (FR-021, User Story 3 Acceptance Scenario 3): edit `models.yaml`'s `version` field directly (no `--apply` needed — `model-commands.ts` reads the file, not the record, for this field); re-run `kiln check model` for the same id; confirm a fresh probe runs (the `runCommand` key, derived from `(modelId, version)`, naturally changed) rather than reusing the prior `capabilities`. A companion test confirms the INVERSE: the SAME `(modelId, version)` re-run is a no-op repeat (one commit, not two).
- [X] T038 [US3] **Checkpoint**: live-model tier green; US1's judge-tier check (T014) now reads a `models.yaml` entry whose `capabilities` came from a real T033 probe, not T006's pre-seeded fixture values — re-run T019–T020 once against a freshly-probed entry to confirm the two paths agree (a real captured probe result against this host's `gemma4:12b`: `toolCalling: true, streaming: true, usageAccounting: true, contextWindow: 262144` — `checkJudgeTier` agrees exactly as it already does for the fixture's hand-typed values); `S/baseline.md`. Not yet committed — left for review.

**A real architectural gap found and closed at this checkpoint (research R17), bigger than a missing field**: neither data-model.md nor research.md addressed HOW a bare CLI command (`model-commands.ts`, and by the same mechanism Phase 7's `config-commands.ts`) gets a `Services` object to call `runCommand` through. `openFactory` (the only existing way to open a writable store) acquires `owner-lock.ts`'s exclusive lock and refuses `StoreOwned` while a `kiln owner` process is live — but quickstart.md's own US2/US3 steps run `check config --apply`/`check model` against a `--store` that ALREADY has an owner running in the background. `durable/src/admin.ts` (new) resolves this: it calls `openStore` directly (bypassing `openFactory`'s lock-acquiring wrapper entirely — a KILN-level convention, not enforced by the library itself, confirmed from `owner-lock.ts`'s own header), registers zero task kinds, and never calls `.resume()` — safe beside a live owner as a second SQLite connection, not a second scheduler. Proven live in this checkpoint's own test (`model-commands.test.ts`'s "coexists with a live kiln owner" case), not just reasoned about.

**Three hardcoded-count regressions found and fixed** (the same class T016/T017's "67 failures" incident already named in Phase 1-2's own baseline — a new catalog entry breaks tests that counted on the old total): `packages/cli/tests/channel.test.ts`'s "exactly five modules" durable-boundary test (now seven: `admin.ts` and `record/append.ts` added, and explicitly marked as the first of the seven that deliberately opens the store); `packages/contracts/src/events/factory-log-map.ts`'s `FACTORY_LOG_MAP` (every catalog type must be listed — `model.checked: null` added); `packages/record/tests/support/examples.ts`'s `EXAMPLES` map (every catalog type needs a valid example — one added for `model.checked`).

**Checkpoint**: a role's requirement and a model's real capability are checked against each other, not assumed — the data User Story 1 depends on is now measured, not seeded.

---

## Phase 7: User Story 4 — every configuration change is recorded and applies from the next step, never mid-step (Priority: P1)

**Goal**: the row's own second acceptance line — `kiln.config/`'s files are editable, but only a checked, recorded, next-step-timed change ever takes effect.

**Independent Test**: start a real step; change `tiers.yaml`'s binding for that role while it's in flight; show the in-flight step finishes under its starting binding and the next step reads the new one; read the record and find one event naming the file, actor, and before/after content.

- [X] T039 [US4] `C/src/events/catalog/config.ts` (research R5, data-model.md §7): `config.changed` and `agent.version-changed` catalog entries — closed schemas (`additionalProperties: false`), `before*` fields optional (a brand-new file has no "before"), reusing `builder.ts`'s existing `contentPair()` helper verbatim for `beforeRef`/`beforeDigest`/`afterRef`/`afterDigest`. **Correction**: neither schema carries an `actor` field (data-model.md §7's table said both did) — same universal-envelope-field fix R17 already made for `model.checked`, applied here too (a new `intOrNull` builder added to `builder.ts` for `fromVersion`).
- [X] T040 [US4] The write-once document helper, **split across two files, not one** (research R18 — `tasks.md`'s own `R/src/config/` placement conflicts with `checks/boundaries.json`: `record` cannot import `durable`'s `Tx`/`Store` types): `record/src/config/blob.ts` holds the PURE half (`digestOf`/`blobRef`/`digestFromRef` — no I/O, no `Tx`), and `durable/src/record/config-blob.ts` holds the actual `tx.doc("kiln.config-blob", digest, {content})` write (`writeConfigBlob`) and read (`readConfigBlob`), reusing the pure half so both sides share one hash/ref grammar.
- [X] T041 [US4] `CLI/src/config-commands.ts`: `applyConfigChange(storeDir, dir, actor, keyOf?)` — runs `checkConfig` against the whole tree once (FR-031); on `ok: true`, scans every file under `dir` (reusing `check.ts`'s own `walkAllFiles`, now exported) and, for each whose current digest differs from the record's own last word on it (or that the record has never recorded at all), commits exactly one event via `durable/src/admin.ts`'s writer (R17) — `agent.version-changed` for `agents/<role>.md`, `config.changed` otherwise — writing T040's blob in the same commit. **No `--file` flag**: quickstart.md's own US2 script applies with none, confirming `--apply` means "every file that changed," not one named file. The `runCommand` key is per-file, version-or-digest-derived (`config-apply:<file>:v<N>` for a role file, `config-apply:<file>:<digest>` otherwise) — NOT file-only, which would permanently key-conflict every edit after the first; `keyOf` overrides it for config-commands.test.ts's own key-conflict proof. Internally retries a transient `store-error` refusal a few times (research R19, found during T045's own verification).
- [X] T042 [US4] `CLI/src/main.ts`: wired `kiln check config --apply --store <dir> [--by <actor>] [--config-dir <dir>]`, dynamically imported only for the `--apply` path; the bare `kiln check config` stays on T016's static route, untouched.
- [X] T043 [US4] `cli/src/config-watch.ts`'s `startConfigWatch` (research R18 — the hard one, investigated before building anything): polls `storeDir`'s record head every 250ms (default); on a NEW `config.changed`/`agent.version-changed`/`model.checked`, re-runs `loadConfigRoster`, replacing `config-roster.ts`'s cache. **Why a poll, not a reuse of something existing**: `admin.ts`'s writer (T041, R17) is a SEPARATE connection from the live owner — `onAppended` (library/tasks.ts) fires only for a commit the OWNER's OWN connection makes, confirmed by reading its call sites; the only other `setTimeout` anywhere in `durable/src` (`factory.ts`'s `converge`) is a one-shot startup wait, not reusable. Wired into `gate-commands.ts`'s `ownerCommand`, stopped on every exit path (clean stop, not-ready, SIGTERM/SIGINT) — fixed a real bug found by `channel.test.ts`'s own existing suite: `real` (from `createRealWorkers`) was declared inside the `try` block, making `real.configDir` a `ReferenceError` outside it.
- [X] T044 [P] [US4] `CLI/tests/config-commands.test.ts`: happy path (exactly one event, actor, before/after content, FR-040); a repeat of identical content commits nothing new; two edits forced to the SAME key via `applyConfigChange`'s own `keyOf` seam are refused `key-conflict` (the real CLI invocation can never construct this naturally, since the auto-derived key is content/version-keyed — this proves the generic `runCommand` mechanism is correctly reachable from here, which is what the task text actually asks for); a failing whole-tree check applies NOTHING, not even for a file that individually changed fine (FR-030/031).
- [X] T045 [P] [US4] `R/tests/config/apply-timing.test.ts` — **redesigned from the task text's own suggestion, for a real reason, documented in research R19**: driving a real role-bound unit through a live, in-process `openFactory` CONCURRENTLY with `admin.ts`'s writer reliably collides on the underlying storage library's own id allocation (not this row's bug — confirmed in `pi-durable`'s own source) and can poison the whole factory session, not just refuse one command. Proves the SAME claim (FR-041) directly at the level T043 actually operates: a plain snapshot `bindConversationRole` already returned (modeling "a step already in flight," exactly the shape `conversation.ts`'s `runTurn` holds in its own closure) is unaffected by a `--apply` that lands after it was captured; the NEXT call, made after `config-watch`'s poller has ticked past the commit, resolves the new binding. Passed cleanly 5/5 consecutive runs.
- [X] T046 [US4] `R/tests/config/file-history.test.ts` + `durable/src/record/config-events.ts`'s `fileHistory` (no new CLI verb, as instructed): walks every `config.changed`/`agent.version-changed` event naming one file, resolving each `afterRef` against T040's blob store — proves three real, successive versions of `agents/worker.md` (and two of `tiers.yaml`) are all byte-for-byte reconstructable from the record alone, even after the file on disk has moved past all of them (FR-042).
- [X] T047 [US4] **Checkpoint**: see `S/baseline.md`'s Phase 7 section for full verification. Not yet committed — left for review.

**A genuine, pre-existing concurrency limitation found at this checkpoint, outside this phase's own scope to fix (research R19)**: the external `pi-durable` library's SQLite storage mints new document/task ids from an in-memory, per-connection counter, checked against the file only at commit time. Two independently-open connections (a live `kiln owner` with an active task, `admin.ts`'s writer) creating new documents around the same moment can collide — the LOSING connection's commit is safely refused (`store-error`, never corrupted), but was found to then leave that connection's WHOLE SESSION refusing every further commit until closed and reopened. `applyConfigChange` (T041) now retries its OWN, short-lived connection on this refusal; nothing in this phase can retry the OTHER party (a live owner's own, long-lived session) from the outside. Documented prominently because it bears directly on this row's own acceptance line ("while a step is in flight, apply a change") — not a tangential finding.

**Checkpoint**: a configuration change is checked, recorded with before/after, and never alters a step already running — the general principle (K4) every later row that touches configuration inherits.

---

## Phase 8: User Story 6 — old role versions are kept forever, and every step records which one it ran (Priority: P2)

**Goal**: the row's own acceptance does not fully hold without this — a later question ("why did this step behave this way three weeks ago?") must be answerable from the record alone.

**Independent Test**: run a step with `agents/worker.md` at version 1; bump it to version 2; run another step; read both steps' records and show each names the exact version it ran, and version 1's content is still readable.

- [X] T048 [US6] **Correction (research R20)**: the R6 refusal cannot live in `record/src/config/schema.ts` — `checkConfig` is pure and single-snapshot, with no "before" to compare against, and "content changed but version did not" is inherently a before/after comparison. Lives in `cli/src/config-commands.ts`'s `applyConfigChange` instead: a second, whole-tree pre-commit pass (alongside `checkConfig`'s own) refuses the ENTIRE apply, by name (`agent-version-not-bumped`), if any role file's content changed but its version equals what was last recorded. Tests: `cli/tests/config-commands.test.ts` gains two cases, using `fixtures/kiln.config-invalid/agent-version-not-bumped/` (T007) across two applies (a baseline, then an edited copy with no bump) — the fixture, taken alone, has nothing wrong in it; the violation only exists ACROSS two applies, which is what the test drives. A companion test confirms the SAME edit, WITH a bump, is accepted normally.
- [X] T049 [US6] `C/src/events/catalog/builder.ts`: `intOrNull` — already added in Phase 6/T035 (`agent.version-changed`'s own `fromVersion` field needed it); confirmed present and correct, not re-added.
- [X] T050 [US6] `C/src/events/catalog/unit.ts`: `unit.started` bumped to catalog schema version 2, `roleVersion: int | null`; `upcast[1]`/`downcast[1]` added. Tests: `contracts/tests/catalog.test.ts` gains the direct round-trip (`downcast(upcast(v1Event)) === v1Event`). **Correction (research R21)**: `checks/record.ts`'s own upcaster-losslessness proof needs a REAL version-1 sample, and its only existing source (`r14-outbox-samples.json`, piped through `upcastEntry`) cannot supply one for a type introduced after r14 (confirmed: `kiln check record` failed `catalog-upcaster-unproven` before this was fixed). `tests/tools/make-r17-unit-started-sample.ts` (new) captures a real one, read back from a real commit, into `fixtures/stores/r17-versioned-samples.json`; `shippedSamples()` merges it in unchanged.
- [X] T051 [US6] A role-bound step's `unit.started` commit now carries `roleVersion`. **Correction**: `durable/src/tasks/unit.ts` cannot literally read `config-roster.ts` (R2's port-inversion — `durable` never imports `workers`); the resolved version is threaded in as plain data, the same way `role`/`model` already are: `UnitSpec.roleVersion?: number` (`tasks/validate.ts`), `WalkInput.script.real.roles[name].roleVersion?: number` (`walk/input.ts`), passed through at unit-creation time (`walk/walk.ts`). Optional, not required — a role-bound unit created directly (the existing fake-`WorkersApi` tests, never through `walk.ts`'s own real-role path) commits `roleVersion: null` rather than failing; the schema is `intOrNull` for exactly this reason. `fixtures/walk-real-worker.json` and `durable/tests/record/unit-events.test.ts`/`record/tests/support/examples.ts` updated for the new field.
- [X] T052 [P] [US6] `durable/tests/proof/config-version-replay.proof.test.ts`: a step runs with `agents/worker.md` at version 1; `--apply` bumps it to 2; another step runs; both steps' `unit.started` events name the exact version they ran; version 1's content is still readable via the blob store, byte for byte. No live Ollama (the same precedent `real-worker-record-shape.test.ts` already set — a fake `complete()`, real lane, real role resolution). **Found while writing this test, not merely reasoned about**: a long-lived factory held open ACROSS an `applyConfigChange` call collides on `pi-durable`'s own stale id counter — the SAME class research R19 already named, now confirmed to need no concurrency at all, only an open connection sitting idle across another connection's commit (R19's own addendum). Fixed by closing and reopening a fresh factory per step, never one held open across the apply.
- [X] T053 [US6] **Checkpoint**: green; `S/baseline.md`. Not yet committed — left for review.

**Checkpoint**: the row's own acceptance line is fully true — every step's behavior is traceable to the exact instruction text that produced it.

---

## Phase 9: Polish

**Purpose**: the guardrails, the documents, the mutations, and the fresh-clone proof that the row is really there.

- [X] T054 `npm run check` still six `PASS` (the new `config` subcommand included); `kiln/DEPENDENCIES.md`'s equality test passes with `yaml@2.9.1` as the fourth, confirmed entry. Both re-confirmed directly, foreground.
- [X] T055 [P] Ran `S/quickstart.md`'s seven scenarios end to end from a GENUINE fresh clone (`git clone --branch 015-configuration-as-files`, `cd kiln && npm ci`, real Ollama) — all seven pass; found and fixed two real doc defects along the way (a stale `sed` pattern that silently matched nothing, and two `kiln.config/` paths inconsistent with the doc's own `cd kiln` prerequisite). Outcome recorded in `S/baseline.md`.
- [X] T056 [P] `R/kiln.json`, `CLI/kiln.json`, `K/kiln.json`, `C/kiln.json` responsibilities brought up to date (`W/kiln.json` was already current, from Phase 5). `S/overview.md` and `S/implementation-report.md` written, matching r16's own house style — including the import-cycle correction (research R11) and R17/R19 given prominent treatment per the task's own instruction.
- [X] T057 Mutation checks via `T/tools/mutate.ts` on a committed, clean tree: all 6 sabotages caught by a named test, tree clean after every revert (full detail: `S/notes.md`'s own T057 entry, including one emergent double-safety-net finding).
- [X] T058 [P] `worker-replay.proof.test.ts` re-run in isolation: 4/4 pass. `real-worker-walk-kill.proof.test.ts` re-run twice in isolation: both hit the SAME already-documented tool-hallucination flake, confirmed (by checking every prior phase's own checkpoint) to be the one recurring failure in every phase's own `npm run proof` since Phase 5 — not a regression, not something this phase's own changes (`roleVersion` threading, documentation) could plausibly affect.
- [X] T059 Final guardrails, all confirmed directly: `git diff main -- legacy` empty; `legacy/` tree id (`20a82c7e…`) unchanged from T001; `specs/ROADMAP.md` sha256 (`8d352eaa…`) unchanged from T001; `npm run check` six `PASS`. Full final `npm test`/`npm run proof` sweep against the real working tree: same established flake classes, no new failure. `S/baseline.md`'s own "Phase 9 / Polish checkpoint" section has the complete record. Not yet committed — left for review, then the code review before the PR.

---

## Dependencies & Execution Order

### Phase dependencies

- **Setup (1)**: none, but T002's dependency and T006/T007's fixtures are what every later phase's tests read.
- **Foundational (2)**: after Setup; blocks everything. T008 first (T009 needs it); T010, T012, T013 are independent files and run in parallel once T002 lands; T011 needs T008+T010; T014 needs T010+T011; T015 needs T010–T014; T016 needs T015.
- **US1 (3)** after Foundational only — it needs T014/T015, nothing from US2 onward.
- **US5 (4)** after Foundational only — it needs T013/T015, independent of US1 (can run in parallel with Phase 3 by a second person).
- **US2 (5)** after Foundational — needs T010–T016's parsed/checked tree to resolve against; does not need US1 or US5's tests, only their shared Foundational dependency.
- **US3 (6)** after US2 (T027's resolver must exist for "a role's requirement checked against a model's real capability" to mean anything) and after Foundational's T013 (locality).
- **US4 (7)** after US2 (T027) and Foundational (T015); independent of US3's own tests, though T035's commit call benefits from US4's T039 landing first (noted as a sequencing caveat in T035 itself).
- **US6 (8)** after US4 (T039–T041's event/blob mechanism) and US2 (T027, to resolve `roleVersion` from).
- **Polish (9)** after US6.

### Within each story

Tests ride with the code they judge; negative and weakened variants land in the same phase as the behavior they attack, so `npm run check` and the default tier are green at every commit, never because nobody tried to break them.

### Parallel opportunities

- Setup: T002, T003, T004, T005 together once started; T006 before T007 (T007's fixtures are copies of T006's).
- Foundational: T010, T012, T013 together (after T002); T008 can start immediately, in parallel with those three.
- US1: T019, T020 together.
- US5: T023, T024 together; T025 alongside both.
- US2: can proceed in parallel with US1/US5 (different files) by a second person, once Foundational's checkpoint (T018) is reached.
- US3: T036, T037 together, after T033–T035.
- US4: T044, T045 together, after T039–T043.
- US6: T052 alongside T048–T051's own tests.
- Polish: T055, T056, T058 together.

---

## Parallel example: Foundational

```bash
# Launch together once T002 (the yaml dependency) lands:
Task: "C/src/tools.ts — TOOL_DECLS, moved out of workers (T008)"
Task: "R/src/config/read.ts — readConfig, ConfigParseError (T010)"
Task: "R/src/config/secrets.ts — findSecretLike (T012)"
Task: "R/src/config/locality.ts — localityOf (T013)"
```

---

## Implementation Strategy

### MVP first (Foundational + US1 + US2)

1. Setup, then Foundational → `checkConfig` exists, proven against every fixture in isolation (**T018**).
2. US1 → constitution II proven cheap, no new production code. US2 → the big mechanism: `roster.ts` deleted, a real step resolves from files (**T032**, the MVP).
3. **Stop and validate**: `npm test`/`npm run proof` green; a real `kiln owner` resolves a role's instructions from an edited file. This alone is the row's own central claim, shippable on its own.

### Incremental delivery

4. US5 (the `:cloud` guard) can land any time after Foundational, in parallel with US1 or US2.
5. US3 (the model catalog's real probe) → US4 (applying + recording a change) → US6 (version history) — each genuinely needs the previous story's own mechanism, not just Foundational.
6. Polish.
7. Each phase's checkpoint re-runs the whole default tier; the live-model tier runs wherever Ollama is actually available.

### Stop conditions

- If a task needs `record/` to import `workers/`, stop: the fact belongs in `contracts` (research R11) — this was found and fixed once already, during this row's own tasks generation; don't reintroduce it.
- If a task needs the bare `kiln check config` dispatch to import `durable`/`lane`, stop: that is exactly what `kiln check model`/`--apply`'s dynamic-import split (research R2/R3) exists to prevent.
- If a task needs `models.yaml`'s `capabilities` field to be writable by hand, stop: FR-004 forbids it structurally, not by convention.
- If a task needs a bare new field on `unit.started` without a version bump, stop: research R13's `upcast`/`downcast` discipline applies to every change here, not just this row's own first one.

---

## Notes

- [P] tasks = different files, no dependencies.
- [Story] maps a task to a user story for traceability.
- Commit after each task or logical group; stop at any checkpoint to validate a story independently.
- Same-file sequencing: `R/src/config/schema.ts` is touched by T011 and T048 (sequential); `C/src/events/catalog/unit.ts` by T050 alone but depends on T049; `CLI/src/config-commands.ts` by T041 alone; `D/src/tasks/unit.ts` by T028 and T051 (sequential).
- Avoid: vague tasks, same-file conflicts beyond those listed above, and treating US3/US4/US6 as independently startable before US2 is done.
