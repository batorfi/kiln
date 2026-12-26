// `kiln init`'s own models step (r28, SETUP-3, US1, research.md R10): recommends from the measured hardware
// (installed models first), probes each candidate's real capabilities through the EXACT SAME three branches
// `model-commands.ts`'s own `kiln check model` already uses (never a second, drifting probe), and refuses to
// let the step finish without a "strongest"-tier model that has actually been checked. Commits NOTHING of its
// own — no factory store exists yet at this step (research.md R10, extending R8); the real choices made here
// are written to `tiers.yaml`/`models.yaml` as plain files and held in `SetupState` for `registry.ts` (US2)
// to commit as the first factory's own opening `model.checked`/`config.changed` events once a store exists.
import { execFile, execFileSync, spawn } from "node:child_process";
import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import type { HostLane } from "#lane/giving-way.ts";
import { createResidency } from "#lane/residency.ts";
import { localityOf } from "#record/config/locality.ts";
import { writeModelsFile, writeProviderFile, writeTiersFile, type ModelCapabilities, type ModelEntry } from "#record/config/read.ts";
import { openRouterModelFor, probePrivateModel, probeRemoteModel, remoteProviderFor, RemoteModelNotCataloguedError } from "#workers/provider.ts";
import type { MachineReport } from "./machine.ts";

export class ModelStepError extends Error {
  readonly code: string;
  constructor(code: string, message: string) {
    super(message);
    this.name = "ModelStepError";
    this.code = code;
  }
}

const DEFAULT_OLLAMA_PORT = 11434;

/** FR-020: installed models offered first — shells to `ollama list` (the SAME local-binary precedent
 * `machine.ts` already set; this file needs its own `checks/network-allowlist.json` entry too). */
export function listInstalledModels(): string[] {
  try {
    const out = execFileSync("ollama", ["list"], { encoding: "utf8", timeout: 5000 });
    return out
      .trim()
      .split("\n")
      .slice(1)
      .map((l) => l.trim().split(/\s+/)[0])
      .filter((n): n is string => typeof n === "string" && n.length > 0);
  } catch {
    return [];
  }
}

/** Ollama's own short digest for an installed model — used as this row's own "pinned version" (schema.ts's
 * `model-version-missing` needs a non-empty string, nothing more specific; no existing mechanism derives a
 * real digest automatically today, so this is the first to, from `ollama list`'s own ID column). */
export function installedModelDigest(id: string, listOutput?: string): string | undefined {
  const text = listOutput ?? listRaw();
  for (const line of text.trim().split("\n").slice(1)) {
    const cols = line.trim().split(/\s+/);
    if (cols[0] === id) return cols[1];
  }
  return undefined;
}

function listRaw(): string {
  try {
    return execFileSync("ollama", ["list"], { encoding: "utf8", timeout: 5000 });
  } catch {
    return "";
  }
}

export interface Installed { id: string; /** Null: Ollama does not say. */ bytes: number | null }
/** r61 T057: the models of this machine with their size, without holding up whoever asks. A name that only leads to a model elsewhere is not one of them. */
export function installedWithSize(): Promise<Installed[]> {
  return new Promise((yes) => execFile("ollama", ["list"], { encoding: "utf8", timeout: 5000 }, (e, out) => yes(e ? [] : sizesIn(out))));
}
export const sizesIn = (list: string): Installed[] => list.trim().split("\n").slice(1).flatMap((l) => { const m = /^(\S+)\s+\S+\s+(?:([\d.]+) (KB|MB|GB|TB)|-)/.exec(l.trim()); return m && localityOf(m[1]!) !== "remote" ? [{ id: m[1]!, bytes: m[2] ? Math.round(Number(m[2]) * { KB: 1e3, MB: 1e6, GB: 1e9, TB: 1e12 }[m[3] as "GB"]) : null }] : []; });
/** What the models that KILN suggests weigh, as ollama.com says. Of any other one it does not know the size, and says so. */
export const KNOWN_SIZE: Readonly<Record<string, number>> = { "llama3.1:70b": 43e9, "llama3.1:8b": 4.9e9, "qwen2.5-coder:32b": 20e9, "qwen2.5-coder:7b": 4.7e9 };
/** A download that a person agreed to. It ends with KILN; Ollama keeps what has come, and goes on from there the next time. */
export function downloadModel(id: string, on: { part(percent: number): void; end(fault: string | null): void }): { stop(): void } {
  const child = spawn("ollama", ["pull", id], { stdio: ["ignore", "ignore", "pipe"] }); let last = "", over = false;
  const end = (fault: string | null): void => { if (!over) { over = true; on.end(fault); } };
  child.stderr.setEncoding("utf8").on("data", (d: string) => { last = (last + d).slice(-2000); const m = [...d.matchAll(/(\d{1,3})%/g)].at(-1); if (m) on.part(Number(m[1])); });
  child.on("error", () => end("Ollama is not there"));
  child.on("exit", (code) => end(code === 0 ? null : (/Error: ?(.*)/.exec(last)?.[1] ?? "it did not end well").slice(0, 300)));
  return { stop: () => { child.kill("SIGTERM"); } };
}

