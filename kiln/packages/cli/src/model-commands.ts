// `kiln check model <id>` (r17, T033, contracts/model-check.md): the model catalog's real round trip. Resolves
// `id` against `kiln.config/models.yaml` (the same parser `kiln check config` uses, `record/src/config`'s
// `readConfig` — NOT `checkConfig`: this command only needs the parsed tree, never the full shape/judge-tier/
// locality validation pass), refuses a non-`ollama` provider and a `:cloud`/`-cloud` id under local-only
// BEFORE any network call (R9's `localityOf`), then makes a real round trip through `lane`'s own
// `residency.probe()` and commits exactly one `model.checked` event through `durable/src/admin.ts`'s
// ownerless writer (R17) — the same `runCommand` mechanism `gate open`/`feature admit` use, just reached
// without needing a live `kiln owner` process to broker it.
import { readConfig } from "#record/config/read.ts";
import { localityOf } from "#record/config/locality.ts";
import { createResidency } from "#lane/residency.ts";
import { probePrivateModel, openRouterModelFor, probeRemoteModel, RemoteModelNotCataloguedError } from "#workers/provider.ts";
import { appendEvent } from "#durable/record/append.ts";
import { openAdminWriter } from "#durable/admin.ts";
import { GATE_USAGE } from "./gate-usage.ts";
import { flags, need } from "./cli-flags.ts";

const usage = (why: string): number => {
  console.error(`${why}\n${GATE_USAGE}`);
  return 2;
};

/** The repository's own `kiln.config/` — identical resolution to `checks/config.ts`'s/`real-workers.ts`'s own `defaultDir`. */
const DEFAULT_CONFIG_DIR = new URL("../../../../kiln.config/", import.meta.url).pathname;

export class ModelCheckError extends Error {
  readonly code: string;
  constructor(code: string, message: string) {
    super(message);
    this.name = "ModelCheckError";
    this.code = code;
  }
}

