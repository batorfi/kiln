# Baseline — r17, Phase 1-2 (Setup + Foundational)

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
