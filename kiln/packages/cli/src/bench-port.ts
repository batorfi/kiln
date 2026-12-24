// `cli/src/bench-port.ts` (r34 T024): the running factory's side of the bench — the private sessions it can run, on which model. Built here because `cli` alone may reach `bench`,
// `workers` and the configuration together; handed to `openFactory` as `bench` and `tasks`, exactly like the other real ports.
import { DEFAULT_FACTORY_VAULT_PATH, DEFAULT_WORKSHOP_VAULT_PATH } from "#knowledge/paths.ts";
import { modelLocalityOf } from "#record/config/locality.ts";
import type { ParsedConfig } from "#record/config/read.ts";
import { currentConfig } from "#workers/config-roster.ts";
import { researchPolicy, webPolicyFor } from "#record/config/research-policy.ts";
import { isExcluded, loadIgnoreRules } from "#scan/kilnignore.ts";
import { capReached } from "#bench/caps.ts";
import { openDesk } from "#bench/desk.ts";
import { modelUsed, sessionEvents, webContacted } from "#bench/events.ts";
import { researchHandler } from "#bench/research.ts";
import type { WebDeps } from "#bench/web-access.ts";
import { takeawaysHandler, type ModelChoice } from "#bench/promote.ts";
import { askHandler, beginTending, tendHandler, type KeeperDeps } from "#bench/tend.ts";
import { createBench, type BenchModule } from "#bench/session-task.ts";
import { asIsHandler } from "#explore/as-is/inferred.ts";
import { sayStanding } from "#scan/claims-changed.ts";
import { materialOf } from "#explore/sources.ts";
import { conceptHandler } from "#bench/concept/session.ts";
import { bare, MAKER } from "#knowledge/concepts/page.ts";
import { otherConcepts } from "./concept-port.ts";

/** Its name becomes the session's stop code. */
class NoModel extends Error { override name = "ModelUnavailableError"; }

/** The model a bench role runs on: the tier the factory, then the workshop, names for it — `strongest` when neither does. */
export function benchModelFor(parsed: ParsedConfig, factoryId: string, role: string): ModelChoice {
  if (!parsed.roles.has(role)) throw new NoModel(`there is no role "${role}": add agents/${role}.md to this configuration`);
  const overrides = parsed.factories.get(factoryId)?.tierOverrides;
  const own = overrides && typeof overrides === "object" && !Array.isArray(overrides) ? (overrides as Record<string, unknown>)[role] : undefined;
  const tier = own ?? parsed.tiers[role] ?? "strongest";
  const model = [...parsed.models.values()].find((m) => m.tier === tier);
  if (!model) throw new NoModel(`no model is configured for the tier "${String(tier)}", which "${role}" uses`);
  return { model: String(model.id), locality: modelLocalityOf(parsed, model) ?? "remote" }; // unknown counts as remote: it then needs permission
}

/** `.gitignore` and `.kilnignore` of a repository, for one path: a folder that is excluded excludes what is below it. */
export async function excluder(repoPath: string): Promise<(path: string) => boolean> {
  const { gitignore, kilnignore } = await loadIgnoreRules(repoPath).catch(() => ({ gitignore: [], kilnignore: [] }));
  return (path) => {
    const parts = path.split("/");
    return parts.some((_, i) => isExcluded(parts.slice(0, i + 1).join("/"), gitignore, kilnignore, i < parts.length - 1));
  };
}
/** Knowledge that exists. A factory with none yet has none to read. */
export const benchVaults = (): { factory: string; workshop: string } => ({ factory: DEFAULT_FACTORY_VAULT_PATH, workshop: DEFAULT_WORKSHOP_VAULT_PATH });
const DEFAULT_CONTEXT = 8192;

export interface RealBench extends BenchModule {
  /** Begins the day's look over the notebook, if one is due. */
  tend(): Promise<void>;
  /** From now until `close`: `tend` at once, then every hour. */
  startTending(): void;
  close(): void;
}
const HOUR = 3_600_000;
export async function makeRealBench(o: { hostDir: string; configDir: string; repoPath: string; factoryId: string; vaults?: { factory: string; workshop: string }; config?: () => ParsedConfig; /** Test seams of the web module. */ net?: WebDeps["net"] }): Promise<RealBench> {
  const vaults = o.vaults ?? benchVaults();
  const config = o.config ?? currentConfig;
  const desk = openDesk({ hostDir: o.hostDir, configDir: o.configDir, vaults });
  const { store } = desk;
  const entry = (model: string) => [...config().models.values()].find((m) => String(m.id) === model);
  const contextOf = (model: string): number => { const n = entry(model)?.capabilities?.contextWindow; return typeof n === "number" ? n : DEFAULT_CONTEXT; };
  const excluded = await excluder(o.repoPath);
  const standing = (text: string): Promise<string> => sayStanding(text, o.repoPath);
  const keeper: KeeperDeps = { ...desk, repoPath: o.repoPath, vaults, isExcluded: excluded, standing, contextOf, model: () => benchModelFor(config(), o.factoryId, "notebook-keeper") };
  let factory: Parameters<BenchModule["kinds"]>[0] | undefined; // its record says which concepts are in force
  const module = createBench({
    store,
    handlers: {
      takeaways: takeawaysHandler({ ...desk, model: keeper.model }),
      tend: tendHandler(keeper),
      ask: askHandler(keeper),
      concept: conceptHandler({ store, owner: bare(desk.owner), contextOf, model: () => benchModelFor(config(), o.factoryId, MAKER), others: (id) => otherConcepts(vaults.factory, (name, key) => factory!.store.snapshot(name, key), id) }),
      "as-is": asIsHandler({ store, role: MAKER, contextOf, model: () => benchModelFor(config(), o.factoryId, MAKER).model, material: (commit, exclude) => materialOf({ code: o.repoPath, exclude, knowledge: vaults.factory }, commit) }),
      research: researchHandler({
        ...desk, repoPath: o.repoPath, vaults, isExcluded: excluded, standing,
        web: { policy: (role) => webPolicyFor(config(), o.factoryId, role), search: () => researchPolicy(config()).search, contact: (sessionId, host, policy) => webContacted(desk.workshopLog, { sessionId }, host, policy), net: o.net },
        localityOf: (model) => { const m = entry(model); return (m && modelLocalityOf(config(), m)) ?? "remote"; },
        contextOf,
      }),
    },
    about: { hostDir: o.hostDir, configDir: o.configDir, repoPath: o.repoPath, vaults },
    capReached: () => capReached(store, researchPolicy(config()).caps),
    events: (session, what) => sessionEvents(store, session, what),
    onUsage: (session, u) => modelUsed(desk.workshopLog, session, session.kind === "research" ? "researcher" : session.kind === "concept" || session.kind === "as-is" ? MAKER : "notebook-keeper", u),
  });
  let timer: ReturnType<typeof setInterval> | undefined;
  const tend = async (): Promise<void> => {
    if (capReached(store, researchPolicy(config()).caps)) return;
    const session = beginTending(keeper, o.factoryId);
    if (session) await module.port.start(session.id);
  };
  const look = (): void => void tend().catch(() => { /* light help: a notebook that cannot be read now is looked at another time, and its commands say why */ });
  return { ...module, kinds: (s) => { factory = s; return module.kinds(s); }, tend, startTending: () => { timer ??= setInterval(look, HOUR).unref(); look(); }, close: () => { clearInterval(timer); store.close(); } };
}
