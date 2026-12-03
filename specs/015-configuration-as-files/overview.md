# Configuration as files (row r17) — the design as built

One reading page. For *why* each choice was made read [research.md](./research.md); for what the evidence supports read [implementation-report.md](./implementation-report.md). Where this page and the plan differ, **this page describes the code**; the differences are listed in the report.

## 1. What it is

Until this row, a role's instructions, tools and judge status lived in `workers/src/roster.ts` — a hardcoded, provisional table — and the Ollama port/residency budget lived in two environment variables. r17 replaces both wholesale with plain, checked, git-tracked files under `kiln.config/`: `agents/<role>.md` (instructions, tools, replay classification, judged gate, version — YAML frontmatter plus a Markdown body), `tiers.yaml` (role → tier), `providers/<name>.yaml` (`type: ollama` only this row) and `models.yaml` (the model catalog, with a `capabilities` field written only by a real probe). A new, pure, offline parser and validator (`record/src/config/`) reads and schema-checks the tree. `workers/src/config-roster.ts` resolves a role's tier, tools and system prompt against that same checked tree instead of the deleted table. Every configuration change applies through the same one-shot, idempotent `runCommand` mechanism `gate open`/`feature admit` already use, committing a typed event with before/after content; a model's probed capability does too. Nothing is ever edited in the store directly — `kiln.config/` is the source of truth (constitution VIII); the store holds the history of changes to it.

```
  kiln.config/{agents/*.md, tiers.yaml, providers/*.yaml, models.yaml}
        │
        ▼
  record/src/config/read.ts ──▶ schema.ts ──▶ judge-tier.ts / locality.ts / secrets.ts ──▶ check.ts's checkConfig()
        │ (pure, offline — no durable/lane/workers import — reachable from the static `checks/index.ts` path)
        ▼
  ok:true ──▶ ParsedConfig ──┬──▶ workers/src/config-roster.ts's loadConfigRoster() (kiln owner startup;
                              │    cached module-side, "read once per process start, refreshed only on commit")
                              │       │
                              │       ▼
                              │    bindConversationRole(role, roster) / toolsFor(role) ──▶ workers/src/conversation.ts's runTurn
                              │
                              └──▶ cli/src/config-commands.ts's applyConfigChange() / model-commands.ts's modelCheckCommand()
                                      │ (a SECOND, deliberate SQLite connection — durable/src/admin.ts's "ownerless writer" —
                                      │  reaches runCommand WITHOUT becoming the store's owner; safe beside a live kiln owner
                                      │  as long as no writer connection sits open and idle across the other's commit — R17/R19)
                                      ▼
                                 runCommand(..., effect) ──▶ config.changed / agent.version-changed / model.checked committed
                                      │
                                      ▼
                                 cli/src/config-watch.ts's poller (inside kiln owner, 250ms) notices the commit and
                                 re-runs loadConfigRoster — the NEXT bindConversationRole call sees it; a step already
                                 in flight keeps its own already-returned snapshot, untouched (R18)
```

## 2. The configuration tree and its checks

- **The parser** (`record/src/config/read.ts`) — `readConfig(dir)` reads every `agents/*.md` (YAML frontmatter + Markdown body), `tiers.yaml`, `providers/*.yaml` and `models.yaml` into a `ParsedConfig`; throws a named `ConfigParseError` on malformed YAML/frontmatter, never a bare `SyntaxError`.
- **The schema checks** (`record/src/config/schema.ts`) — per-file shape: a role needs `role`/`kind`/`tools`/`version` (version is mandatory, never inferred — FR-002); a provider's `type` must be `ollama` and its `endpoint` must be loopback (`127.0.0.1`/`localhost`/`::1` — enforced this row, closing a gap between what the design already claimed and what the code checked, R16); a model's `tier` must name one of the four it can serve (R14); an `agents/<role>.md` edit whose content changed but whose `version` did not is refused `agent-version-not-bumped` (R6/R20 — enforced inside `applyConfigChange`, not here, since this function is pure and single-snapshot and has no "before" to compare against).
- **The judge-tier guarantee** (`record/src/config/judge-tier.ts`, constitution II) — cross-file and offline: a judge role's `tiers.yaml` binding must resolve, through `models.yaml`'s own `tier` field, to a model whose **last recorded** capability (never a live probe — R7) satisfies what the role needs. Caught before anything applies, never mid-conversation.
- **The `:cloud` locality guarantee** (`record/src/config/locality.ts`, constitution VIII, User Story 5) — `localityOf(id)` is a pure string check (`:cloud`/`-cloud` suffix ⇒ `"remote"`) callable independent of any check having run; `checkConfig` refuses binding any role to a remote id under this workshop's local-only policy, and the mechanism never touches `checks/network-allowlist.json` (proved by a source-level scan, not convention).
- **The secrets scan** (`record/src/config/secrets.ts`) — every file under `kiln.config/` scanned for an accidental secret pattern, independent of the other checks.
- **The one entry point** (`record/src/config/check.ts`) — `checkConfig(dir, flowRoster)` runs every check above in one pass, returns every fault found (never stops at the first), never passes vacuously on zero roles/tiers/models (FR-032), and returns the `ParsedConfig` it built on `ok: true` so `config-roster.ts` reuses the exact same pass rather than parsing twice with two chances to disagree. Registered as the sixth `kiln check` subcommand (`checks/config.ts`) — the first registered check with an npm dependency (`yaml@2.9.1`, zero sub-dependencies), reached through the same static, durable-free path every other check already uses.

