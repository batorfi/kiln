# Data model: Configuration as files (row r17)

Entities of the spec, made concrete. Types are TypeScript-shaped for precision; the `kiln.config/` files themselves are plain YAML/Markdown on disk — only the *record* of changes to them is JSON in the store. Decisions are in [research.md](./research.md) (R-numbers).

## 1. The role file (`agents/<role>.md`) — FR-002, R11

On disk, YAML frontmatter plus a Markdown body (the system prompt, verbatim):

```yaml
---
role: worker
kind: work                      # work | judge | planner | keeper | researcher (concept §6.1; this row only emits work/judge)
tools: [read-file, write-file]  # names only — replaySafe comes from contracts/src/tools.ts (R11, moved there so record can check it without an import cycle), never repeated here
judges_gate: null                # null for a producer; a gate key (e.g. "6-review") for a judge
version: 1
---
You are a KILN worker. Use your tools to complete the step you are given…
```

Parsed shape (`record/src/config/read.ts`):

```ts
interface RoleFile {
  role: string;                         // must equal the filename stem (agents/<role>.md) — mismatch is refused by name
  kind: "work" | "judge" | "planner" | "keeper" | "researcher";
  tools: string[];                       // resolved against contracts/src/tools.ts's TOOL_DECLS (R11 — moved out of workers/src/tools.ts so record can import it without a cycle); an unknown name is refused
  judgesGate: string | null;             // a gate key from contracts/src/flow/v2.ts, or null
  version: number;                       // >= 1; required (Edge Cases); never inferred or defaulted
  systemPrompt: string;                   // the body, verbatim
}
```

This row writes exactly six: `architecture-critic`, `design-critic`, `code-reviewer`, `ui-reviewer`, `verifier` (all `kind: judge`, each `judgesGate` set to the gate key naming them judge in `flow/v2.ts`) and `worker` (`kind: work`, `judgesGate: null`) — Clarification 2. The other nine producer names in `flow/v2.ts`'s roster get no file this row (FR-002); `record/src/config/read.ts` never looks for them.

## 2. The tier map (`tiers.yaml`) — FR-001, R7

```yaml
architecture-critic: strongest
design-critic: strongest
code-reviewer: strongest
ui-reviewer: strongest
verifier: strongest
worker: standard
```

```ts
type TierMap = Record<string, "strongest" | "standard" | "cheap" | "per-task">;  // role name -> tier, this row: role must have an agents/<role>.md file (FR-002's six); a name without one is refused (Edge Cases)
```

No `fallbacks` block this row (the concept doc's §6.2 example shows one; FR-051 scopes this row to the roadmap row's own "What it delivers," which does not mention fallbacks — a producer-only concern deferred, not built).

## 3. The provider file (`providers/<name>.yaml`) — FR-003

```yaml
# providers/ollama-local.yaml
type: ollama
endpoint: http://127.0.0.1:11434
residency: managed-by-kiln
residency_budget_bytes: 68719476736   # optional (R15) — absent means cli/src/real-workers.ts's own documented 64 GiB default applies
```

```ts
interface ProviderFile {
  type: "ollama";                 // this row: ANY other value is refused by name (R-nothing-new; Clarification 3). Field exists now so a later type is additive.
  endpoint: string;                 // must be loopback (127.0.0.1 or localhost) under local-only policy — refused otherwise, same shape as the :cloud rule (R16: enforced by schema.ts's checkProvider, found not to be during Phase 5/T029)
  residency: "managed-by-kiln";    // this row's only value; unchanged meaning from r16's residency.ts
  residencyBudgetBytes?: number;    // R15 (found during implementation, T029) — replaces r16's KILN_MODEL_BUDGET_BYTES env var; absent means the CLI's own hardcoded default applies, same precedent as §8's TIER_TIMEOUTS
}
```

