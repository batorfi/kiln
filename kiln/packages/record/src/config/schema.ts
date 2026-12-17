// `record/src/config/schema.ts` (r17, T011, contracts/config-check.md, FR-002/003/004): shape validation over an
// already-parsed `ParsedConfig` — required fields, closed shapes, unknown tool names, duplicate/mismatched role
// names, unsupported provider types, and a hand-edited capabilities block treated as absent, never trusted.
import { isKnownTool } from "#contracts/tools.ts";
import type { HealthConfigFile, ModelEntry, ParsedConfig, ProviderFile, RoleFile } from "./read.ts";

export interface Fault {
  code: string;
  detail: string;
  file?: string;
}

const ROLE_KINDS = new Set(["work", "judge", "planner", "keeper", "researcher"]);
/** r45 (FR-001, data-model.md §1): "anthropic" (the direct-vendor example) and "openrouter" join "ollama" — the
 * only two remote kinds this row builds. */
const PROVIDER_TYPES = new Set(["ollama", "anthropic", "openrouter"]);
const REMOTE_PROVIDER_TYPES = new Set(["anthropic", "openrouter"]);

/** r45 (research.md R3): every OpenRouter model whose own pi-ai catalog entry resolves to the `anthropic-messages`
 * API shape is, confirmed by direct inspection of `providers/data/openrouter.json`, an `anthropic/...`-prefixed
 * id — and every one of that catalog's `anthropic/...` ids uses that shape. `record` cannot import `@earendil-
 * works/pi-ai` itself (`checks/boundaries.json`'s own `pi-ai-workers` external is pinned `onlyIn: ["workers"]`),
 * so this is a small, duplicated, record-owned fact — not a reach into pi-ai's own catalog — and is only as
 * robust as that one real prefix convention: a future OpenRouter catalog change naming a different org prefix
 * for an `anthropic-messages`-shaped model would not be caught here. */
function openRouterModelNeedsAnthropicMessages(modelId: string): boolean {
  return modelId.startsWith("anthropic/");
}

/** Loopback test matching this codebase's own canonical definition (`checks/loopback.ts`'s `isLoopbackHost` —
 * copied, not imported: `record` cannot import `checks/`, boundaries.json). Found during code review (R24):
 * the previous literal-only set (just "127.0.0.1") refused a genuinely loopback endpoint like 127.0.0.2,
 * diverging from how `checks/network-lint.ts` classifies the identical host. */
function isLoopbackHostname(hostname: string): boolean {
  const h = hostname.trim().toLowerCase();
  if (h === "localhost" || h === "::1" || h === "[::1]") return true;
  const m = /^127\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(h);
  return m !== null && m.slice(1).every((octet) => Number(octet) <= 255);
}

function checkRole(stem: string, r: RoleFile, faults: Fault[]): void {
  if (typeof r.role !== "string" || r.role.trim() === "") {
    faults.push({ code: "role-field-missing", file: r.file, detail: `${r.file}: no non-empty "role" field` });
    return;
  }
  if (r.role !== stem) {
    faults.push({ code: "role-name-mismatch", file: r.file, detail: `${r.file}: declares role "${r.role}", but the filename stem is "${stem}"` });
  }
  if (typeof r.kind !== "string" || !ROLE_KINDS.has(r.kind)) {
    faults.push({ code: "role-kind-invalid", file: r.file, detail: `${r.file}: "kind" must be one of ${[...ROLE_KINDS].join(", ")}, got ${JSON.stringify(r.kind)}` });
  }
  if (!Array.isArray(r.tools)) {
    faults.push({ code: "role-tools-invalid", file: r.file, detail: `${r.file}: "tools" must be a list of tool names, got ${JSON.stringify(r.tools)}` });
  } else {
    for (const t of r.tools) {
      if (typeof t !== "string" || !isKnownTool(t)) {
        faults.push({ code: "unknown-tool", file: r.file, detail: `${r.file}: names tool "${String(t)}", which is not declared in contracts/src/tools.ts` });
      }
    }
  }
  if (r.judgesGate !== null && typeof r.judgesGate !== "string") {
    faults.push({ code: "role-judges-gate-invalid", file: r.file, detail: `${r.file}: "judges_gate" must be a gate key string or null, got ${JSON.stringify(r.judgesGate)}` });
  }
  if (typeof r.version !== "number" || !Number.isInteger(r.version) || r.version < 1) {
    faults.push({ code: "role-version-missing", file: r.file, detail: `${r.file}: "version" must be an integer >= 1, got ${JSON.stringify(r.version)}` });
  }
}

