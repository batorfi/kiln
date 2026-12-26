// `kiln owner`'s real lane and workers (r16 T037, notes.md: found during T004 — nothing in production `src/` ever constructed one before this). ADDITIVE ONLY: a feature with no `role` unit never touches
// this; `createLane()`'s behaviour without a residency is exactly what every r13-r15 caller already uses. `cli → lane, workers` are the two new boundary edges this file is why `checks/boundaries.json` now declares.
//
// r17 T029 (spec Provenance — this row's whole reason for existing): `KILN_OLLAMA_PORT`/`KILN_MODEL_BUDGET_BYTES`
// (r16's env-var convention) are gone. The Ollama port and residency budget now come from
// `kiln.config/providers/ollama-local.yaml`, read through `config-roster.ts`'s own `loadConfigRoster` — the SAME
// parse-and-validate pass `kiln check config` runs (data-model.md §5), so `kiln owner` can never start against a
// tree nothing has checked. T030: a missing `kiln.config/` directory or a tree that fails `checkConfig` refuses
// startup by name, before any lane/residency object is even constructed — never a silent fallback to anything
// hardcoded (User Story 2 Acceptance Scenario 4).
import { behindOthers, giveWay, openHostLane } from "#lane/giving-way.ts";
import { createKilnProvider } from "#lane/kiln-provider.ts";
import { createLane, type LaneModule } from "#lane/lane-task.ts";
import { createResidency, type Residency } from "#lane/residency.ts";
import { createWorkers } from "#workers/conversation.ts";
import { currentConfig, loadConfigRoster } from "#workers/config-roster.ts";
import type { ParsedConfig } from "#record/config/read.ts";
import { modelLocalityOf, providerLocalityOf } from "#record/config/locality.ts";
import { v2 } from "#contracts/flow/v2.ts";
import type { HealthApi, PolicyApi, WorkersApi } from "#durable/types.ts";
import { WorkshopStore } from "#server/feed-store.ts";
import { createHealthApi, parsePauseRules, rulesWith, type Limits, type PauseRule } from "#server/health/pause-rules.ts";

const DEFAULT_BUDGET_BYTES = 64 * 1024 * 1024 * 1024; // used only when providers/ollama-local.yaml names no residency_budget_bytes of its own (a 96 GB M-series host measured, r16 research) — a documented code default, not a silent one, same precedent as config-roster.ts's own TIER_TIMEOUTS
const DEFAULT_PORT = 11434;
/** The repository's own `kiln.config/`, sibling of `kiln/` — identical resolution to `checks/config.ts`'s own `defaultDir`. */
const DEFAULT_CONFIG_DIR = new URL("../../../../kiln.config/", import.meta.url).pathname;

export interface RealWorkers {
  lane: LaneModule;
  workers: WorkersApi;
  /** r20 US6 (BRIEF-6): the policy port `gate/evidence.ts` is injected with — "a model the policy allows" is
   * this SAME `kiln.config/tiers.yaml`/`models.yaml` tree `loadConfigRoster` just validated, read fresh on
   * every call, never a second parse. */
  policy: PolicyApi;
  /** The resolved `kiln.config/` directory this call actually used (the `dir` argument, or `DEFAULT_CONFIG_DIR`
   * when it was omitted) — T043's poller (`config-watch.ts`) needs the SAME directory `loadConfigRoster` just
   * validated against, not a second, independently-derived default that could drift from this one. */
  configDir: string;
  /** r43 T027: takes this process's file out of `<host dir>/lane/`. Nothing to do without a host folder. */
  close(): void;
  /** r45, r33: records what each request cost and says when a limit is reached. Only with a host folder, and not for an explore space, which records its own. */
  health?: HealthApi;
  /** The rules by which work waits now, those of the limits included. */
  pauseRules(): readonly PauseRule[];
}
/** r43 T027 (FR-006): the machine's other KILN processes are taken into account. `givesWay`: an explore space, which waits before each reply while a factory has feature or gate work. */
export interface OnThisMachine { hostDir: string; name: string; givesWay?: boolean; /** Where a line about each request goes. Default: nowhere. */ log?: (line: string) => void }

/** The ONE allowlist check (research.md R6): a judge binds only to the "strongest" tier (constitution II), so
 * resolving "the model this role runs on" is resolving the single model entry declared for that tier — `null`
 * when the role is unbound, bound to anything but "strongest", no model declares that tier at all (the SAME
 * resolution `record/config/judge-tier.ts`'s own `checkJudgeTier` already performs at `kiln check config`
 * time; this is the live, per-request echo of it, not a second rule), or the tree no longer parses/validates
 * at all (an honest gap, same as every other "not yet available" this row names — never thrown through the
 * `PolicyApi` port, which promises `null`, not an exception). Reads `config-roster.ts`'s own already-current
 * cache (code review fix, r20: this used to call `loadConfigRoster` — a full re-parse/re-validate of the
 * whole tree — on EVERY call, including every gate-brief read); `config-watch.ts`'s poll keeps that cache
 * current within its own interval of any real change, so this is still never a stale snapshot, at the cost
 * of no re-parse of its own. */
