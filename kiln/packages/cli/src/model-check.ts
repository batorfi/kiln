// r61 T039 (FR-033): a check of a model, for `kiln check model` and for the page Models & policy. It asks the model itself with a short question of KILN's own, and records what it can do. Nothing of a person's work is in that question.
import { connect } from "#durable/channel/client.ts";
import { channelSocketPath } from "#durable/channel/path.ts";
import { openAdminWriter } from "#durable/admin.ts";
import { modelCheckKey, recordModelCheck, type ModelChecked } from "#durable/record/model-check.ts";
import { createResidency } from "#lane/residency.ts";
import { localityOf } from "#record/config/locality.ts";
import { readConfig } from "#record/config/read.ts";
import { openRouterModelFor, probePrivateModel, probeRemoteModel, RemoteModelNotCataloguedError } from "#workers/provider.ts";

export class ModelCheckError extends Error {
  readonly code: string;
  constructor(code: string, message: string) {
    super(message);
    this.name = "ModelCheckError";
    this.code = code;
  }
}

/** One real round trip. What cannot be asked is refused before anything is sent. */
export async function askModel(dir: string, id: string): Promise<ModelChecked> {
  const parsed = readConfig(dir), model = parsed.models.get(id);
  if (!model) throw new ModelCheckError("model-unknown", `"${id}" has no entry in ${parsed.modelsFile}`);
  // r45 (research.md R5): a remote-pinned entry (`providers`, never `provider`) is asked at its own PRIMARY vendor, never at Ollama.
  const remoteEntries = Array.isArray(model.providers) ? (model.providers as Array<{ name?: unknown; modelId?: unknown }>) : undefined, primary = remoteEntries?.[0];
  if (remoteEntries && (typeof primary?.name !== "string" || typeof primary.modelId !== "string")) throw new ModelCheckError("model-providers-invalid", `model "${id}" has no valid primary entry in "providers" — checked shape should have refused this already`);
  const provider = primary ? String(primary.name) : String(model.provider), at = parsed.providers.get(provider);
  if (!at) throw new ModelCheckError("model-provider-missing", `model "${id}" names provider "${provider}", which has no providers/${provider}.yaml`);
  const window = model.capabilities?.contextWindow, away = (e: unknown): ModelCheckError => new ModelCheckError("model-unreachable", `model "${id}" (provider "${provider}") is unreachable: ${(e as Error).message}`);
  let capabilities: ModelChecked["capabilities"];
  if (primary) {
    if (at.type !== "anthropic" && at.type !== "openrouter") throw new ModelCheckError("model-provider-unsupported", `model "${id}"'s provider "${provider}" has type "${String(at.type)}" — a remote-pinned entry needs "anthropic" or "openrouter"`);
    if (at.type === "openrouter" && typeof window !== "number") throw new ModelCheckError("model-context-window-missing", `model "${id}" has no declared "capabilities.contextWindow"`);
    try { capabilities = await probeRemoteModel({ providerType: at.type, vendorModelId: String(primary.modelId), ...(at.type === "openrouter" ? { model: openRouterModelFor(String(primary.modelId), model, window as number) } : {}) }); }
    catch (e) { if (e instanceof RemoteModelNotCataloguedError) throw new ModelCheckError("model-not-catalogued", e.message); throw away(e); }
  } else if (at.type === "openai-compatible") {
    // r33 (research.md R1): a `private` endpoint has no vendor catalog, so its context window has to be declared before the first check.
    if (typeof window !== "number") throw new ModelCheckError("model-context-window-missing", `model "${id}" has no declared "capabilities.context_window" — a private endpoint has no vendor catalog to discover it from, so it must be declared before the first check`);
    try { capabilities = await probePrivateModel({ endpoint: String(at.endpoint), credentials: String(at.credentials), vendorModelId: id, contextWindow: window }); } catch (e) { throw away(e); }
  } else if (at.type === "ollama") {
    if (localityOf(id) === "remote") throw new ModelCheckError("model-remote-under-local-only", `model "${id}" is remote (Ollama's :cloud/-cloud tag) — refused under local-only policy before any network call (constitution VIII)`);
    const port = Number(new URL(String(at.endpoint)).port) || 11434;
    try { capabilities = await createResidency({ port, budgetBytes: Number.MAX_SAFE_INTEGER }).probe(id); } catch (e) { throw away(e); } // a probe keeps nothing loaded, so the budget does not matter
  } else throw new ModelCheckError("model-provider-unsupported", `model "${id}"'s provider "${provider}" has type "${String(at.type)}" — kiln check model only probes "ollama" or "openai-compatible" providers this way`);
  return { modelId: id, provider, version: String(model.version), capabilities };
}
/** Asks it and records the answer: through the factory while it runs, by itself otherwise. */
export async function checkModel(store: string, dir: string, id: string, by: string): Promise<ModelChecked> {
  const found = await askModel(dir, id), key = modelCheckKey(found), running = await connect(channelSocketPath(store)).catch(() => null);
  let out; if (running) { try { out = await running.modelChecked(key, found, by); } finally { running.close(); } } else { const w = await openAdminWriter(store); try { out = await recordModelCheck(w.run, key, found, by); } finally { await w.close(); } }
  // r17 R22: a commit that was refused MUST fail the check, never pass over an event that was not written
  if (out.status === "refused") throw new ModelCheckError("model-check-refused", `commit for model "${id}" (provider "${found.provider}") was refused: ${out.reason}${out.detail ? ` — ${out.detail}` : ""}`);
  return found;
}
