// `record/src/config/schema.ts` (r17, T011, contracts/config-check.md, FR-002/003/004): shape validation over an
// already-parsed `ParsedConfig` — required fields, closed shapes, unknown tool names, duplicate/mismatched role
// names, unsupported provider types, and a hand-edited capabilities block treated as absent, never trusted.
import { checkFactoryWeb, checkResearchPolicy, checkWebFloor, rolesFault } from "./research-policy.ts";
import { isKnownTool, READ_TOOLS, SPIKE_TOOLS } from "#contracts/tools.ts";
import type { FactoryFile, HealthConfigFile, ModelEntry, ParsedConfig, PoliciesFile, ProviderFile, RoleFile, SetupStateFile, TeamConfigFile } from "./read.ts";

export interface Fault {
  code: string;
  detail: string;
  file?: string;
}

/** r34 (FR-033): the roles that work with private notes and research. */
const BENCH_ROLES = new Set(["researcher", "notebook-keeper", "concept-maker", "explorer"]);
/** r35 (FR-006, FR-007): the one role that works in a person's spike. It reads like the others there, and may also change files and ask to run commands. */
const SPIKE_ROLE = "spike-engineer";
const ROLE_KINDS = new Set(["work", "judge", "planner", "keeper", "researcher"]);
/** r45 (FR-001, data-model.md §1): "anthropic" (the direct-vendor example) and "openrouter" join "ollama". r33
 * (data-model.md §1) adds "openai-compatible" for a `private`-locality, self-hosted endpoint. */
const PROVIDER_TYPES = new Set(["ollama", "anthropic", "openrouter", "openai-compatible"]);
const REMOTE_PROVIDER_TYPES = new Set(["anthropic", "openrouter"]);

/** r33 (data-model.md §1, Clarifications): the only three accepted `locality` values. */
const LOCALITIES = new Set(["local", "private", "remote"]);
/** r33 (data-model.md §1): a provider type whose locality is NOT genuinely ambiguous — "ollama" is forced
 * loopback (checkProvider, below) so it can only ever be "local"; "anthropic"/"openrouter" are third-party
 * vendors with no self-hosting story, so they can only ever be "remote". Only "openai-compatible" is left for
 * the admin to declare ("private" or "remote") — the one case locality genuinely cannot be inferred from type
 * (Clarifications: never inferred from type) — this map exists only to catch an internally-inconsistent
 * declaration, not to supply a default. */
const FIXED_LOCALITY_TYPES: Record<string, string> = { ollama: "local", anthropic: "remote", openrouter: "remote" };

