// `record/src/config/judge-tier.ts` (r17, T014, research R7, contracts/config-check.md, FR-010/011): the judge-tier
// guarantee — cross-file, offline, reading a model's LAST RECORDED capability, never a live probe. checkConfig
// itself never makes a network call (R2's whole point: it must stay reachable from the static checks/ path).
import { hasTrustedCapabilities } from "./schema.ts";
import type { ParsedConfig } from "./read.ts";
import type { Fault } from "./schema.ts";

export interface FlowRoster {
  judges: readonly string[];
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
