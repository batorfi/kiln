// `cli/src/bench-port.ts` (r34 T024): the running factory's side of the bench — the private sessions it can run, on which model. Built here because `cli` alone may reach `bench`,
// `workers` and the configuration together; handed to `openFactory` as `bench` and `tasks`, exactly like the other real ports.
import { randomBytes } from "node:crypto";
import { DEFAULT_FACTORY_VAULT_PATH, DEFAULT_WORKSHOP_VAULT_PATH } from "#knowledge/paths.ts";
import { isConceptPath, linkName } from "#record/config/concept-paths.ts";
import { modelLocalityOf } from "#record/config/locality.ts";
import { restrictedIn } from "#record/config/restricted.ts";
import type { ParsedConfig } from "#record/config/read.ts";
import { currentConfig } from "#workers/config-roster.ts";
import { researchPolicy, webPolicyFor } from "#record/config/research-policy.ts";
import { isExcluded, loadIgnoreRules } from "#scan/kilnignore.ts";
import { capReached } from "#bench/caps.ts";
import { openDesk } from "#bench/desk.ts";
import { SORTER } from "#bench/feed-session.ts";
import { FEED_STEPS } from "#contracts/feed.ts";
import { feedAct, openPlaces } from "#durable/feed.ts";
import { FeedService, type Reach } from "./feed-service.ts";
import { makeFeedSorting } from "./feed-sorting.ts";
import { gitOrNull } from "#bench/local-commands.ts";
import { modelUsed, sessionEvents, webContacted } from "#bench/events.ts";
import { researchHandler } from "#bench/research.ts";
import type { WebDeps } from "#bench/web-access.ts";
import { takeawaysHandler, type ModelChoice } from "#bench/promote.ts";
import { RESEARCHER, deepHandler, type DeepDeps } from "#bench/deep/session.ts";
import { DEEP_STEPS, moveResearches } from "./deep-moves.ts";
import { factoryPages } from "./deep-pages.ts";
import { askHandler, beginTending, tendHandler, type KeeperDeps } from "#bench/tend.ts";
import { reportHandler } from "#bench/spike/report.ts";
import { SPIKE_ROLE, spikeHandler } from "#bench/spike/session.ts";
import { createBench, modelInUse, type BenchModule } from "#bench/session-task.ts";
import { asIsHandler } from "#explore/as-is/inferred.ts";
import { sayStanding } from "#scan/claims-changed.ts";
import { materialOf } from "#explore/sources.ts";
import { KEEPER, knowledgeHandler } from "#bench/knowledge/question.ts";
import { basesAt } from "./factory-home.ts";
import { opinionHandler } from "#bench/concept/opinion.ts";
import { conceptHandler } from "#bench/concept/session.ts";
import { bare, MAKER } from "#knowledge/concepts/page.ts";
import { approvedPages, otherConcepts } from "./concept-port.ts";
import { beginComparison, compareHandler, questionOf, type CompareDeps } from "#explore/compare.ts";
import { recordComparison, readDifferences } from "#durable/concept/differences.ts";
import { makeCommandApi, runCommand } from "#durable/commands.ts";
import { runCandidateCommand } from "#director/roadmap/candidates.ts";
import { tellWork } from "./candidate-service.ts";
import type { JSON as JsonValue } from "#durable/types.ts";
import type { Consumer } from "#durable/record/consumer.ts";
import { writeDifferences } from "#knowledge/concepts/differences.ts";
import { leftOutIn } from "./concept-as-is.ts";
import { compareDue, explorerModel, mergedIn } from "./concept-compare.ts";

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

