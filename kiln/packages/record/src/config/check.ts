// `record/src/config/check.ts` (r17, T015, contracts/config-check.md, FR-030/031/032): the single entry point —
// ties read.ts/schema.ts/judge-tier.ts/locality.ts/secrets.ts into one all-or-nothing, never-vacuous pass.
// `checkConfig` itself never writes anything and never makes a network call (R2): `--apply` (a separate CLI
// command, Phase 7) only runs when this returns ok: true.
import { readdirSync, readFileSync, existsSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { readConfig, ConfigParseError, type ParsedConfig, type FactoryFile } from "./read.ts";
import { validateShape, type Fault } from "./schema.ts";
import { checkJudgeTier, checkCrossFamilyJudging, type FlowRoster } from "./judge-tier.ts";
import { modelLocalityOf } from "./locality.ts";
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

/** `kiln init` keeps the workshop's data in the same folder: each factory's store, worktree and knowledge, the workshop's, notes, archives (server/src/setup/registry.ts `layoutFor`). None of it is
 * configuration, and a store must never be opened as a plain file: closing it drops the locks SQLite holds in this process, the next command takes itself for the only user and deletes the shared memory,
 * and the running factory fails with "disk I/O error" (r59 T061, found with a real `kiln init` tree).
 * r70: `host/` too, which was forgotten. It holds the bench, the Feed and the copy of the team space, so what a colleague wrote could make this workshop's own settings fail; and `kiln.json`, which only says that this folder is a home. */
const NOT_CONFIGURATION = /^(?:factories\/[^/]+\/|(?:workshop|notebook|archive|host)\/|kiln\.json$)|\.(?:sqlite|db)(?:-(?:wal|shm|journal))?$/;

/** Every file under `dir`, relative paths — exported (r17 T041) so `cli/src/config-commands.ts`'s `--apply`
 * can scan the same tree `checkSecrets` already scans, without a second walker to drift from this one. */
export function walkAllFiles(dir: string, base = dir, out: string[] = []): string[] {
  if (!existsSync(dir)) return out;
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    const folder = statSync(p).isDirectory();
    if (NOT_CONFIGURATION.test(relative(base, p).replaceAll("\\", "/") + (folder ? "/" : ""))) continue;
    if (folder) walkAllFiles(p, base, out);
    else out.push(relative(base, p));
  }
  return out;
}

/** `kiln.config/setup.yaml` (r28, data-model.md §1): `kiln init`'s own machine-written resume state, never
 * hand-edited — unlike every other file this scan covers, its own schema (schema.ts's `checkSetupFile`)
 * guarantees it is FULL of long, legitimate non-secret identifiers (commit hashes, worktree/store/wiki paths,
 * pids) a heuristic built to catch a PASTED credential in a hand-authored file (a role prompt, a provider
 * file) cannot tell apart from one. Found during implementation (r28, US3): a real `kiln init` run's own
 * `setup.yaml` false-positived here, refusing `createRealWorkers` for every later real worker/owner — this is
 * the one file this scan excludes by name, not by loosening what counts as secret-shaped elsewhere. */
const EXEMPT_FROM_SECRET_SCAN = new Set(["setup.yaml"]);

/** FR-005: every file under kiln.config/, scanned line by line — not only the YAML files. */
function checkSecrets(dir: string, faults: Fault[]): number {
  const files = walkAllFiles(dir);
  for (const rel of files) {
    if (EXEMPT_FROM_SECRET_SCAN.has(rel)) continue;
    const text = readFileSync(join(dir, rel), "utf8");
    const match = findSecretLike(text);
    if (match) faults.push({ code: "secret-material", file: rel, detail: `${rel}:${match.line}: appears to contain secret material (${match.pattern}) — name where it lives instead (e.g. keychain:<name>)` });
  }
  return files.length;
}

