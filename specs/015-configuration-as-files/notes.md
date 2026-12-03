# Implementation notes — r17, Phase 1-2 (Setup + Foundational, T001-T018)

## T017 — confirmed: `record/src/config/` imports nothing from `durable`/`lane`/`workers`

`grep -n "^import" packages/record/src/config/*.ts` shows only: `node:fs`, `node:path`, `yaml` (read.ts only —
the one seam, DEPENDENCIES.md), `#contracts/tools.ts` (schema.ts), and relative imports between the config/
files themselves. The two `grep "durable\|lane\|workers"` hits that look like matches are comments stating the
invariant, not imports (`schema.ts:100`, `read.ts:3`). `npm run check`'s `boundaries` subcommand also passes
with the new `record/src/config/` tree in place, scanning it as part of `record`'s own 130 files.

## Judgment calls made during T001-T018 (flagging for the orchestrator before Phase 3 onward builds on them)

1. **A `tier` field added to each `models.yaml` entry (data-model.md extension, not in the original spec).**
   `judge-tier.ts`'s own job (research R7) is to "resolve the model `strongest` points to," purely offline.
   Nothing in data-model.md's `ModelEntry` interface named a field for this, and r16's own mechanism (a
   `UnitSpec`'s `model` field, set directly, independent of `tier`) doesn't help either — that's a runtime
   concern, not a `kiln.config/`-owned fact. I added `tier: "strongest" | "standard" | "cheap" | "per-task"`
   to each model entry, so a tier resolves to EXACTLY ONE model entry this row (one model per tier — no
   load-balancing or fallback chains, matching data-model.md's own "no fallbacks block this row"). This needs
   the orchestrator's confirmation before Phase 6 (US3, the model catalog) and Phase 7 (US4, apply) build
   further on it — it's a schema addition beyond what research.md/data-model.md explicitly specified.

2. **`CheckResult`'s `failures` entries use `{code, detail, file?}`** (the exact shape `checks/index.ts` already
   declares), not `contracts/src/flow/types.ts`'s own `Fault` interface (which is `{code, gate?, detail}` —
   gate-shaped, not file-shaped). `contracts/config-check.md`'s own text said `Fault` was "the same shape
   `contracts/src/flow/validate.ts`'s `validateFlow` already returns" — checked and this is NOT actually the
   same shape (no `file` field exists there). I defined a local `Fault` type in `record/src/config/schema.ts`
   instead, matching `checks/index.ts`'s own `CheckResult["failures"]` entry shape, which is what everything
   in this row's own contracts actually describes elsewhere (file-named failures).

