# Contract: catalog, profiles, routing, egress, budgets and fallback beyond the judges-only slice

## Declaring a private provider (`kiln.config/providers/<name>.yaml`)

```yaml
# providers/team-vllm.yaml — self-hosted, human-controlled: private, never inferred from type
type: openai-compatible
endpoint: http://10.0.4.20:8000/v1
locality: private
credentials: keychain:team-vllm           # locator accepted and checked; no real keychain resolution yet (FR-071)
data_handling: { training: false, retention_days: 0, region: eu }
```

```yaml
# providers/anthropic.yaml — third-party vendor: remote
type: anthropic
locality: remote
credentials: keychain:anthropic-key
data_handling: { training: false, retention_days: 30, region: eu }
```

`kiln check config` refuses either file if `locality` is absent, isn't one of `local`/`private`/`remote`, or if
`credentials`/`data_handling` is missing or incomplete (data-model.md §1) — before the provider is usable by any
role, under any factory profile.

## A factory's profile, egress and budget (`kiln.config/factories/billing.yaml`)

```yaml
# factories/billing.yaml
profile: hybrid
egress:
  crossFamilyJudging: true
  rules:
    - { category: diff, locality: remote, allow: true }
    - { category: spec, locality: remote, allow: true }
    - { category: path-pattern, pattern: "invoices/**", locality: any, allow: false }   # never leaves, any locality
budget:
  factoryUsd: 10.00
  rows: { r61: 2.00 }
tierOverrides:
  code-reviewer: strongest-cloud
```

`kiln check config` refuses this file if any rule is looser than `policies/egress.yaml`'s own workshop floor
(data-model.md §3/§4), or if `profile` is absent/`local-only` while `egress`/`tierOverrides` are present
(`factory-egress-under-local-only` — a `local-only` factory admits no exception, not even for a judge). This is
the SAME file a Roadmap-gate `approve` move's own `admit.factorySettings` writes when a Decider sets the profile
at admission, and the SAME file `kiln check config --apply`, a CLI command, or an S9 write route (below) all
write later, through one seam (data-model.md §3, research.md R2).

## Cross-family judging, checked against the catalog's own `family`

Given `billing.yaml`'s `egress.crossFamilyJudging: true` above, and `code-reviewer` (a judge) resolved via
`tierOverrides` to a model entry with `family: claude`, while the `worker` role it judges resolves to
`family: qwen` — the binding is accepted. Binding `code-reviewer` to a `family: qwen` model instead (the same
family as its own author role) is refused by name (`judge-same-family-as-author`, data-model.md §3) — before any
request is ever sent.

## Per-role routing — any role, once the factory's own profile and egress allow it

| Factory profile | Role | Resolves to | Outcome |
|---|---|---|---|
| `local-only` (default, no file) | any | `local` | unchanged, always allowed |
| `local-only` | any, including a judge | `private`/`remote` | refused — unconditional (data-model.md §6) |
| `hybrid` (`billing.yaml` above) | `worker` | `private`/`remote`, matching an `allow: true` egress rule | **allowed** — the row's own namesake generalization |
| `hybrid` | `worker` | `private`/`remote`, matching the `invoices/**` `allow: false` rule | refused, by name, at the point the request is about to be sent (§ below) |
| any profile | a judge | any remote binding | every r45-built guarantee (pinned-only, no fallback, served-model-mismatch) still applies, unchanged (data-model.md §6) |

## Egress check — every role's outgoing request, not only a judge's `read-file`

Before a `worker` role's request under `billing.yaml` sends a tool result naming a path under `invoices/`, the
content is checked against the matching `allow: false` rule and blocked outright — an `egress.blocked` signal is
raised (naming the rule and the role), and the request is never sent, not even in a redacted form
(data-model.md §7). A remote-bound `code-reviewer` judge's OWN narrower, r45-built allowance (the diff, the
spec, the design, touched files and direct dependents) still applies first and unconditionally — `billing.yaml`'s
own broader `allow: true` for `category: diff` never widens what that judge may read past its existing default.

## Budgets — durable, independent per factory and per row

Given `billing.yaml`'s `budget: { factoryUsd: 10.00, rows: { r61: 2.00 } }`: every `model.request-settled` event
(data-model.md §8) naming `factory: billing` counts toward BOTH the `$10.00` factory ceiling and, when it also
names `row: r61`, the `$2.00` row ceiling — two independent, durable running totals (data-model.md §9), each
rebuildable from the record alone. Reaching `r61`'s own `$2.00` pauses the next step that would spend against
`r61` specifically; a DIFFERENT row in the same factory, still under the factory's own `$10.00`, is unaffected
until the factory total itself is also reached.

## Fallback as policy — work roles only, never a judge

```yaml
# tiers.yaml
techwriter: gemma4:27b
fallbacks:
  techwriter: qwen3-coder:30b     # a DIFFERENT model/tier — never the same model via a second provider (that stays models.yaml's own `providers` shape)
```

When `techwriter`'s primary (`gemma4:27b`) is unreachable, `callModel` retries once against `qwen3-coder:30b` and
commits a `model.fallback` event naming both tiers and the reason (data-model.md §10) — never silent. Adding a
`fallbacks` entry naming a judge role (e.g. `code-reviewer: gemma4:27b`) is refused outright by `kiln check
config` (`judge-fallback-forbidden`) — a judge's own unreachable-provider step always waits and says why,
regardless of what `tiers.yaml` names.

## Policy stops — visible in Needs You, not only `kiln health`

A reached budget (either kind above), an `egress.blocked` signal, and an unreachable provider with no fallback
configured each appear as a `NeedsYouItem` — `section: "waiting-on-you"` when the matching `health.yaml` rule's
own `action` is `pause`/`hold` (it is blocking a step right now), `section: "worth-knowing"` otherwise
(data-model.md §11). This is the SAME `store.listSignals()` `kiln health` already reads — a new read-side fold,
not a second signal-raising path.

## The Models & policy screen — reading and writing the same files, through the same check

`GET /models-and-policy` renders `billing.yaml`'s own profile/locality (region R2), `code-reviewer`'s cross-family
binding with its own policy note (R3), the `$10.00`/`$2.00` budgets and their current durable spend (R4), the
catalog's checked/by-policy status (R5), and the `config.changed` history for every edit above (R6, data-model.md
§12). `POST /factory/budget` with `{factory: "billing", factoryUsd: 15.00}` writes the new ceiling into
`billing.yaml`, runs `checkConfig`, and commits `config.changed` on success — submitting a profile change a
`local-only`→`hybrid` factory's own egress rules would make `factory-egress-under-local-only`-invalid is refused
by name, identically to editing the file directly (FR-065).
