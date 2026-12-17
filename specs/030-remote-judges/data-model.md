# Data Model: Remote Judges

This row's own state lives almost entirely inside the config tree `kiln check config` already validates
(`kiln.config/providers/*.yaml`, `kiln.config/models.yaml`), plus two new, narrow extensions of existing
record/event mechanisms (a new event per remote judge request, one new `BrokenGuaranteeCondition` literal, one
new health-signal kind). No new durable store, no new `kiln.*` document type.

## §1. `ProviderFile` — extended with two new, additive `type` values

| Field | Type | Notes |
|---|---|---|
| `type` | `"ollama" \| "anthropic" \| "openrouter"` | `PROVIDER_TYPES` grows by exactly the two kinds FR-001 names — a direct vendor example and OpenRouter (research.md R2) |
| `endpoint` | `string` | unchanged, Ollama-only — checked (loopback) only when `type === "ollama"`; absent/ignored for `anthropic`/`openrouter` (pi-ai's own provider factories already hardcode their own base URL, research.md R2/R4) |
| `residency` / `residencyBudgetBytes` | unchanged | Ollama-only, meaningless for a remote provider (no local residency) |
| `file` | `string` | unchanged |

**Validation (`checkProvider`, extended)**: a `type: "anthropic"`/`"openrouter"` provider file needs no `endpoint` and is never checked for loopback — its own real base URL is pi-ai's own, not configured here. A credential is never read from this file (research.md R4) — the administrator sets that vendor's own fixed environment variable (`ANTHROPIC_API_KEY`/`OPENROUTER_API_KEY`) before starting `kiln owner`; quickstart.md names which one per `type`.

## §2. `ModelEntry` — a new, optional, remote-pinned shape alongside the existing local one

| Field | Type | Notes |
|---|---|---|
| `id` | `string` | unchanged meaning: KILN's own stable, tier-resolution key (`resolveModelFor`/`checkJudgeTier` read this, never a vendor wire id, research.md R2) |
| `provider` | `string` | unchanged — used only by a LOCAL (Ollama) entry; absent on a remote entry |
| `providers` | `{name: string; modelId: string}[]` *(NEW, optional)* | present only on a remote-pinned entry; ordered, 1–2 entries (research.md R2). `name` references a declared `providers/<name>.yaml`; `modelId` is that vendor's own wire model id for the identical logical model. A second entry is the only allowed fallback (FR-005) — the SAME logical model via a second provider, never a different model. |
| `allowFallbacks` | `boolean` *(NEW, required when `providers` is present)* | this row requires `false` always (FR-002) — present to be checked, not to toggle behavior |
| `dataCollection` | `"deny"` *(NEW, required when `providers` is present)* | FR-002 |
| `zdr` | `boolean` *(NEW, required when `providers` is present)* | FR-002; for a direct provider this is an administrative assertion KILN records but cannot itself enforce over the wire (research.md R3) — stated plainly, not silently treated as equivalent to OpenRouter's own enforceable `zdr` flag |
| `requireParameters` | `boolean` *(NEW, required when `providers` is present)* | FR-002 |
| `family` / `version` / `tier` / `capabilities` / `file` | unchanged | `capabilities`/`hasTrustedCapabilities` apply identically to a remote entry (research.md R5) — a remote model's tool-calling is never trusted without the SAME `kiln check model` round trip a local model already needs |

**Validation (`checkModel`/`checkProvider`, extended, FR-002/003)**:
- A model entry has EITHER `provider` (local shape, unchanged) OR `providers` (new remote shape) — never both, never neither alongside a declared `tier`.
- `providers` must be non-empty, at most 2 entries, every `name` resolving to a declared provider file.
- When any named provider is `type: "openrouter"` AND that provider's own pi-ai catalog entry for `modelId` resolves to the `anthropic-messages` API shape (checked against the SAME static catalog data pi-ai ships, e.g. the 15 Claude ids under `providers/data/openrouter.json`), the entry is refused by name (`provider-pinning-not-deliverable`) — OpenRouter's own pinning object cannot reach the wire for that shape (research.md R3); the administrator is pointed to a direct `anthropic` provider entry instead.
- `allowFallbacks`/`dataCollection`/`zdr`/`requireParameters` must all be present and well-typed; `allowFallbacks !== false` or `dataCollection !== "deny"` is refused outright (this row accepts no other value, FR-002).

## §3. Locality and the judge-only exception (extends `checkLocality`)

| Role kind (`agents/<role>.md`'s `kind`) | Bound to a `providers`-bearing (remote) model entry | Outcome |
|---|---|---|
| `judge` | yes, and the entry passes §2's own checks in full | **allowed** — the one case this row adds (research.md R6) |
| `judge` | yes, but the entry fails any §2 check | refused — the existing `provider-pinning-not-deliverable`/missing-field faults apply before locality is even reached |
| anything else (`work`, `planner`, `keeper`, `researcher`) | yes | refused by `checkLocality`, exactly as today — this row builds no exception for a non-judge role (FR-004/053) |
| any kind | no (local model) | unchanged, today's behavior |

## §4. Judge-context allowance — computed, not stored

Not a persisted entity — a computed `ReadonlySet<string>` of absolute, in-workspace paths (the diff's own touched
files, the specification, the design document, and their direct dependents' own interfaces), built once per
judged step, before that step's conversation opens, and carried on `TurnInput` only when the role resolving the
step is both `kind: "judge"` AND bound to a remote model entry (§3). `conversation.ts`'s `executeOrPause` checks
every `read-file` result's own resolved path against this set before it is used, and — for a path inside it —
against the existing `findSecretLike` matcher (research.md R7). Absent entirely for a local judge or any
non-judge role: `read-file` behaves exactly as it does today.

## §5. Remote judge request record — a new committed event, mirroring `model.checked`

| Field | Type | Notes |
|---|---|---|
| `requestedModel` | `string` | `AssistantMessage.model` (research.md R8) |
| `servedModel` | `string` | `AssistantMessage.responseModel ?? AssistantMessage.model` — equal to `requestedModel` exactly when no mismatch occurred |
| `provider` | `string` | `AssistantMessage.provider` |
| `cost` | `number` | `AssistantMessage.usage.cost.total` — a real, already-computed dollar figure (research.md R8), never derived from token counts by this row itself |
| `mismatch` | `boolean` | `servedModel !== requestedModel` |
| `step` / `unit` / `role` | existing identifiers | ties the record to the judged step it belongs to, surfaced on that gate's own brief (FR-032) |

Committed the same way `model.checked` already is (`model-commands.ts`'s own `appendEvent`/`writer.run` pattern) — one event per remote judge request, mismatched or not.

## §6. Broken guarantee — one new condition, the existing mechanism unchanged

`BrokenGuaranteeCondition` (`packages/server/src/health/broken-guarantee.ts`) gains one new literal:
`"judge-served-model-mismatch"` — raised from `conversation.ts`'s `callModel`, immediately after a remote-bound
judge's own response returns with `mismatch: true` (§5), via the SAME `config.health?.reportBrokenGuarantee(...)`
call site `"judge-off-strongest"` already uses (research.md R8) — critical, permanent, never snoozable, exactly
like every other condition in this union. That response's own verdict is discarded, never returned as the unit's
`done` result.

## §7. Budget — one new health-signal kind, bound by an ordinary `health.yaml` rule; no new pause mechanism

| Piece | Shape | Notes |
|---|---|---|
| Signal kind | `remote-judge-budget-reached` | raised via the existing `raiseSignal` wrapper (r27's own `health-telemetry.ts` precedent), the moment cumulative `cost` across every §5 record crosses the single, global, configured ceiling (spec.md Clarifications) |
| `health.yaml` rule | `{name: "remote judge budget", when: "remote-judge-budget-reached", action: "pause"}` | an ordinary rule, declared the same way any other `health.yaml` rule is today (`checkHealth` already validates this shape unchanged) |
| Resolution | `resolveSignal` (existing) | a person raising the ceiling resolves the signal; `shouldHold` then answers `null` again on its own next call (research.md R9) — no automatic, scheduled reset (spec.md Assumptions) |

`tasks/row.ts`'s existing `HealthApi.shouldHold` consultation, unchanged, pauses the next judged phase once this
signal is open — no new call site.

## §8. Judge unreachable — no stored entity; an existing failure path, named

A remote provider connection failure or a pinned-request refusal throws a new, named error
(`RemoteJudgeUnreachableError`, mirroring the existing `GenerationTimeoutError`) from `callModel`'s remote branch,
propagating through `unit.ts`'s existing uncaught-error → `unit.failed` path (research.md R10) — surfacing in
Needs You with that error's own message. No new field, no new table.

## Out of scope — confirmed, not merely omitted

No per-factory "profile" document or Roadmap-gate field (spec.md Clarifications) — every piece above lives in
`kiln.config/` or an existing event/record mechanism. No OS-keychain integration (research.md R4). No fallback to
a genuinely different model, for any role (FR-052). No remote-binding enforcement of any kind (pinning, egress,
budget, served-model checking) for a non-judge role (§3, FR-053). No change to `kiln-provider.ts`/`lane-task.ts`/
`needsLane` scheduling (research.md R11).
