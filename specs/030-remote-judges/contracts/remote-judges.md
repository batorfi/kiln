# Contract: binding, calling, and auditing a remote judge

## Declaring a remote provider (`kiln.config/providers/<name>.yaml`)

```yaml
# providers/anthropic-direct.yaml — a direct vendor provider; no endpoint, no credential field
type: anthropic
```

```yaml
# providers/openrouter.yaml — pinning lives on the MODEL entry (below), not here
type: openrouter
```

Credential: set the vendor's own fixed environment variable before starting `kiln owner` — `ANTHROPIC_API_KEY`
for `type: anthropic`, `OPENROUTER_API_KEY` for `type: openrouter` (data-model.md §1, research.md R4). Neither
file names a credential location; `kiln check config` never reads process environment (it makes no network call
and stays reachable from the static `checks/` path).

## Binding a judge to a pinned remote model (`kiln.config/models.yaml`)

```yaml
- id: judge-remote-strongest     # KILN's own stable tier-resolution key — unchanged shape, never a wire id
  tier: strongest
  family: claude
  version: "5.5"
  providers:
    - { name: anthropic-direct, modelId: claude-opus-5-5 }
    # - { name: anthropic-bedrock, modelId: anthropic.claude-opus-5-5-v1:0 }   # optional: same model, 2nd vendor
  allowFallbacks: false
  dataCollection: deny
  zdr: true
  requireParameters: true
```

`kiln.config/tiers.yaml` binds a judge role to `strongest` exactly as it would for a local model — nothing about
the ROLE'S OWN binding changes; only the model entry `strongest` resolves to is remote. `kiln check config`
refuses this entry if `providers` is empty, names more than two providers, names a provider whose own
`openrouter`-routed model resolves to the `anthropic-messages` API shape (pinning undeliverable, data-model.md
§2), or is missing any of `allowFallbacks`/`dataCollection`/`zdr`/`requireParameters`. `checkLocality` accepts
this binding ONLY because the bound role's own `kind` is `judge` (data-model.md §3) — the identical entry bound
to a `work`/`planner`/`keeper`/`researcher` role is refused.

## `kiln check model <id>` — the remote round trip

Extended (research.md R5): for a `providers`-bearing model entry, makes one real, minimal round trip to the
PRIMARY provider's own pinned model (never the fallback, never a router-chosen one), offering one trivial tool
and confirming the response used it, then records the SAME `model.checked` event shape
(`toolCalling`/`streaming`/`usageAccounting`/`contextWindow`) a local Ollama probe already produces. A judge role
bound to this model entry only passes `checkJudgeTier`'s existing `hasTrustedCapabilities` gate once this command
has run successfully — exactly the same requirement a local judge already has.

## What runs where — unchanged for workers and the planner

A worker or planner role's own tier binding is read and resolved exactly as before; nothing in this row changes
what model a non-judge role runs on unless an Operator separately re-binds it (and even then, data-model.md §3's
exception never applies to that role — FR-053). The worker/planner steps of a feature whose gate uses a remote
judge are unaffected and continue to run against whatever local model their own tier already names.

## Judge-context egress — what a remote judge's `read-file` may return

| Read target | Local judge | Remote-bound judge |
|---|---|---|
| The diff's own touched files | returns content | returns content |
| The specification / the design document | returns content | returns content |
| A touched file's direct dependents' own interfaces | returns content | returns content |
| Anything else in the workspace | returns content (unrestricted, as today) | refused by name — outside the judge-context allowance |
| An otherwise in-allowance file matching the secret-scan | returns content (unrestricted, as today) | refused by name — withheld as secret-shaped, never redacted-and-returned |

A refused `read-file` call never executes a second time with different arguments to "get around" the refusal —
the model is told plainly why, the same way any other tool refusal already reads (data-model.md §4).

## Recording and the served-model guarantee

Every remote judge request — regardless of outcome — commits a record naming the model requested, the model
served, the provider, and the cost (data-model.md §5), visible on that gate's own brief. When the served model
differs from the one requested, a `judge-served-model-mismatch` broken-guarantee signal is raised (critical,
permanent) and that response's own verdict is discarded — the judged step is treated as not yet judged, never as
approved or objected by an unconfirmed model.

## Budget and availability

| Condition | What happens | Where it's visible |
|---|---|---|
| The single, global remote-judge-spend ceiling is reached | the NEXT judged step that would spend against it pauses; no skip, no downgrade | Needs You, naming the budget and the amount reached (data-model.md §7) |
| A person raises the ceiling | judged steps resume; nothing else changes | — |
| A judge's pinned provider/model is unreachable | that judged step fails this attempt, naming the judge and the reason; never substitutes a different model or provider | Needs You, the same failed-step surface a local timeout already uses (data-model.md §8) |

## What this contract forbids

- A judge's own model/provider choice is never automatic — no router-chosen model, no unranked fallback, no
  precision suffix left unpinned (FR-002/003).
- A second provider in a pinned list is never a different model — only the identical logical model through a
  second vendor (FR-005).
- A remote judge never reads, and KILN never sends, anything outside its own computed judge-context allowance,
  or anything secret-shaped — the read is refused outright, never trimmed and sent in part (FR-010/011/012).
- A reached budget never skips or downgrades a judge — it pauses the next judged step and says so by name
  (FR-020/021).
- An unreachable judge never falls back to a different model, provider, or a local substitute — it waits and
  says why (FR-022).
- A served-model mismatch's own verdict is never used to settle a gate (FR-031).
- No remote binding, pinning, egress-allowlisting, budget, or served-model checking is built for any role other
  than a judge (FR-004/053) — a non-judge role resolving remote (an Operator's own explicit choice) gets a
  working call and none of the above.
