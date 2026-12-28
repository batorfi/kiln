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
import { readFileSync } from "node:fs";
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

export class RemotePinningError extends Error {
  override name = "RemotePinningError";
}

/** What a remote-pinned entry of `models.yaml` says about one request, as OpenRouter's `provider` object. Built from the file each time and never softened: an entry without a host list is refused here as well as by
 * the configuration check, because without `only` the router chooses who gets the text. `order` is the same list: with `allow_fallbacks: false` and no order the router asks one host and gives up when that one is
 * over its limit; with an order it goes on to the next host of the list, and to no other (tried on 2026-12-28: a host that `only` does not name is refused, even when `order` names it). */
export function openRouterRouting(entry: { providers?: unknown; zdr?: unknown; requireParameters?: unknown }): { only: string[]; order: string[]; allow_fallbacks: false; data_collection: "deny"; require_parameters: boolean; zdr?: true } {
  const only = (Array.isArray(entry.providers) ? (entry.providers[0] as { only?: unknown } | undefined)?.only : undefined) as unknown;
  if (!Array.isArray(only) || only.length === 0 || !only.every((x) => typeof x === "string" && x.trim() !== "")) throw new RemotePinningError('an OpenRouter model needs "only": the hosts that may serve it');
  return { only: only as string[], order: only as string[], allow_fallbacks: false, data_collection: "deny", require_parameters: entry.requireParameters !== false, ...(entry.zdr === true ? { zdr: true as const } : {}) };
}
/** A model behind OpenRouter, described by KILN's own configuration and not by the library's list, which is as old as the library. Always the chat-completions interface: the only one that carries the routing above, and
 * OpenRouter serves every model through it, Claude included. `cost`: dollars for one token, as in `models.yaml`. */