## 3. Resolving a role — `workers/src/config-roster.ts` replaces `roster.ts` wholesale

`loadConfigRoster(dir, flowRoster)` runs `checkConfig` once, at `kiln owner` process start (via `real-workers.ts`'s `createRealWorkers`), and caches the `ParsedConfig` module-side — never required, never silently retried. `bindConversationRole(role, roster)` resolves a role's tier (throwing `contracts/src/roles.ts`'s own `TierPolicyError`, unchanged, if a judge's bound tier is not `strongest`) and returns `{tier, timeoutMs, systemPrompt}`; `timeoutMs` comes from a small, hardcoded `TIER_TIMEOUTS` table (the spec names no per-role timeout field — R12). `toolsFor(role)` resolves the role's declared tool names against `contracts/src/tools.ts`'s declared set (moved out of `workers/src/tools.ts` this row — R11, below). A directory that does not exist, or that exists but fails `checkConfig`, throws `ConfigDirectoryMissingError`/`ConfigInvalidError` by name — `kiln owner` refuses to start on either, before any lane/residency object exists (User Story 2 Acceptance Scenario 4). `workers/src/roster.ts` and its `PROVISIONAL_ROSTER`/`PROVISIONAL_JUDGES`/`isProvisionalJudge`/`UnknownRoleError` are deleted outright, not kept alive beside the replacement.

`cli/src/real-workers.ts` no longer reads `KILN_OLLAMA_PORT`/`KILN_MODEL_BUDGET_BYTES` — the port derives from the resolved provider's own `endpoint` URL, and the residency budget from a new optional `residency_budget_bytes` field (absent ⇒ the same documented 64 GiB default r16 already used — R15).

## 4. The model catalog's real round trip — `cli/src/model-commands.ts`

`kiln check model <id> --store <dir>` resolves `id` against `models.yaml`, refuses a non-`ollama` provider and a `:cloud`/`-cloud` id before any network call, then makes a real round trip through `lane/src/residency.ts`'s unchanged `probe()` and commits exactly one `model.checked` event naming the confirmed `toolCalling`/`streaming`/`usageAccounting`/`contextWindow`. A version bump in `models.yaml` changes the `runCommand` key (derived from `(modelId, version)`), so a fresh probe runs rather than reusing a stale result; the same `(modelId, version)` re-run is a no-op repeat, not a second probe-and-commit. An unreachable model fails `model-unreachable` by name, never cached from an earlier successful run.

## 5. Applying a change and recording it — `cli/src/config-commands.ts`

`kiln check config --apply --by <actor> --store <dir>` runs `checkConfig` against the **whole tree** once (FR-031's all-or-nothing: a bundled change where only one file is valid applies **neither**), then scans every file for one whose digest differs from the record's own last word on it (or has no prior record at all), committing one `config.changed` (or `agent.version-changed`, for an `agents/<role>.md` file) event per changed file — each carrying a content-addressed blob reference (`kiln.config-blob/<sha256>`, write-once, never deleted or overwritten — R10) so every past version stays reconstructable from the record alone, byte for byte, even after the file on disk has moved on (FR-042). The R6 "content changed but version not bumped" refusal lives here, not in `schema.ts` (R20): it is inherently a before/after comparison, and this is the one place that already has both states in hand.

## 6. Reaching the store without becoming its owner — `durable/src/admin.ts` (R17)

Neither `config-commands.ts` nor `model-commands.ts` can open the store the normal way (`openFactory`) and commit through it: `openFactory` acquires `owner-lock.ts`'s exclusive lock and refuses `StoreOwned` whenever a live `kiln owner` process already holds it — but the quickstart's own acceptance script runs `check model`/`check config --apply` against a store that already has an owner running in the background. `admin.ts`'s `openAdminWriter(dir)` calls `openStore` directly, registers zero task kinds, and never calls `.resume()` — a second SQLite connection, not a second scheduler, safe beside a live owner the same way a bare reader already was. **This surfaced a genuine, pre-existing limitation in the underlying storage library, not fixed by this row** (R19, see the implementation report §7): two connections minting a new document/task id around the same moment can collide, and the *losing* connection's whole session — not just the one colliding command — can be left refusing every further commit until restarted. The short-lived writer this row controls retries on that specific failure; a live, long-running `kiln owner` has no such self-recovery available to it from the outside. Mitigated, documented prominently, not silently worked around.

Because the owner's own connection never sees a commit another connection makes, `kiln owner` has no in-process way to notice an external `config.changed`/`agent.version-changed`/`model.checked` — `cli/src/config-watch.ts`'s `startConfigWatch` (R18) polls the record every 250ms for exactly this and re-runs `loadConfigRoster` on a relevant commit, so the next step (never a step already in flight) sees the new configuration.

## 7. Two real corrections to the plan, decided before implementation

- **An import cycle in the planned tool-validation path** (`record/src/config/schema.ts` reading `workers/src/tools.ts` directly) — `checks/boundaries.json`'s `workers: { imports: ["contracts", "record", "lane"] }` means `workers` imports `record`, never the reverse; this would have been exactly the cycle `checks/boundaries.ts` already refuses. Fixed before implementation began (research R11, found during tasks generation): a tool's name, `replaySafe` classification and argument schema moved to a new `contracts/src/tools.ts`; `workers/src/tools.ts` keeps only the real `run()` implementations and re-exports the rest.
- **`ModelEntry` needed a `tier` field no earlier draft named** (R14, found at T014): resolving a tier name (`strongest`) to the one model entry that serves it needs a field on the model's own record; `models.yaml`'s `tier` field is that fix — one model per tier, no fallback chains, consistent with R12's own choice for timeouts.

## 8. Role versions kept forever (User Story 6)

`unit.started` moves to catalog schema version 2 (`roleVersion: int | null`, `upcast[1]`/`downcast[1]` round-trip proven lossless) — a role-bound step's own commit now names the exact `agents/<role>.md` version it ran, threaded through as plain data (`WalkInput.script.real.roles[name].roleVersion` → `walk.ts` → `UnitSpec.roleVersion` → `unit.ts`'s own commit), since `durable` cannot import `workers` (R2's port-inversion holds). **A residual gap, out of this row's own scope, documented for r18** (addendum to R13): this value is only as accurate as whoever constructs the task that carries it — today exclusively a human-authored static walk JSON file, with nothing anywhere cross-checking it against `config-roster.ts`'s live resolution at the moment the conversation actually runs. The mechanism faithfully records and preserves whatever version it is given, forever; it does not, by itself, guarantee that value was correct the moment it was supplied.

## 9. Files

```text
record/src/config/      read · schema · judge-tier · locality · secrets · blob · check
record/tests/config/    read · schema · judge-tier · locality · secrets · check · allowlist · apply-timing · file-history
workers/src/             config-roster.ts (new, replaces roster.ts — deleted)   workers/tests/   config-roster · conversation · judge-tier-refusal
contracts/src/           tools.ts (new) · events/catalog/config.ts (new) · events/catalog/builder.ts (intOrNull)
cli/src/                 model-commands.ts · config-commands.ts · config-watch.ts (new)   real-workers.ts (env vars removed)   gate-commands.ts (--config-dir, config-watch wiring)
durable/src/             admin.ts (new) · record/config-blob.ts (new) · record/config-events.ts (new) · tasks/unit.ts, walk/{input,walk}.ts (roleVersion threading) · events/catalog/unit.ts (schema v2)
checks/                  config.ts (new, sixth subcommand)
kiln.config/             agents/*.md · tiers.yaml · providers/ollama-local.yaml · models.yaml (the real tree, repository root)
fixtures/                kiln.config-valid/ · kiln.config-invalid/* (13 negative fixtures)
```
