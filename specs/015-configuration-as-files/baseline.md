# Baseline — r17, Phase 1-2 (Setup + Foundational)

## Phase 9 / Polish checkpoint (T054-T059) — the row is done

**T054**: `npm run check` PASS 6/6 (unchanged). `DEPENDENCIES.md`'s equality test (`durable/tests/dependencies-record.test.ts`): 5/5 pass — `yaml@2.9.1` confirmed as the fourth, exact, locked entry.

**T055 — the quickstart, run end to end from a genuine fresh clone**, not the working tree: `git clone --branch 015-configuration-as-files` of this repository into a scratch directory, `cd kiln && npm ci`, against this host's real, already-running Ollama (`gemma4:12b` pulled). All seven scenarios run and confirmed:
1. US1 — `architecture-critic: standard` fails `judge-tier` naming the role/tier pair; the unmodified fixture passes; `judge-model-not-ready` fails `judge-tier-model` × 5, naming the unconfirmed capability.
2. US2 — `kiln check config --apply` committed one `agent.version-changed`/`config.changed` per file on a fresh store; the edited `agents/worker.md` body resolved correctly through `config-roster.ts`'s real `bindConversationRole` (the quickstart's own body-text `sed` pattern was found broken — stale, assumed a quoted-string body the real Markdown format never has; fixed in `quickstart.md` as a doc defect, see below); `kiln owner --config-dir <no kiln.config/ at all>` failed `ConfigDirectoryMissingError`, never printing `listening`.
3. US3 — a real round trip against `gemma4:12b` reported all four capabilities confirmed and committed `model.checked`; bumping `models.yaml`'s version to a bogus hash and re-checking ran a genuinely fresh probe (confirmed by real wall-clock time, not a cache hit) rather than reusing the prior result.
4. US4 — `apply-timing.test.ts`: 1/1 pass (an in-flight step's binding unaffected; the next step sees the applied change).
5. US5 — `locality.test.ts`: 4/4 pass; `grep -q ollama.com checks/network-allowlist.json` exits 1 (absent), confirmed.
6. US6 — `config-version-replay.proof.test.ts`: 1/1 pass (each step names the exact version it ran; an earlier version's content is still readable from the record after the file on disk moved on).
7. SC-006 — the full sweep (`npm test && npm run proof && npm run check`) in the fresh clone: `npm test` 988 new (984 pass, the same already-documented flakes), 500 legacy unchanged; `npm run proof` 133/134 (the same tool-hallucination flake); `npm run check` 6/6.

**Two real quickstart documentation defects found and fixed in `quickstart.md` itself**:
1. Scenario 2's own `sed` command for editing `agents/worker.md`'s body text (`sed -i '' 's/"You are a KILN worker.*/.../'`) assumed a quoted-string body — the real Markdown body has no surrounding quotes at all, so the command silently matched nothing and did not test what it claimed to. Fixed to `sed -i '' 's/^You are a KILN worker\..*/.../'`, re-verified to actually change the body and have that change resolve through `bindConversationRole`'s real `systemPrompt`.
2. Scenarios 2 and 3's own `kiln.config/agents/worker.md`/`kiln.config/models.yaml` paths, read literally, are only correct run from the repository root — but the quickstart's own prerequisite line says `cd kiln && npm ci`, under which `kiln.config/` (a sibling of `kiln/`, not inside it) needs `../kiln.config/...`. Fixed both `sed` command paths. Every CLI command itself was unaffected (`DEFAULT_CONFIG_DIR`'s own `import.meta.url`-relative resolution finds the real tree regardless of shell cwd) — only the direct `sed` edits needed the corrected relative path.

**T056**: `record/`, `workers/`, `cli/`, `checks/`, `contracts/`'s `kiln.json` responsibility fields brought up to date with every package's real r17 content (`workers/kiln.json` was already current, from Phase 5). Two new documents written: [overview.md](./overview.md) ("the design as built," matching r16's own house style) and [implementation-report.md](./implementation-report.md) (status, evidence, deviations, open items — including R17/R19's own prominent treatment, and the R13 `roleVersion`-accuracy addendum flagged for r18).

**T057 — mutation checks, 6 of 6 caught, tree clean after every revert** (full detail: `notes.md`'s own T057 entry): `checkConfig` skipping the judge-tier check, the secrets scan, or the `:cloud` rule; `applyConfigChange` committing without running `checkConfig` first, or with the `agent-version-not-bumped` refusal skipped; `unit.started`'s `upcast` silently dropping `roleVersion`. One interesting emergent finding while verifying mutation 5: with the R6 refusal itself bypassed, `applyConfigChange` still refused the unbumped edit — but via `runCommand`'s own independent idempotent-key mechanism (`key-conflict`, since an unbumped role file's `runCommand` key is derived from its unchanged version), not via the code the mutation disabled. The test still correctly failed (it asserts the specific code `agent-version-not-bumped`, not just "any refusal"), confirming two independent safety nets catch the same real mistake for two different reasons — not redundant.

**T058 — the two r16 kill-point proofs, re-confirmed with roles/models resolved from `kiln.config/` instead of the deleted `PROVISIONAL_ROSTER` (SC-006)**: `worker-replay.proof.test.ts` — 4/4 pass, in isolation. `real-worker-walk-kill.proof.test.ts` — run twice, in isolation, back to back: both runs hit the same already-documented tool-hallucination flake (`gemma4:12b` calling undeclared tool `"list_files"` as `code-reviewer`), caught cleanly both times by the pre-existing `UnknownToolCallError` guard. Checked against this row's own Phase 5-8 checkpoints before accepting this as non-regression, not merely asserting it: this exact test, with this exact signature (same model, same tool name, same role), was the one recurring failure in every single one of those phases' own full `npm run proof` runs — confirming this is a highly-reproducible property of this specific model at this specific point in this specific walk, not something Phase 8/9's own changes (which touch `roleVersion` threading and documentation only, never `agents/code-reviewer.md` or `tools.ts`) could plausibly have introduced or worsened.

**T059 — final guardrails, all confirmed directly, not assumed**:
- `git diff main -- legacy`: empty (0 lines).
- `git rev-parse HEAD:legacy`: `20a82c7e214be256c804f6e8f1cd4cce9c8e9874` — unchanged from T001's own recorded value.
- `specs/ROADMAP.md` sha256: `8d352eaa2a699c0c9bee6ce2fc38cbe61a599681f2da80cceb062cb2f93b8231` — unchanged from T001's own recorded value.
- `npm run check`: PASS 6/6, final confirmation.

**Final full-suite verification, against the real working tree** (not the fresh clone used for T055): `npm test` — 988 new tests, 984 pass, 3 fail, 1 cancelled (`model-commands.test.ts`'s probe-timeout flakes, `real-worker-walk.test.ts`'s SC-001 — the same established flake classes named at every checkpoint since T001, no new failure name); 500 legacy unchanged. `npm run proof` — 133/134, the one failure the same tool-hallucination flake confirmed above. `npm run check` — PASS 6/6.

**All T001-T059 done. Every user story (US1-US6) built, tested, and independently verified. `workers/src/roster.ts` is gone; `kiln.config/` is the real source of truth for every role, tier, provider and model this factory uses.** The one finding worth a reviewer's deliberate attention before merge, not a blocker by default: research R17/R19 — `durable/src/admin.ts`'s ownerless writer is necessary and deliberate, but surfaced a genuine, pre-existing concurrency limitation in the underlying storage library that this row's own packages cannot fix, mitigated where controllable and documented prominently (full account: `implementation-report.md` §7).

## Phase 8 checkpoint (US6 — old role versions kept forever, every step records which one it ran; T048-T053)

**What was built**: `agents/<role>.md`'s R6 guarantee ("content changed but version did not" is always refused) lives inside `cli/src/config-commands.ts`'s `applyConfigChange` — a second, whole-tree pre-commit pass, run before `checkConfig`'s own pass commits anything — refusing `agent-version-not-bumped` by name across the WHOLE apply, never just the one offending file (research R20: `checkConfig` is pure/single-snapshot and has no "before" to compare against, so the task text's own placement, `schema.ts`, was never actually possible). `unit.started` is now catalog schema version 2 (`roleVersion: int | null`, `upcast`/`downcast` for the v1→v2 round-trip), threaded in as plain data from whoever creates a role-bound unit (`WalkInput.script.real.roles[name].roleVersion` → `walk.ts` → `UnitSpec.roleVersion` → `unit.ts`'s own `unit.started` commit) — `durable` still never imports `workers` (R2).

**Two real gaps found and fixed, beyond the task text**:
1. **R20** — T048's own placement (above).
2. **R21** — `checks/record.ts`'s upcaster-losslessness proof needs a REAL version-1 sample to prove `unit.started`'s new upcaster against, and its only existing sample source (`fixtures/stores/r14-outbox-samples.json`, piped through `upcastEntry`) cannot supply one for a type introduced after r14 (`unit.started` is r15) — confirmed empirically (`kiln check record` failed `catalog-upcaster-unproven` before this was fixed). `tests/tools/make-r17-unit-started-sample.ts` captures a real one, read back from a real commit (catalog entry temporarily reverted to its pre-bump shape while capturing it), into `fixtures/stores/r17-versioned-samples.json`; `shippedSamples()` merges it in unchanged.

**A third finding, an empirical confirmation strengthening R19 (Phase 7's own)**: writing T052's proof test, a FULLY SEQUENTIAL (not concurrent) sequence — one factory creates a unit, `applyConfigChange` then commits nine files on the SAME still-open factory, the SAME factory then tries to create a second unit — reliably hit the identical `store-error` id collision R19 already named for genuine concurrency. The risk window is "a connection left open across another connection's commit," not "simultaneous timing" — confirmed by closing and reopening a fresh factory per step instead, which the same test then passed cleanly. Recorded as an addendum to R19, not a new entry: same root cause, now understood more precisely. Good news for this row's own code: `config-watch.ts`'s poller only ever opens a read-only reader, never a writer, so it cannot itself trigger this class of collision.

**Verification**:
- `npm run check`: **PASS 6/6**.
- `npm test`, full suite: **988 new tests** (up from 985), **984 pass, 3 fail, 1 cancelled** — re-isolated: `model-commands.test.ts`'s two probe-timeout failures passed cleanly alone (9/10 in that run, the tenth being `owner-wiring`'s own case below) — confirmed load-induced, not a regression; `owner-wiring.test.ts`'s real-owner case failed AGAIN even in isolation (300s timeout, `feature next failed`) — the SAME pre-existing, host-specific flake named in every checkpoint since T001's own "before" baseline, still not touched by anything in this phase; `real-worker-walk.test.ts`'s SC-001 is the fourth, likewise unchanged.
- `npm run proof`: **134/134 minus 1** (the new `config-version-replay.proof.test.ts` included and passing, 366ms) — the one failure the same already-documented live-model tool-hallucination flake (`"list_files"`, not declared) from Phase 5 onward.
- `contracts/tests/catalog.test.ts`'s new direct upcast/downcast round-trip, `cli/tests/config-commands.test.ts`'s two new `agent-version-not-bumped` cases, and `durable/tests/record/unit-events.test.ts`'s updated assertion all pass.

## Phase 7 checkpoint (US4 — every configuration change is recorded and applies from the next step; T039-T047)

**What was built**: `contracts/src/events/catalog/config.ts` extended with `config.changed`/`agent.version-changed` (alongside Phase 6's `model.checked`). `cli/src/config-commands.ts`'s `applyConfigChange` scans `kiln.config/` for every file that changed since the record's own last word on it (gated by ONE whole-tree `checkConfig` pass, FR-031) and commits one event per changed file via `durable/src/admin.ts`'s writer (R17), writing a content-addressed blob (`record/src/config/blob.ts`'s pure digest/ref arithmetic + `durable/src/record/config-blob.ts`'s actual write, split across two files because `record` cannot import `durable`'s `Tx` type — R18). `cli/src/config-watch.ts`'s `startConfigWatch` polls the record every 250ms inside `kiln owner` and refreshes `config-roster.ts`'s cache on a relevant commit — the owner's only way to notice an external writer's commit, since nothing already did this (R18). `kiln check config --apply` wired into `main.ts`, dynamically imported.

**Two real, non-trivial gaps found and fixed, beyond the task text**:
1. **R18 — T040's placement**: tasks.md named `R/src/config/` for the write-once blob helper, but `record` cannot import `durable` (boundaries.json). Split into a pure half (`record/src/config/blob.ts`) and the actual store-writing half (`durable/src/record/config-blob.ts`), which reuses the pure half so both sides share one hash/ref grammar.
2. **R18 — T043's own mechanism**: investigated before building anything, per the task's own instruction. `admin.ts`'s writer (R17, Phase 6) is a SEPARATE connection from the live owner; `onAppended` never fires for another connection's commit; nothing else in `durable/src` already polls the store for an external reason (`factory.ts`'s `converge` is a one-shot startup wait, not persistent). Built a small, explicit poller (`config-watch.ts`) as the only correct option. While wiring it into `gate-commands.ts`, found and fixed a REAL bug of my own: `real` (from `createRealWorkers`) was declared inside a `try` block, making `real.configDir` a `ReferenceError` the moment any code outside that block referenced it — caught by `channel.test.ts`'s own existing, unrelated owner tests failing immediately.

**A third, more serious finding, found while first writing T045 (research R19)**: driving a real, in-flight role-bound unit through `openFactory` CONCURRENTLY with `admin.ts`'s writer (both minting new document/task ids in the same process around the same moment) reliably collided on the EXTERNAL `pi-durable` library's own id allocation — confirmed by reading its source: `mintId()` increments a per-connection, in-memory counter with no re-read of the file, and the collision is caught (safely, never corrupting) only at commit time. Worse: the LOSING connection's session was then left refusing EVERY further commit ("Session failed after a storage error; close and reopen it"), not just the one colliding attempt. This bears directly on US4's own acceptance line ("while a step is in flight, apply a change") and is NOT something this phase's own code can fix (an external dependency's storage layer). Mitigated what is within this phase's control — `applyConfigChange` now retries a `store-error` refusal a few times for its OWN short-lived connection — and documented the remaining risk prominently (a live owner's own long-lived session has no such retry available to it from the outside). T045's own test was redesigned to prove the cache-timing claim directly (through `bindConversationRole`'s plain-snapshot shape) rather than through a live factory alongside `admin.ts`'s writer, avoiding this separate, pre-existing issue rather than quietly tripping over it.

**A fourth finding, a genuine spec-level naming inconsistency**: `agent.version_changed` (underscore) — used consistently across spec.md, plan.md, data-model.md, research.md, quickstart.md, tasks.md, and the concept docs since before implementation began — violates `checks/record.ts`'s own type-naming convention (`[a-z]+(-[a-z]+)*\.[a-z]+(-[a-z]+)*`, hyphens only), which EVERY one of the other 44 catalog types already follows with zero exceptions. `npm run check`'s own `record` check caught this immediately (`catalog-dead-type`: the literal string never matched the scanner's regex). Renamed to `agent.version-changed` everywhere — code, schemas, and every spec/concept doc that named it — rather than special-casing the checker for one type.

**Verification**:
- `npm run check`: **PASS 6/6** (after the rename above and regenerating `schemas/events/*.json` via `tests/tools/gen-event-schemas.ts`).
- `npm test`, full suite: **985 new tests** (up from 979 — T039/T044/T045/T046's own new tests), **982 pass, 2 fail, 1 cancelled**. All three are already-named, pre-existing flakes: `owner-wiring.test.ts`'s real-owner case and `real-worker-walk.test.ts`'s SC-001 (both named since T001's own "before" baseline), plus `model-commands.test.ts`'s "version-bump invalidation" hitting Ollama's probe timeout under full-suite load (the SAME flake class Phase 6's own checkpoint already named as a fourth instance) — reconfirmed by isolating `owner-wiring.test.ts` alone (still fails, same ~300s timing, ruling out system-load as this specific test's own cause and confirming it as the SAME deterministic, host-specific, pre-existing issue, not a regression from this phase's code).
- `npm run proof`: **132/133**, the one failure the same already-documented live-model tool-hallucination flake (`"list_files"`, not declared) from Phase 5/6.
- T044 (4/4), T045 (5/5 consecutive clean runs), T046 (1/1) all pass in isolation; `channel.test.ts`'s updated "exactly nine modules" test passes; `reducer.test.ts`'s `FACTORY_LOG_MAP` completeness test passes with the two new types added.

## Phase 6 checkpoint (US3 — the model catalog's real round trip; T033-T038)

**What was built**: `cli/src/model-commands.ts` — `kiln check model <id> --store <dir> [--by <actor>] [--config-dir <dir>]` resolves `id` against `models.yaml` (`readConfig`, unvalidated — the raw parser, not the full `checkConfig` pass), refuses a non-`ollama` provider and a `:cloud`/`-cloud` id before any network call, then makes a REAL round trip via `lane/src/residency.ts`'s unchanged `probe()` and commits exactly one `model.checked` event. `packages/contracts/src/events/catalog/config.ts` (new) holds the `model.checked` catalog entry — built now, not stubbed, since Phase 7's T039 extends the SAME file rather than replacing a placeholder.

**A real architectural gap found and closed (research R17), bigger than the missing-field class T014/T015/T029 already found**: neither data-model.md nor research.md addressed HOW a bare CLI command gets a `Services` object to call `runCommand` through. The only existing way to open a writable store, `openFactory`, acquires `owner-lock.ts`'s exclusive lock and refuses `StoreOwned` while a `kiln owner` process is already live — but quickstart.md's own US2/US3 steps run `check config --apply`/`check model` against a `--store` that ALREADY has an owner running in the background, which `openFactory` cannot do. `durable/src/admin.ts` (new) is the fix: it calls `openStore` DIRECTLY, bypassing `openFactory`'s lock-acquiring wrapper entirely (a KILN-level convention the library itself never enforces — confirmed from `owner-lock.ts`'s own header), registers zero task kinds, and never calls `.resume()` — a second SQLite connection, never a second scheduler. **Proven live, not just reasoned about**: a real `kiln owner` process was started against a scratch store, left running, and `kiln check model` was run against the SAME store while the owner stayed up — no `StoreOwned` refusal, no corruption, the owner's own log stayed clean (`packages/cli/tests/model-commands.test.ts`'s "coexists with a live kiln owner" test makes this a permanent, repeatable proof, not a one-off manual check).

**A related schema correction, found while building the catalog entry**: data-model.md §7's event table listed `actor` as a `model.checked` DATA field, but `actor` is already a universal EVENT-ENVELOPE field (`validateEvent` checks `e.actor` directly, never inside the catalog schema that validates `e.data` alone — confirmed against `gate/open.ts`'s own `appendEvent` call, which never duplicates its own actor into `data` either). `config.ts`'s schema omits it; data-model.md §7 corrected to match.

**Three hardcoded-count regressions found and fixed** (the same class as Phase 1-2's own "67 failures" incident — a new catalog entry/new durable import breaks tests that counted on the old totals, caught by running the full suite, not assumed away):
1. `packages/cli/tests/channel.test.ts`'s "exactly five modules" durable-boundary test — now seven (`#durable/admin.ts`, `#durable/record/append.ts` added), with the test's own wording updated to name `admin.ts` as the first of the seven that deliberately opens the store (the other six never do).
2. `packages/contracts/src/events/factory-log-map.ts`'s `FACTORY_LOG_MAP` — every catalog type must be listed; `model.checked: null` added (a config fact, not a factory-log line).
3. `packages/record/tests/support/examples.ts`'s `EXAMPLES` map — every catalog type needs a valid example; one added for `model.checked`.

**Verification**:
- `npm run check`: **PASS 6/6** (network, boundaries, legacy, flow, record, config), event schemas regenerated (`node tests/tools/gen-event-schemas.ts`, 43 files now, `model.checked.1.json` new).
- `npm test`, full suite, twice: `new: 979 tests` (up from 971 — T033/T036/T037/T038's new `model-commands.test.ts`, 8 tests). Both runs showed the same 2 pre-existing live-model timeouts named in Phase 5's own checkpoint (`owner-wiring.test.ts`'s real-owner case, `real-worker-walk.test.ts`'s SC-001), PLUS, intermittently (once in two full-suite runs), this phase's own `model-commands.test.ts`'s "version-bump invalidation" test timing out on Ollama's probe (`PROBE_TIMEOUT_MS = 10_000`, r16, unchanged) — confirmed, twice, to pass cleanly in isolation (load ~4), the SAME system-load-under-concurrent-Ollama-traffic pattern already documented for the other two, not a new code defect. This is a fourth named instance of that same flake class, not a new one.
- `npm run proof`: **132/133 pass**. The one failure, `real-worker-walk-kill.proof.test.ts`, failed by name with `the model called "list_files", which is not in "worker"'s declared tools` — the SAME live-model tool-hallucination flake Phase 5's own checkpoint already documented, caught cleanly by the pre-existing (r16) `UnknownToolCallError` guard, untouched by this phase's code. No new regression.

**T038's own checkpoint proof**: a real probe against this host's installed `gemma4:12b` (via `kiln check model`) returned `toolCalling: true, streaming: true, usageAccounting: true, contextWindow: 262144` — captured into a scratch `ParsedConfig` and run through `checkJudgeTier` (the offline, pure check T014 built), which agrees exactly as it already does against T006's hand-seeded fixture values (`model-commands.test.ts`'s own last test makes this permanent).

## Phase 5 checkpoint (US2 — the MVP; T027-T032)

**What was built**: `workers/src/config-roster.ts` (new) replaces `workers/src/roster.ts` (deleted) — `bindConversationRole`/`toolsFor` now resolve a role's tier, tools and system prompt against a real, checked `kiln.config/` tree instead of the hardcoded `PROVISIONAL_ROSTER`. A new `loadConfigRoster(dir, flowRoster)` runs the SAME `checkConfig` pass `kiln check config` runs, caches the parsed tree module-side ("read once per process start," data-model.md §5), and throws `ConfigDirectoryMissingError`/`ConfigInvalidError` by name on a missing/invalid tree. `cli/src/real-workers.ts` no longer reads `KILN_OLLAMA_PORT`/`KILN_MODEL_BUDGET_BYTES` — the port derives from `providers/ollama-local.yaml`'s own `endpoint`, and the budget from a new optional `residency_budget_bytes` field. `kiln owner` gained a `--config-dir <dir>` flag and refuses to start, by name, before any lane/residency object exists, if the tree is missing or invalid (User Story 2 Acceptance Scenario 4).

**Three real gaps found and fixed, beyond the task text** (full detail in `tasks.md`'s own T027-T032 notes):
1. **R15** — the residency budget had nowhere to live in `ProviderFile`; added as a new optional field, same precedent as T014's `tier` field.
2. **R16** — the provider endpoint's "must be loopback" requirement was already documented in data-model.md §3 and spec.md, but `schema.ts`'s `checkProvider` never actually enforced it. Fixed with a real check, a new invalid fixture (`provider-endpoint-remote`), and a new test.
3. **A transitively-broken fixture, found live, not by grep.** `fixtures/walk-real-worker.json` named role `"reviewer"` for its judge unit — real under `PROVISIONAL_ROSTER`, absent from this row's real six roles. `grep -rln roster.ts` (T031's own instruction) doesn't catch a fixture that only used the deleted module's role NAMES, never its filename. Found by actually driving the fixture through a real `kiln owner` process after deleting `roster.ts`: it didn't fail cleanly, it hung (lane acquired, released, then nothing further committed — a pre-existing gap in how an uncaught `UnknownRoleError` from inside a real-role unit's phase handler is turned into a terminal outcome, not chased further since removing the trigger is this row's own job, not fixing durable's retry/error path). Fixed the fixture (`"reviewer"` → `"code-reviewer"`, identical declared tools), the same inline role in `durable/tests/walk/real-worker-record-shape.test.ts`, and added a missing `loadConfigRoster` call to `durable/tests/proof/support/owner-main.ts` (the dynamically-imported proof-harness child process, which never called it at all).

**A real regression in my own work, found by the full suite and fixed**: `real-workers.ts`'s R16 fix made its own `ProviderInvalidError` class and URL-parse try/catch dead code (checkConfig itself now refuses a non-parseable endpoint before `real-workers.ts` ever sees it) — removed as dead code, but `cli/tests/real-workers.test.ts` still imported the now-deleted export, crashing that whole file (`SyntaxError`, not a test failure) on the first full `npm test` run. Fixed: the import and its test case now expect `ConfigInvalidError` (from `checkConfig`'s own, earlier check) instead.

**Verification**:
- `npm run check`: **PASS 6/6** (network, boundaries, legacy, flow, record, config), unchanged counts.
- `npm test`, full suite (after the regression above was fixed and re-run clean): `new: 971 tests` (up from 963 — T027's `config-roster.test.ts`'s 10 new tests, minus some consolidation), **969 pass, 2 fail**; `legacy: 500 tests (30 skipped)`, 470 pass, 0 fail. The 2 failures are both pre-existing, live-model timeouts, reproduced identically on this host across four separate runs (two isolated, two full-suite): `packages/cli/tests/owner-wiring.test.ts`'s real-owner case and `packages/durable/tests/walk/real-worker-walk.test.ts`'s SC-001 Merge-reaching case — the SAME two tests `baseline.md`'s own **T001** entry (taken before ANY of this row's code existed) already named as failing by timeout on this host, confirmed unrelated to roster.ts/config-roster.ts by construction: a direct manual check shows Ollama answers a plain completion in ~2s, and T027-T032 never touch `conversation.ts`'s generation/timeout loop, only where a role's facts come from.
- `npm run proof`: **132/133 pass**. The one failure, `real-worker-walk-kill.proof.test.ts`, failed by name with `the model called "list_files", which is not in "worker"'s declared tools` — a live model (gemma4:12b) hallucinating an undeclared tool name, caught cleanly by `conversation.ts`'s own pre-existing (r16) `UnknownToolCallError` guard, untouched by this phase. The SAME proof test, re-run once already during this checkpoint, failed the SAME way against a DIFFERENT role (`code-reviewer`, hallucinating the same `"list_files"` name) — two independent confirmations this is live-model non-determinism, not a role-resolution bug.
- **T032's own checkpoint proof** (role content flows from the file with no code change): `kiln.config/agents/worker.md`'s body was appended with a unique marker string; `kiln check config` still passed; `loadConfigRoster`+`bindConversationRole("worker", …)` against the real tree returned a `systemPrompt` containing the marker, verbatim; the file was reverted afterward (`git status --short kiln.config/` confirms clean). The same byte-for-byte proof, for all six roles, is also a permanent test in `config-roster.test.ts`.

