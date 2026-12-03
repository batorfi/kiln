# Contract: `kiln check model <id>` (`cli/src/model-commands.ts`)

**Spec**: FR-020 … FR-024 · **PRD**: CFG-6 (local), MOD-1 (local) · **Research**: R3, R5, R7, R9

Types and signatures only. Lives in `cli/src/model-commands.ts`, dynamically imported from `packages/cli/src/main.ts` exactly where `owner`/`gate`/`record`/`feature` already are (research R3) — never reached through the statically-imported `checks/index.ts`, so a bare `kiln check` (no explicit `model` argument) never loads `lane`/`durable`.

```ts
function modelCheckCommand(args: string[]): Promise<number>;   // `kiln check model <id> --store <dir> --by <actor>`

interface ModelCheckResult {
  modelId: string;
  provider: string;
  reachable: boolean;                 // false => fails by name, naming the model and the provider (FR-022); nothing below is attempted
  readiness?: Readiness;               // lane/src/residency.ts's own type, r16, unchanged — present only when reachable
}
```

## The sequence

1. Resolve `id` against `kiln.config/models.yaml` (via `record/src/config/read.ts`'s `readConfig`, the **same** parser `kiln check config` uses — one parser, two callers, R2) — `id` not present in the catalog fails `model-unknown`, naming it, before any network call.
2. Resolve the entry's `provider` to its `providers/<name>.yaml` file; `type` other than `ollama` fails `provider-type-unsupported` here too (FR-003 applies regardless of which check finds it first).
3. Create a `Residency` (`lane/src/residency.ts`'s `createResidency`, r16, unchanged) against the provider's configured port; call `probe(id)` — the **real** round trip (FR-020), reusing r16's own mechanism verbatim, not a second implementation. Unreachable (Ollama not running, or the model not actually installed) fails `model-unreachable`, naming the model and the provider (FR-022) — **never** cached from an earlier successful run (Edge Cases).
4. On success, `readiness = { toolCalling, streaming, usageAccounting, contextWindow }` (identical shape to data-model.md §4's `Readiness`).
5. Commit the result: `runCommand(s, key, "model.check", { modelId: id, version: entry.version }, effect, actor)` where `effect(tx)` appends `model.checked` (data-model.md §7) — the record, not the YAML file, is the authoritative "last recorded capability" R7's judge-tier check reads. The owner-side `model.checked` consumer (the same transactional-backbone shape `config-apply.md` already uses) also rewrites `models.yaml`'s `capabilities` block on disk, so the file stays a legible **mirror** of the record for a person reading it directly — never the other way around (constitution VII: record first).
6. `key` is deterministic from `(modelId, entry.version)` — re-running `kiln check model` for the **same** pinned version, with no change, is a `runCommand` `"repeat"` (no duplicate event); bumping the entry's `version` in `models.yaml` first (an ordinary `config.changed` on `models.yaml`, via `config-apply.md`) changes the key, so the next `kiln check model <id>` is necessarily a fresh probe, never a reused result (FR-021, User Story 3 Acceptance Scenario 3).

## The `:cloud`/`-cloud` refusal is independent of this command ever running (FR-023)

`modelCheckCommand` calls `localityOf(id)` (`record/src/config/locality.ts`, R9) before step 3; a `remote` id is refused here too (`model-remote-under-local-only`) — **not** because this command is what enforces the rule (it isn't: `kiln check config`'s judge-tier/locality check is, and the catalog loader reports locality on every read regardless), but because actually probing a `:cloud` tag would itself be an egress act under a local-only policy, and refusing it here is the same "never silently accepted" discipline as everywhere else, applied at the one place in this contract that would otherwise make a real network call to a non-loopback endpoint.

## Measured, not guessed — matching the concept doc's own §5.3 wording verbatim

"`kiln check model <id>` measures what a model can do — reachability under policy, tool calling, streaming, usage reporting, context limit — and records the result." This contract's step 3 is exactly that measurement, reusing r16's `probe()` without modification; this row adds no second probing mechanism and no static per-family capability table (research, r16's own R8, restated: "a static table can't" catch a model removed between a probe and a step).