/** r67: the model of a deep research, who runs it, and its price for a million tokens. */
export function deepModel(parsed: ParsedConfig, factoryId: string): ReturnType<DeepDeps["model"]> {
  const m = benchModelFor(parsed, factoryId, RESEARCHER), e = [...parsed.models.values()].find((x) => String(x.id) === m.model), cost = e?.cost as { input?: unknown; output?: unknown } | null | undefined;
  const at = Array.isArray(e?.providers) ? (e.providers[0] as { name?: unknown } | undefined)?.name : e?.provider, million = (n: number): number => Math.round(n * 1e12) / 1e6; // the settings hold the price of one token
  return { ...m, ...(typeof at === "string" && m.locality !== "local" ? { at: at === "openrouter" ? "OpenRouter" : at } : {}), price: typeof cost?.input === "number" && typeof cost.output === "number" ? { input: million(cost.input), output: million(cost.output) } : null };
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
/** A model's context, in tokens, as this configuration says. */
export const contextIn = (p: ParsedConfig, model: string): number => { const n = [...p.models.values()].find((m) => String(m.id) === model)?.capabilities?.contextWindow; return typeof n === "number" ? n : DEFAULT_CONTEXT; };

export interface RealBench extends BenchModule {
  /** Begins the day's look over the notebook, if one is due. */
  tend(): Promise<void>;
  /** r60 T046: begins the comparisons that are due. */
  compareMerged(): Promise<void>;
  /** Told of a merge; it only looks, and never holds the merge up. */
  merged: Consumer;
  /** From now until `close`: `tend` and `compareMerged` at once, then every hour. */
  startTending(/** How the knowledge base takes a document (r54). */ ingest?: Reach["ingest"]): void;
  /** r54: one look into the watched folder. The clock asks for one every five seconds. Says how many files were fed. */
  lookInFolder(): Promise<number>;
  /** r54: what the clock does for the Feed each minute. */
  feedDue(): Promise<void>;
  close(): void;
}
const HOUR = 3_600_000, FOLDER_LOOK = 5_000;
export async function makeRealBench(o: { hostDir: string; configDir: string; repoPath: string; factoryId: string; vaults?: { factory: string; workshop: string }; config?: () => ParsedConfig; /** Test seams of the web module. */ net?: WebDeps["net"] }): Promise<RealBench> {
  const vaults = o.vaults ?? benchVaults();
  const config = o.config ?? currentConfig;
  const desk = openDesk({ hostDir: o.hostDir, configDir: o.configDir, vaults });
  const { store } = desk;
  const entry = (model: string) => [...config().models.values()].find((m) => String(m.id) === model);
  const contextOf = (model: string): number => contextIn(config(), model);
  const excluded = await excluder(o.repoPath);
  const top = gitOrNull(o.repoPath, "rev-parse", "--show-toplevel")?.trim();
  const excludedAbove = top && top !== o.repoPath ? await excluder(top) : excluded; // a spike's folder is the whole repository
  const standing = (text: string): Promise<string> => sayStanding(text, o.repoPath);
  const keeper: KeeperDeps = { ...desk, repoPath: o.repoPath, vaults, isExcluded: excluded, standing, contextOf, model: () => benchModelFor(config(), o.factoryId, "notebook-keeper") };
  let factory: Parameters<BenchModule["kinds"]>[0] | undefined; // its record says which concepts are in force
  const services = (): NonNullable<typeof factory> => factory!;
  // r60 T046 (R11, R12): the factory's own repository, its own knowledge, and the explorer's model
  const comparing: CompareDeps = {
    store, factoryId: o.factoryId, vault: vaults.factory, code: { code: o.repoPath, exclude: () => leftOutIn(services().storeDir) }, contextOf, model: () => explorerModel(config(), o.factoryId), elsewhere: () => benchModelFor(config(), o.factoryId, "explorer").locality !== "local",
    read: (name, key) => services().store.snapshot(name, key), known: () => readDifferences((name, key) => services().store.snapshot(name, key)),
    write: (unit, pages) => writeDifferences(vaults.factory, unit, pages, `concept: ${pages.length} difference${pages.length === 1 ? "" : "s"} found`),
    async record(key, c, model) {
      const actor = model === null ? "factory" : `role:explorer@${model}`, out = await runCommand(services(), key, "concept.compare", { feature: c.feature, commit: c.commit }, async (tx) => ({ found: await recordComparison(tx, c, { at: services().now(), actor, cause: key }) }), actor);
      if (out.status === "refused") throw new Error(out.detail ?? out.reason);
    },
  };
  const closed = async (id: string): Promise<boolean> => [...(await restrictedIn(vaults.factory)).paths].some((p) => isConceptPath(p) && p.endsWith(`/${linkName(id)}.md`));
  const feedSorting = makeFeedSorting({
    hostDir: o.hostDir, factoryId: o.factoryId, store, contextOf, vaults: [vaults.factory, vaults.workshop], model: () => benchModelFor(config(), o.factoryId, SORTER), steps: Object.keys(FEED_STEPS), places: () => openPlaces(services()),
    capReached: () => capReached(store, researchPolicy(config()).caps) !== null, start: (id) => module.port.start(id), cancel: (id) => module.port.cancel(id),
  });
  const web: WebDeps = { policy: (role) => webPolicyFor(config(), o.factoryId, role), search: () => researchPolicy(config()).search, contact: (sessionId, host, policy) => webContacted(desk.workshopLog, { sessionId }, host, policy), net: o.net };
  const localityOf = (model: string): "local" | "private" | "remote" => { const m = entry(model); return (m && modelLocalityOf(config(), m)) ?? "remote"; };
  // r67: deep research. The researcher's permission for the web counts: it is the same act, only longer
  const deep: DeepDeps = {
    store, notebook: desk.notebook, web, research: () => researchPolicy(config()), policy: () => webPolicyFor(config(), o.factoryId, "researcher"), model: () => deepModel(config(), o.factoryId), localityOf, contextOf,
    pages: async (ids) => (await factoryPages(vaults.factory, (name, key) => services().store.snapshot(name, key))).filter((p) => ids.includes(p.id)), now: Date.now,
  };
  const module: BenchModule = createBench({
    store,
    handlers: {
      takeaways: takeawaysHandler({ ...desk, model: keeper.model }),
      tend: tendHandler(keeper),
      ask: askHandler(keeper),
      concept: conceptHandler({ store, owner: bare(desk.owner), contextOf, model: () => benchModelFor(config(), o.factoryId, MAKER), others: (id) => otherConcepts(vaults.factory, (name, key) => factory!.store.snapshot(name, key), id), restricted: closed }),
      opinion: opinionHandler({ store, owner: bare(desk.owner), contextOf, pages: (id) => approvedPages(vaults.factory, (name, key) => factory!.store.snapshot(name, key), id), restricted: closed }),
      "as-is": asIsHandler({ store, role: MAKER, contextOf, model: () => benchModelFor(config(), o.factoryId, MAKER).model, material: (commit, exclude) => materialOf({ code: o.repoPath, exclude, knowledge: vaults.factory }, commit) }),
      compare: compareHandler(comparing),
      knowledge: knowledgeHandler({ store, bases: () => basesAt(vaults, o.hostDir, o.configDir), contextOf, model: () => benchModelFor(config(), o.factoryId, KEEPER) }), // r56
      spike: spikeHandler({ store, model: () => benchModelFor(config(), o.factoryId, SPIKE_ROLE), contextOf, isExcluded: excludedAbove, busy: () => modelInUse(services()) }), // r35
      report: reportHandler({ ...desk, model: keeper.model, contextOf }), // r35
      feed: feedSorting.handler, // r54
      deep: deepHandler(deep, DEEP_STEPS), // r67
      research: researchHandler({
        ...desk, repoPath: o.repoPath, vaults, isExcluded: excluded, standing,
        web, localityOf, contextOf,
      }),
    },
    about: { hostDir: o.hostDir, configDir: o.configDir, repoPath: o.repoPath, vaults },
    capReached: () => capReached(store, researchPolicy(config()).caps),
    ended: (session) => { if (session.kind === "deep") moveSoon(); },
    events: (session, what) => sessionEvents(store, session, what),
    onUsage: (session, u) => modelUsed(desk.workshopLog, session, session.kind === "research" ? "researcher" : session.kind === "deep" ? RESEARCHER : session.kind === "compare" ? "explorer" : session.kind === "knowledge" ? KEEPER : session.kind === "spike" ? SPIKE_ROLE : session.kind === "feed" ? SORTER : ["concept", "as-is", "opinion"].includes(session.kind) ? MAKER : "notebook-keeper", u),
  });
  let timer: ReturnType<typeof setInterval> | undefined, clock: ReturnType<typeof setInterval> | undefined;
  let telling = false, ingest: Reach["ingest"];
  // r54: sorts what waits, and carries on what a person chose and KILN had not finished
  const feedDue = async (): Promise<void> => {
    if (!factory) return;
    await feedSorting.look();
    const s = services(), service = new FeedService({ hostDir: o.hostDir, configDir: o.configDir, owner: desk.owner, desk });
    try { await service.carryOn({ store: s.storeDir, factoryId: o.factoryId, candidate: (c, by) => runCandidateCommand(makeCommandApi(s), o.configDir, c, by), act: (key, c, by) => feedAct(s, key, c, by) as Promise<JsonValue>, ...(ingest ? { ingest } : {}) }); } finally { service.close(); }
  };
  // r54 (R9): the watched folder. One look at a time, and by one owner of the workshop at a time
  const watcher = `${process.pid}-${randomBytes(4).toString("hex")}`;
  let folder: FeedService | undefined, folderClock: ReturnType<typeof setInterval> | undefined, inFolder: Promise<number> | undefined, ended = false;
  const lookInFolder = (): Promise<number> => {
    if (ended) return Promise.resolve(0);
    folder ??= new FeedService({ hostDir: o.hostDir, configDir: o.configDir, owner: desk.owner, desk, vaults });
    const service = folder;
    return (inFolder ??= service.lookInFolder(watcher, () => ended).finally(() => { inFolder = undefined; }));
  };
  const endFolder = (): void => {
    ended = true; clearInterval(folderClock);
    const service = folder, end = (): void => { try { service?.store.endWatch(watcher); } catch { /* another owner takes over a little later */ } finally { service?.close(); } };
    if (inFolder) void inFolder.then(end, end); else end();
  };
  const folderDue = (): void => void lookInFolder().catch(() => { /* a file or the store could not be used now: the next look tries again */ });
  // r35 (FR-045): what linked work took, once it has ended
  const tell = async (): Promise<void> => {
    if (telling || !factory) return;
    telling = true;
    try { const commands = makeCommandApi(services()); await tellWork(desk, o.factoryId, (c, by) => runCandidateCommand(commands, o.configDir, c, by)); } catch { /* the next look offers it again */ } finally { telling = false; }
  };
  const tick = (): void => { try { store.spikes.tick(); } catch { /* a busy store: the next look counts this minute too */ } void tell(); void feedDue().catch(() => { /* the next minute looks again */ }); };
  const tend = async (): Promise<void> => {
    if (capReached(store, researchPolicy(config()).caps)) return;
    const session = beginTending(keeper, o.factoryId);
    if (session) await module.port.start(session.id);
  };
  let looking: Promise<void> = Promise.resolve(); // one look after another: two at once would begin the same comparison twice
  const inTurn = <T>(run: () => Promise<T>): Promise<T> => { const mine = looking.then(run); looking = mine.then(() => {}, () => {}); return mine; };
  const compareMerged = (): Promise<void> => inTurn(async () => {
    if (!factory || capReached(store, researchPolicy(config()).caps)) return;
    await compareDue(comparing, await mergedIn(factory.store), (id) => module.port.start(id));
  });
  const lookAtMerges = (): void => void compareMerged().catch(() => { /* it stays due: listed by `kiln concept differences`, and looked at again */ });
  // r67: one look after another, or two would begin the same step
  let moving: Promise<unknown> = Promise.resolve();
  const moveOn = (tryAgain = false): Promise<{ step?: string }> => { const mine = moving.then(() => (factory && !ended ? moveResearches(deep, desk, o.factoryId, (id) => module.port.start(id), tryAgain) : {})); moving = mine.catch(() => {}); return mine; };
  const moveSoon = (tryAgain = false): void => void moveOn(tryAgain).catch((e: Error) => { if (!ended) console.error(`note: a research could not be moved on: ${e.name}`); }); // the next minute looks again
  const port: BenchModule["port"] = {
    ...module.port,
    moveOn: () => moveOn(),
    async about() { const a = await module.port.about(), key = researchPolicy(config()).search?.credentialEnv; return "refused" in a ? a : { ...a, searchKey: !key || Boolean(process.env[key]?.trim()) }; },
    compare: (feature) => inTurn(async () => {
      const m = (await mergedIn(services().store)).find((x) => x.feature === feature);
      if (!m) return { refused: "invalid-move", detail: `"${feature}" was not merged, or was admitted without a concept set` };
      const active = store.sessions({ factoryId: o.factoryId, kind: "compare" }).find((s) => ["planned", "waiting", "running"].includes(s.state) && questionOf(s)?.feature === feature);
      const b = active ? { session: active.id } : await beginComparison(comparing, feature, m.pin, true);
      if ("nothing" in b) return {};
      if ("why" in b) return { why: b.why };
      const started = await module.port.start(b.session);
      return "refused" in started ? started : { session: b.session };
    }),
  };
  const merged: Consumer = { name: "concept-compare", version: 1, mode: "effect", async deliver(batch) { if (batch.some((e) => e.type === "walk.completed")) lookAtMerges(); } };
  const look = (): void => void tend().catch(() => { /* light help: a notebook that cannot be read now is looked at another time, and its commands say why */ });
  return { ...module, port, merged, compareMerged, feedDue, lookInFolder, kinds: (s) => { factory = s; return module.kinds(s); }, tend, startTending: (i) => { ingest = i; clock ??= setInterval(() => { tick(); moveSoon(true); }, 60_000).unref(); tick(); moveSoon(); folderClock ??= setInterval(folderDue, FOLDER_LOOK).unref(); folderDue(); timer ??= setInterval(() => { look(); lookAtMerges(); }, HOUR).unref(); look(); lookAtMerges(); }, close: () => { clearInterval(timer); clearInterval(clock); endFolder(); feedSorting.close(); store.close(); } };
}
