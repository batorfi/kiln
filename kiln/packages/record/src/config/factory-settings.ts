// r33 (data-model.md §3, research.md R2): the ONE merge-then-validate step for a factory's own
// profile/egress/budget/tierOverrides — called from `durable/src/gate/move.ts`'s gate0 admission handler
// AND `cli`'s "a recorded command" (`kiln factory set-profile`, T021), so there is one seam, not two. Pure:
// reads `kiln.config/`, never writes — the caller writes (`writeFactoryFile`) only after this says ok.
import { join } from "node:path";
import { readConfig, ConfigParseError, type FactoryFile, type ParsedConfig } from "./read.ts";
import { validateShape } from "./schema.ts";

export interface FactorySettingsPatch {
  profile?: unknown;
  egress?: unknown;
  budget?: unknown;
  tierOverrides?: unknown;
}

/** r61: null takes a setting out of the file. */
const chosen = (now: unknown, was: unknown): unknown => (now === undefined ? was : now === null ? undefined : now);
/** The settings of a factory with `patch` over them. Nothing is checked or written. */
export function mergedFactorySettings(parsed: Pick<ParsedConfig, "factories">, factoryId: string, patch: FactorySettingsPatch): FactoryFile {
  const existing = parsed.factories.get(factoryId);
  return {
    profile: chosen(patch.profile, existing?.profile),
    egress: chosen(patch.egress, existing?.egress),
    budget: chosen(patch.budget, existing?.budget),
    tierOverrides: chosen(patch.tierOverrides, existing?.tierOverrides),
    file: existing?.file ?? join("factories", `${factoryId}.yaml`),
  };
}
/** Merges `patch` over `factoryId`'s own CURRENT `factories/<factoryId>.yaml` (absent means every field
 * starts unset) and validates the result against the REST of the parsed config tree, exactly as `kiln check
 * config` would — never writing anything. A field absent from `patch` keeps its existing value, never cleared. */
export function prepareFactorySettings(configDir: string, factoryId: string, patch: FactorySettingsPatch): { ok: true; file: FactoryFile } | { ok: false; detail: string } {
  let parsed;
  try {
    parsed = readConfig(configDir);
  } catch (e) {
    return { ok: false, detail: e instanceof ConfigParseError ? e.message : (e as Error).message };
  }
  const file = mergedFactorySettings(parsed, factoryId, patch);
  parsed.factories.set(factoryId, file);
  const faults = validateShape(parsed);
  if (faults.length) return { ok: false, detail: faults.map((f) => `${f.code}${f.file ? ` (${f.file})` : ""}: ${f.detail}`).join("; ") };
  return { ok: true, file };
}
