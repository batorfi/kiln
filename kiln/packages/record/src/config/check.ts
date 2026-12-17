// `record/src/config/check.ts` (r17, T015, contracts/config-check.md, FR-030/031/032): the single entry point —
// ties read.ts/schema.ts/judge-tier.ts/locality.ts/secrets.ts into one all-or-nothing, never-vacuous pass.
// `checkConfig` itself never writes anything and never makes a network call (R2): `--apply` (a separate CLI
// command, Phase 7) only runs when this returns ok: true.
import { readdirSync, readFileSync, existsSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { readConfig, ConfigParseError, type ParsedConfig } from "./read.ts";
import { validateShape, type Fault } from "./schema.ts";
import { checkJudgeTier, type FlowRoster } from "./judge-tier.ts";
import { localityOf } from "./locality.ts";
import { findSecretLike } from "./secrets.ts";

export interface CheckResult {
  name: "config";
  ok: boolean;
  failures: { code: string; file?: string; detail: string }[];
  scanned?: number;
  notes: string[];
}

export interface CheckConfigResult extends CheckResult {
  /** Present only when ok: true — the parsed tree, so a caller (config-roster.ts) can reuse the exact same
   * parse-and-validate pass rather than parsing twice with two chances to disagree (data-model.md §5). */
  parsed?: ParsedConfig;
}

/** Every file under `dir`, relative paths — exported (r17 T041) so `cli/src/config-commands.ts`'s `--apply`
 * can scan the same tree `checkSecrets` already scans, without a second walker to drift from this one. */
export function walkAllFiles(dir: string, base = dir, out: string[] = []): string[] {
  if (!existsSync(dir)) return out;
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) walkAllFiles(p, base, out);
    else out.push(relative(base, p));
  }
  return out;
}

/** FR-005: every file under kiln.config/, scanned line by line — not only the YAML files. */
function checkSecrets(dir: string, faults: Fault[]): number {
  const files = walkAllFiles(dir);
  for (const rel of files) {
    const text = readFileSync(join(dir, rel), "utf8");
    const match = findSecretLike(text);
    if (match) faults.push({ code: "secret-material", file: rel, detail: `${rel}:${match.line}: appears to contain secret material (${match.pattern}) — name where it lives instead (e.g. keychain:<name>)` });
  }
  return files.length;
}

/** FR-023: a tiers.yaml binding that resolves to a remote model, under this workshop's local-only policy
 * (constitution VIII's own default — no per-workshop policy toggle exists to build this row).
 *
 * r45 (data-model.md §3, FR-001/003): a model entry's own `providers` list (checked independently by
 * `checkModel`/`checkRemotePinning` in schema.ts) is now ALSO a remote signal, alongside Ollama's existing
 * `:cloud`/`-cloud` tag convention — and a role bound to such an entry is exempted from this refusal ONLY when
 * that role's own `kind` is `"judge"`. Every other role kind (work/planner/keeper/researcher) keeps today's
 * unconditional refusal, even for a `providers`-bearing entry — this function does not itself re-check pinning
 * validity; a judge bound to a malformed remote entry is already caught by `checkRemotePinning` separately. */
function checkLocality(parsed: ParsedConfig, faults: Fault[]): void {
  for (const [role, tier] of Object.entries(parsed.tiers)) {
    const model = [...parsed.models.values()].find((m) => m.tier === tier);
    if (!model || typeof model.id !== "string") continue;
    const remote = model.providers !== undefined || localityOf(model.id) === "remote";
    if (!remote) continue;
    const isJudge = parsed.roles.get(role)?.kind === "judge";
    if (!isJudge) {
      faults.push({ code: "locality-remote-under-local-only", file: parsed.modelsFile, detail: `${parsed.modelsFile}: role "${role}" resolves to model "${model.id}", which is remote — refused under local-only policy (judge roles may be bound remote, per FR-001; "${role}" is not a judge)` });
    }
  }
}

/** `checkConfig(dir)`: validates everything in one pass, before anything applies. Returns every fault found
 * (never stops at the first); never-vacuous (FR-032); `parsed` present only when `ok: true`. */
export function checkConfig(dir: string, flowRoster: FlowRoster): CheckConfigResult {
  const failures: Fault[] = [];
  const notes: string[] = [];

  let parsed: ParsedConfig;
  try {
    parsed = readConfig(dir);
  } catch (e) {
    if (e instanceof ConfigParseError) {
      return { name: "config", ok: false, failures: [{ code: "config-parse-error", detail: e.message }], notes: [] };
    }
    throw e;
  }

  failures.push(...validateShape(parsed));
  failures.push(...checkJudgeTier(parsed, flowRoster));
  checkLocality(parsed, failures);
  const scanned = checkSecrets(dir, failures);

  if (parsed.roles.size === 0) failures.push({ code: "config-vacuous", detail: "no role files found under agents/ — a check that examined nothing proves nothing" });
  if (Object.keys(parsed.tiers).length === 0) failures.push({ code: "config-vacuous", detail: "tiers.yaml has no entries — a check that examined nothing proves nothing" });
  if (parsed.models.size === 0) failures.push({ code: "config-vacuous", detail: "models.yaml has no entries — a check that examined nothing proves nothing" });

  notes.push(`examined: ${parsed.roles.size} roles, ${Object.keys(parsed.tiers).length} tier bindings, ${parsed.providers.size} providers, ${parsed.models.size} models, ${scanned} files scanned for secrets`);

  const ok = failures.length === 0;
  return { name: "config", ok, failures, scanned, notes, ...(ok ? { parsed } : {}) };
}
