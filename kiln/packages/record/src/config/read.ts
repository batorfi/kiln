// `record/src/config/read.ts` (r17, T010, research R1/R2, contracts/config-check.md, data-model.md §1-5): walks
// `kiln.config/` and parses it into a `ParsedConfig` — the one place `yaml` is imported (DEPENDENCIES.md's seam).
// Pure: reads files, parses text, throws a named error on malformed input. No network, no `durable`/`lane`/`workers`.
import { readFileSync, readdirSync, existsSync, writeFileSync, mkdirSync } from "node:fs";
import { join, basename } from "node:path";
import { isDeepStrictEqual } from "node:util";
import { isMap, isSeq, parse as parseYaml, parseDocument, stringify as stringifyYaml, type Document } from "yaml";

export class ConfigParseError extends Error {
  override name = "ConfigParseError";
}

export type Tier = "strongest" | "standard" | "cheap" | "per-task";
export type RoleKind = "work" | "judge" | "planner" | "keeper" | "researcher";

export interface RoleFile {
  /** The role name declared in frontmatter — may or may not match the filename stem; schema.ts checks that. */
  role: unknown;
  kind: unknown;
  tools: unknown;
  judgesGate: unknown;
  version: unknown;
  /** r63: how many replies one step of this role may have. Left out: 20. */
  rounds?: unknown;
  systemPrompt: string;
  /** The file this role was read from, relative to kiln.config/ — for a failure to name. */
  file: string;
}

export interface ProviderFile {
  /** r17: "ollama" only. r45 adds "anthropic"/"openrouter" (data-model.md §1) — neither needs `endpoint`: pi-ai's
   * own provider factories already hardcode their own base URL, and the credential is read from that vendor's
   * own fixed environment variable (research.md R4), never a field in this file. r33 adds "openai-compatible"
   * for a `private`-locality, self-hosted endpoint (data-model.md §1). */
  type: unknown;
  endpoint: unknown;
  residency: unknown;
  /** R15 (found during implementation, T029): optional — absent means "the caller's own hardcoded default
   * applies" (data-model.md §3's own precedent for a fact the spec names no file field for yet, e.g. §8's
   * TIER_TIMEOUTS). When present, validated as a positive integer by schema.ts. */
  residencyBudgetBytes: unknown;
  /** r33 (data-model.md §1, Clarifications): an explicit, declared field — never inferred from `type` — one of
   * "local" | "private" | "remote". */
  locality: unknown;
  /** r33 (data-model.md §1, research.md R9): an env var name, an out-of-repository file path, or a
   * `keychain:<name>` locator — checked as a well-formed pointer only; the real value never lives here. */
  credentials: unknown;
  /** r33 (data-model.md §1): required and must be complete whenever `locality` is "private"/"remote" — never a
   * silently "unverified" provider (Clarifications). */
  dataHandling: unknown;
  file: string;
}

/** r33 (data-model.md §1): `providers/<name>.yaml`'s own `data_handling: {training, retention_days, region}`. */
export interface DataHandling {
  training: unknown;
  retentionDays: unknown;
  region: unknown;
}

export interface ModelCapabilities {
  toolCalling: unknown;
  streaming: unknown;
  usageAccounting: unknown;
  contextWindow: unknown;
  checkedAt: unknown;
  checkedVersion: unknown;
}

export interface ModelEntry {
  id: unknown;
  provider: unknown;
  family: unknown;
  version: unknown;
  /** Which tiers.yaml binding this model serves — a judgment call (notes.md): data-model.md's own ModelEntry
   * shape named no field for tier resolution, but judge-tier.ts's job ("resolve the model `strongest` points
   * to") needs one, purely offline, so it has to live here. One model entry per tier, this row. */
  tier: unknown;
  capabilities?: ModelCapabilities;
  /** r45 (data-model.md §2, research.md R2): an ORDERED, pinned remote-provider list — present only on a
   * remote-pinned entry, never together with `provider` above (that field stays the local/Ollama shape
   * unchanged). The first entry is primary; a second is the only allowed fallback (FR-005), and only when it
   * names the IDENTICAL logical model through a different provider. Each entry carries its own vendor-specific
   * wire model id, since `id` above stays KILN's own stable, provider-independent tier-resolution key. */
  providers?: unknown;
  /** r45 (FR-002): this row accepts only `false` — present to be checked, not to toggle behavior. */
  allowFallbacks?: unknown;
  /** r45 (FR-002): this row accepts only `"deny"`. */
  dataCollection?: unknown;
  /** r45 (FR-002): zero data retention — for a direct provider this is an administrative assertion this row
   * records but cannot itself enforce over the wire (research.md R3), never silently treated as equivalent to
   * OpenRouter's own enforceable flag. */
  zdr?: unknown;
  /** r45 (FR-002): required parameters honored rather than silently dropped. */
  requireParameters?: unknown;
  /** r33 (data-model.md §2): `{input, output, cached}`, each a per-token dollar rate — optional, used only to
   * render spend-context in S9's catalog region; never read by any check or dispatch path. */
  cost?: unknown;
  file: string;
}