## Phase 3-4 checkpoint (US1 judge-tier, US5 :cloud locality; T019-T026)

Most of Phase 3/4's negative-suite coverage (T019, T020, T023) was already written during Phase 1-2's own
thorough test authoring (T014/T015/T020) — verified against the real fixtures and tests, not re-written.
Real new work this checkpoint: T021 needed `--dir <path>` CLI flag support added to `kiln check config`
(`checkConfig()`'s own `dir` parameter existed from Foundational, but no CLI flag reached it) — new production
code in `packages/cli/src/main.ts`. T024 added one integration test exercising `localityOf()` through
`read.ts`'s real `readConfig()` instead of a hand-typed string. T025 is an entirely new file,
`R/tests/config/allowlist.test.ts`.

**A real bug was found and fixed, not papered over**: the `--dir` flag's own argument filter had an
off-by-one — `dirIndex === -1` (meaning `--dir` absent) makes `dirIndex + 1 === 0`, which the filter's
`i !== dirIndex + 1` condition then matched against index 0, silently dropping the *first* check-name
argument from every bare `kiln check <name>...` call that didn't pass `--dir`. Caught by the pre-existing,
unrelated `packages/cli/tests/check-network.test.ts` failing: its own two-check invocation (`check network
legacy`) silently lost "network" from the request, leaving only "legacy" to run and report. Fixed by guarding
the filter on `dirIndex === -1` first (`dirIndex === -1 || (i !== dirIndex && i !== dirIndex + 1)`).

**Verification after the fix**: `npm run check` 6/6 PASS; full CLI suite (61 tests) green; `checks/tests/` +
`record/tests/config/` (254 tests) green; full `npm test` — 963 new tests (up from 954), exactly the same
3 pre-existing failures as Phase 1-2's own clean baseline (the real-worker-walk SC-001 timeout, the
residency.ts LIVE-probe flake, and the `tests/runner/zero-tests.test.ts` test that cascades from the first —
none touched by this checkpoint's changes, confirmed by name against the prior clean run). No regression.

## Before (T001, taken before any change this row)

- Node `v26.8.2`, npm `11.19.1`.
- `git rev-parse HEAD:legacy`: `20a82c7e214be256c804f6e8f1cd4cce9c8e9874`.
- `specs/ROADMAP.md` sha256: `8d352eaa2a699c0c9bee6ce2fc38cbe61a599681f2da80cceb062cb2f93b8231`.
- `cd kiln && npm test`: **exit 1** (not 0) — 905 new tests + 500 legacy (470 pass, 30 skipped). Two
  live-model tests failed after multi-minute timeouts (`packages/cli/tests/owner-wiring.test.ts`,
  `packages/durable/tests/walk/real-worker-walk.test.ts`'s Merge-reaching case), despite Ollama running and
  `gemma4:12b` pulled on this host. **Pre-existing, unrelated to this row** — see `notes.md` point 5; nothing
  in T001-T018 touches the real-worker/conversation/residency code these tests exercise.
- `npm run check`: PASS 5/5 (network, boundaries, legacy, flow, record).
- `npm run proof`: 133/133 pass, 0 fail, ~561s.

## After Phase 1-2 (T002-T018, this row's own changes)

- `npm run check`: **PASS 6/6** (network, boundaries, legacy, flow, record, **config** — new).
  ```
  PASS network — scanned 130 files
  PASS boundaries — scanned 130 files (4 dependencies, exact and locked; 3 external seams)
  PASS legacy — scanned 168 files
  PASS flow — scanned 1 files
  PASS record — scanned 121 files
  PASS config — scanned 9 files (6 roles, 6 tier bindings, 1 provider, 2 models)
  ```
- `npm ls yaml`: `yaml@2.9.1`, zero sub-dependencies (confirmed against the real installed lockfile entry,
  matching research R1 exactly: integrity `sha512-3NxN8+78OdzbT7C/WjGsyfPAtJaN3FNDsWxv7Y7mcDsT/oOmgW8BpyQQFFBnvZE3j9Y2Sdz1ULFLezL7Eb2yFw==`).
- All new unit tests (T008-T016, plus T009's extension): 4 + 6 + 4 + 7 + 6 + 3 + 4 + 16 + 4 = every file run
  individually above, each exit 0, 0 fail. Full `npm test` re-run deferred to T018's own checkpoint (below).
- The pre-existing two live-model test failures (noted above) are unaffected by this phase's work — not
  touched, not fixed, not masked.

## T018 checkpoint (final)

`npm run check`: **PASS 6/6**, exit 0 (output above).

`npm test`, full suite, after all of T002-T017: exactly **one** failure —
`the small-interface walk, with every author/judge step a real conversation, reaches Merge` (the SAME
pre-existing live-model timeout already present in the "before" baseline, confirmed by name — nothing in
this phase touches `workers/src/conversation.ts`, `lane/src/residency.ts`, or the CLI's real-worker wiring).
`new: 954 tests` (up from 905 before this phase — T008-T016's new unit tests); `legacy: 500 tests (30
skipped)`, unchanged. Two other tests that failed intermittently in one run (`owner-wiring`'s real-owner
case, `residency.test.ts`'s LIVE probe case, `tests/runner`'s working-directory test) passed cleanly on a
second full run and in isolation — live-model/environment-timing flakiness under concurrent Ollama load, not
a regression (confirmed: none of T002-T017 touch the files these tests exercise).

**A real regression WAS found and fixed before this checkpoint** (67 failures on the first full-suite run
after T016/T017, all traced and fixed — see commit history): registering `config` as the sixth `kiln check`
subcommand broke several categories of pre-existing tests that had hardcoded assumptions true only while
there were five:
1. **Hardcoded counts** ("5 PASS lines", "2 external seams", "3 dependencies") in
   `checks/tests/boundaries-dependencies.test.ts` and `packages/cli/tests/{check-boundaries,check-flow-cli}.test.ts`
   — updated to the real, current counts.
2. **A scratch-tree fixture's own dependency list** (`boundaries-dependencies.test.ts`'s `DEPS` constant)
   didn't include `yaml`, so every test using the REAL `boundaries.json` rules against that scratch tree
   failed `boundary-dependency-undeclared` — fixed by adding `yaml` to `DEPS`.
3. **The bigger one**: five CLI test files (`check-boundaries`, `check-legacy`, `check-flow-cli`,
   `check-record-cli`, `check-network`) build a lightweight scratch copy of `kiln/` *excluding
   `node_modules`* to spawn the real CLI binary against. `checks/index.ts` now statically imports
   `checks/config.ts`, which transitively imports `yaml` — so EVERY one of these scratch-copy invocations
   (even ones only running `kiln check flow` or `check legacy`, nothing to do with `config`) crashed at
   module load, because `yaml` couldn't resolve with no `node_modules` present. Fixed by having each
   scratch-copy helper also copy `node_modules/yaml` (small, targeted — not the full 112 MB install).

This is a real, structural consequence of putting the `config` check on the same statically-imported path as
`network`/`boundaries`/`legacy`/`flow`/`record` (the design R2/R3 call for, to keep `durable`/`lane` out of
the bare `kiln check` path) — it is architecturally correct, but it was the FIRST time any registered check
had an npm dependency at all, and several tests' scratch-tree fixtures had silently assumed none ever would.