**R15 (found during implementation, T029):** `KILN_OLLAMA_PORT`/`KILN_MODEL_BUDGET_BYTES` (r16's env vars, spec Provenance) needed somewhere to live once `cli/src/real-workers.ts` stopped reading them. The port derives from `endpoint`'s own URL (no new field needed); the budget has no other natural home, so `residencyBudgetBytes` is that field — optional, so every pre-R15 fixture and the real tree stay valid unchanged.

## 4. The model catalog entry (`models.yaml`) — FR-004, R7, R9

```yaml
# models.yaml
- id: gemma4:12b
  provider: ollama-local
  family: gemma
  version: "sha256:…"            # the pinned version; a hand-edited capabilities block below this is refused (FR-004)
  tier: strongest                 # which tiers.yaml binding this entry resolves to — exactly one model per tier this row (R14)
  capabilities:                   # written ONLY by `kiln check model` — absent until the first check has run
    toolCalling: true
    streaming: true
    usageAccounting: true
    contextWindow: 8192
    checkedAt: "2026-11-30T10:00:00.000Z"
    checkedVersion: "sha256:…"    # must equal this entry's own `version` — a stale result (checked against an older version) is refused by `kiln check config` (FR-021)
```

```ts
interface ModelEntry {
  id: string;                      // e.g. "gemma4:12b"; R9's localityOf(id) derives "local" | "remote" from this string alone
  provider: string;                 // a providers/<name>.yaml file's own name (the part before .yaml)
  family: string;
  version: string;                  // pinned — a changed value invalidates `capabilities` (FR-021)
  tier: "strongest" | "standard" | "cheap" | "per-task";  // R14 — resolves a tiers.yaml binding to exactly one model entry; a tier with no declaring entry fails `judge-tier-model` when a judge needs it
  capabilities?: Readiness & { checkedAt: string; checkedVersion: string };  // absent until first `kiln check model`; never hand-authored (FR-004)
}
interface Readiness {               // IDENTICAL shape to lane/src/residency.ts's own Readiness (r16, unchanged) — reused, not re-declared
  toolCalling: boolean;
  streaming: boolean;
  usageAccounting: boolean;
  contextWindow: number;
}
```

`capabilities` absent, or `checkedVersion !== version`, means "not yet proven for the version configured now" — `kiln check config`'s judge-tier check (R7) treats either as a failure for a judge role resolved to this model (FR-011), and as a bare note (not a failure) for a producer role, since only judges carry the hard tier-model guarantee this row.

**R14 (found during implementation, T014):** resolving "the model a tier name points to" needs a field naming which tier a model entry serves — this document's earlier draft named none. `tier` is that field; one model entry declares each tier this row (no load-balancing or fallback chains, consistent with §2's "no `fallbacks` block this row"). `judge-tier.ts` (§9) reads it directly rather than inferring a binding any other way.

## 5. The parsed, checked configuration — not persisted, read once per process

```ts
interface ParsedConfig {
  roles: Map<string, RoleFile>;          // keyed by role name, from agents/*.md
  tiers: TierMap;
  providers: Map<string, ProviderFile>;  // keyed by provider name
  models: Map<string, ModelEntry>;       // keyed by model id
}

interface CheckResult {                  // IDENTICAL shape to checks/index.ts's own CheckResult (r12) — reused verbatim
  name: "config";
  ok: boolean;
  failures: { code: string; file?: string; detail: string }[];
  scanned?: number;
  notes: string[];
}
```

`checkConfig(dir: string): CheckResult` (`record/src/config/check.ts`) is the single entry point `checks/config.ts` calls; it both returns the `CheckResult` and (on `ok: true`) returns the `ParsedConfig` it built along the way, so `workers/src/config-roster.ts` (§8) can reuse the exact same parse-and-validate pass at `kiln owner` startup rather than parsing twice with two chances to disagree.

**Never-vacuous (FR-032):** `checkConfig` fails `config-vacuous` if `roles.size === 0`, `tiers` has no entries, or `models.size === 0` — matching every existing `kiln check` subcommand's own discipline (`checks/record.ts`'s `record-vacuous`, `checks/network-lint.ts`'s own pattern).

**"Read once per process" (Phase 7/T043, R18): precisely, read once at process start, and again only on a committed `config.changed`/`agent.version-changed`/`model.checked` — never on any other schedule, and never mid-turn for a step already resolved.** `cli/src/config-watch.ts`'s poller is what makes the second half concrete: it calls `loadConfigRoster` again when (and only when) one of those three events lands, replacing the cache a later `bindConversationRole`/`toolsFor` call reads. A step that already called `bindConversationRole` holds its own returned snapshot — the swap never reaches back into an object a caller already has.

## 6. The content-addressed config blob (R10) — the new document family

```ts
// kiln.config-blob/<sha256> — write-once; writing an existing hash is a no-op (the content, by definition, already matches)
interface ConfigBlob {
  content: string;   // the exact bytes of one version of one kiln.config/ file, as read at apply time
}
```

Never deleted, never overwritten — its own key is the SHA-256 of its content, so two writes of identical bytes (a revert, or two files sharing wording) collapse to one document, and nothing is ever looked up except by the hash a `config.changed`/`agent.version-changed` event already names.

## 7. Events — three new catalog types (R5)