/** r27 (research.md R8, data-model.md §6): `kiln.config/health.yaml`'s own rule — `action` is checked against a
 * closed set (`schema.ts`) that never accepts anything but "pause"/"hold" (FR-027). */
export interface HealthRuleFile {
  name: unknown;
  when: unknown;
  action: unknown;
}

/** r27 (research.md R8): `kiln.config/health.yaml`, entirely optional — absent means every default applies
 * (research.md R6) and no pause-only rule is configured. `severity` is deliberately NOT a field here: FR-011
 * forbids configuring a broken-guarantee signal's severity, so there is no key for `schema.ts` to refuse —
 * the refusal is "this key does not exist", the same closed-shape discipline every other config file uses. */
export interface HealthConfigFile {
  rules: unknown;
  /** research.md R6's four implementation defaults, each individually overridable (FR-003); absent means the
   * shipped default applies. Left as `unknown` here — `schema.ts` is the one place that checks each is really a
   * positive number before anything downstream trusts it. */
  tickIntervalMs: unknown;
  stillLearningBelow: unknown;
  farOutsideDeviations: unknown;
  unknownSinceMissedTicks: unknown;
  /** r45 (FR-020/021, Clarifications: a single, global ceiling, never per-provider or per-judge-role, never
   * auto-reset): the dollar budget covering all remote-judge spend together. Absent means no ceiling applies
   * at all — never a silently-assumed default (budgets.md's own Clarification is explicit that this is an
   * opt-in administrative ceiling, not a built-in ship-time default). */
  remoteJudgeBudgetUsd: unknown;
  file: string;
  /** The parsed YAML mapping, in full — `schema.ts` scans it for a key that would attempt to configure a
   * broken-guarantee signal's severity (FR-011), which has no field of its own here to accept (Edge Cases). */
  raw: Record<string, unknown>;
}

/** r33 (data-model.md §3): `factories/<name>.yaml` — a factory's own profile/egress/budget/tierOverrides,
 * decided at the Roadmap gate or by a later recorded command (research.md R2). Absent for any factory with no
 * file at all, which defaults to `local-only` with no overrides (unchanged from every row before this one). */
export interface FactoryFile {
  profile: unknown;
  egress: unknown;
  budget: unknown;
  tierOverrides: unknown;
  file: string;
}

/** r33 (data-model.md §4): `policies/egress.yaml`/`policies/budgets.yaml` — the workshop-wide floor every
 * factory's own `egress`/`budget` must be at least as strict as (schema.ts). Either or both may be absent. */
export interface PoliciesFile {
  egress: unknown;
  budgets: unknown;
  /** r34 (data-model.md §6): `policies/research.yaml` — caps, limits, the search source, review ages (`research-policy.ts`). */
  research?: unknown;
}

/** r38 (data-model.md §1): `kiln.config/team.yaml` — this workshop's own pointer into a team space; absent
 * means this workshop has joined none (every team-shaped behavior degrades to absent, unchanged from today). */
export interface TeamConfigFile {
  remote: unknown;
  memberId: unknown;
  file: string;
}

/** r28 (data-model.md §1): `kiln.config/setup.yaml` — `kiln init`'s own working memory, letting steps 1-2
 * (machine, models) survive an interruption before any workshop store exists to record them into (research.md
 * R8); absent means `kiln init` has never run, or every step is still pending. Each step's own `status` is
 * `"pending" | "done"`, except `team`, fixed at `"reachable"` (this row never progresses it further). */