export interface ModelRecommendation {
  strongest: string;
  standard: string;
}

const FALLBACK_STRONGEST_BIG = "llama3.1:70b";
const FALLBACK_STRONGEST_SMALL = "llama3.1:8b";
const FALLBACK_STANDARD_BIG = "qwen2.5-coder:32b";
const FALLBACK_STANDARD_SMALL = "qwen2.5-coder:7b";

/** FR-020: recommends from the measured hardware's own memory budget, offering an already-installed model
 * first — never proposing a fresh download when one already resident will do. Pure given `installed`. */
export function recommendModels(report: MachineReport, installed: string[]): ModelRecommendation {
  const budgetGB = report.recommendation.memoryBudgetGB;
  const fallbackStrongest = budgetGB >= 48 ? FALLBACK_STRONGEST_BIG : FALLBACK_STRONGEST_SMALL;
  const fallbackStandard = budgetGB >= 24 ? FALLBACK_STANDARD_BIG : FALLBACK_STANDARD_SMALL;
  const strongest = installed.includes(fallbackStrongest) ? fallbackStrongest : (installed[0] ?? fallbackStrongest);
  const standardCandidates = installed.filter((m) => m !== strongest);
  const standard = standardCandidates.includes(fallbackStandard) ? fallbackStandard : (standardCandidates[0] ?? fallbackStandard);
  return { strongest, standard };
}

/** FR-021: a background download — spawned detached, never awaited inline, so setup can continue with other
 * steps while it proceeds (first-run.md §6). An `error` listener is required here: an unref'd child with no
 * listener for a spawn failure (e.g. `ollama` not on PATH) throws as an unhandled event and would otherwise
 * crash the whole `kiln init` process over a background download that was never on the critical path. */
export function pullModel(id: string): void {
  const child = spawn("ollama", ["pull", id], { stdio: "ignore", detached: true });
  child.on("error", () => {});
  child.unref();
}

export interface CheckedModel {
  id: string;
  provider: string;
  family: string;
  version: string;
  capabilities: ModelCapabilities;
  /** Beyond this machine: what its entry says of every request, in the form `models.yaml` has for such a model. */
  pinning?: Pick<ModelEntry, "providers" | "allowFallbacks" | "dataCollection" | "zdr" | "requireParameters" | "cost">;
}

export interface ModelProviderRef {
  /** OpenRouter: the hosts that may serve the model. */
  hosts?: string[];
  /** Only hosts that keep nothing. */
  zdr?: boolean;
  name: string;
  type: string;
  endpoint?: string;
  credentials?: string;
  port?: number;
}

/** FR-022/FR-026: probes one model's capabilities — the EXACT SAME three branches `kiln check model` already
 * uses (ollama-local residency probe / openai-compatible private probe / anthropic|openrouter remote probe),
 * reused rather than reimplemented so setup and `kiln check model` can never drift apart. */
