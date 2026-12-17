# Data Model: Models Beyond The Machine

This row's state lives in three new, additive `kiln.config/` file shapes (`factories/<name>.yaml`,
`policies/egress.yaml`, `policies/budgets.yaml`), three additive fields on existing config shapes
(`ProviderFile.locality`/`credentials`/`dataHandling`, `ModelEntry.cost`, `tiers.yaml`'s `fallbacks` map), one new
committed event type (`model.request.settled`), one new event (`model.fallback`), a read-side durable-spend
projection over the first, and one new read-side fold into `NeedsYouItem`. No new durable store, no new `kiln.*`
document type — everything is config `kiln check config` already validates, or a projection over the existing
event-sourced record (research.md R1-R2, R6-R8).

## §1. `ProviderFile` — three new, additive fields

| Field | Type | Notes |
|---|---|---|
| `locality` | `"local" \| "private" \| "remote"` *(NEW, required)* | an explicit, declared field — never inferred from `type` (Clarifications, research.md R1). An `ollama` provider declares `local`; a self-hosted `openai-compatible` endpoint declares `private`; `anthropic`/`openrouter` declare `remote`. |
| `credentials` | `string` *(NEW, required when `locality !== "local"`)* | an environment-variable name, an out-of-repository file path, or a `keychain:<name>` locator (research.md R9) — checked as a well-formed pointer only; the real value never appears in this file. |
| `dataHandling` | `{training: boolean, retentionDays: number, region: string}` *(NEW, required when `locality !== "local"`)* | the provider's own data-handling terms; missing or incomplete fails `kiln check config` outright (Clarifications) — never a silently "unverified" provider. |
| `type` / `endpoint` / `residency` / `residencyBudgetBytes` / `file` | unchanged | the r45-built `"anthropic"`/`"openrouter"` types and the r17-built `"ollama"` type are all unaffected in meaning; `locality` is independent of `type`. |

**Validation (`checkProvider`, extended)**: `locality` must be present and one of the three values. When it is `"private"` or `"remote"`, `credentials` and a COMPLETE `dataHandling` (all three sub-fields present and well-typed) are both required — refused by name (`provider-data-handling-incomplete`) otherwise, before the provider is usable by any role under a hybrid/remote-first factory (§3).

## §2. `ModelEntry` — one new, optional field

| Field | Type | Notes |
|---|---|---|
| `cost` | `{input: number, output: number, cached: number}` *(NEW, optional)* | per-token cost, read from this declared field (not computed from a pi-ai catalog lookup, since a `private` self-hosted model has no such catalog entry); absent only for a `local` model, where held compute is the cost unit, unchanged. |
| `providers` / `allowFallbacks` / `dataCollection` / `zdr` / `requireParameters` | unchanged (r45) | the same-model, multi-provider pinning shape stays exactly as built — this row's NEW fallback concept (§5) is a different mechanism, never this one. |
| `id` / `provider` / `family` / `version` / `tier` / `capabilities` / `file` | unchanged | `family` is read directly by §4's cross-family check — no new field needed (research.md R3). |

## §3. `factories/<name>.yaml` — NEW file: a factory's profile, egress rules, budget, and tier overrides

| Field | Type | Notes |
|---|---|---|
| `profile` | `"local-only" \| "hybrid" \| "remote-first"` | absent means `"local-only"` (the default, FR-010). Decided at the factory's own admission (gate0's `approve` move, §9) or changed later by a recorded command (§9) — never mid-unit (FR-012). |
| `egress` | `{rules: EgressRule[], crossFamilyJudging?: boolean \| string[]}` | `EgressRule = {category: "diff"\|"spec"\|"design"\|"path-pattern"\|"source", pattern?: string, locality: "private"\|"remote"\|"any", allow: boolean, redact?: boolean}` (research.md R5). `crossFamilyJudging`, when `true` (factory-wide) or a list of judge-role names, requires those judges' own bound model family to differ from their gate's author role (research.md R3). |
| `budget` | `{factoryUsd?: number, rows?: Record<string, number>}` | `factoryUsd` is the factory-level ceiling; `rows` maps a roadmap row id to its OWN, independently-tracked ceiling (Clarifications: two separate counters, never a sub-allocation). Either or both may be absent — no ceiling applies where absent (unchanged discipline from r45). |
| `tierOverrides` | `Record<string, string>` | overrides `tiers.yaml`'s own role→tier bindings for this factory only — e.g. binding a judge to a cloud tier with cross-family required (configuration.md §6.2's own worked example). |
| `file` | `string` | `factories/<name>.yaml`, relative to `kiln.config/`. |