export interface SetupStateFile {
  version: unknown;
  steps: Record<string, unknown>;
  file: string;
}

/** r28 (FR-030/031, found during implementation): `kiln.config/workshop.yaml` — this workshop's own name,
 * owner, and the owner's signing-key pointer. No data-model.md entity named a concrete file for this; the
 * other small per-concern files (`team.yaml`, `setup.yaml`) are the precedent followed here, rather than
 * folding it into `KilnHome`'s own fields or a new SQLite column. `roles` is fixed at every role the owner
 * holds until a team adds more people (FR-031) — never read as a real multi-member roster here. */
export interface WorkshopConfigFile {
  name: unknown;
  owner: unknown;
  roles: unknown;
  keyId: unknown;
  publicKey: unknown;
  privateKeyPath: unknown;
  /** r39 (PPL-1, data-model.md §4, research.md R3): the workshop's own multi-person roster — `undefined`
   * until the first `kiln roster grant` (`record/src/config/roster.ts`'s own `rosterEntries` derives a
   * synthetic single-owner entry from `owner`/`roles` above whenever this is absent, never a separate,
   * divergent "roles" concept — see that file's own header comment on the two senses of "roles" in this
   * codebase). Left `unknown` here, like every other field on this interface — shape validation lives in
   * `roster.ts`, never here. */
  roster: unknown;
  file: string;
}

export interface ParsedConfig {
  roles: Map<string, RoleFile>;
  tiers: Record<string, unknown>;
  /** r33 (data-model.md §5): `tiers.yaml`'s own reserved `fallbacks` top-level key, split out from the plain
   * role→tier bindings above so every existing reader of `tiers` is unaffected. Role name → tier name. */
  fallbacks: Record<string, unknown>;
  tiersFile: string;
  providers: Map<string, ProviderFile>;
  models: Map<string, ModelEntry>;
  modelsFile: string;
  /** r27: absent when `kiln.config/health.yaml` does not exist (every default applies, research.md R6). */
  health?: HealthConfigFile;
  /** r33 (data-model.md §3): every `factories/<name>.yaml` found, keyed by factory name. Empty when none exist
   * — every factory is then `local-only` by default (research.md R2). */
  factories: Map<string, FactoryFile>;
  /** r33 (data-model.md §4): absent when neither `policies/egress.yaml` nor `policies/budgets.yaml` exists. */
  policies?: PoliciesFile;
  /** r38 (data-model.md §1): absent when `kiln.config/team.yaml` does not exist (no team space joined). */
  team?: TeamConfigFile;
  /** r28 (data-model.md §1): absent when `kiln.config/setup.yaml` does not exist (`kiln init` never run). */
  setup?: SetupStateFile;
  /** r28 (FR-030, found during implementation): absent when `kiln.config/workshop.yaml` does not exist. */
  workshop?: WorkshopConfigFile;
}

function parseYamlNamed(file: string, text: string): unknown {
  try {
    return parseYaml(text);
  } catch (e) {
    throw new ConfigParseError(`${file}: not valid YAML: ${(e as Error).message}`);
  }
}

/** Splits `---\n<frontmatter>\n---\n<body>` — throws ConfigParseError if the file isn't frontmatter-shaped. */
function splitFrontmatter(file: string, text: string): { frontmatter: string; body: string } {
  const m = /^---\r?\n([\s\S]*?)\r?\n---\r?\n?([\s\S]*)$/.exec(text);
  if (!m) throw new ConfigParseError(`${file}: expected YAML frontmatter between --- markers, followed by the role's instructions`);
  return { frontmatter: m[1], body: m[2] };
}

function readRoleFile(dir: string, name: string): RoleFile {
  const rel = join("agents", name);
  const text = readFileSync(join(dir, rel), "utf8");
  const { frontmatter, body } = splitFrontmatter(rel, text);
  const fm = parseYamlNamed(rel, frontmatter);
  if (typeof fm !== "object" || fm === null || Array.isArray(fm)) throw new ConfigParseError(`${rel}: frontmatter is not a YAML mapping`);
  const f = fm as Record<string, unknown>;
  return {
    role: f.role,
    kind: f.kind,
    tools: f.tools,
    judgesGate: f.judges_gate ?? null,
    version: f.version,
    ...(f.rounds === undefined ? {} : { rounds: f.rounds }),
    systemPrompt: body.trim(),
    file: rel,
  };
}