export async function modelCheckCommand(args: string[]): Promise<number> {
  const [id, ...rest] = args;
  if (typeof id !== "string" || id === "") return usage(`kiln check model <id> --store <dir> [--by <actor>] [--config-dir <dir>]\n${GATE_USAGE}`);
  const f = flags(rest);
  if ("error" in f) return usage(f.error);
  const bad = need(f, ["store"]);
  if (bad) return usage(bad);
  const dir = f["config-dir"] ?? DEFAULT_CONFIG_DIR;
  const actor = f.by ?? "system";

  try {
    const parsed = readConfig(dir);
    const model = parsed.models.get(id);
    if (!model) throw new ModelCheckError("model-unknown", `"${id}" has no entry in ${parsed.modelsFile}`);

    // r45 (research.md R5): a remote-pinned entry (`providers`, never `provider`) takes a different real
    // round trip — against its own PRIMARY vendor provider, through `workers/src/provider.ts`'s
    // `probeRemoteModel` — never Ollama's `residency.probe`. `providerName` below is kept for the
    // `model.checked` event's own `provider` field either way.
    const remoteEntries = Array.isArray(model.providers) ? (model.providers as Array<{ name?: unknown; modelId?: unknown }>) : undefined;
    let providerName: string;
    let capabilities: { toolCalling: boolean; streaming: boolean; usageAccounting: boolean; contextWindow: number };

    if (remoteEntries) {
      const primary = remoteEntries[0];
      if (typeof primary?.name !== "string" || typeof primary.modelId !== "string") {
        throw new ModelCheckError("model-providers-invalid", `model "${id}" has no valid primary entry in "providers" — checked shape should have refused this already`);
      }
      providerName = primary.name;
      const provider = parsed.providers.get(providerName);
      if (!provider) throw new ModelCheckError("model-provider-missing", `model "${id}" names provider "${providerName}", which has no providers/${providerName}.yaml`);
      if (provider.type !== "anthropic" && provider.type !== "openrouter") {
        throw new ModelCheckError("model-provider-unsupported", `model "${id}"'s provider "${providerName}" has type "${String(provider.type)}" — a remote-pinned entry needs "anthropic" or "openrouter"`);
      }
      try {
        const window = model.capabilities?.contextWindow;
        if (provider.type === "openrouter" && typeof window !== "number") throw new ModelCheckError("model-context-window-missing", `model "${id}" has no declared "capabilities.contextWindow"`);
        capabilities = await probeRemoteModel({ providerType: provider.type, vendorModelId: primary.modelId, ...(provider.type === "openrouter" ? { model: openRouterModelFor(primary.modelId, model, window as number) } : {}) });
      } catch (e) {
        if (e instanceof ModelCheckError) throw e;
        if (e instanceof RemoteModelNotCataloguedError) throw new ModelCheckError("model-not-catalogued", e.message);
        throw new ModelCheckError("model-unreachable", `model "${id}" (provider "${providerName}") is unreachable: ${(e as Error).message}`);
      }
    } else {
      providerName = String(model.provider);
      const provider = parsed.providers.get(providerName);
      if (!provider) throw new ModelCheckError("model-provider-missing", `model "${id}" names provider "${providerName}", which has no providers/${providerName}.yaml`);
      if (provider.type !== "ollama" && provider.type !== "openai-compatible") {
        throw new ModelCheckError("model-provider-unsupported", `model "${id}"'s provider "${providerName}" has type "${String(provider.type)}" — kiln check model only probes "ollama" or "openai-compatible" providers this way`);
      }

      if (provider.type === "openai-compatible") {
        // r33 (research.md R1): a `private`-locality endpoint — no :cloud/-cloud locality check applies (that
        // rule is Ollama-specific, r17); this provider's own declared `locality` (checked by `kiln check config`
        // already) is the source of truth for whether a factory's profile may route here at all (data-model.md §6).
        const contextWindow = model.capabilities?.contextWindow;
        if (typeof contextWindow !== "number") {
          throw new ModelCheckError("model-context-window-missing", `model "${id}" has no declared "capabilities.context_window" — a private endpoint has no vendor catalog to discover it from, so it must be declared before the first check`);
        }
        try {
          capabilities = await probePrivateModel({ endpoint: String(provider.endpoint), credentials: String(provider.credentials), vendorModelId: id, contextWindow });
        } catch (e) {
          throw new ModelCheckError("model-unreachable", `model "${id}" (provider "${providerName}") is unreachable: ${(e as Error).message}`);
        }
      } else {
        if (localityOf(id) === "remote") throw new ModelCheckError("model-remote-under-local-only", `model "${id}" is remote (Ollama's :cloud/-cloud tag) — refused under local-only policy before any network call (constitution VIII)`);

        const endpoint = new URL(String(provider.endpoint));
        const port = endpoint.port ? Number(endpoint.port) : 11434;
        const residency = createResidency({ port, budgetBytes: Number.MAX_SAFE_INTEGER }); // a probe never loads/pins anything (residency.probe makes no use of the budget) — this manager exists only for its probe() call

        try {
          capabilities = await residency.probe(id);
        } catch (e) {
          throw new ModelCheckError("model-unreachable", `model "${id}" (provider "${providerName}") is unreachable: ${(e as Error).message}`);
        }
      }
    }

    const version = String(model.version);
    const key = `model-check:${id}:${version}`;
    const writer = await openAdminWriter(f.store);
    let outcome;
    try {
      outcome = await writer.run(
        key,
        "model.check",
        { modelId: id, version },
        async (tx) => {
          await appendEvent(tx, { type: "model.checked", subject: "factory", at: Date.now(), actor, cause: key, data: { modelId: id, provider: providerName, version, capabilities } });
          return { modelId: id, capabilities };
        },
        actor,
      );
    } finally {
      await writer.close();
    }
    // found during code review (R22): the commit can be refused (e.g. a transient store-error racing a live
    // `kiln owner` minting an id, research R19) — that MUST fail the command, never print PASS over a
    // model.checked event that was never actually written.
    if (outcome.status === "refused") {
      throw new ModelCheckError("model-check-refused", `commit for model "${id}" (provider "${providerName}") was refused: ${outcome.reason}${outcome.detail ? ` — ${outcome.detail}` : ""}`);
    }

    console.log(`PASS model ${id} — toolCalling: ${capabilities.toolCalling}, streaming: ${capabilities.streaming}, usageAccounting: ${capabilities.usageAccounting}, contextWindow: ${capabilities.contextWindow}`);
    return 0;
  } catch (e) {
    if (e instanceof ModelCheckError) {
      console.log(`FAIL model — ${e.code}: ${e.message}`);
      return 1;
    }
    console.error(`${(e as Error).name}: ${(e as Error).message}`);
    return 1;
  }
}