3. **`fixtures/kiln.config-invalid/duplicate-role/`** ended up testing both `role-duplicate` (two files
   declaring `role: worker`) and, incidentally, nothing else — I did NOT use a case/whitespace filename variant
   (`Worker.md` vs `worker.md`) because this machine's filesystem is case-insensitive (macOS default): a `cp
   worker.md Worker.md` silently did nothing (and on a second attempt, something stranger — it appears to have
   deleted the source; recovered by re-copying from the valid fixture). Used a second filename
   (`worker-dup.md`) with the same `role: worker` field instead — a genuine duplicate, just not a
   filename-case variant. The case/whitespace-variant half of this Edge Case is untested on this host; a CI
   host with a case-sensitive filesystem could add that case later.

4. **Two T007 fixtures are currently inert, by design, not oversight:**
   - `unreachable-provider/` — its fault (a provider nothing listens on) is only caught by `kiln check
     model`'s real network probe (Phase 6, US3), never by `checkConfig`, which makes no network call (research
     R2). `checkConfig` against it correctly returns `ok: true` today. This is proven as an explicit, named
     test case (`check.test.ts`), not a silent gap.
   - `agent-version-not-bumped/` — this fault is inherently a before/after comparison (an edit that changed
     content but not `version`), which doesn't fit a single static fixture tree; it currently sits as an exact,
     unmodified copy of the valid fixture. The real refusal (research R6) is Phase 8's (US6, T048) to build,
     against a real before/after pair from `--apply`, not a static directory.

5. **Baseline `npm test` (T001) — a pre-existing failure, not caused by this phase's work.** Before any
   Foundational change, `cd kiln && npm test` exits 1 (not 0): two live-model tests
   (`packages/cli/tests/owner-wiring.test.ts`'s real-owner case, and
   `packages/durable/tests/walk/real-worker-walk.test.ts`'s Merge-reaching case) failed after ~5-10 minute
   timeouts, even though Ollama is running on this host and `gemma4:12b` is pulled (`curl
   127.0.0.1:11434/api/tags` lists it). This predates every change in this phase — T001-T018 never touch
   `workers/src/conversation.ts`, `lane/src/residency.ts`, or the CLI's owner-wiring/real-worker machinery.
   Recorded here rather than chased down, since it's out of this phase's scope; the orchestrator should decide
   whether it's worth investigating before Phase 5 (US2) starts touching the same real-worker CLI wiring.
   `npm run check` (5/5, now 6/6 with `config`) and `npm run proof` were otherwise clean. Full baseline numbers
   in `baseline.md`.

## What's built (T001-T018)

- `yaml@2.9.1` — fourth pinned dependency (`kiln/package.json`, `DEPENDENCIES.md`, `checks/boundaries.json`'s
  `yaml-config` seam, `onlyIn: ["record"]`). Confirmed zero sub-dependencies via the real installed lockfile
  entry.
- `kiln/fixtures/kiln.config-valid/` and `kiln/fixtures/kiln.config-invalid/<12 cases>/`.
- The REAL `kiln.config/` at the repository root (a sibling of `kiln/`), mirroring the valid fixture —
  created now, not deferred to Phase 5, because registering `checkConfig` in `CHECK_NAMES` (T016) means a bare
  `kiln check`/`npm run check` would otherwise fail `config-vacuous` against a real repo with no real
  `kiln.config/` yet. Phase 5 (US2) wires the RUNTIME CODE (`workers/src/config-roster.ts`, `kiln owner`) to
  read these files for real; it does not need to create them — they already exist.
- `contracts/src/tools.ts` (`TOOL_DECLS`) — moved out of `workers/src/tools.ts` to avoid the `record ↔ workers`
  import cycle `checks/boundaries.ts` would otherwise refuse (research R11, corrected during tasks generation).
- `record/src/config/{read,schema,secrets,locality,judge-tier,check}.ts` and their tests (`record/tests/config/`).
- `checks/config.ts`, registered in `checks/index.ts`'s `CHECK_NAMES`/`registry`.

`npm run check`: 6/6 PASS. All new unit tests green (counts in `baseline.md`).

## T057 — mutation checks: 6 of 6 caught

Six named sabotages applied one at a time to a committed, clean tree via `tests/tools/mutate.ts`, each run
against a narrow test file, each caught by name, tree clean after every revert. `mutations.json` is a scratch
input file (this session's own scratchpad directory), not committed — matching the convention
`specs/014-real-local-workers/notes.md`'s own T045 entry already set.

1. **`checkConfig` skipping the judge-tier check** (`record/src/config/check.ts`: commented out `failures.push(...checkJudgeTier(...))`) — CAUGHT by `record/tests/config/check.test.ts`: `fixtures/kiln.config-invalid/judge-weak-tier fails judge-tier, by name` and `fixtures/kiln.config-invalid/judge-model-not-ready fails judge-tier-model, by name` both fail (the whole check incorrectly reports `ok: true`).
2. **`checkConfig` skipping the secrets scan** (`checkSecrets(dir, failures)` → `checkSecrets(dir, [])`, discarding whatever it finds) — CAUGHT by the same file: `fixtures/kiln.config-invalid/secret-material fails secret-material, by name` fails.
3. **`checkConfig` skipping the `:cloud` rule** (`checkLocality(parsed, failures)` → `checkLocality(parsed, [])`) — CAUGHT by the same file: `fixtures/kiln.config-invalid/cloud-tag-under-local-only fails locality-remote-under-local-only, by name` fails.
4. **`applyConfigChange` committing without running `checkConfig` first** (`if (!check.ok) return {...}` → `if (false) return {...}`, in `cli/src/config-commands.ts`) — CAUGHT by `cli/tests/config-commands.test.ts`'s `a failing checkConfig (any fixtures/kiln.config-invalid case) applies NOTHING...` case: with the gate bypassed, the CLI invocation's own stdout never prints `FAIL config`, so the test's `assert.match(result.stdout, /FAIL config/)` fails on an empty string.
5. **The `agent-version-not-bumped` refusal skipped** (`if (violations.length) return {...}` → `if (false) return {...}`, same file) — CAUGHT by the same test file's dedicated case. Interesting double safety net found while verifying this one: with the R6 check itself bypassed, `applyConfigChange` still refuses the edit — but as a `key-conflict` instead (the role-file's own `runCommand` key is derived from its *version*, which did not change, so the unbumped edit collides with the already-committed key under *different* content, and `runCommand`'s own idempotent-key discipline catches it independently). The test still correctly fails, because it asserts the specific code `agent-version-not-bumped`, not merely "refused by any code" — the two safety nets are not redundant, they catch the same real mistake for two different reasons, and R6's own test correctly insists on its own named code rather than accepting any refusal.
6. **`unit.started`'s `upcast`/`downcast` pair silently dropping `roleVersion`** (`contracts/src/events/catalog/unit.ts`: the v1→v2 `upcast` changed from adding `roleVersion: null` to returning the event unchanged) — CAUGHT by `contracts/tests/catalog.test.ts`'s own round-trip test: `assert.deepEqual(upped.data, { unit: 9, label: "bare", owner: "factory", roleVersion: null })` fails, missing the field entirely.

All six: a single real run of `node tests/tools/mutate.ts <scratch-file>` printed `all 6 sabotages were caught`, exit 0; `git status --short` on the repository confirmed clean (only this phase's own doc changes present) immediately after.

**Addendum (code review, post-close): mutation 5's "double safety net" changed shape after R25/R26's fix, worth re-deriving rather than leaving stale.** R26 changed a role file's `runCommand` key from `config-apply:<file>:v<version>` to `config-apply:<file>:v<version>:from:<fromVersion|none>` (to stop a genuine revert from colliding with an earlier commit's key — see research.md). Mutation 5's own secondary catch relied on the OLD, `from`-less key: a role's very first commit keys as `v1` (nothing to collide with yet), so the SECOND, unbumped edit — the one the test drives — also keyed as plain `v1`, colliding with the first commit's key under different content/request, caught as `key-conflict`. With `from` now part of the key, that first unbumped edit computes `from:1` (the first commit's own recorded `toVersion`), which is a key the ledger has never seen — so, were the primary R20 violations check ever hypothetically bypassed again, this SPECIFIC first-unbumped-edit case would commit as a new event instead of hitting the secondary `key-conflict` backstop. A THIRD unbumped edit at the same version WOULD still collide (its own `from` is the same `1` as the second edit's), so the backstop still exists for repeated unbumped edits, just not the very first one. This does not weaken anything in real operation — the R20 check in front of the commit loop is unaffected by the key change and still refuses `agent-version-not-bumped` by name before any commit is attempted, exactly as the dedicated test (`config-commands.test.ts`) confirms — it only narrows a defense-in-depth backstop that only ever mattered if that primary check were itself broken. Recorded here rather than silently left to contradict the paragraph above it.