function readRoles(dir: string): Map<string, RoleFile> {
  const agentsDir = join(dir, "agents");
  const out = new Map<string, RoleFile>();
  if (!existsSync(agentsDir)) return out;
  for (const name of readdirSync(agentsDir)) {
    if (!name.endsWith(".md")) continue;
    const role = readRoleFile(dir, name);
    const stem = basename(name, ".md");
    // Keyed by filename stem, not the declared role field: two files can claim the same role field (a real
    // duplicate), and schema.ts's job is to refuse that — read.ts must not silently let the second overwrite
    // the first in this map, or the duplicate becomes invisible before it can be checked.
    out.set(stem, role);
  }
  return out;
}

function readProviders(dir: string): Map<string, ProviderFile> {
  const providersDir = join(dir, "providers");
  const out = new Map<string, ProviderFile>();
  if (!existsSync(providersDir)) return out;
  for (const name of readdirSync(providersDir)) {
    if (!name.endsWith(".yaml") && !name.endsWith(".yml")) continue;
    const rel = join("providers", name);
    const parsed = parseYamlNamed(rel, readFileSync(join(dir, rel), "utf8"));
    if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) throw new ConfigParseError(`${rel}: not a YAML mapping`);
    const p = parsed as Record<string, unknown>;
    const dh = p.data_handling;
    out.set(basename(name).replace(/\.ya?ml$/, ""), {
      type: p.type,
      endpoint: p.endpoint,
      residency: p.residency,
      residencyBudgetBytes: p.residency_budget_bytes,
      locality: p.locality,
      credentials: p.credentials,
      dataHandling:
        typeof dh === "object" && dh !== null && !Array.isArray(dh)
          ? { training: (dh as Record<string, unknown>).training, retentionDays: (dh as Record<string, unknown>).retention_days, region: (dh as Record<string, unknown>).region }
          : dh,
      file: rel,
    });
  }
  return out;
}

/** r33 (data-model.md §3): `factories/<name>.yaml`, one file per factory that has ever had its profile/egress/
 * budget/tierOverrides decided — a factory with no file is `local-only` with no overrides, unchanged. */
function readFactories(dir: string): Map<string, FactoryFile> {
  const factoriesDir = join(dir, "factories");
  const out = new Map<string, FactoryFile>();
  if (!existsSync(factoriesDir)) return out;
  for (const name of readdirSync(factoriesDir)) {
    if (!name.endsWith(".yaml") && !name.endsWith(".yml")) continue;
    const rel = join("factories", name);
    const parsed = parseYamlNamed(rel, readFileSync(join(dir, rel), "utf8"));
    if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) throw new ConfigParseError(`${rel}: not a YAML mapping`);
    const f = parsed as Record<string, unknown>;
    out.set(basename(name).replace(/\.ya?ml$/, ""), { profile: f.profile, egress: f.egress, budget: f.budget, tierOverrides: f.tier_overrides, file: rel });
  }
  return out;
}

/** r33 (data-model.md §3, research.md R2): writes `factories/<name>.yaml` for real — the gate0 admission
 * handler (`durable/src/gate/move.ts`) and `kiln factory set-profile` (T021) both call this, never a second
 * way to put a factory's own settings on disk. A field left `undefined` is omitted, never written as `null`
 * (so a later read sees "absent", not an explicit empty override). */
