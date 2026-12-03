# Quickstart: the acceptance run (row r17)

Prerequisites: `cd kiln && npm ci` (Node `^22.19.0 || >=24.1.0`); `npm test` and `npm run proof` green on the base (r16's state). [Ollama](https://ollama.com) installed and running (`ollama serve`), with the pinned default model pulled — the same `KILN_LIVE_MODEL` convention r16's quickstart already uses:

```sh
export KILN_LIVE_MODEL=${KILN_LIVE_MODEL:-gemma4:12b}
ollama pull "$KILN_LIVE_MODEL"
```

`kiln.config/` lives at the repository root (a sibling of `kiln/`, `specs/`, `docs/`). Every command below reaches only `127.0.0.1:11434` (Ollama) and this project's own private owner socket — no other egress (constitution VIII).

## 1. A judge can never be configured weaker than the strongest model (US1)

```sh
cp -r fixtures/kiln.config-valid /tmp/cfg-us1
sed -i '' 's/architecture-critic: strongest/architecture-critic: standard/' /tmp/cfg-us1/tiers.yaml
node packages/cli/src/main.ts check config --dir /tmp/cfg-us1
```

Expected: `FAIL config — 1 failure` naming `judge-tier` and the offending role/tier pair (`architecture-critic`, `standard`); exit code 1. Re-running against the unmodified `fixtures/kiln.config-valid` passes. A second fixture, `fixtures/kiln.config-invalid/judge-model-not-ready/`, binds a judge to `strongest` pointed at a model whose `models.yaml` entry has no recorded `capabilities` — also refused, naming the missing capability (Acceptance Scenario 4).

## 2. Configuration lives in plain, checked files (US2)

```sh
export DIR=$(mktemp -d); export S="$DIR/s"
node packages/cli/src/main.ts owner --store "$S" &
sed -i '' 's/^You are a KILN worker\..*/You are a KILN worker. Say only the word DONE when finished./' ../kiln.config/agents/worker.md
sed -i '' 's/version: 1/version: 2/' ../kiln.config/agents/worker.md
node packages/cli/src/main.ts check config --apply --by human@quickstart --store "$S"
```

Expected: `kiln check config --apply` prints `PASS config`, then confirms one `agent.version-changed` event committed (`role: worker, fromVersion: 1, toVersion: 2`). A fresh `kiln owner` process started against the same `--store` resolves `worker`'s system prompt from the edited file — not from any hardcoded module (`workers/src/roster.ts` no longer exists in the tree at all: `grep -r PROVISIONAL_ROSTER packages/` finds nothing). Starting `kiln owner` against a store with no `kiln.config/` directory present at all fails by name (`config-directory-missing`), never silently falling back.

## 3. The model catalog knows what a model can actually do (US3)

```sh
node packages/cli/src/main.ts check model "$KILN_LIVE_MODEL" --store "$S" --by human@quickstart
```

Expected: one real round trip against Ollama; prints `toolCalling`, `streaming`, `usageAccounting`, `contextWindow`, each confirmed, and `model.checked` committed. Bump the entry's `version` field in `models.yaml` to a value that doesn't exist (`sed -i '' 's/version: ".*"/version: "sha256:doesnotexist"/' ../kiln.config/models.yaml` after applying it via step 2's `--apply` pattern), then re-run `check model` for the same id: the previous `capabilities` are not reused — a fresh probe runs (or, if the bogus version makes the model genuinely unreachable under that provider, it fails `model-unreachable` by name, not silently passing on cached data).

## 4. Every configuration change is recorded and applies from the next step (US4)

```sh
node tests/run.ts packages/record/tests/config/apply-timing.test.ts
```

Expected: a real step is started (reusing r16's own fixture walk); while it is in flight, `tiers.yaml`'s binding for the step's role is changed and applied; the in-flight step's own result is unaffected (it resolved its binding at start); the **next** step using that role resolves the new binding. Reading the record back (`kiln record show --store "$S" --run demo`) shows exactly one `config.changed` event naming the file, the actor, and the before/after content digests — resolvable to the full text via `kiln.config-blob/<digest>`.

## 5. An Ollama `:cloud` tag can never slip past local-only (US5)

```sh
node tests/run.ts packages/record/tests/config/locality.test.ts
```

Expected: a `models.yaml` entry id ending `:cloud` or `-cloud` is reported `remote` by `localityOf()` with no check having run at all; `kiln check config` refuses binding any role to it under this workshop's local-only policy, naming the tag; `checks/network-allowlist.json` is read and confirmed to still exclude `ollama.com` before and after the attempted change — `grep -q ollama.com checks/network-allowlist.json` exits 1.

## 6. Old role versions are kept forever, and every step records which one it ran (US6)

```sh
node tests/run.ts packages/durable/tests/proof/config-version-replay.proof.test.ts
```

Expected: a step runs with `agents/worker.md` at version 1; the file is edited and version bumped to 2 (via `--apply`, as in §2); another step runs; reading both steps' records back shows each names the exact role version it ran (`unit.started`'s new, schema-versioned `roleVersion` field — R13: `unit.started` moves to catalog version 2, with a proven-lossless `upcast`/`downcast` pair so every pre-r17 event still replays, now reading `roleVersion: null`), and version 1's content is still readable via its blob, byte for byte, even though the file on disk now shows version 2.

## 7. Everything r16 proved still holds (SC-006)

```sh
npm test && npm run proof && npm run check
```

Expected: every r16 kill-point proof (`worker-replay.proof.test.ts`, `real-worker-walk-kill.proof.test.ts`) still passes, now with `workers/src/config-roster.ts` resolving roles from `kiln.config/` instead of the deleted `PROVISIONAL_ROSTER`; `kiln check` (all six subcommands, `config` included) passes; `git diff main -- legacy` is empty; `specs/ROADMAP.md` is unchanged by the build.

## When Ollama isn't installed

Every command above needing a real model prints a skip with a named reason (the same convention r16's quickstart already establishes) — `kiln check config` itself never needs Ollama (it is offline by construction, research R2); only `kiln check model` and the US3/US6 live-model scenarios do.
