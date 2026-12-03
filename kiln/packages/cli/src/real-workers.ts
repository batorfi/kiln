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
import { createKilnProvider } from "#lane/kiln-provider.ts";
import { createLane, type LaneModule } from "#lane/lane-task.ts";
import { createResidency } from "#lane/residency.ts";
import { createWorkers } from "#workers/conversation.ts";
import { loadConfigRoster } from "#workers/config-roster.ts";
import { v2 } from "#contracts/flow/v2.ts";
import type { WorkersApi } from "#durable/types.ts";

const DEFAULT_BUDGET_BYTES = 64 * 1024 * 1024 * 1024; // used only when providers/ollama-local.yaml names no residency_budget_bytes of its own (a 96 GB M-series host measured, r16 research) — a documented code default, not a silent one, same precedent as config-roster.ts's own TIER_TIMEOUTS
const DEFAULT_PORT = 11434;
/** The repository's own `kiln.config/`, sibling of `kiln/` — identical resolution to `checks/config.ts`'s own `defaultDir`. */
const DEFAULT_CONFIG_DIR = new URL("../../../../kiln.config/", import.meta.url).pathname;

export interface RealWorkers {
  lane: LaneModule;
  workers: WorkersApi;
  /** The resolved `kiln.config/` directory this call actually used (the `dir` argument, or `DEFAULT_CONFIG_DIR`
   * when it was omitted) — T043's poller (`config-watch.ts`) needs the SAME directory `loadConfigRoster` just
   * validated against, not a second, independently-derived default that could drift from this one. */
  configDir: string;
}

/** The `ollama-local` provider file is absent from an otherwise-valid `kiln.config/` tree — `checkConfig`'s own
 * never-vacuous rule covers roles/tiers/models but not providers (R2's own scope: a tree with zero providers can
 * still pass), so this is this file's own, equally-named, refusal. */
export class ProviderMissingError extends Error {
  override name = "ProviderMissingError";
}

/** Built once per `kiln owner` process; never required — `startOwner`'s `lane`/`tasks`/`workers` options stay
 * optional for every caller that doesn't pass this. `dir` defaults to the repository's own `kiln.config/`;
 * overridable (T030's own test, and any future multi-tree deployment) without an env var. */
export function createRealWorkers(dir: string = DEFAULT_CONFIG_DIR): RealWorkers {
  // throws ConfigDirectoryMissingError/ConfigInvalidError by name — never silently falls back to anything hardcoded (T030)
  const parsed = loadConfigRoster(dir, v2.roster);
  // Resolve whichever provider the tree actually declares, not a hardcoded literal name — data-model.md §3
  // defines the entity as the generic `providers/<name>.yaml`; "ollama-local" is only the example/fixture
  // name, and checkConfig enforces no filename convention on it (found during code review, R23: a
  // self-consistent tree naming its provider file anything else passed checkConfig cleanly but still failed
  // to start here). This row supports exactly one declared provider; more than one is refused by name rather
  // than silently guessing which one backs the roster.
  const providers = [...parsed.providers.values()];
  if (providers.length === 0) throw new ProviderMissingError(`"${dir}" declares no provider under providers/ — kiln owner has no declared Ollama provider to start real workers against`);
  if (providers.length > 1) throw new ProviderMissingError(`"${dir}" declares ${providers.length} providers under providers/ — kiln owner (this row) can only resolve a single provider`);
  const provider = providers[0]!;
  // `loadConfigRoster` above already ran checkConfig, whose schema.ts (R16) already refused a non-parseable or
  // non-loopback endpoint — `new URL` below cannot fail for a provider that reached this line.
  const endpoint = new URL(String(provider.endpoint));
  const port = endpoint.port ? Number(endpoint.port) : DEFAULT_PORT;
  const budgetBytes = typeof provider.residencyBudgetBytes === "number" ? provider.residencyBudgetBytes : DEFAULT_BUDGET_BYTES;
  const residency = createResidency({ port, budgetBytes });
  const lane = createLane({ residency, budgetBytes });
  const kilnProvider = createKilnProvider(lane.api);
  // T033's own note: the readiness-capability guarantee (FR-040/041/042) silently does not hold unless something
  // supplies a real `probe` here — this is that something. `residency.probe` is already fresh-every-call (T033).
  const workers = createWorkers({ kilnProvider, port, probe: (model) => residency.probe(model) });
  return { lane, workers, configDir: dir };
}
