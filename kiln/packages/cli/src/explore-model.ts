// r43 T029 (FR-040, contracts/explore.md): the settings of an explore space, in its own folder. They begin `local-only` and without a model: opening a space and mapping it need none. The first scan that wants one takes a model that is
// installed on this machine. One that runs elsewhere is used only after a person allowed it for this space.
import { existsSync, mkdirSync, rmSync, renameSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { flows } from "#contracts/flow/index.ts";
import { EXPLORER } from "#explore/ask.ts";
import { ExploreError } from "#explore/clone.ts";
import type { SpaceModel } from "#explore/model.ts";
import { factoryIdOf, withSpace } from "#explore/serve.ts";
import type { Home, Space } from "#explore/space.ts";
import { openHostLane } from "#lane/giving-way.ts";
import { checkConfig } from "#record/config/check.ts";
import { localityOf, modelLocalityOf, type ProviderLocality } from "#record/config/locality.ts";
import { readConfig, writeFactoryFile, writeModelsFile, writeProviderFile, writeTiersFile, type DataHandling, type ModelEntry, type ParsedConfig, type ProviderFile } from "#record/config/read.ts";
import { spendForHost } from "#server/health/pause-rules.ts";
import { shippedRole } from "#server/setup/roles.ts";
import { measureMachine } from "#server/setup/machine.ts";
import { checkModel, installedModelDigest, installedWithSize, listInstalledModels, recommendModels, withRoom } from "#server/setup/models.ts";
import { createRealWorkers } from "./real-workers.ts";

const ROLE = "codebase-understanding", TIER = "standard";
/** What a model could take is not what Ollama gives it: it cuts longer texts without a word. So a model on this machine gets what is safe, and one elsewhere no more than makes sense. */
const MOST_CONTEXT = { here: 8192, elsewhere: 32_768 };
const OLLAMA = { type: "ollama", endpoint: "http://127.0.0.1:11434", residency: "managed-by-kiln", locality: "local" };

const workshop = (configDir: string): ParsedConfig | null => { try { return readConfig(configDir); } catch { return null; } };
const localProvider = (c: ParsedConfig | null): [string, ProviderFile] | undefined => [...(c?.providers ?? [])].find(([, p]) => p.locality === "local");

/** A whole configuration, written beside the one in force and then put in its place. */
function write(s: Space, from: ParsedConfig | null, use?: { entry: ModelEntry; locality: ProviderLocality }): void {
  const next = `${s.config}.next`;
  rmSync(next, { recursive: true, force: true });
  mkdirSync(join(next, "agents"), { recursive: true, mode: 0o700 });
  writeFileSync(join(next, "agents", `${ROLE}.md`), shippedRole("codebase-understanding"));
  writeFileSync(join(next, "agents", `${EXPLORER}.md`), shippedRole("explorer"));
  const providers = new Map<string, ProviderFile | typeof OLLAMA>([localProvider(from) ?? ["ollama-local", OLLAMA]]);
  const named = use ? (Array.isArray(use.entry.providers) ? use.entry.providers.map((p) => String((p as { name?: unknown }).name)) : [String(use.entry.provider)]) : [];
  for (const n of named) { const p = from?.providers.get(n) ?? providers.get(n); if (!p) throw new ExploreError(`the provider "${n}" is not in the workshop's configuration`); providers.set(n, p); }
  for (const [n, p] of providers) { const f = p as ProviderFile; writeProviderFile(next, n, { type: f.type, locality: f.locality, endpoint: f.endpoint, residency: f.residency, residencyBudgetBytes: f.residencyBudgetBytes, credentials: f.credentials, ...(f.dataHandling ? { dataHandling: f.dataHandling as DataHandling } : {}) }); }
  writeTiersFile(next, { [ROLE]: TIER, [EXPLORER]: TIER }); // a space has one model; in a factory the explorer would take the strongest
  if (use) writeModelsFile(next, [{ ...use.entry, tier: TIER }]);
  // Any piece of the repository can look like a specification or a design to the policy, so all four kinds are named. Lines that look like a secret are taken out.
  const away = use && use.locality !== "local";
  writeFactoryFile(next, factoryIdOf(s), away ? { profile: "hybrid", egress: { rules: ["source", "spec", "design", "diff"].map((category) => ({ category, locality: use.locality, allow: true, redact: true, roles: [ROLE, EXPLORER] })) } } : { profile: "local-only" });
  if (use) {
    const checked = checkConfig(next, flows.v2.roster);
    if (!checked.ok) { rmSync(next, { recursive: true, force: true }); throw new ExploreError(`the model "${String(use.entry.id)}" cannot be used here: ${checked.failures.map((f) => f.detail).join("; ")}`); }
  }
  const old = `${s.config}.old`;
  rmSync(old, { recursive: true, force: true });
  if (existsSync(s.config)) renameSync(s.config, old);
  renameSync(next, s.config);
  rmSync(old, { recursive: true, force: true });
}
/** Settings without a model. Also after a kill between two renames. */
export function ensureSettings(s: Space, configDir: string): void {
  if (!existsSync(join(s.config, "agents", `${ROLE}.md`))) return write(s, workshop(configDir));
  // A space from before questions: the role is added. What may leave the machine is not: a person allows that.
  const role = join(s.config, "agents", `${EXPLORER}.md`);
  if (!existsSync(role)) { writeTiersFile(s.config, { [ROLE]: TIER, [EXPLORER]: TIER }); writeFileSync(role, shippedRole("explorer")); }
}

export interface InUse { id: string; locality: ProviderLocality; to?: string }
const whereOf = (c: ParsedConfig, m: ModelEntry): string => {
  const name = Array.isArray(m.providers) ? String((m.providers[0] as { name?: unknown }).name) : String(m.provider), p = c.providers.get(name);
  const d = p?.dataHandling as DataHandling | undefined;
  return `${name}${p?.endpoint ? ` (${String(p.endpoint)})` : ""}${d ? `; by its own terms: ${d.training ? "it trains" : "it does not train"} on what it receives, keeps it for ${d.retentionDays} days, in ${d.region}` : ""}`;
};
export function inUse(s: Space): InUse | null {
  const c = workshop(s.config), m = c && [...c.models.values()].find((x) => x.tier === TIER);
  if (!c || !m) return null;
  const locality = modelLocalityOf(c, m) ?? "remote";
  return { id: String(m.id), locality, ...(locality === "local" ? {} : { to: whereOf(c, m) }) };
}

/** What a person can name: installed models, and those the workshop has set up elsewhere. */
export function choices(configDir: string): { installed: string[]; elsewhere: { id: string; to: string }[] } {
  const c = workshop(configDir);
  return { installed: listInstalledModels().filter((m) => localityOf(m) === "local"), elsewhere: c ? [...c.models.values()].filter((m) => (modelLocalityOf(c, m) ?? "remote") !== "local").map((m) => ({ id: String(m.id), to: whereOf(c, m) })) : [] };
}

/** Loads the model once to see that it can do the work, and makes it the space's own. */
async function takeLocal(s: Space, o: { configDir: string; hostDir: string }, id: string): Promise<string | null> {
  const from = workshop(o.configDir), [name, provider] = localProvider(from) ?? ["ollama-local", OLLAMA];
  const host = openHostLane(o.hostDir, factoryIdOf(s));
  try {
    const m = await checkModel({ id, provider: { name, type: "ollama", port: Number(new URL(String(provider.endpoint)).port) || 11434 }, host });
    if (!m.capabilities.toolCalling) return `"${id}" cannot call tools, which describing a module needs`;
    write(s, from, { entry: { id, provider: name, family: m.family || id.split(":")[0], version: m.version || installedModelDigest(id) || "unknown", tier: TIER, capabilities: m.capabilities }, locality: "local" });
    return null;
  } catch (e) {
    return (e as Error).message;
  } finally {
    host.close();
  }
}

export interface Chosen { id: string; locality: ProviderLocality; to?: string; take(): Promise<void> }
export function choose(s: Space, o: { configDir: string; hostDir: string }, id: string): Chosen {
  const from = workshop(o.configDir), entry = from ? [...from.models.values()].find((m) => m.id === id) : undefined;
  const locality = from && entry ? (modelLocalityOf(from, entry) ?? "remote") : localityOf(id) === "remote" ? "remote" : "local";
  if (locality !== "local") {
    if (!from || !entry || from.providers.get(String(entry.provider))?.locality === "local") throw new ExploreError(`"${id}" does not run on this machine, and the workshop has no provider set up for it`);
    return { id, locality, to: whereOf(from, entry), take: async () => write(s, from, { entry, locality }) };
  }
  return { id, locality, take: async () => { const why = await takeLocal(s, o, id); if (why !== null) throw new ExploreError(`the model "${id}" cannot be used: ${why}`); } };
}

/** Makes it the space's model. What may leave is recorded first: it is never allowed without a record of who allowed it. */
export async function takeModel(home: Home, s: Space, by: string, pick: Chosen): Promise<void> {
  if (pick.to === undefined) await pick.take();
  await withSpace(home, s.name, { by }, (x) => x.run({ do: "model", key: `model:${s.id}:${Date.now()}`, id: pick.id, locality: pick.locality }));
  if (pick.to !== undefined) await pick.take();
}

/** How much its model can be given at once. */
export function contextOf(s: Space): number | undefined {
  const now = inUse(s), window = now && [...(workshop(s.config)?.models.values() ?? [])].find((m) => String(m.id) === now.id)?.capabilities?.contextWindow;
  return now && typeof window === "number" ? Math.min(window, now.to === undefined ? MOST_CONTEXT.here : MOST_CONTEXT.elsewhere) : undefined;
}
/** The model of a space, chosen now if it has none. `undefined`: there is none on this machine, and `say` was told. */
export function modelFor(o: { configDir: string; hostDir: string; say: (text: string) => void }): (s: Space) => Promise<SpaceModel | undefined> {
  return async (s) => {
    ensureSettings(s, o.configDir);
    if (!inUse(s)) {
      const installed = choices(o.configDir).installed;
      if (installed.length === 0) { o.say("No model is installed on this machine, so nothing is described or answered by one. With Ollama and a model installed, scan again to add descriptions, and ask."); return undefined; }
      const machine = measureMachine({ localOnly: true }), room = new Set(withRoom(await installedWithSize(), machine)), fits = installed.filter((m) => room.has(m)); // a model that could never be loaded is not tried
      if (fits.length === 0) { o.say("Every model on this machine needs more memory than KILN can give it, so nothing is described or answered by one. Install a smaller one and scan again, or choose a model yourself."); return undefined; }
      const best = recommendModels(machine, fits);
      for (const id of [...new Set([best.standard, best.strongest, ...fits])].filter((m) => fits.includes(m)).slice(0, 3)) {
        o.say(`Checking the model ${id}, which is installed on this machine…`);
        const why = await takeLocal(s, o, id);
        if (why === null) break;
        o.say(`It cannot be used: ${why}`);
      }
    }
    const now = inUse(s);
    if (!now) { o.say("No installed model can be used, so nothing is described or answered by one."); return undefined; }
    o.say(now.to === undefined ? `Using ${now.id}, on this machine.` : `Using ${now.id}, as was allowed for this space. It runs at ${now.to}.`);
    const context = contextOf(s);
    const real = createRealWorkers(s.config, { hostDir: o.hostDir, name: factoryIdOf(s), givesWay: true });
    return { id: now.id, lane: real.lane, workers: real.workers, policy: real.policy, close: () => real.close(), ...(context === undefined ? {} : { context }), ...(now.to === undefined ? {} : { sentTo: now.to }) };
  };
}

/** The workshop's ceiling for one factory holds for a space too. */
export function budgetOf(configDir: string, hostDir: string, s: Space): () => string | null {
  const ceiling = (workshop(configDir)?.policies?.budgets as { factory_usd?: unknown } | undefined)?.factory_usd;
  return () => {
    if (typeof ceiling !== "number") return null;
    const { factoryUsd } = spendForHost(hostDir, factoryIdOf(s), "explore");
    return factoryUsd >= ceiling ? `the budget of $${ceiling} is used up: this space has spent $${factoryUsd.toFixed(2)}` : null;
  };
}