/** r33 (data-model.md §3): a factory's own profile — "local-only" is the default (absent file or absent key). */
const FACTORY_PROFILES = new Set(["local-only", "hybrid", "remote-first"]);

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
      } else if ((SPIKE_TOOLS as readonly string[]).includes(t) ? stem !== SPIKE_ROLE : stem === SPIKE_ROLE && !(READ_TOOLS as readonly string[]).includes(t)) {
        faults.push({ code: "spike-tools-only-in-a-spike", file: r.file, detail: `${r.file}: ${SPIKE_TOOLS.join(" and ")} are for "${SPIKE_ROLE}" and no other role, and besides them it may only have ${READ_TOOLS.join(", ")} — not "${t}"` });
      } else if (BENCH_ROLES.has(stem) && !(READ_TOOLS as readonly string[]).includes(t)) {
        faults.push({ code: "bench-role-may-only-read", file: r.file, detail: `${r.file}: "${stem}" reads a person's private material, so it may only have ${READ_TOOLS.join(", ")} — not "${t}"` });
      } else if (stem === "feed-sorter") {
        faults.push({ code: "feed-sorter-has-no-tools", file: r.file, detail: `${r.file}: the sorter reads what anybody may have written, so it may have no tool at all — not "${t}"` });
      } else if (stem === "explorer" && t === "read-web") {
        faults.push({ code: "explorer-has-no-web", file: r.file, detail: `${r.file}: the explorer reads one repository and its own pages (r43 FR-024), so it may not have "read-web"` });
      }
    }
  }
  if (r.judgesGate !== null && typeof r.judgesGate !== "string") {
    faults.push({ code: "role-judges-gate-invalid", file: r.file, detail: `${r.file}: "judges_gate" must be a gate key string or null, got ${JSON.stringify(r.judgesGate)}` });
  }
  if (typeof r.version !== "number" || !Number.isInteger(r.version) || r.version < 1) {
    faults.push({ code: "role-version-missing", file: r.file, detail: `${r.file}: "version" must be an integer >= 1, got ${JSON.stringify(r.version)}` });
  }
  if (r.rounds !== undefined && !(Number.isInteger(r.rounds) && (r.rounds as number) >= 1 && (r.rounds as number) <= 200)) {
    faults.push({ code: "role-rounds-invalid", file: r.file, detail: `${r.file}: "rounds" must be an integer from 1 to 200, got ${JSON.stringify(r.rounds)}` });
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

function checkProviderLocality(name: string, p: ProviderFile, faults: Fault[]): void {
  if (typeof p.locality !== "string" || !LOCALITIES.has(p.locality)) {
    faults.push({ code: "provider-locality-missing", file: p.file, detail: `${p.file}: provider "${name}" has no "locality" — must be exactly one of "local", "private", "remote", declared explicitly (never inferred from "type")` });
    return;
  }
  const fixed = typeof p.type === "string" ? FIXED_LOCALITY_TYPES[p.type] : undefined;
  if (fixed !== undefined && p.locality !== fixed) {
    faults.push({ code: "provider-locality-inconsistent", file: p.file, detail: `${p.file}: provider "${name}" is type ${JSON.stringify(p.type)}, which can only ever be locality "${fixed}" — got ${JSON.stringify(p.locality)}` });
  }
  if (p.locality === "local") return;
  if (typeof p.credentials !== "string" || p.credentials.trim() === "") {
    faults.push({ code: "provider-credentials-missing", file: p.file, detail: `${p.file}: provider "${name}" is locality ${JSON.stringify(p.locality)} but has no non-empty "credentials" pointer (an env var name, a file path, or "keychain:<name>")` });
  }
  const dh = p.dataHandling;
  if (typeof dh !== "object" || dh === null) {
    faults.push({ code: "provider-data-handling-incomplete", file: p.file, detail: `${p.file}: provider "${name}" is locality ${JSON.stringify(p.locality)} but has no "data_handling" — refused by default, never treated as "unverified" (Clarifications)` });
    return;
  }
  const d = dh as Record<string, unknown>;
  if (typeof d.training !== "boolean" || typeof d.retentionDays !== "number" || typeof d.region !== "string" || d.region.trim() === "") {
    faults.push({ code: "provider-data-handling-incomplete", file: p.file, detail: `${p.file}: provider "${name}"'s "data_handling" must have a boolean "training", a numeric "retention_days", and a non-empty "region" — all three, or it is treated as missing (Clarifications)` });
  }
}

function checkProvider(name: string, p: ProviderFile, faults: Fault[]): void {
  if (typeof p.type !== "string" || !PROVIDER_TYPES.has(p.type)) {
    faults.push({ code: "provider-type-unsupported", file: p.file, detail: `${p.file}: provider "${name}" has type ${JSON.stringify(p.type)}; only "ollama", "anthropic", "openrouter", or "openai-compatible" is supported this row` });
    return;
  }
  checkProviderLocality(name, p, faults);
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
    // r33: this loopback requirement is specific to "ollama" — an "openai-compatible" provider's whole point is
    // a genuinely private, non-loopback endpoint (data-model.md §1), so it is exempt from this one check.
    let hostname: string | undefined;
    try {
      hostname = new URL(p.endpoint).hostname;
    } catch {
      faults.push({ code: "provider-endpoint-invalid", file: p.file, detail: `${p.file}: provider "${name}"'s endpoint "${p.endpoint}" is not a parseable URL` });
    }
    if (p.type === "ollama" && hostname !== undefined && !isLoopbackHostname(hostname)) {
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
    // The router's own providers: without them it chooses who gets the text (r45, FR-002).
    if (provider.type === "openrouter" && (!Array.isArray(e.only) || e.only.length === 0 || !e.only.every((x) => typeof x === "string" && x.trim() !== ""))) {
      faults.push({ code: "model-hosts-not-pinned", file: m.file, detail: `${m.file}: model "${id}" goes through OpenRouter and has no "only": name the hosts that may serve it, such as only: [anthropic]` });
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
  if (m.cost !== undefined) {
    const c = m.cost as Record<string, unknown>;
    if (typeof c !== "object" || c === null || typeof c.input !== "number" || typeof c.output !== "number" || typeof c.cached !== "number") {
      faults.push({ code: "model-cost-invalid", file: m.file, detail: `${m.file}: model "${id}"'s "cost" must be {input, output, cached}, each a number, got ${JSON.stringify(m.cost)}` });
    }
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

/** r33 (data-model.md §5, research.md R7): `tiers.yaml`'s own `fallbacks` map — refused unconditionally for a
 * judge role (K8), before any runtime dispatch could ever see it. */
function checkFallbacks(parsed: ParsedConfig, faults: Fault[]): void {
  for (const [roleName, tier] of Object.entries(parsed.fallbacks)) {
    const role = [...parsed.roles.values()].find((r) => r.role === roleName);
    if (!role) {
      faults.push({ code: "unknown-role-in-tiers", file: parsed.tiersFile, detail: `${parsed.tiersFile}: "fallbacks" binds "${roleName}", which has no agents/${roleName}.md file` });
      continue;
    }
    if (role.kind === "judge") {
      faults.push({ code: "judge-fallback-forbidden", file: parsed.tiersFile, detail: `${parsed.tiersFile}: "fallbacks" names judge role "${roleName}" — a judge never falls back (K8)` });
    }
    if (typeof tier !== "string" || tier.trim() === "") {
      faults.push({ code: "fallback-tier-invalid", file: parsed.tiersFile, detail: `${parsed.tiersFile}: "fallbacks"."${roleName}" must be a non-empty tier name, got ${JSON.stringify(tier)}` });
    }
  }
}

const EGRESS_CATEGORIES = new Set(["diff", "spec", "design", "path-pattern", "source"]);
const EGRESS_LOCALITIES = new Set(["private", "remote", "any"]);

/** r33 (data-model.md §3): one `factories/<name>.yaml` `egress.rules[i]` entry. */
function checkEgressRule(file: string, i: number, r: unknown, known: ParsedConfig["roles"], faults: Fault[]): void {
  if (typeof r !== "object" || r === null) {
    faults.push({ code: "factory-egress-rule-invalid", file, detail: `${file}: egress.rules[${i}] is not a mapping` });
    return;
  }
  const rule = r as Record<string, unknown>;
  if (typeof rule.category !== "string" || !EGRESS_CATEGORIES.has(rule.category)) {
    faults.push({ code: "factory-egress-rule-invalid", file, detail: `${file}: egress.rules[${i}]'s "category" must be one of ${[...EGRESS_CATEGORIES].join(", ")}, got ${JSON.stringify(rule.category)}` });
  }
  if (typeof rule.locality !== "string" || !EGRESS_LOCALITIES.has(rule.locality)) {
    faults.push({ code: "factory-egress-rule-invalid", file, detail: `${file}: egress.rules[${i}]'s "locality" must be one of ${[...EGRESS_LOCALITIES].join(", ")}, got ${JSON.stringify(rule.locality)}` });
  }
  if (typeof rule.allow !== "boolean") {
    faults.push({ code: "factory-egress-rule-invalid", file, detail: `${file}: egress.rules[${i}] has no boolean "allow"` });
  }
  const who = rolesFault(rule.roles, known);
  if (who) faults.push({ code: "factory-egress-rule-invalid", file, detail: `${file}: egress.rules[${i}]'s "roles" ${who}` });
}

function isEgressRuleLooserThanFloor(rules: unknown[], floorRule: Record<string, unknown>): boolean {
  return rules.some((r) => {
    if (typeof r !== "object" || r === null) return false;
    const rr = r as Record<string, unknown>;
    return rr.category === floorRule.category && rr.locality === floorRule.locality && rr.allow === true;
  });
}

/** r33 (data-model.md §3, §6, FR-010/012/013): a factory's own profile, egress, budget, and tierOverrides —
 * checked against `policies/egress.yaml`/`policies/budgets.yaml`'s own workshop-wide floor. */
function checkFactory(name: string, f: FactoryFile, policies: PoliciesFile | undefined, roles: ParsedConfig["roles"], tiers: ParsedConfig["tiers"], models: ParsedConfig["models"], providers: ParsedConfig["providers"], faults: Fault[]): void {
  const profile = f.profile === undefined ? "local-only" : f.profile;
  if (typeof profile !== "string" || !FACTORY_PROFILES.has(profile)) {
    faults.push({ code: "factory-profile-invalid", file: f.file, detail: `${f.file}: factory "${name}"'s "profile" must be one of ${[...FACTORY_PROFILES].join(", ")}, got ${JSON.stringify(f.profile)}` });
    return;
  }
  const hasEgress = f.egress !== undefined;
  const hasOverrides = f.tierOverrides !== undefined;
  if (profile === "local-only" && (hasEgress || hasOverrides)) {
    faults.push({ code: "factory-egress-under-local-only", file: f.file, detail: `${f.file}: factory "${name}" is "local-only" but declares "egress"/"tier_overrides" — local-only admits no exception, including for a judge (FR-013)` });
  }
  if (hasEgress) {
    const egress = f.egress as Record<string, unknown>;
    const rules = egress.rules;
    if (!Array.isArray(rules)) {
      faults.push({ code: "factory-egress-rule-invalid", file: f.file, detail: `${f.file}: factory "${name}"'s "egress.rules" must be a list, got ${JSON.stringify(rules)}` });
    } else {
      rules.forEach((r, i) => checkEgressRule(f.file, i, r, roles, faults));
      const floor = policies?.egress as Record<string, unknown> | undefined;
      const floorRules = Array.isArray(floor?.rules) ? (floor!.rules as unknown[]) : [];
      for (const fr of floorRules) {
        if (typeof fr !== "object" || fr === null) continue;
        const floorRule = fr as Record<string, unknown>;
        if (floorRule.allow === false && isEgressRuleLooserThanFloor(rules, floorRule)) {
          faults.push({ code: "factory-looser-than-workshop-floor", file: f.file, detail: `${f.file}: factory "${name}" allows ${JSON.stringify(floorRule.category)}/${JSON.stringify(floorRule.locality)}, which policies/egress.yaml's own workshop floor forbids` });
        }
      }
    }
    checkFactoryWeb(name, f, policies?.egress, roles, (code, file, detail) => faults.push({ code, file, detail: `${file}: ${detail}` }));
    if (egress.cross_family_judging !== undefined) {
      // Found while building T024 (cross-family judging): this read "egress.crossFamilyJudging" — no key in any
      // raw-parsed YAML object is ever camelCased (parseYamlNamed is a bare yaml.parse) — so this check was dead
      // against every real file, which all write snake_case per the YAML convention every other field here uses.
      const c = egress.cross_family_judging;
      if (typeof c !== "boolean" && !(Array.isArray(c) && c.every((x) => typeof x === "string"))) {
        faults.push({ code: "factory-egress-rule-invalid", file: f.file, detail: `${f.file}: factory "${name}"'s "egress.cross_family_judging" must be a boolean or a list of role names, got ${JSON.stringify(c)}` });
      }
    }
  }
  if (f.budget !== undefined) {
    const budget = f.budget as Record<string, unknown>;
    const factoryUsd = budget.factory_usd;
    if (factoryUsd !== undefined && (typeof factoryUsd !== "number" || factoryUsd <= 0)) {
      faults.push({ code: "factory-budget-invalid", file: f.file, detail: `${f.file}: factory "${name}"'s "budget.factory_usd" must be a positive number, got ${JSON.stringify(factoryUsd)}` });
    } else if (typeof factoryUsd === "number") {
      const floorUsd = (policies?.budgets as Record<string, unknown> | undefined)?.factory_usd;
      if (typeof floorUsd === "number" && factoryUsd > floorUsd) {
        faults.push({ code: "factory-looser-than-workshop-floor", file: f.file, detail: `${f.file}: factory "${name}"'s "budget.factory_usd" (${factoryUsd}) exceeds policies/budgets.yaml's own workshop ceiling (${floorUsd})` });
      }
    }
    if (budget.rows !== undefined) {
      if (typeof budget.rows !== "object" || budget.rows === null) {
        faults.push({ code: "factory-budget-invalid", file: f.file, detail: `${f.file}: factory "${name}"'s "budget.rows" must be a mapping of row id to a positive number, got ${JSON.stringify(budget.rows)}` });
      } else {
        for (const [row, v] of Object.entries(budget.rows as Record<string, unknown>)) {
          if (typeof v !== "number" || v <= 0) faults.push({ code: "factory-budget-invalid", file: f.file, detail: `${f.file}: factory "${name}"'s "budget.rows.${row}" must be a positive number, got ${JSON.stringify(v)}` });
        }
      }
    }
  }
  if (hasOverrides) {
    const overrides = f.tierOverrides as Record<string, unknown>;
    for (const [roleName, tier] of Object.entries(overrides)) {
      const hasRole = [...roles.values()].some((r) => r.role === roleName);
      if (!hasRole) {
        faults.push({ code: "unknown-role-in-tiers", file: f.file, detail: `${f.file}: factory "${name}"'s "tier_overrides" binds "${roleName}", which has no agents/${roleName}.md file` });
      }
      if (typeof tier !== "string" || tier.trim() === "") {
        faults.push({ code: "factory-tier-override-invalid", file: f.file, detail: `${f.file}: factory "${name}"'s "tier_overrides"."${roleName}" must be a non-empty tier name, got ${JSON.stringify(tier)}` });
      }
    }
  }
  // r33 (T030, data-model.md §7, FR-034): a role MUST NOT be routed to a provider whose own catalogued
  // data-handling terms fail to satisfy this factory's egress policy — checked at config-check time, before
  // any request is ever made. No existing field names which terms an egress policy finds "acceptable"
  // (data-model.md §3's own `egress` shape has no such sub-field); the reasoned, zero-new-field reading this
  // row takes: an egress policy's WHOLE point is controlling what leaves the machine, so a provider that
  // trains on what it receives (`dataHandling.training: true`) can never "satisfy" one — this is refused for
  // every role effectively bound to such a provider, under every profile but `local-only` (which already
  // refuses any private/remote binding outright, `checkLocality`, so this never doubles up there).
  if (profile !== "local-only") {
    const overrides = hasOverrides ? (f.tierOverrides as Record<string, unknown>) : {};
    for (const role of Object.keys(tiers)) {
      const tier = overrides[role] !== undefined ? overrides[role] : tiers[role];
      if (typeof tier !== "string") continue;
      const model = [...models.values()].find((m) => m.tier === tier);
      if (!model) continue;
      const providerName = typeof model.provider === "string" ? model.provider : Array.isArray(model.providers) && model.providers.length > 0 ? ((model.providers[0] as { name?: unknown }).name as string | undefined) : undefined;
      if (typeof providerName !== "string") continue;
      const provider = providers.get(providerName);
      const trains = (provider?.dataHandling as { training?: unknown } | undefined)?.training;
      if (trains === true) {
        faults.push({
          code: "role-provider-trains-on-data",
          file: f.file,
          detail: `${f.file}: factory "${name}" routes role "${role}" to model "${String(model.id)}" via provider "${providerName}", whose dataHandling.training is true — no egress policy can satisfy a provider that trains on what it receives (FR-034)`,
        });
      }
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

/** r38 (data-model.md §1): `kiln.config/team.yaml`'s own, minimal shape — a non-empty `remote` and `memberId`
 * when the file exists at all; every OTHER check (is this member known, is this signature valid) happens
 * against the team-space repository's own content, never against `kiln.config/` (research.md R6). */
export function checkTeamConfig(t: TeamConfigFile, faults: Fault[]): void {
  if (typeof t.remote !== "string" || t.remote.trim() === "") faults.push({ code: "team-remote-missing", file: t.file, detail: `${t.file}: "remote" must be a non-empty string` });
  if (typeof t.memberId !== "string" || t.memberId.trim() === "") faults.push({ code: "team-member-id-missing", file: t.file, detail: `${t.file}: "member_id" must be a non-empty string` });
}

const SETUP_STEP_NAMES = new Set(["machine", "models", "workshop_storage", "first_factory", "knowledge", "first_roadmap", "team"]);

/** r28 (data-model.md §1): `kiln.config/setup.yaml`'s own minimal shape — every step name is one of the seven
 * `kiln init` knows, each with a `status` of `"pending"` or `"done"` (`"reachable"` for `team` only, FR-099). */
export function checkSetupState(s: SetupStateFile, faults: Fault[]): void {
  for (const [name, step] of Object.entries(s.steps)) {
    if (!SETUP_STEP_NAMES.has(name)) { faults.push({ code: "setup-step-unknown", file: s.file, detail: `${s.file}: "${name}" is not one of this row's own seven setup steps` }); continue; }
    if (typeof step !== "object" || step === null) { faults.push({ code: "setup-step-invalid", file: s.file, detail: `${s.file}: step "${name}" is not a mapping` }); continue; }
    const status = (step as Record<string, unknown>).status;
    const allowed = name === "team" ? status === "reachable" : status === "pending" || status === "done";
    if (!allowed) faults.push({ code: "setup-step-status-invalid", file: s.file, detail: `${s.file}: step "${name}" has an invalid "status" ${JSON.stringify(status)}` });
  }
}

/** Validates the shape of everything readConfig parsed. Pure; makes no network call, imports nothing from
 * durable/lane/workers (R2). Returns every fault found — never stops at the first. */
export function validateShape(parsed: ParsedConfig): Fault[] {
  const faults: Fault[] = [];
  for (const [stem, r] of parsed.roles) checkRole(stem, r, faults);
  checkDuplicateRoleNames(parsed.roles, faults);
  checkTiersReferToRealRoles(parsed, faults);
  checkFallbacks(parsed, faults);
  for (const [name, p] of parsed.providers) checkProvider(name, p, faults);
  for (const [id, m] of parsed.models) checkModel(id, m, parsed.providers, faults);
  if (parsed.health) checkHealth(parsed.health, faults);
  for (const [name, f] of parsed.factories) checkFactory(name, f, parsed.policies, parsed.roles, parsed.tiers, parsed.models, parsed.providers, faults);
  checkWebFloor(parsed.policies?.egress, (code, file, detail) => faults.push({ code, file, detail: `${file}: ${detail}` }));
  checkResearchPolicy(parsed.policies?.research, (code, file, detail) => faults.push({ code, file, detail: `${file}: ${detail}` }));
  if (parsed.team) checkTeamConfig(parsed.team, faults);
  if (parsed.setup) checkSetupState(parsed.setup, faults);
  return faults;
}
