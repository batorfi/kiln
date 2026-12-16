# Data Model: Health and broken guarantees

Entities map directly to `spec.md`'s own Key Entities. Storage choices follow research.md R2.

## 1. Signal (`health_signal`, `WorkshopStore`, per host)

| Field | Type | Notes |
|---|---|---|
| `id` | text (uuid7) | same id scheme every other committed event already uses |
| `domain` | text | one of `health.md` §4's domains: `steps`, `models`, `hosts`, `record-views`, `gates`, `policy-security`, `knowledge`, `configuration`, `teams`, `bench` |
| `conditionKey` | text | stable key the baseline (§2) and de-duplication (FR-006) key off |
| `headline` | text | |
| `subject` | text | what the signal concerns — a model id, a factory id, a host name, etc. |
| `severity` | `"critical" \| "warning" \| "info"` | broken-guarantee signals are always `"critical"` and carry `brokenGuarantee: true` (below) |
| `raisedAt` | integer (ms) | |
| `updatedAt` | integer (ms) | bumped, never duplicated, on new evidence of the SAME `conditionKey` (FR-006) |
| `resolvedAt` | integer (ms) \| null | set the moment the clearing condition holds (FR-006) |
| `since` | integer (ms) | first-ever raise of this `conditionKey`, even across resolve/re-raise cycles |
| `recurrenceCount` | integer | how many times this `conditionKey` has re-raised since first seen |
| `whyItMatters` | text | |
| `evidence` | JSON (text column) | the concrete numbers/facts behind the signal |
| `likelyCause` | text \| null | explicitly labelled a guess when present (FR-002) |
| `suggestedAction` | text \| null | |
| `directorAction` | text \| null | what the director already did, and by which rule (FR-002, FR-014) — set only for broken-guarantee signals and pause-only-rule-triggered holds |
| `clearsWhen` | text | human-readable; the actual clearing check is `conditionKey`-specific code, not stored data |
| `state` | `"raised" \| "acknowledged" \| "snoozed" \| "resolved"` | |
| `snoozedUntil` | integer (ms) \| null | never set when `brokenGuarantee` (FR-012) |
| `acknowledgedAt` | integer (ms) \| null | |
| `brokenGuarantee` | boolean | when true: never snoozable (FR-012), severity never configurable (FR-011), and a `health.broken_guarantee` event (§4) is ALSO committed — this row is the queryable "current state" half; the event is the permanent half |
| `lastDigestAt` | integer (ms) \| null | the one-line-a-day re-surface for a persisting acknowledged warning (FR-026) |

**Lifecycle**: raised → (updated)* → resolved, with optional acknowledged/snoozed side-states in between (not a
linear replacement of `state`'s other values — an acknowledged signal still resolves the moment its condition
clears, exactly as an un-acknowledged one would).

## 2. Baseline (`health_baseline`, `WorkshopStore`, per host)

| Field | Type | Notes |
|---|---|---|
| `domain`, `conditionKey` | text | composite key with `host` (implicit: one `WorkshopStore` per host, research.md R2) |
| `sampleCount` | integer | baseline is "still learning" (FR-005) below research.md R6's threshold (20) |
| `mean` | real | running mean (Welford) |
| `m2` | real | Welford's running sum of squared differences from the mean — `variance = m2 / sampleCount` |
| `lastValue` | real | the most recent raw observation, for a signal's own evidence to cite verbatim (FR-032: must match a recomputation) |
| `updatedAt` | integer (ms) | |

A baseline is NEVER shared across hosts (FR-031) by construction: it lives inside the one `WorkshopStore` that
host's own watcher opens — there is no query path that could read another host's table.

## 3. Heartbeat (`health_heartbeat`, `WorkshopStore`, per host)

| Field | Type | Notes |
|---|---|---|
| `component` | text | `"watcher"`, or a specific view's own consumer name (e.g. `factory-log`) |
| `lastSeenAt` | integer (ms) | written every watcher tick (research.md R6: 30s) |

`"unknown since <time>"` (FR-021) is computed, never stored: `lastSeenAt` older than three ticks (research.md R6)
means the CLI (research.md R7) reports `unknown since lastSeenAt` for that component rather than reading a
separately-maintained "is it healthy" flag that could itself go stale.

## 4. Broken-guarantee event (`health.broken_guarantee`, the permanent catalog type, research.md R3)

Committed via the existing `appendEvent` path (research.md R2) — never pruned, because that log has no deletion
path at all.

```ts
{
  type: "health.broken_guarantee",
  subject: string,      // the factory, store, or feature the condition concerns
  data: {
    condition: "gate-settled-without-move" | "judge-off-strongest" | "disallowed-egress"
             | "non-identical-rebuild" | "two-store-owners" | "model-outside-residency",
    evidence: JSON,
    directorAction: string | null,  // what the director's own fail-closed check did, and by which rule (FR-014)
  },
}
```

The six `condition` values are exactly `spec.md` FR-010's own list, in the same order (the 6th, `model-outside-residency`, added during implementation — see FR-010's own note).

## 5. Diagnostic bundle (local file, produced on request, never stored server-side)

```json
{
  "formatVersion": 1,
  "generatedAt": "<ISO time>",
  "kilnVersion": "<version>",
  "host": "<hostname>",
  "configHashes": { "health.yaml": "<sha256>", "tiers.yaml": "<sha256>", "...": "..." },
  "signals": [ /* health_signal rows, current + recently resolved */ ],
  "heartbeats": [ /* health_heartbeat rows */ ],
  "recentSystemEvents": [ /* a bounded recent window of host.*/workshop.* events, no feature/walk content */ ]
}
```

Deliberately excludes anything from a factory's own store (prompts, transcripts, code, artifacts) — only the
host-level supervisor's own tables and the committed `host.*`/`workshop.*`/`health.*` event log, which by
construction never carry feature content (research.md R2/R3). `formatVersion` lets a later bundle shape change
without guessing an earlier one's layout (the Edge Cases entry on this).

## 6. Pause-only director rule (`kiln.config/health.yaml`, research.md R8)

```yaml
rules:
  - name: "pause-on-repeated-model-timeout"   # attributed in directorAction (FR-002, FR-027)
    when: "models.load-timeout"                # a conditionKey (§1)
    action: pause                               # "pause" | "hold" — nothing else is accepted (FR-027)
```

Read through the SAME `ParsedConfig` extension research.md R8 describes; enforced through the `health?: HealthApi`
`Services` port research.md R4 describes — `shouldHold` consults this list against the currently-raised signals
(§1) for the feature's own host, never against the GLOBAL set (a rule never reaches across hosts, mirroring §9's
own per-host scoping).