export function openRouterModelFor(vendorModelId: string, entry: { providers?: unknown; zdr?: unknown; requireParameters?: unknown; cost?: unknown }, contextWindow: number, baseUrl = openrouterProvider().baseUrl!): Model<"openai-completions"> {
  const c = (typeof entry.cost === "object" && entry.cost !== null ? entry.cost : {}) as { input?: number; output?: number; cached?: number }, perMillion = (n = 0): number => n * 1_000_000;
  return {
    id: vendorModelId, name: vendorModelId, api: "openai-completions", provider: "openrouter", baseUrl, input: ["text"], reasoning: false, contextWindow, maxTokens: Math.min(contextWindow, 64_000),
    cost: { input: perMillion(c.input), output: perMillion(c.output), cacheRead: perMillion(c.cached), cacheWrite: perMillion(c.input) },
    compat: { openRouterRouting: openRouterRouting(entry) },
  };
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
export async function probeRemoteModel(opts: { providerType: RemoteProviderType; vendorModelId: string; /** For OpenRouter: the described model. */ model?: Model<"openai-completions">; signal?: AbortSignal }): Promise<RemoteCapabilities> {
  const models = createModels();
  models.setProvider(remoteProviderFor(opts.providerType));
  const model = opts.model ?? models.getModel(opts.providerType, opts.vendorModelId);
  if (!model) {
    throw new RemoteModelNotCataloguedError(`"${opts.vendorModelId}" is not in the installed pi-ai catalog for provider "${opts.providerType}" — a remote judge needs a model this row's installed pi-ai version already knows about`);
  }
  const context: Context = {
    systemPrompt: "You are a readiness probe. Call the tool you are given exactly once, with any value.",
    messages: [{ role: "user", content: "Call the probe tool with value 1.", timestamp: Date.now() }],
    tools: [{ name: "probe_tool", description: "a readiness probe", parameters: { type: "object", properties: { value: { type: "number" } }, required: ["value"] } }],
  };
  const reply = await models.complete(model, context, { signal: opts.signal ?? new AbortController().signal, maxTokens: 2000 }); // the router holds back the price of the longest answer allowed: a check must not need dollars of credit
  if (reply.stopReason === "error" || reply.stopReason === "aborted") throw new Error(reply.errorMessage ?? "the request failed"); // the library gives a failure as a reply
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

export const PRIVATE_PROVIDER_ID = "kiln-private";

export class CredentialUnresolvedError extends Error {
  override name = "CredentialUnresolvedError";
}

/** r33 (data-model.md §13, research.md R9, FR-070/071): resolves a provider's own `credentials` pointer — an
 * environment-variable name, an out-of-repository file path, or a `keychain:<name>` locator. No real OS-keychain
 * resolution exists this row (FR-071, "Out of scope") — a `keychain:` locator always surfaces this same, named
 * failure here, the one real call site that needs the value, exactly like a missing environment variable does. */
export function resolveCredential(pointer: string): string {
  if (pointer.startsWith("keychain:")) {
    throw new CredentialUnresolvedError(`credential pointer "${pointer}" names an OS keychain entry — no keychain resolution is built this row (FR-071); use an environment variable or a file path instead`);
  }
  // r59: `env:NAME` and `${NAME}` are the forms the configuration check accepts; a bare name still works where one is already in use
  const name = /^(?:env:([A-Za-z_][A-Za-z0-9_]*)|\$\{([A-Za-z_][A-Za-z0-9_]*)\}|([A-Z_][A-Z0-9_]*))$/.exec(pointer);
  if (name) {
    const variable = name[1] ?? name[2] ?? name[3];
    const v = process.env[variable];
    if (!v) throw new CredentialUnresolvedError(`environment variable "${variable}" is not set`);
    return v;
  }
  try {
    return readFileSync(pointer, "utf8").trim();
  } catch (e) {
    throw new CredentialUnresolvedError(`credential pointer "${pointer}" is neither a set environment variable nor a readable file: ${(e as Error).message}`);
  }
}

/** r33 (data-model.md §1, research.md R1): a `private`-locality, self-hosted `openai-compatible` endpoint — the
 * SAME wire shape Ollama already uses (`openai-completions`), but pointed at the provider's own configured
 * endpoint and credential, never Ollama's hardcoded loopback/keyless pair. Like Ollama, its static catalog is
 * empty by design — no vendor ships a pi-ai catalog entry for a self-hosted endpoint, so `modelFor`-style
 * on-demand `Model` construction (`privateModelFor`, below) is the only way to dispatch to it. */
export function createPrivateProvider(opts: { endpoint: string; credentials: string }): Provider<"openai-completions"> {
  return createProvider<"openai-completions">({
    id: PRIVATE_PROVIDER_ID,
    name: "Private (openai-compatible)",
    baseUrl: opts.endpoint,
    auth: {
      apiKey: {
        name: "Private endpoint credential",
        async resolve() {
          return { auth: { apiKey: resolveCredential(opts.credentials) }, source: `pointer: ${opts.credentials}` };
        },
      },
    },
    models: [],
    api: { stream, streamSimple },
  });
}

/** r33: `contextWindow` has no vendor catalog to come from (unlike anthropic/openrouter) — it is the admin's
 * own declared `capabilities.contextWindow` in `models.yaml`, carried through unchanged (data-model.md §2). */
export function privateModelFor(name: string, opts: { endpoint: string; contextWindow: number; maxTokens?: number }): Model<"openai-completions"> {
  return {
    id: name,
    name,
    api: "openai-completions",
    provider: PRIVATE_PROVIDER_ID,
    baseUrl: opts.endpoint,
    input: ["text"],
    cost: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 },
    reasoning: false,
    contextWindow: opts.contextWindow,
    maxTokens: opts.maxTokens ?? opts.contextWindow,
  };
}

/** r33 (research.md R1, extending research.md R5's own `probeRemoteModel` to a `private` endpoint): the same
 * minimal, real round trip — one trivial tool call checked, `usage`'s presence, `streaming: true` once the
 * single call succeeds — but against a provider with no catalog, so `contextWindow` is a required, admin-
 * declared input rather than something discovered from a vendor catalog lookup. */
export async function probePrivateModel(opts: { endpoint: string; credentials: string; vendorModelId: string; contextWindow: number; signal?: AbortSignal }): Promise<RemoteCapabilities> {
  const models = createModels();
  models.setProvider(createPrivateProvider({ endpoint: opts.endpoint, credentials: opts.credentials }));
  const model = privateModelFor(opts.vendorModelId, { endpoint: opts.endpoint, contextWindow: opts.contextWindow });
  const context: Context = {
    systemPrompt: "You are a readiness probe. Call the tool you are given exactly once, with any value.",
    messages: [{ role: "user", content: "Call the probe tool with value 1.", timestamp: Date.now() }],
    tools: [{ name: "probe_tool", description: "a readiness probe", parameters: { type: "object", properties: { value: { type: "number" } }, required: ["value"] } }],
  };
  const reply = await models.complete(model, context, { signal: opts.signal ?? new AbortController().signal });
  const toolCalling = reply.content.some((c) => (c as { type?: string }).type === "toolCall");
  return { toolCalling, streaming: true, usageAccounting: reply.usage !== undefined, contextWindow: model.contextWindow };
}
