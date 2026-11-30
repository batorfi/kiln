# Contract: `kiln check config` (`record/src/config/`, `checks/config.ts`)

**Spec**: FR-001 … FR-012, FR-030 … FR-032, FR-050 · **PRD**: CFG-1, CFG-3, CFG-7 · **Research**: R2, R5, R6, R7, R8, R9

Types and signatures only. Everything here lives in `packages/record/src/config/` — pure, offline, zero import of `durable`/`lane`/`workers`, directly or transitively (research R2). `checks/config.ts` is the thin registrant `checks/index.ts` calls; `kiln check config` (bare, no `--apply`) never writes to the store and never makes a network call.

```ts
// read.ts
interface ParsedConfig {
  roles: Map<string, RoleFile>;
  tiers: Record<string, Tier>;
  providers: Map<string, ProviderFile>;
  models: Map<string, ModelEntry>;
}
function readConfig(dir: string): ParsedConfig;        // throws ConfigParseError (named, never a bare SyntaxError) on malformed YAML/frontmatter — caught by checkConfig, turned into a failure, never propagated raw

// schema.ts
function validateShape(parsed: ParsedConfig): Fault[];  // FR-002/003/004: required fields, closed objects, unknown-role-named-in-tiers.yaml, duplicate role names (Edge Cases)

// judge-tier.ts
function checkJudgeTier(parsed: ParsedConfig, flowRoster: RoleRoster): Fault[];  // FR-010/011 — R7

// locality.ts
function localityOf(modelId: string): "local" | "remote";                        // R9 — also called directly by the catalog loader, independent of this check

// secrets.ts
function findSecretLike(text: string): { pattern: string; line: number } | null; // FR-005 — R8

// check.ts
function checkConfig(dir: string): CheckResult & { parsed?: ParsedConfig };       // the one entry point; `parsed` present only when `ok: true`
```

`Fault = { code: string; detail: string; file?: string }` — the same shape `contracts/src/flow/validate.ts`'s `validateFlow` already returns, reused rather than re-invented.

## What `checkConfig` validates, in one pass, before anything applies (FR-030)

1. Every role file's shape (FR-002): `kind`, `tools` (each name resolved against `contracts/src/tools.ts`'s `TOOL_DECLS`, R11 — moved there from `workers/src/tools.ts` specifically so `record` can check it without the import cycle `checks/boundaries.ts` would otherwise refuse; an unknown name fails `unknown-tool`), `judgesGate`, `version` (present, integer ≥ 1 — absent fails `role-version-missing`).
2. A role file's `role` field matches its own filename stem; two files naming the same role (a case/whitespace variant or a genuine duplicate) fail `role-duplicate` (Edge Cases).
3. Every provider file's `type` (FR-003): anything but `"ollama"` fails `provider-type-unsupported`, naming the value.
4. Every model entry's shape (FR-004): a hand-authored `capabilities` block whose `checkedVersion` does not match a real prior `model.checked` event is indistinguishable from this check's point of view from one that was never checked — treated identically (absent), never trusted. (The record, not the file, is what `model.checked` actually proves; the file is a cache a person could in principle hand-edit, which is exactly why `checkedVersion` must match the entry's own `version` field for the cached value to be used at all.)
5. The judge-tier guarantee (FR-010/011, `judge-tier.ts`): every role in `flowRoster.judges` must have a `tiers.yaml` entry of `strongest`, resolving to a model whose last recorded `capabilities.toolCalling` (if the role's tools are non-empty) is `true`.
6. The `:cloud`/`-cloud` rule (FR-023, `locality.ts`): a `tiers.yaml` binding that resolves to a `remote` model under a local-only policy fails `locality-remote-under-local-only`, naming the tag.
7. No secret material (FR-005, `secrets.ts`): every file under `kiln.config/`, scanned line by line.
8. Never-vacuous (FR-032): zero roles, zero tier entries, or zero models each fail `config-vacuous` on their own.

A failing check returns every fault found (never stops at the first — the same "all faults, not just one" discipline `validateFlow` already has) and applies nothing: `checkConfig` itself never writes anything; `--apply` (see `config-apply.md`) only runs when `ok: true`.

## Never discovered later (FR-012)

The judge-tier and `:cloud` refusals happen inside `checkConfig` itself, synchronously, before `--apply`'s `runCommand` is ever called — never discovered mid-conversation the way an unreadable model was discovered mid-generation before r16's readiness probing existed. A role resolved at `kiln owner` startup (`workers/src/config-roster.ts`, data-model.md §8) reads the **same already-checked** `ParsedConfig` `checkConfig` built, via the owner's own startup sequence refusing to start at all if the last `checkConfig` on this `kiln.config/` tree did not pass (FR-002's User Story 2, Acceptance Scenario 4: "no `kiln.config/` directory at all... fails by name... rather than silently falling back to anything hardcoded" — the same refusal extends to a `kiln.config/` that exists but has never passed its own check).