**Validation (`checkConfig`, extended)**: a factory's own `egress`/`budget`/`tierOverrides` must be at least as strict as `policies/egress.yaml`/`policies/budgets.yaml`'s own workshop-level defaults (§4, K5's floor rule) — refused by name (`factory-looser-than-workshop-floor`) otherwise. A `local-only` factory (absent `profile`, or `profile: "local-only"` explicitly) with ANY `egress`/`tierOverrides`/non-`local` provider binding is refused outright (`factory-egress-under-local-only`) — `local-only` admits no exception, including for a judge (research.md R4, FR-013).

## §4. `policies/egress.yaml` / `policies/budgets.yaml` — NEW files: workshop-level defaults

| File | Shape | Notes |
|---|---|---|
| `policies/egress.yaml` | `{rules: EgressRule[]}` (same shape as §3's `egress.rules`) | the workshop-wide floor every factory's own egress rules must be at least as strict as; absent means no workshop-level egress rule beyond the unconditional `local-only` default. |
| `policies/budgets.yaml` | `{factoryUsd?: number}` | a workshop-wide default factory ceiling a factory may tighten, never loosen (never widen past, per K5); absent means no workshop-level default. |

Both are entirely optional (absent = every existing default applies, the same precedent `health.yaml`'s own optionality already sets, r27).

## §5. `tiers.yaml` — one new, optional field: `fallbacks`

| Field | Type | Notes |
|---|---|---|
| `fallbacks` | `Record<string, string>` *(NEW, optional)* | role name → a DIFFERENT tier name (never the same model through a second provider — that stays §2's own, unchanged `providers` shape). Configuration.md §6.2's own worked example: `fallbacks: { techwriter: qwen3-coder:30b }`. |

**Validation (`checkConfig`, extended)**: `checkJudgeTier`-adjacent — a `fallbacks` entry naming a judge role (`kind === "judge"`) is refused by name (`judge-fallback-forbidden`, K8's own rule) before any runtime dispatch could ever see it (research.md R7) — a judge's "no fallback" guarantee holds even if a future caller's own code forgot to re-check it.

## §6. `checkLocality` — rewritten around a factory's own profile and egress, not a role-kind carve-out

| Factory profile | Role resolves to | Outcome |
|---|---|---|
| `local-only` (default) | `local` | unchanged, always allowed |
| `local-only` (default) | `private` or `remote` | **refused, unconditionally — including a judge** (research.md R4, FR-013: strictly stronger than r45's own incidental local-only guarantee, since this row makes the refusal a policy fact rather than an absence of configuration) |
| `hybrid` / `remote-first` | `private` or `remote` | allowed only when §3/§4's own egress check (§7) allows that role's own request shape to that locality — for ANY role kind (FR-020), while a judge keeps every one of its r45-built guarantees regardless (FR-023) |

## §7. Egress check — a new, general per-factory check, run in ADDITION to (never instead of) a remote judge's existing, narrower default

Not a persisted entity. Before any role's outgoing request whose resolved binding is `private`/`remote`, the
content about to be sent is checked against `factories/<name>.yaml`'s own `egress.rules` (§3) — categorized,
scanned by the existing `findSecretLike` matcher, and redacted only where the matching rule names `redact: true`.
An unmatched or disallowed category blocks the request outright and commits an `egress.blocked` signal (§10) —
never a silently trimmed send (FR-032). A remote-bound JUDGE's own existing, r45-built allowlist
(`judgeContextAllowlist`, unchanged) runs FIRST and unconditionally, as a floor this new, broader check can only
narrow further, never widen past (FR-035, research.md R5).

## §8. `model.request.settled` — a NEW committed event, for every model request this row's routing touches

| Field | Type | Notes |
|---|---|---|
| `role` | `string` | the role that made the request |
| `requestedModel` / `servedModel` | `string` | equal except on a mismatch (unchanged meaning from r45's own, narrower, non-durable record) |
| `provider` | `string` | |
| `locality` | `"local" \| "private" \| "remote"` | from §1/§6's own resolution |
| `factory` / `row` | `string` | ties the request to the durable spend projection's own scope (§9) |
| `tokens` | `{input: number, output: number}` | |
| `costUsd` | `number` | `0` for a `local` request — keeps one event shape for every request, local or not (research.md R6) |
| `mismatch` | `boolean` | unchanged meaning from r45 |

Committed via `appendEvent`, the same `model-commands.ts`-style pattern `model.checked` already uses (research.md R6) — one event per request, for every role, not only a judge's.

## §9. Durable spend — a read-side projection over §8, not a new mutable counter

A factory's or a roadmap row's own current spend is `sum(costUsd)` over every `model.request.settled` event
naming that `factory`/`row` since the budget's own configured start — rebuilt from the record alone (Principle
VII/IX), the same discipline `config-events.ts` already uses for `config.changed` (research.md R6). `pause-rules.ts`'s
existing budget-pause RULE (compare a cumulative figure to a configured ceiling, raise a signal) is kept
unchanged; only the SOURCE of the cumulative figure changes, from an in-memory closure variable to this
projection, queried once per request. A reached ceiling — factory-level or row-level, independently (§3,
Clarifications) — pauses the next step that would spend against the ONE reached, via the SAME `shouldHold`
consultation r45 already built (unchanged call site).

## §10. `model.fallback` — a NEW committed event; judges excluded by construction, not by a runtime guard

| Field | Type | Notes |
|---|---|---|
| `role` | `string` | never a judge role (§5's own config-check refusal makes this unreachable for a judge, research.md R7) |
| `fromTier` / `toTier` | `string` | the `tiers.yaml` tier names |
| `fromModel` / `toModel` | `string` | the resolved model ids |
| `reason` | `string` | why the primary failed (unreachable, refused) |

Fired by `callModel`'s own failure-handling branch, gated on `kind !== "judge"` BEFORE any fallback lookup runs
(research.md R7) — the SAME request is retried exactly once against the fallback tier's own resolved model.
`egress.blocked` (§7) is a signal, not this event — a disallowed fallback target is refused at `kiln check
config` time (§5), never discovered at request time.

## §11. Needs You fold — a NEW read-side addition, reading the EXISTING health-signal store

Not a persisted entity. `packages/server/src/needs.ts`'s `worthKnowing()` gains a function reading
`store.listSignals()` (the SAME store r45's `raiseSignal`/`raiseBrokenGuarantee` already write to) for this row's
own conditions (a reached budget, §9; an egress refusal, §7; an unreachable provider with no fallback
configured) and maps each open signal to a `NeedsYouItem`: `section: "waiting-on-you"` when its matching
`health.yaml` rule's `action` is `"pause"`/`"hold"` (it is blocking a step right now), `section: "worth-knowing"`
otherwise (research.md R8). A judge's own existing unreachable-wait is included on the same footing as any other
role's.

## §12. S9 "Models & policy" — projections only, no new entity

`GET /models-and-policy` assembles: §3's own profile/locality per factory and §11's own open `egress.blocked`
count (region R2); the parsed config tree's own role→model bindings plus §6/§7's own policy notes (R3); §9's own
durable spend per factory (R4); `model.checked` events' own checked/by-policy status per catalog entry (R5); and
`config.changed` events (R45-built, unchanged mechanism), rendered with a small per-file-path title lookup, as
the Changes log (R6). `POST /factory/profile|egress|budget|routing` each write into `factories/<name>.yaml`,
run `checkConfig`, and apply-and-commit `config.changed` on success — refusing, by name, anything a direct
config edit would also refuse (research.md R10, FR-065).

## §13. Credentials — a declared locator shape, no resolution behind it

`ProviderFile.credentials` (§1) accepts a `keychain:<name>` locator as a well-formed string; no code resolves it
to a real credential anywhere in this row (research.md R9, FR-070/071) — an unresolvable `keychain:` locator
surfaces as an ordinary, named authentication failure at the one real call site that needs the value, the same
place a missing environment variable already surfaces today.

## Out of scope — confirmed, not merely omitted

No native OS-keychain resolution behind §13's locator (FR-071). No host-level "is Ollama's cloud feature toggle
off" check — r28's own scope (FR-092, research.md R11). No Insights screen (S16) or model-recommendation surface
(FR-093). No change to the SAME-model multi-provider pinning shape r45 already built (§2's `providers` field,
untouched) — §5/§10's new fallback concept is a genuinely different mechanism, for a genuinely different model,
never confused with it.