export async function checkModel(opts: { id: string; provider: ModelProviderRef; /** r43: the machine's other KILN processes, whose models stay loaded. */ host?: HostLane }): Promise<CheckedModel> {
  const { id, provider } = opts;
  let pinning: CheckedModel["pinning"];
  let capabilities: Omit<ModelCapabilities, "checkedAt" | "checkedVersion">;
  if (provider.type === "ollama") {
    if (localityOf(id) === "remote") {
      throw new ModelStepError("model-remote-under-local-only", `model "${id}" is remote (Ollama's :cloud/-cloud tag) — refused under local-only policy before any network call (constitution VIII)`);
    }
    const residency = createResidency({ port: provider.port ?? DEFAULT_OLLAMA_PORT, budgetBytes: Number.MAX_SAFE_INTEGER, ...(opts.host ? { host: opts.host } : {}) });
    try {
      capabilities = await residency.probe(id);
    } catch (e) {
      throw new ModelStepError("model-unreachable", `model "${id}" (provider "${provider.name}") is unreachable: ${(e as Error).message}`);
    }
    // Found during implementation (r28, US3): `probe()` talks to Ollama directly, outside this `residency`
    // instance's own bookkeeping, leaving the model resident at Ollama's own default keep-alive. Left alone,
    // this is exactly the condition `lane/residency.ts`'s own `reconcile()` (r16 T029/OBS-5) refuses as a
    // "broken guarantee" the moment any later real lane work (an owner, this row's own knowledge-ingest
    // worker) starts and finds a model running that nothing asked for. `load()` then `unload()` through the
    // SAME instance is the only way to force this back to unloaded using residency.ts's own public surface
    // (`probe()` registers nothing in `own` for `unload()` to find).
    await residency.load(id);
    await residency.unload(id);
  } else if (provider.type === "openai-compatible") {
    // r28: setup never has a pre-declared models.yaml entry to read a context window from yet (unlike
    // `kiln check model`'s own re-check path) — a private endpoint's own real context window is confirmed
    // once bound; schema.ts's existing `model-context-window-missing` check governs any LATER edit.
    const contextWindow = 8192;
    try {
      capabilities = await probePrivateModel({ endpoint: String(provider.endpoint), credentials: String(provider.credentials), vendorModelId: id, contextWindow });
    } catch (e) {
      throw new ModelStepError("model-unreachable", `model "${id}" (provider "${provider.name}") is unreachable: ${(e as Error).message}`);
    }
  } else if (provider.type === "anthropic" || provider.type === "openrouter") {
    try {
      const hosts = (provider.hosts ?? []).map((h) => h.trim()).filter(Boolean);
      if (provider.type === "openrouter" && hosts.length === 0) throw new Error("say which hosts may serve it, with --remote-hosts (for example: --remote-hosts anthropic); without that the router chooses who gets your text");
      pinning = { providers: [{ name: provider.name, modelId: id, ...(hosts.length > 0 ? { only: hosts } : {}) }], allowFallbacks: false, dataCollection: "deny", zdr: provider.zdr === true, requireParameters: true };
      const known = remoteProviderFor(provider.type).getModels().find((m) => m.id === id), window = known?.contextWindow ?? 128_000; // newer than the library's list: a size that every current model has
      if (known) pinning.cost = { input: known.cost.input / 1_000_000, output: known.cost.output / 1_000_000, cached: known.cost.cacheRead / 1_000_000 }; // left out when nobody knows it: a budget cannot count such a model
      capabilities = await probeRemoteModel({ providerType: provider.type, vendorModelId: id, ...(provider.type === "openrouter" ? { model: openRouterModelFor(id, pinning, window) } : {}) });
    } catch (e) {
      if (e instanceof RemoteModelNotCataloguedError) throw new ModelStepError("model-not-catalogued", e.message);
      throw new ModelStepError("model-unreachable", `model "${id}" (provider "${provider.name}") is unreachable: ${(e as Error).message}`);
    }
  } else {
    throw new ModelStepError("model-provider-unsupported", `provider "${provider.name}" has unsupported type "${provider.type}"`);
  }
  const version = provider.type === "ollama" ? (installedModelDigest(id) ?? id) : id;
  return { id, provider: provider.name, family: id.split(/[:@]/)[0] ?? id, version, capabilities: { ...capabilities, checkedAt: new Date().toISOString(), checkedVersion: version }, ...(pinning ? { pinning } : {}) };
}

/** FR-022: a role needing tool calling and streaming refuses a model missing either, by name — the two
 * dimensions `ModelCapabilities` actually measures today (no "tokens per second" probe exists anywhere in
 * this codebase to gate on; FR-022's own "as applicable" leaves this scoped to what IS measured). */
export function checkCapabilityForRole(role: string, capabilities: ModelCapabilities): void {
  if (!capabilities.toolCalling || !capabilities.streaming) {
    throw new ModelStepError("model-capability-insufficient", `role "${role}" needs tool calling and streaming; the checked model has toolCalling=${String(capabilities.toolCalling)}, streaming=${String(capabilities.streaming)}`);
  }
}

export interface Binding {
  role: string;
  modelId: string;
  tier: string;
}

/** FR-023: refuses to let setup finish the models step unless a "strongest"-tier model has been checked. */
export function requireJudgeOnStrongest(checked: CheckedModel[], bindings: Binding[]): void {
  const strongestBinding = bindings.find((b) => b.tier === "strongest");
  if (!strongestBinding) throw new ModelStepError("no-strongest-binding", `no role is bound to the "strongest" tier — setup cannot finish the models step without one`);
  const model = checked.find((m) => m.id === strongestBinding.modelId);
  if (!model) throw new ModelStepError("strongest-not-checked", `the model bound to "strongest" ("${strongestBinding.modelId}") has not been checked`);
}

