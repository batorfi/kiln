// `packages/workers/src/provider.ts` — registers Ollama as a `pi-ai` provider (r16 T009, research R1), and
// (r45) the two remote providers this row builds — `anthropic`/`openrouter` — plus the real, offline-free
// round trip `kiln check model` uses to probe a remote-pinned entry (research.md R5).
//
// pi-ai ships no dedicated Ollama provider (confirmed by reading the installed package, not assumed — see
// research.md R1): its `api/` modules are per-concrete-API (`openai-completions`, `anthropic-messages`, …), one per
// upstream wire format, not per vendor. Ollama's own server exposes an OpenAI-compatible endpoint whose shape matches
// `openai-completions` exactly, so Ollama is registered as a `Provider<"openai-completions">` pointed at that endpoint.
//
// `packages/workers/` is the only package allowed to import `pi-ai`'s request surface (`checks/boundaries.json`'s
// `pi-ai-workers` external, `onlyIn: ["workers"]`) — this file is where every provider factory and registration
// helper lives, so `conversation.ts` and `cli/src/model-commands.ts` (via this file's own exports) never need
// their own pi-ai import.
import { createModels, createProvider, type Context, type Model, type Provider } from "@earendil-works/pi-ai";
import { stream, streamSimple } from "@earendil-works/pi-ai/api/openai-completions";
import { anthropicProvider } from "@earendil-works/pi-ai/providers/anthropic";
import { openrouterProvider } from "@earendil-works/pi-ai/providers/openrouter";

export const OLLAMA_PROVIDER_ID = "kiln-ollama";
const DEFAULT_PORT = 11434;

export function ollamaBaseUrl(port: number = DEFAULT_PORT): string {
  return `http://127.0.0.1:${port}/v1`;
}

/**
 * Registers Ollama. `models: []`: this provider's static catalog is deliberately empty — `modelFor()` builds a
 * `Model` object for whatever name is actually resident (research R8's readiness probe, not this provider's own
 * listing, is what checks a model is real). `Models.complete()`/`stream()` dispatch on the `Model` object the caller
 * supplies, not on catalog membership, so an empty static list does not stop a real call.
 */
export function createOllamaProvider(opts: { port?: number } = {}): Provider<"openai-completions"> {
  const baseUrl = ollamaBaseUrl(opts.port);
  return createProvider<"openai-completions">({
    id: OLLAMA_PROVIDER_ID,
    name: "Ollama (local)",
    baseUrl,
    auth: {
      apiKey: {
        name: "Ollama (local, keyless)",
        // Ambient, ever-configured: Ollama's own endpoint does not check this value (research R1), but every pi-ai
        // provider declares an auth type — even a keyless local server resolves one (ProviderAuth's own invariant).
        async resolve() {
          return { auth: { apiKey: "kiln-ollama-local" }, source: "ambient (loopback, no credential needed)" };
        },
      },
    },
    models: [],
    // `createProvider` expects a `ProviderStreams`-shaped object ({stream, streamSimple}), not the bare `stream`
    // function — confirmed against the real implementation (models.js: `input.api.stream` must itself be a
    // function), not assumed from the .d.ts alone.
    api: { stream, streamSimple },
  });
}

/**
 * Builds a `Model<"openai-completions">` entry for `name` on demand — this provider's catalog is empty by design
 * (see `createOllamaProvider`), so every call site that needs a `Model` object constructs one here rather than
 * looking one up. `contextWindow`/`maxTokens` come from the residency manager's readiness probe (R8), never guessed.
 */
export type RemoteProviderType = "anthropic" | "openrouter";

/** r45 (research.md R1): the one place that turns a KILN `ProviderFile`'s `type` into a real, registered pi-ai
 * `Provider` object — `anthropicProvider()`/`openrouterProvider()` are pi-ai's own, unmodified factories; no
 * KILN-side wrapper is needed (model-routers.md §2's own "no new integration library" finding). */
export function remoteProviderFor(type: RemoteProviderType): Provider<"anthropic-messages" | "openai-completions"> {
  return type === "anthropic" ? anthropicProvider() : openrouterProvider();
}

export interface RemoteCapabilities {
  toolCalling: boolean;
  streaming: boolean;
  usageAccounting: boolean;
  contextWindow: number;
}

export class RemoteModelNotCataloguedError extends Error {
  override name = "RemoteModelNotCataloguedError";
}

/**
 * r45 (research.md R5, FR for `kiln check model`'s remote extension): a minimal, real round trip against the
 * PRIMARY pinned provider — one trivial tool offered and checked for a real tool call (toolCalling); the
 * reply's own `usage` object's presence (usageAccounting, presence only — the same Clarification 2 discipline
 * `residency.probe`'s local version already follows); `streaming: true` once this single call succeeds, since
 * `Models.complete` always streams internally (the same justification the local probe's own comment already
 * gives for not needing a second, separate streaming-only round trip). `contextWindow` is read from the
 * registered provider's own static pi-ai catalog entry — declared by the vendor, not discovered by a request,
 * mirroring Ollama's own "declared by the model" precedent for the same field.
 */
export async function probeRemoteModel(opts: { providerType: RemoteProviderType; vendorModelId: string; signal?: AbortSignal }): Promise<RemoteCapabilities> {
  const models = createModels();
  models.setProvider(remoteProviderFor(opts.providerType));
  const model = models.getModel(opts.providerType, opts.vendorModelId);
  if (!model) {
    throw new RemoteModelNotCataloguedError(`"${opts.vendorModelId}" is not in the installed pi-ai catalog for provider "${opts.providerType}" — a remote judge needs a model this row's installed pi-ai version already knows about`);
  }
  const context: Context = {
    systemPrompt: "You are a readiness probe. Call the tool you are given exactly once, with any value.",
    messages: [{ role: "user", content: "Call the probe tool with value 1.", timestamp: Date.now() }],
    tools: [{ name: "probe_tool", description: "a readiness probe", parameters: { type: "object", properties: { value: { type: "number" } }, required: ["value"] } }],
  };
  const reply = await models.complete(model, context, { signal: opts.signal ?? new AbortController().signal });
  const toolCalling = reply.content.some((c) => (c as { type?: string }).type === "toolCall");
  return { toolCalling, streaming: true, usageAccounting: reply.usage !== undefined, contextWindow: model.contextWindow };
}

export function modelFor(name: string, opts: { contextWindow: number; maxTokens?: number; port?: number }): Model<"openai-completions"> {
  return {
    id: name,
    name,
    api: "openai-completions",
    provider: OLLAMA_PROVIDER_ID,
    baseUrl: ollamaBaseUrl(opts.port),
    input: ["text"],
    cost: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 },
    reasoning: false,
    contextWindow: opts.contextWindow,
    maxTokens: opts.maxTokens ?? opts.contextWindow,
  };
}