function checkDuplicateRoleNames(roles: ParsedConfig["roles"], faults: Fault[]): void {
  const byRoleName = new Map<string, string[]>();
  for (const [stem, r] of roles) {
    if (typeof r.role !== "string") continue; // already faulted above
    const key = r.role.trim().toLowerCase();
    byRoleName.set(key, [...(byRoleName.get(key) ?? []), stem]);
  }
  for (const [name, stems] of byRoleName) {
    if (stems.length > 1) {
      faults.push({ code: "role-duplicate", detail: `role "${name}" is declared by more than one file: ${stems.map((s) => `agents/${s}.md`).join(", ")}` });
    }
  }
}

function checkProvider(name: string, p: ProviderFile, faults: Fault[]): void {
  if (typeof p.type !== "string" || !PROVIDER_TYPES.has(p.type)) {
    faults.push({ code: "provider-type-unsupported", file: p.file, detail: `${p.file}: provider "${name}" has type ${JSON.stringify(p.type)}; only "ollama", "anthropic", or "openrouter" is supported this row` });
    return;
  }
  // r45 (data-model.md §1): a remote provider needs no `endpoint` at all — pi-ai's own provider factories
  // already hardcode their own base URL, and this row's whole credential story is that vendor's own fixed
  // environment variable (research.md R4), never a field here.
  if (REMOTE_PROVIDER_TYPES.has(p.type)) return;
  if (typeof p.endpoint !== "string" || p.endpoint.trim() === "") {
    faults.push({ code: "provider-endpoint-invalid", file: p.file, detail: `${p.file}: provider "${name}" has no non-empty "endpoint"` });
  } else {
    // R16 (found during implementation, T029): data-model.md §3 and spec.md's own Provider entity both say an
    // endpoint "must be loopback ... under local-only policy — refused otherwise, same shape as the :cloud rule"
    // (constitution VIII) — nothing enforced that until now. Every existing fixture and the real kiln.config/
    // already uses 127.0.0.1, so this closes a real gap rather than reacting to anything it would have broken.
    let hostname: string | undefined;
    try {
      hostname = new URL(p.endpoint).hostname;
    } catch {
      faults.push({ code: "provider-endpoint-invalid", file: p.file, detail: `${p.file}: provider "${name}"'s endpoint "${p.endpoint}" is not a parseable URL` });
    }
    if (hostname !== undefined && !isLoopbackHostname(hostname)) {
      faults.push({ code: "provider-endpoint-not-loopback", file: p.file, detail: `${p.file}: provider "${name}"'s endpoint "${p.endpoint}" is not loopback (127.0.0.1/localhost) — refused under local-only policy (constitution VIII)` });
    }
  }
  if (p.residencyBudgetBytes !== undefined && (typeof p.residencyBudgetBytes !== "number" || !Number.isInteger(p.residencyBudgetBytes) || p.residencyBudgetBytes <= 0)) {
    faults.push({ code: "provider-budget-invalid", file: p.file, detail: `${p.file}: provider "${name}" has a "residency_budget_bytes" that is not a positive integer, got ${JSON.stringify(p.residencyBudgetBytes)}` });
  }
}

/** A hand-edited capabilities block is trusted only when checkedVersion matches the entry's own pinned version —
 * otherwise it is indistinguishable from one that was never checked, and MUST be treated as absent (FR-004). */
export function hasTrustedCapabilities(m: ModelEntry): boolean {
  if (!m.capabilities) return false;
  return m.capabilities.checkedVersion === m.version;
}

/** r45 (data-model.md §2, research.md R2/R3, FR-002/003/005): a model entry is EITHER local (`provider`,
 * unchanged) OR remote-pinned (`providers`, new) — never both, never neither. */