/** Writes `now` where `was` stood, and goes down into mappings and into lists, so that what is the same is not touched. */
function settle(doc: Document, at: (string | number)[], was: unknown, now: unknown): void {
  const map = (x: unknown): x is Record<string, unknown> => typeof x === "object" && x !== null && !Array.isArray(x);
  if (isDeepStrictEqual(was, now)) return;
  if (map(was) && map(now)) { for (const k of Object.keys(was)) if (now[k] === undefined) doc.deleteIn([...at, k]); for (const [k, v] of Object.entries(now)) if (v !== undefined) settle(doc, [...at, k], was[k], v); return; }
  const seq = doc.getIn(at, true);
  if (Array.isArray(was) && Array.isArray(now) && isSeq(seq)) {
    if (was.length === now.length) { now.forEach((v, i) => settle(doc, [...at, i], was[i], v)); return; }
    let s = 0, e = 0; // what is the same at both ends stays, with its comments
    while (s < was.length && s < now.length && isDeepStrictEqual(was[s], now[s])) s++;
    while (e < was.length - s && e < now.length - s && isDeepStrictEqual(was.at(-1 - e), now.at(-1 - e))) e++;
    const flow = seq.items.some((i) => isMap(i) && i.flow === true);
    seq.items.splice(s, was.length - s - e, ...now.slice(s, now.length - e).map((v) => { const n = doc.createNode(v); if (flow && isMap(n)) n.flow = true; return n; })); return;
  }
  doc.setIn(at, typeof now === "object" && now !== null ? doc.createNode(now) : now); // a plain value is put into its place, beside its comment
}
export function writeFactoryFile(dir: string, name: string, f: { profile?: unknown; egress?: unknown; budget?: unknown; tierOverrides?: unknown }): string {
  const rel = join("factories", `${name}.yaml`);
  const body: Record<string, unknown> = {};
  if (f.profile !== undefined) body.profile = f.profile;
  if (f.egress !== undefined) body.egress = f.egress;
  if (f.budget !== undefined) body.budget = f.budget;
  if (f.tierOverrides !== undefined) body.tier_overrides = f.tierOverrides;
  mkdirSync(join(dir, "factories"), { recursive: true });
  // r61 (FR-033): the file is a person's. Only what became something else is written, so the comments and the order of the rest stay.
  let doc = parseDocument(existsSync(join(dir, rel)) ? readFileSync(join(dir, rel), "utf8") : "");
  if (doc.errors.length > 0 || !isMap(doc.contents)) { const before = doc.contents === null ? doc.commentBefore : null; doc = parseDocument(""); doc.contents = doc.createNode({}) as never; if (before) doc.commentBefore = before; }
  const was = (doc.toJS() ?? {}) as Record<string, unknown>;
  for (const k of ["profile", "egress", "budget", "tier_overrides"]) { if (body[k] === undefined) doc.delete(k); else settle(doc, [k], was[k], body[k]); }
  writeFileSync(join(dir, rel), doc.toString(), "utf8");
  return rel;
}

/** r59 T047: sets keys under `search:` in `policies/research.yaml`. Everything else in the file, comments too, stays. */
export function writeSearchPolicy(dir: string, search: Record<string, unknown>): string {
  const rel = join("policies", "research.yaml");
  mkdirSync(join(dir, "policies"), { recursive: true });
  const doc = parseDocument(existsSync(join(dir, rel)) ? readFileSync(join(dir, rel), "utf8") : "");
  if (doc.contents === null) doc.contents = doc.createNode({}) as never;
  for (const [k, v] of Object.entries(search)) doc.setIn(["search", k], v);
  writeFileSync(join(dir, rel), doc.toString(), "utf8");
  return rel;
}

/** r33 (data-model.md §4): the workshop-wide floor, read once; either file may be absent. */
function readPolicies(dir: string): PoliciesFile | undefined {
  const egressPath = join(dir, "policies", "egress.yaml");
  const budgetsPath = join(dir, "policies", "budgets.yaml");
  const researchPath = join(dir, "policies", "research.yaml");
  if (!existsSync(egressPath) && !existsSync(budgetsPath) && !existsSync(researchPath)) return undefined;
  return {
    egress: existsSync(egressPath) ? parseYamlNamed("policies/egress.yaml", readFileSync(egressPath, "utf8")) : undefined,
    budgets: existsSync(budgetsPath) ? parseYamlNamed("policies/budgets.yaml", readFileSync(budgetsPath, "utf8")) : undefined,
    ...(existsSync(researchPath) ? { research: parseYamlNamed("policies/research.yaml", readFileSync(researchPath, "utf8")) } : {}),
  };
}