const DEFAULT_ROLE_TEMPLATES: Record<string, { kind: string; prompt: string }> = {
  judge: { kind: "judge", prompt: "You are a KILN judge. Review the work you are given against the gate's own rail and the constitution; report findings, never fix anything yourself." },
  worker: { kind: "work", prompt: "You are a KILN worker. Use your tools to complete the step you are given, then report what you did." },
};

/** Found during implementation: `writeModelBindings` below writes `tiers.yaml` entries keyed by role NAME
 * ("judge"/"worker", `tryBind`'s own two calls in `init-commands.ts`) — but nothing before this row ever
 * writes the matching `agents/judge.md`/`agents/worker.md` role files those bindings name. Every role-
 * checking call that only probes a model's own capabilities (`checkModel`, used by this whole step) never
 * needed those files to exist; `loadConfigRoster`'s own stricter check (`cli/src/real-workers.ts`,
 * `checkConfig`) does, and a factory `kiln init` just created would refuse to open for ANY real work until
 * this is fixed — not only US3's own knowledge step, but every later row that opens a real owning factory
 * against a freshly-created `kiln init` tree. Idempotent (`existsSync` guard, the same convention
 * `ensureKeeperRole` in `server/setup/knowledge.ts` already follows) — a role file, once written, is ordinary
 * configuration (F3), never silently regenerated. */
function ensureDefaultRoleFiles(configDir: string, bindings: Binding[]): void {
  for (const role of new Set(bindings.map((b) => b.role))) {
    const template = DEFAULT_ROLE_TEMPLATES[role];
    if (!template) continue; // an unrecognized role name writes no template — the caller named it, not this function
    const path = join(configDir, "agents", `${role}.md`);
    if (existsSync(path)) continue;
    mkdirSync(join(configDir, "agents"), { recursive: true });
    writeFileSync(path, `---\nrole: ${role}\nkind: ${template.kind}\ntools: [read-file, write-file]\njudges_gate: null\nversion: 1\n---\n${template.prompt}\n`, "utf8");
  }
}

/** FR-024: writes the resulting bindings through the SAME `models.yaml`/`tiers.yaml` shape `kiln check
 * config` already validates — never a parallel config-write mechanism. */
export function writeModelBindings(configDir: string, checked: CheckedModel[], bindings: Binding[]): void {
  const entries: ModelEntry[] = checked.map((m) => ({ id: m.id, ...(m.pinning ?? { provider: m.provider }), family: m.family, version: m.version, tier: bindings.find((b) => b.modelId === m.id)?.tier, capabilities: m.capabilities }));
  writeModelsFile(configDir, entries);
  const tiers: Record<string, string> = {};
  for (const b of bindings) tiers[b.role] = b.tier;
  writeTiersFile(configDir, tiers);
  ensureDefaultRoleFiles(configDir, bindings);
}

/** Ensures `providers/ollama-local.yaml` exists — first-run.md §4/§6's own default local provider, created
 * once, whether by this row's own first run or a later `kiln init --step models` rerun finding it already
 * there (idempotent: always the same content for the same port). */
export function ensureOllamaProvider(configDir: string, port = DEFAULT_OLLAMA_PORT): void {
  writeProviderFile(configDir, "ollama-local", { type: "ollama", endpoint: `http://127.0.0.1:${port}`, residency: "managed-by-kiln", locality: "local" });
}

/** FR-025/026, Clarification 2026-12-19, research.md R5: the remote-capable path. `credentials` is a
 * POINTER the engineer names — an environment variable or a file path already holding their real credential,
 * never the secret value itself (this module never reads, types, or stores a raw credential; `resolveCredential`
 * in `workers/provider.ts` is the one place that reads whatever the pointer names, at probe time). Setup's own
 * job is writing that pointer into `providers/<name>.yaml` in the SAME shape `kiln check config` already
 * validates, alongside the provider's own published data-handling terms (training/retentionDays/region) a
 * remote/private locality entry requires to pass that check — never a second, parallel credential mechanism. */
export function registerRemoteProvider(configDir: string, opts: { name: string; type: "anthropic" | "openrouter"; credentials: string; dataHandling: { training: boolean; retentionDays: number; region: string } }): void {
  writeProviderFile(configDir, opts.name, { type: opts.type, locality: "remote", credentials: /^[A-Z_][A-Z0-9_]*$/.test(opts.credentials) ? `env:${opts.credentials}` : opts.credentials, dataHandling: opts.dataHandling }); // r59: the bare name does not pass the configuration check
}