| Type | Schema (closed; `additionalProperties: false` throughout) | Committed by |
|---|---|---|
| `config.changed` | `{ file: string, beforeRef?: string, beforeDigest?: string, afterRef: string, afterDigest: string }` — required: `file`, `afterRef`, `afterDigest`; no `actor` field (corrected, Phase 7/T039 — `actor` is already a universal event-envelope field, same fix R17 already made for `model.checked`) | `cli/src/config-commands.ts`'s `--apply` path, via `runCommand` |
| `agent.version-changed` | `{ role: string, fromVersion: number \| null, toVersion: number, beforeRef?: string, beforeDigest?: string, afterRef: string, afterDigest: string }` — required: `role`, `toVersion`, `afterRef`, `afterDigest`; no `actor` field, same correction | same path, when the changed file is `agents/<role>.md` |
| `model.checked` | `{ modelId: string, provider: string, version: string, capabilities: { toolCalling: boolean, streaming: boolean, usageAccounting: boolean, contextWindow: number } }` — no `actor` field: `actor` is already a universal event-envelope field, never duplicated into `data` (R17, found during implementation, Phase 6/T033) | `cli/src/model-commands.ts`, via `runCommand`, after a real probe (never inside the commit) |

`lane.*` is untouched by this row (FR-050). `unit.started` is the one exception: it gains schema version 2 (R13) — `roleVersion: int | null`, required, `null` only on an upcasted pre-r17 v1 event, a real integer on every event this row's code emits (every real step now binds to one of this row's six roles, each with a mandatory `version`). `upcast[1]`/`downcast[2]` round-trip losslessly, proven by `kiln check record`'s own existing discipline — this is a versioned addition to an actively-emitted type, not a breaking change, and it satisfies FR-043 without a new event or a timeline join.

## 8. The conversation-role resolver (R12) — replaces `workers/src/roster.ts`

```ts
// workers/src/config-roster.ts — same call-site signature `roster.ts` already had
export function bindConversationRole(role: string, flowRoster: RoleRoster): { tier: Tier; timeoutMs: number; systemPrompt: string };
export function toolsFor(role: string): ToolDecl[];  // unchanged signature; now resolves the role's ParsedConfig entry instead of PROVISIONAL_ROSTER
export function loadConfigRoster(dir: string, flowRoster: FlowRoster): ParsedConfig;  // Phase 5/T027: runs checkConfig and caches its parsed tree module-side — the "read once per process start" below, made concrete
```

`timeoutMs` comes from a small, hardcoded `TIER_TIMEOUTS: Record<Tier, number>` in `config-roster.ts` itself (`strongest: 180_000, standard: 120_000, cheap: 60_000, "per-task": 120_000`) — the spec's own "What it delivers" names no per-role timeout field in `agents/*.md`, so this row keeps r16's existing tier-keyed timeout shape rather than inventing a new one (R12's own "do not re-litigate what a later row owns").

**Correction (found during implementation, Phase 5/T028):** the call site resolving a role is `workers/src/conversation.ts`'s `runTurn` (which `cli/src/gate-commands.ts`/`real-workers.ts` wire into `durable`'s `Services.workers` port), not `durable/src/tasks/unit.ts` itself — `unit.ts` never imports `workers` (R2's own port-inversion) and needed no change at all; it already only ever calls `s.workers!.runTurn(...)`, unaware of where a role name resolves. `loadConfigRoster(dir, flowRoster)` is called exactly once, by `cli/src/real-workers.ts`'s `createRealWorkers()`, before any lane/residency object is constructed (T030) — never mid-conversation, which is what "read once per process start" (§5) means concretely.

## 9. The judge-tier and locality checks — pure functions, no new state

```ts
// record/src/config/judge-tier.ts
export function checkJudgeTier(parsed: ParsedConfig, flowRoster: RoleRoster): { code: string; detail: string; file?: string }[];

// record/src/config/locality.ts
export function localityOf(modelId: string): "local" | "remote";  // ":cloud"/"-cloud" suffix -> "remote"; everything else -> "local"

// record/src/config/secrets.ts
export function findSecretLike(text: string): { pattern: string; line: number } | null;
```

Not persisted — called fresh by `checkConfig` on every run (R7/R9), and `localityOf` is also called directly by the model-catalog loader so a listing reports locality correctly even with no check having run (User Story 5, Acceptance Scenario 2).

## 10. The provisional boundary edges — none new for `checks`; one deleted, one reused for `workers`

`checks/boundaries.json` is unchanged at the layer-table level (`checks: imports: [contracts, record]` already covers the new `record/src/config/` tree). `workers: imports: [contracts, record, lane]` (unchanged from r16) now also covers `config-roster.ts`'s import of `record/src/config`. The provisional `durable → workers` edge r16 added stays, unchanged in direction and meaning (`unit.ts` still calls into `workers` through the same port). `workers/src/roster.ts` and its exports (`PROVISIONAL_ROSTER`, `PROVISIONAL_JUDGES`, `isProvisionalJudge`, `UnknownRoleError`) are deleted outright — not kept beside the new module (spec Provenance, FR-002).