function readModels(dir: string): { models: Map<string, ModelEntry>; file: string } {
  const rel = "models.yaml";
  const path = join(dir, rel);
  const out = new Map<string, ModelEntry>();
  if (!existsSync(path)) return { models: out, file: rel };
  const parsed = parseYamlNamed(rel, readFileSync(path, "utf8"));
  if (!Array.isArray(parsed)) throw new ConfigParseError(`${rel}: expected a YAML list of model entries`);
  for (const entry of parsed) {
    if (typeof entry !== "object" || entry === null) throw new ConfigParseError(`${rel}: a model entry must be a YAML mapping`);
    const m = entry as Record<string, unknown>;
    const id = typeof m.id === "string" ? m.id : undefined;
    if (id === undefined) throw new ConfigParseError(`${rel}: a model entry has no string "id"`);
    out.set(id, {
      id: m.id,
      provider: m.provider,
      family: m.family,
      version: m.version,
      tier: m.tier,
      capabilities: m.capabilities as ModelCapabilities | undefined,
      providers: m.providers,
      allowFallbacks: m.allowFallbacks,
      dataCollection: m.dataCollection,
      zdr: m.zdr,
      requireParameters: m.requireParameters,
      cost: m.cost,
      file: rel,
    });
  }
  return { models: out, file: rel };
}

export function readTiers(dir: string): { tiers: Record<string, unknown>; fallbacks: Record<string, unknown>; file: string } {
  const rel = "tiers.yaml";
  const path = join(dir, rel);
  if (!existsSync(path)) return { tiers: {}, fallbacks: {}, file: rel };
  const parsed = parseYamlNamed(rel, readFileSync(path, "utf8"));
  if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) throw new ConfigParseError(`${rel}: expected a YAML mapping of role name to tier`);
  // r33 (data-model.md §5): "fallbacks" is a reserved top-level key, split out here so every existing reader of
  // `tiers` keeps seeing only plain role→tier bindings, unchanged.
  const { fallbacks, ...tiers } = parsed as Record<string, unknown>;
  return { tiers, fallbacks: (typeof fallbacks === "object" && fallbacks !== null && !Array.isArray(fallbacks) ? (fallbacks as Record<string, unknown>) : {}), file: rel };
}

/** r28 (data-model.md §2, research.md R10): writes `models.yaml` for real — `server/setup/models.ts`'s own
 * models step is the first command to do so (every earlier row's `models.yaml` was hand-authored). Writes the
 * WHOLE list as given (the caller's own job to merge with what `readModels` already returned, exactly as
 * `kiln.config/models.yaml`'s real examples already use camelCase field names directly, no snake_case
 * translation needed here unlike `tiers.yaml`/`providers/*.yaml`). */
export function writeModelsFile(dir: string, entries: ModelEntry[]): string {
  const rel = "models.yaml";
  const body = entries.map((m) => {
    const out: Record<string, unknown> = { id: m.id, provider: m.provider, family: m.family, version: m.version, tier: m.tier };
    if (m.capabilities !== undefined) out.capabilities = m.capabilities;
    if (m.providers !== undefined) out.providers = m.providers;
    if (m.allowFallbacks !== undefined) out.allowFallbacks = m.allowFallbacks;
    if (m.dataCollection !== undefined) out.dataCollection = m.dataCollection;
    if (m.zdr !== undefined) out.zdr = m.zdr;
    if (m.requireParameters !== undefined) out.requireParameters = m.requireParameters;
    if (m.cost !== undefined) out.cost = m.cost;
    return out;
  });
  writeFileSync(join(dir, rel), stringifyYaml(body), "utf8");
  return rel;
}

/** r28 (data-model.md §2, research.md R10): writes `tiers.yaml` for real — a flat role→tier mapping plus the
 * reserved `fallbacks` key (omitted when empty, so a tree with none keeps reading exactly as before). */
export function writeTiersFile(dir: string, tiers: Record<string, unknown>, fallbacks: Record<string, unknown> = {}): string {
  const rel = "tiers.yaml";
  const body: Record<string, unknown> = { ...tiers };
  if (Object.keys(fallbacks).length > 0) body.fallbacks = fallbacks;
  writeFileSync(join(dir, rel), stringifyYaml(body), "utf8");
  return rel;
}

