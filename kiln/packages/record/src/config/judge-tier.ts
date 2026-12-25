// `record/src/config/judge-tier.ts` (r17, T014, research R7, contracts/config-check.md, FR-010/011): the judge-tier
// guarantee — cross-file, offline, reading a model's LAST RECORDED capability, never a live probe. checkConfig
// itself never makes a network call (R2's whole point: it must stay reachable from the static checks/ path).
import { hasTrustedCapabilities } from "./schema.ts";
import type { ParsedConfig, FactoryFile, ModelEntry } from "./read.ts";
import type { Fault } from "./schema.ts";

export interface FlowRoster {
  judges: readonly string[];
  /** r33 (T024): judge role name → that judge's own gate's author/producer role name — `checkCrossFamilyJudging`'s
   * only source for "whose family a cross-family judge must differ from". A real caller passes a flow's own
   * `roster.judgeAuthors` (contracts/flow/v2.ts) unchanged; absent (or missing an entry for some judge) means
   * that judge's own gate has no grounded author role yet — never checked, never refused for lack of one. */
  judgeAuthors?: Readonly<Record<string, string>>;
}

/** Every judge role in `flowRoster.judges` that has a tiers.yaml entry: fail `judge-tier` if the bound tier
 * isn't "strongest" (FR-010); otherwise resolve the model that tier points to (a model entry's own `tier`
 * field, R-notes: data-model.md named no field for this, so it had to live here) and fail `judge-tier-model`
 * if that model's last recorded capability for what the role needs (toolCalling, when the role declares
 * tools) isn't confirmed true (FR-011) — a tier name alone is not enough. */
export function checkJudgeTier(parsed: ParsedConfig, flowRoster: FlowRoster): Fault[] {
  const faults: Fault[] = [];
  for (const judgeRole of flowRoster.judges) {
    const tier = parsed.tiers[judgeRole];
    if (tier === undefined) continue; // not bound at all this row (Clarification 2: not every roster role gets a file)
    if (tier !== "strongest") {
      faults.push({ code: "judge-tier", file: parsed.tiersFile, detail: `${parsed.tiersFile}: judge role "${judgeRole}" is bound to "${String(tier)}"; judges must bind "strongest" (constitution II)` });
      continue;
    }
    // r61 T041 (FR-032): a factory's own file is no way round it
    for (const [name, f] of parsed.factories) {
      const own = f.tierOverrides && typeof f.tierOverrides === "object" ? (f.tierOverrides as Record<string, unknown>)[judgeRole] : undefined;
      if (own !== undefined && own !== "strongest") faults.push({ code: "judge-tier", file: f.file, detail: `${f.file}: factory "${name}" binds judge role "${judgeRole}" to "${String(own)}"; judges must bind "strongest" (constitution II)` });
    }
    const model = [...parsed.models.values()].find((m) => m.tier === "strongest");
    if (!model) {
      faults.push({ code: "judge-tier-model", file: parsed.modelsFile, detail: `${parsed.modelsFile}: no model entry declares tier "strongest" for judge role "${judgeRole}" to resolve to` });
      continue;
    }
    const role = [...parsed.roles.values()].find((r) => r.role === judgeRole);
    const needsTools = Array.isArray(role?.tools) && role.tools.length > 0;
    if (needsTools) {
      const trusted = hasTrustedCapabilities(model);
      const toolCalling = trusted && model.capabilities?.toolCalling === true;
      if (!toolCalling) {
        faults.push({
          code: "judge-tier-model",
          file: parsed.modelsFile,
          detail: `${parsed.modelsFile}: judge role "${judgeRole}" resolves to model "${String(model.id)}", whose last recorded capability for tool-calling is ${trusted ? "false" : "unconfirmed (no trusted kiln check model result)"}`,
        });
      }
    }
  }
  return faults;
}

/** A role's effective model under `factory` (its own `tierOverrides` win over the base `tiers.yaml` binding —
 * the SAME effective binding `checkLocality` resolves against, `check.ts`) — `undefined` when the role has no
 * binding at all under this factory (nothing to compare, never a refusal by absence). */
function resolveRoleModel(parsed: ParsedConfig, factory: FactoryFile | undefined, role: string): ModelEntry | undefined {
  const overrides = factory?.tierOverrides;
  const override = overrides && typeof overrides === "object" && !Array.isArray(overrides) ? (overrides as Record<string, unknown>)[role] : undefined;
  const tier = override !== undefined ? override : parsed.tiers[role];
  if (typeof tier !== "string") return undefined;
  return [...parsed.models.values()].find((m) => m.tier === tier);
}

/** r33 (T024, data-model.md §6, research.md R3, open-decisions.md row 58): a factory's own
 * `egress.cross_family_judging` (boolean — every judge; or a list — only those named judges) requires that
 * judge's own bound model `family` (the existing, since-r17 field — confirmed sufficient: research.md R3)
 * to differ from its gate's AUTHOR role's own bound model family. Runs once per named factory (the SAME
 * implicit-single-local-only-factory fallback `checkLocality` uses when `parsed.factories` is empty — though
 * a local-only factory can never declare `egress` at all, `checkFactory`'s own `factory-egress-under-local-only`
 * already refuses that, so this loop is a no-op for every such factory in practice). Absent from r45's own
 * narrower, judges-only scope entirely — that row never built policy-driven family comparison at all, only
 * validated a `providers` array's shape; this is new, not a generalization of an existing runtime check. */
export function checkCrossFamilyJudging(parsed: ParsedConfig, flowRoster: FlowRoster): Fault[] {
  const faults: Fault[] = [];
  const judgeAuthors = flowRoster.judgeAuthors ?? {};
  const factoryEntries: [string | undefined, FactoryFile | undefined][] = parsed.factories.size > 0 ? [...parsed.factories.entries()] : [[undefined, undefined]];
  for (const [factoryName, factory] of factoryEntries) {
    const egress = factory?.egress as { cross_family_judging?: boolean | readonly string[] } | undefined;
    const policy = egress?.cross_family_judging;
    if (policy === undefined || policy === false) continue;
    for (const judgeRole of flowRoster.judges) {
      if (Array.isArray(policy) && !policy.includes(judgeRole)) continue;
      const authorRole = judgeAuthors[judgeRole];
      if (!authorRole) continue; // this judge's own gate has no grounded author role yet (T024's documented limit) — nothing to compare, never refused for lack of one
      const judgeModel = resolveRoleModel(parsed, factory, judgeRole);
      const authorModel = resolveRoleModel(parsed, factory, authorRole);
      if (!judgeModel || !authorModel) continue; // either role unbound under this factory — nothing to compare
      if (typeof judgeModel.family !== "string" || typeof authorModel.family !== "string") continue; // schema.ts's own model-family-missing already refuses this separately
      if (judgeModel.family === authorModel.family) {
        const where = factoryName ? `factory "${factoryName}"` : "this workshop";
        faults.push({
          code: "judge-same-family-as-author",
          file: parsed.modelsFile,
          detail: `${parsed.modelsFile}: ${where} requires cross-family judging, but judge role "${judgeRole}" (model "${String(judgeModel.id)}", family "${judgeModel.family}") is the same family as its gate's author role "${authorRole}" (model "${String(authorModel.id)}")`,
        });
      }
    }
  }
  return faults;
}