function checkRemotePinning(id: string, m: ModelEntry, providers: Map<string, ProviderFile>, faults: Fault[]): void {
  if (!Array.isArray(m.providers)) {
    faults.push({ code: "model-providers-invalid", file: m.file, detail: `${m.file}: model "${id}"'s "providers" must be a list, got ${JSON.stringify(m.providers)}` });
    return;
  }
  if (m.providers.length === 0 || m.providers.length > 2) {
    faults.push({ code: "model-providers-invalid", file: m.file, detail: `${m.file}: model "${id}" names ${m.providers.length} providers; must be 1 or 2 (FR-005)` });
  }
  for (const entry of m.providers) {
    if (typeof entry !== "object" || entry === null) {
      faults.push({ code: "model-providers-invalid", file: m.file, detail: `${m.file}: model "${id}" has a providers entry that is not a mapping` });
      continue;
    }
    const e = entry as Record<string, unknown>;
    if (typeof e.name !== "string" || !providers.has(e.name)) {
      faults.push({ code: "model-provider-unresolved", file: m.file, detail: `${m.file}: model "${id}" names provider "${String(e.name)}", which has no providers/${String(e.name)}.yaml` });
      continue;
    }
    if (typeof e.modelId !== "string" || e.modelId.trim() === "") {
      faults.push({ code: "model-providers-invalid", file: m.file, detail: `${m.file}: model "${id}"'s provider "${String(e.name)}" has no non-empty "modelId"` });
      continue;
    }
    const provider = providers.get(e.name)!;
    if (provider.type === "openrouter" && openRouterModelNeedsAnthropicMessages(e.modelId)) {
      faults.push({
        code: "provider-pinning-not-deliverable",
        file: m.file,
        detail: `${m.file}: model "${id}"'s OpenRouter model "${e.modelId}" resolves to the anthropic-messages API shape, which carries no pinning passthrough (research.md R3) — bind it through a direct "anthropic" provider entry instead`,
      });
    }
  }
  if (m.allowFallbacks !== false) {
    faults.push({ code: "model-allow-fallbacks-invalid", file: m.file, detail: `${m.file}: model "${id}"'s "allowFallbacks" must be exactly false, got ${JSON.stringify(m.allowFallbacks)} (FR-002)` });
  }
  if (m.dataCollection !== "deny") {
    faults.push({ code: "model-data-collection-invalid", file: m.file, detail: `${m.file}: model "${id}"'s "dataCollection" must be exactly "deny", got ${JSON.stringify(m.dataCollection)} (FR-002)` });
  }
  if (typeof m.zdr !== "boolean") {
    faults.push({ code: "model-zdr-missing", file: m.file, detail: `${m.file}: model "${id}" has no boolean "zdr" (FR-002)` });
  }
  if (typeof m.requireParameters !== "boolean") {
    faults.push({ code: "model-require-parameters-missing", file: m.file, detail: `${m.file}: model "${id}" has no boolean "requireParameters" (FR-002)` });
  }
}

function checkModel(id: string, m: ModelEntry, providers: Map<string, ProviderFile>, faults: Fault[]): void {
  const remote = m.providers !== undefined;
  if (remote) {
    if (m.provider !== undefined) {
      faults.push({ code: "model-provider-and-providers", file: m.file, detail: `${m.file}: model "${id}" names both "provider" and "providers" — a model entry is either local or remote-pinned, never both` });
    }
    checkRemotePinning(id, m, providers, faults);
  } else if (typeof m.provider !== "string" || m.provider.trim() === "") {
    faults.push({ code: "model-provider-missing", file: m.file, detail: `${m.file}: model "${id}" has no non-empty "provider"` });
  }
  if (typeof m.family !== "string" || m.family.trim() === "") {
    faults.push({ code: "model-family-missing", file: m.file, detail: `${m.file}: model "${id}" has no non-empty "family"` });
  }
  if (typeof m.version !== "string" || m.version.trim() === "") {
    faults.push({ code: "model-version-missing", file: m.file, detail: `${m.file}: model "${id}" has no non-empty pinned "version"` });
  }
  if (typeof m.tier !== "string") {
    faults.push({ code: "model-tier-missing", file: m.file, detail: `${m.file}: model "${id}" has no "tier"` });
  }
}

/** An unknown role named in tiers.yaml (Edge Cases): refused by name, never silently ignored. */
function checkTiersReferToRealRoles(parsed: ParsedConfig, faults: Fault[]): void {
  for (const roleName of Object.keys(parsed.tiers)) {
    const hasRole = [...parsed.roles.values()].some((r) => r.role === roleName);
    if (!hasRole) {
      faults.push({ code: "unknown-role-in-tiers", file: parsed.tiersFile, detail: `${parsed.tiersFile}: binds "${roleName}", which has no agents/${roleName}.md file` });
    }
  }
}