/** r61 T041: `factoryId`: a role of this factory may have a model of its own (`tier_overrides`). A judge never has. */
export function resolveModelFor(parsed: ParsedConfig, role: string, factoryId?: string): string | null {
  // r23 (research.md R8): a `kind: "planner"` or `kind: "keeper"` role with NO `tiers.yaml` entry at all
  // silently defaults to "strongest" — the SAME default `workers/src/config-roster.ts`'s own `entryFor`
  // already applies for the conversation itself; found here too (a planner's model was always typed
  // explicitly via `--model` until this row's keeper needed this port to resolve one on its own).
  // Such a role judges nothing, so tiers.yaml may give it another tier, and then it runs on that tier's model. Before 2026-12-24 that was no model at all, and the knowledge base silently stood still.
  const free = ["planner", "keeper", "researcher"].includes(String(parsed.roles.get(role)?.kind ?? ""));
  const overrides = free && factoryId !== undefined ? parsed.factories.get(factoryId)?.tierOverrides : undefined, own = typeof overrides === "object" && overrides !== null ? (overrides as Record<string, unknown>)[role] : undefined;
  const tier = own ?? parsed.tiers[role] ?? (free ? "strongest" : undefined);
  if (tier === undefined || (tier !== "strongest" && !free)) return null;
  const model = [...parsed.models.values()].find((m) => m.tier === tier);
  return model ? String(model.id) : null;
}

/** The `ollama-local` provider file is absent from an otherwise-valid `kiln.config/` tree — `checkConfig`'s own
 * never-vacuous rule covers roles/tiers/models but not providers (R2's own scope: a tree with zero providers can
 * still pass), so this is this file's own, equally-named, refusal. */
export class ProviderMissingError extends Error {
  override name = "ProviderMissingError";
}

/** Only a model on this machine is loaded and unloaded. For a cloud or team model the lane still gives out its turns, but there is nothing to ask Ollama: it does not have the model, and a step refused for that would never
 * run (found 2026-12-24, with the first cloud models in a real configuration). `isHere` is asked each time, because the configuration can change while the factory runs. */
export function onlyHere(residency: Residency, isHere: (model: string) => boolean): Residency {
  return {
    load: async (model, o) => (isHere(model) ? residency.load(model, o) : { loaded: false }),
    unload: async (model) => (isHere(model) ? residency.unload(model) : { unloaded: false }),
    probe: (model) => residency.probe(model),
    reconcile: async (expected) => (expected !== undefined && !isHere(expected) ? null : residency.reconcile(expected)),
  };
}

/** A factory without a limit of its own has the workshop's. */
export function limitsIn(c: ParsedConfig, factory: string): Limits {
  const usd = (v: unknown): number | undefined => (typeof v === "number" ? v : undefined), own = c.factories.get(factory)?.budget as { factory_usd?: unknown; rows?: Record<string, number> } | undefined;
  return { judgesUsd: usd(c.health?.remoteJudgeBudgetUsd), factoryUsd: usd(own?.factory_usd) ?? usd((c.policies?.budgets as { factory_usd?: unknown } | undefined)?.factory_usd), ...(own?.rows ? { rows: own.rows } : {}) };
}

/** Built once per `kiln owner` process; never required — `startOwner`'s `lane`/`tasks`/`workers` options stay
 * optional for every caller that doesn't pass this. `dir` defaults to the repository's own `kiln.config/`;
 * overridable (T030's own test, and any future multi-tree deployment) without an env var. */