/** r28 (data-model.md §2, research.md R10): writes `providers/<name>.yaml` for real — the remote-capable
 * path's own credential write (Clarification 2026-12-19) and the local-only path's own `ollama-local.yaml`,
 * when setup needs to create one that doesn't already exist. Field names match `readProviders`'s own
 * snake_case-on-disk convention (`residency_budget_bytes`, `data_handling`), unlike `models.yaml` above. */
export function writeProviderFile(dir: string, name: string, p: { type: unknown; endpoint?: unknown; residency?: unknown; residencyBudgetBytes?: unknown; locality: unknown; credentials?: unknown; dataHandling?: DataHandling }): string {
  const rel = join("providers", `${name}.yaml`);
  const body: Record<string, unknown> = { type: p.type, locality: p.locality };
  if (p.endpoint !== undefined) body.endpoint = p.endpoint;
  if (p.residency !== undefined) body.residency = p.residency;
  if (p.residencyBudgetBytes !== undefined) body.residency_budget_bytes = p.residencyBudgetBytes;
  if (p.credentials !== undefined) body.credentials = p.credentials;
  if (p.dataHandling !== undefined) body.data_handling = { training: p.dataHandling.training, retention_days: p.dataHandling.retentionDays, region: p.dataHandling.region };
  mkdirSync(join(dir, "providers"), { recursive: true });
  writeFileSync(join(dir, rel), stringifyYaml(body), "utf8");
  return rel;
}

function readHealth(dir: string): HealthConfigFile | undefined {
  const rel = "health.yaml";
  const path = join(dir, rel);
  if (!existsSync(path)) return undefined;
  const parsed = parseYamlNamed(rel, readFileSync(path, "utf8"));
  if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) throw new ConfigParseError(`${rel}: expected a YAML mapping`);
  const p = parsed as Record<string, unknown>;
  return {
    rules: p.rules ?? [],
    tickIntervalMs: p.tick_interval_ms,
    stillLearningBelow: p.still_learning_below,
    farOutsideDeviations: p.far_outside_deviations,
    unknownSinceMissedTicks: p.unknown_since_missed_ticks,
    remoteJudgeBudgetUsd: p.remote_judge_budget_usd,
    file: rel,
    raw: p,
  };
}

/** r38 (data-model.md §1): `kiln.config/team.yaml`, entirely optional — absent means this workshop has
 * joined no team space (every team-shaped read/write degrades to absent, research.md R6). Exported directly
 * (unlike `readHealth`/`readFactories` above): `team-commands.ts` reads only this one file for most `kiln team
 * *` commands, never the whole tree a full `readConfig` walk would also require to be well-formed. */
export function readTeamConfig(dir: string): TeamConfigFile | undefined {
  const rel = "team.yaml";
  const path = join(dir, rel);
  if (!existsSync(path)) return undefined;
  const parsed = parseYamlNamed(rel, readFileSync(path, "utf8"));
  if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) throw new ConfigParseError(`${rel}: expected a YAML mapping`);
  const p = parsed as Record<string, unknown>;
  return { remote: p.remote, memberId: p.member_id, file: rel };
}

/** Writes `kiln.config/team.yaml` for real — `kiln team init`/`join` both call this, never a second way to
 * put this workshop's own team pointer on disk (the SAME "one seam" discipline `writeFactoryFile` already
 * documents for itself). */
export function writeTeamConfig(dir: string, remote: string, memberId: string): string {
  const rel = "team.yaml";
  writeFileSync(join(dir, rel), stringifyYaml({ remote, member_id: memberId }), "utf8");
  return rel;
}

/** r28 (data-model.md §1): `kiln.config/setup.yaml`, entirely optional — absent means `kiln init` has never
 * run. Exported directly (same reasoning as `readTeamConfig` above): `init-commands.ts`/`doctor-commands.ts`
 * read only this one file, never needing the whole `kiln.config/` tree to be well-formed first. */
export function readSetupState(dir: string): SetupStateFile | undefined {
  const rel = "setup.yaml";
  const path = join(dir, rel);
  if (!existsSync(path)) return undefined;
  const parsed = parseYamlNamed(rel, readFileSync(path, "utf8"));
  if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) throw new ConfigParseError(`${rel}: expected a YAML mapping`);
  const p = parsed as Record<string, unknown>;
  const steps = typeof p.steps === "object" && p.steps !== null && !Array.isArray(p.steps) ? (p.steps as Record<string, unknown>) : {};
  return { version: p.version, steps, file: rel };
}