const PAUSE_ONLY_ACTIONS = new Set(["pause", "hold"]);
/** The ONE key this row explicitly refuses, by name (FR-011, Edge Cases): a hand-edited `health.yaml` has no
 * field for a broken-guarantee signal's severity, so an attempt to add one is a fault, never silently ignored
 * like a genuinely unknown key elsewhere in this config system. */
const BROKEN_GUARANTEE_SEVERITY_KEY = "broken_guarantee_severity";

/** research.md R6: four implementation defaults, each individually overridable (FR-003) — never required,
 * each checked only when the key is present at all. */
const OVERRIDABLE_DEFAULTS: { field: keyof HealthConfigFile; key: string }[] = [
  { field: "tickIntervalMs", key: "tick_interval_ms" },
  { field: "stillLearningBelow", key: "still_learning_below" },
  { field: "farOutsideDeviations", key: "far_outside_deviations" },
  { field: "unknownSinceMissedTicks", key: "unknown_since_missed_ticks" },
  { field: "remoteJudgeBudgetUsd", key: "remote_judge_budget_usd" },
];

/** Exported so `kiln workshop start` can check `health.yaml` alone, before the watcher ever reads its four
 * overridable numbers (research.md R6, FR-003) — it needs no role/tier/provider/model validation of its own. */
export function checkHealth(h: HealthConfigFile, faults: Fault[]): void {
  if (BROKEN_GUARANTEE_SEVERITY_KEY in h.raw) {
    faults.push({ code: "health-broken-guarantee-severity-configured", file: h.file, detail: `${h.file}: "${BROKEN_GUARANTEE_SEVERITY_KEY}" is not a configurable field — a broken-guarantee signal's severity is always critical (FR-011)` });
  }
  for (const { field, key } of OVERRIDABLE_DEFAULTS) {
    const v = h[field];
    if (v !== undefined && !(typeof v === "number" && v > 0)) faults.push({ code: "health-default-invalid", file: h.file, detail: `${h.file}: "${key}" must be a positive number, got ${JSON.stringify(v)}` });
  }
  if (!Array.isArray(h.rules)) {
    faults.push({ code: "health-rules-invalid", file: h.file, detail: `${h.file}: "rules" must be a list, got ${JSON.stringify(h.rules)}` });
    return;
  }
  h.rules.forEach((rule, i) => {
    if (typeof rule !== "object" || rule === null) { faults.push({ code: "health-rule-invalid", file: h.file, detail: `${h.file}: rules[${i}] is not a mapping` }); return; }
    const r = rule as Record<string, unknown>;
    if (typeof r.name !== "string" || r.name.trim() === "") faults.push({ code: "health-rule-name-missing", file: h.file, detail: `${h.file}: rules[${i}] has no non-empty "name"` });
    if (typeof r.when !== "string" || r.when.trim() === "") faults.push({ code: "health-rule-when-missing", file: h.file, detail: `${h.file}: rules[${i}] has no non-empty "when"` });
    if (typeof r.action !== "string" || !PAUSE_ONLY_ACTIONS.has(r.action)) faults.push({ code: "health-rule-action-invalid", file: h.file, detail: `${h.file}: rules[${i}]'s "action" must be "pause" or "hold" — nothing else is accepted (FR-027), got ${JSON.stringify(r.action)}` });
  });
}

/** Validates the shape of everything readConfig parsed. Pure; makes no network call, imports nothing from
 * durable/lane/workers (R2). Returns every fault found — never stops at the first. */
export function validateShape(parsed: ParsedConfig): Fault[] {
  const faults: Fault[] = [];
  for (const [stem, r] of parsed.roles) checkRole(stem, r, faults);
  checkDuplicateRoleNames(parsed.roles, faults);
  checkTiersReferToRealRoles(parsed, faults);
  for (const [name, p] of parsed.providers) checkProvider(name, p, faults);
  for (const [id, m] of parsed.models) checkModel(id, m, parsed.providers, faults);
  if (parsed.health) checkHealth(parsed.health, faults);
  return faults;
}