/** r33 (T023, data-model.md §6, research.md R4): REWRITTEN around a factory's own PROFILE, not a role-kind
 * carve-out — r45's own judge-only exception is gone (a judge gets no special treatment here at all now).
 * Runs once per NAMED factory in `parsed.factories`; a tree with none at all is checked as ONE implicit
 * `local-only` factory (today's every existing fixture, unchanged). For `local-only` (absent, or explicit),
 * ANY role resolving `private`/`remote` is refused UNCONDITIONALLY, including a judge (FR-013) — strictly
 * stronger than r45's own incidental guarantee, since that one only ever worked by ABSENCE of a profile
 * concept, never by a real policy fact. For `hybrid`/`remote-first`, nothing is refused HERE at all — whether
 * a given role's own request may actually go there is US4's own request-content-level egress check (§7), run
 * at dispatch time, never duplicated statically in this config-time pass (T023's own words). A factory's own
 * `tierOverrides` (schema.ts's `checkFactory` already validates their shape) are applied before resolving —
 * the SAME effective binding routing/dispatch will actually use. */
function checkLocality(parsed: ParsedConfig, faults: Fault[]): void {
  const factoryEntries: [string | undefined, FactoryFile | undefined][] = parsed.factories.size > 0 ? [...parsed.factories.entries()] : [[undefined, undefined]];
  for (const [factoryName, factory] of factoryEntries) {
    const profile = factory?.profile === undefined ? "local-only" : factory.profile;
    if (profile !== "local-only") continue;
    const overrides = factory?.tierOverrides;
    const overrideOf = (role: string): unknown => (overrides && typeof overrides === "object" && !Array.isArray(overrides) ? (overrides as Record<string, unknown>)[role] : undefined);
    for (const role of Object.keys(parsed.tiers)) {
      const tier = overrideOf(role) ?? parsed.tiers[role];
      if (typeof tier !== "string") continue;
      const model = [...parsed.models.values()].find((m) => m.tier === tier);
      if (!model || typeof model.id !== "string") continue;
      const locality = modelLocalityOf(parsed, model);
      if (locality === undefined || locality === "local") continue;
      const where = factoryName ? `factory "${factoryName}"` : "this workshop (no factories/ directory at all — local-only, the default)";
      faults.push({ code: "locality-remote-under-local-only", file: parsed.modelsFile, detail: `${parsed.modelsFile}: role "${role}" resolves to model "${model.id}", which is ${locality} — refused under ${where}'s local-only policy, unconditionally (FR-013; a profile of "hybrid" or "remote-first" would allow it, subject to the egress check)` });
    }
  }
}

/** `checkConfig(dir)`: validates everything in one pass, before anything applies. Returns every fault found
 * (never stops at the first); never-vacuous (FR-032); `parsed` present only when `ok: true`. */
export function checkConfig(dir: string, flowRoster: FlowRoster, /** r61 (FR-032): the settings of one factory as they would be, before its file is written. */ instead?: { factoryId: string; file: FactoryFile }): CheckConfigResult {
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

  if (instead) parsed.factories.set(instead.factoryId, instead.file);
  failures.push(...validateShape(parsed));
  failures.push(...checkJudgeTier(parsed, flowRoster));
  failures.push(...checkCrossFamilyJudging(parsed, flowRoster));
  checkLocality(parsed, failures);
  const scanned = checkSecrets(dir, failures);

  if (parsed.roles.size === 0) failures.push({ code: "config-vacuous", detail: "no role files found under agents/ — a check that examined nothing proves nothing" });
  if (Object.keys(parsed.tiers).length === 0) failures.push({ code: "config-vacuous", detail: "tiers.yaml has no entries — a check that examined nothing proves nothing" });
  if (parsed.models.size === 0) failures.push({ code: "config-vacuous", detail: "models.yaml has no entries — a check that examined nothing proves nothing" });

  notes.push(`examined: ${parsed.roles.size} roles, ${Object.keys(parsed.tiers).length} tier bindings, ${parsed.providers.size} providers, ${parsed.models.size} models, ${scanned} files scanned for secrets`);

  const ok = failures.length === 0;
  return { name: "config", ok, failures, scanned, notes, ...(ok ? { parsed } : {}) };
}