/** Writes `kiln.config/setup.yaml` for real — every `server/setup/*.ts` step module calls this, never a
 * second way to put setup's own working memory on disk (the SAME "one seam" discipline `writeTeamConfig` and
 * `writeFactoryFile` already document for themselves). */
export function writeSetupState(dir: string, state: { version: unknown; steps: Record<string, unknown> }): string {
  const rel = "setup.yaml";
  writeFileSync(join(dir, rel), stringifyYaml({ version: state.version, steps: state.steps }), "utf8");
  return rel;
}

/** r28 (FR-030): `kiln.config/workshop.yaml`, entirely optional — absent means `kiln init` has not yet
 * reached the workshop-and-storage step. Exported directly, same reasoning as `readTeamConfig`/`readSetupState`. */
export function readWorkshopConfig(dir: string): WorkshopConfigFile | undefined {
  const rel = "workshop.yaml";
  const path = join(dir, rel);
  if (!existsSync(path)) return undefined;
  const parsed = parseYamlNamed(rel, readFileSync(path, "utf8"));
  if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) throw new ConfigParseError(`${rel}: expected a YAML mapping`);
  const p = parsed as Record<string, unknown>;
  const key = typeof p.key === "object" && p.key !== null ? (p.key as Record<string, unknown>) : {};
  return { name: p.name, owner: p.owner, roles: p.roles, keyId: key.id, publicKey: key.public_key, privateKeyPath: key.private_key_path, roster: p.roster, file: rel };
}

/** Writes `kiln.config/workshop.yaml` for real — `server/setup/registry.ts`'s `createKilnHome` is its one
 * commit site (the same "one seam" discipline every other writer here documents for itself). `roster` is
 * never passed at this, creation, call site — it starts absent (FR-010's own "undefined until the first
 * edit"), set only later through `writeRoster` below. */
export function writeWorkshopConfig(dir: string, opts: { name: string; owner: string; roles: string[]; keyId: string; publicKey: string; privateKeyPath: string }): string {
  const rel = "workshop.yaml";
  writeFileSync(join(dir, rel), stringifyYaml({ name: opts.name, owner: opts.owner, roles: opts.roles, key: { id: opts.keyId, public_key: opts.publicKey, private_key_path: opts.privateKeyPath } }), "utf8");
  return rel;
}

/** r39 (PPL-1, FR-010/011): rewrites `kiln.config/workshop.yaml` with a new `roster`, preserving every other
 * field already on it. The one commit site for `kiln roster grant`/`revoke` (`cli/src/roster-commands.ts`).
 * Throws if `kiln init` has never written `workshop.yaml` at all — there is nothing yet to preserve. */
export function writeRoster(dir: string, roster: { person: string; roles: string[] }[]): string {
  const existing = readWorkshopConfig(dir);
  if (!existing) throw new ConfigParseError("workshop.yaml: cannot set a roster before kiln init has written it");
  const rel = "workshop.yaml";
  writeFileSync(join(dir, rel), stringifyYaml({ name: existing.name, owner: existing.owner, roles: existing.roles, roster, key: { id: existing.keyId, public_key: existing.publicKey, private_key_path: existing.privateKeyPath } }), "utf8");
  return rel;
}

/** Walks `dir` (a `kiln.config/` tree) and parses every file into a `ParsedConfig`. Throws `ConfigParseError`
 * (never a bare SyntaxError) on malformed YAML or frontmatter. Does not validate shape — that's schema.ts. */
export function readConfig(dir: string): ParsedConfig {
  const roles = readRoles(dir);
  const { tiers, fallbacks, file: tiersFile } = readTiers(dir);
  const providers = readProviders(dir);
  const { models, file: modelsFile } = readModels(dir);
  const health = readHealth(dir);
  const factories = readFactories(dir);
  const policies = readPolicies(dir);
  const team = readTeamConfig(dir);
  const setup = readSetupState(dir);
  const workshop = readWorkshopConfig(dir);
  return { roles, tiers, fallbacks, tiersFile, providers, models, modelsFile, health, factories, policies, team, setup, workshop };
}