export function createRealWorkers(dir: string = DEFAULT_CONFIG_DIR, machine?: OnThisMachine): RealWorkers {
  // throws ConfigDirectoryMissingError/ConfigInvalidError by name — never silently falls back to anything hardcoded (T030)
  const parsed = loadConfigRoster(dir, v2.roster);
  // Resolve whichever LOCAL provider the tree actually declares, not a hardcoded literal name — data-model.md
  // §3 defines the entity as the generic `providers/<name>.yaml`; "ollama-local" is only the example/fixture
  // name, and checkConfig enforces no filename convention on it (found during code review, R23: a
  // self-consistent tree naming its provider file anything else passed checkConfig cleanly but still failed
  // to start here). r33 (data-model.md §1): a `private`/`remote`-locality provider (e.g. a remote-pinned judge
  // or a self-hosted team endpoint) is irrelevant to THIS resolution — the lane/residency mechanism is a
  // local-only concern (web-front-door.md §13.5: "affinity scheduling is a local-only concern"), and such a
  // provider structurally lacks the loopback `endpoint` this function needs next (a remote-pinned provider
  // carries no `endpoint` at all, per `read.ts`'s own `ProviderFile` doc comment). This row supports exactly
  // one declared LOCAL provider; zero or more than one is refused by name rather than silently guessing which
  // one backs the roster's own local dispatch.
  const localProviders = [...parsed.providers.values()].filter((p) => providerLocalityOf(p) === "local");
  if (localProviders.length === 0) throw new ProviderMissingError(`"${dir}" declares no LOCAL provider under providers/ — kiln owner has no declared Ollama provider to start real workers against`);
  if (localProviders.length > 1) throw new ProviderMissingError(`"${dir}" declares ${localProviders.length} LOCAL providers under providers/ — kiln owner (this row) can only resolve a single local provider`);
  const provider = localProviders[0]!;
  // `loadConfigRoster` above already ran checkConfig, whose schema.ts (R16) already refused a non-parseable or
  // non-loopback endpoint — `new URL` below cannot fail for a provider that reached this line.
  const endpoint = new URL(String(provider.endpoint));
  const port = endpoint.port ? Number(endpoint.port) : DEFAULT_PORT;
  const budgetBytes = typeof provider.residencyBudgetBytes === "number" ? provider.residencyBudgetBytes : DEFAULT_BUDGET_BYTES;
  const host = machine ? openHostLane(machine.hostDir, machine.name) : undefined;
  const residency = createResidency({ port, budgetBytes, ...(host ? { host } : {}) });
  const isHere = (model: string): boolean => {
    let config = parsed;
    try { config = currentConfig(); } catch { /* the tree does not parse just now: what it said at the start */ }
    const entry = config.models.get(model);
    return !entry || (modelLocalityOf(config, entry) ?? "local") === "local"; // a model it does not know is Ollama's to refuse
  };
  const made = createLane({ residency: onlyHere(residency, isHere), budgetBytes, ...(host && !machine!.givesWay ? { onWork: (busy) => host.work(busy) } : {}) });
  // While it waits, a space gives its memory back, unless the factory uses the same model.
  const before = async (model: string, signal?: AbortSignal): Promise<void> => {
    const entry = [...parsed.models.values()].find((m) => m.id === model);
    if (entry && modelLocalityOf(parsed, entry) !== "local") { await giveWay(host!, { signal }); return; } // it has no memory here
    const { waited } = await giveWay(host!, { signal, parked: async () => { await residency.unload(model).catch(() => {}); } });
    if (waited) await residency.load(model, { signal });
  };
  const lane: LaneModule = host && machine!.givesWay ? { ...made, api: { ...made.api, acquire: async (step, o) => { await giveWay(host, { signal: o?.signal }); return made.api.acquire(step, o); } } } : made;
  // r44 T022 (FR-037): background work, such as a question to the knowledge base, waits for the feature work of the other factories of this machine too, and gives the lane back to it after the reply in progress.
  if (host && !machine!.givesWay) lane.api = behindOthers(made.api, host);
  const gives = host !== undefined && machine!.givesWay === true;
  const kilnProvider = createKilnProvider(lane.api, gives ? before : undefined);
  // T033's own note: the readiness-capability guarantee (FR-040/041/042) silently does not hold unless something
  // supplies a real `probe` here — this is that something. `residency.probe` is already fresh-every-call (T033).
  const now = (): ParsedConfig => { try { return currentConfig(); } catch { return parsed; } };
  const limits = (): Limits => limitsIn(now(), machine!.name), rules = (): PauseRule[] => parsePauseRules(now().health);
  const store = machine && !machine.givesWay ? new WorkshopStore(machine.hostDir) : undefined;
  const health = store && createHealthApi(machine!.hostDir, store, [], machine!.log ?? (() => {}), undefined, undefined, { factory: machine!.name, limits, rules, isJudge: (role) => now().roles.get(role)?.kind === "judge" });
  const workers = createWorkers({ kilnProvider, port, ...(health ? { health } : {}), probe: async (model) => { if (gives) await before(model); return residency.probe(model); } });
  const policy: PolicyApi = {
    resolveModelFor: (role) => {
      try {
        return resolveModelFor(currentConfig(), role, machine?.name);
      } catch {
        return null; // the tree no longer parses/validates: an honest gap, never thrown through this port
      }
    },
  };
  return { lane, workers, policy, configDir: dir, close: () => { host?.close(); store?.close(); }, ...(health ? { health } : {}), pauseRules: () => (store ? rulesWith(rules(), limits()) : rules()) };
}
