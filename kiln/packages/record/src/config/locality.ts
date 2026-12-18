// `record/src/config/locality.ts` (r17, T013, research R9, FR-023/024): a pure string check, independent of
// whether `kiln check config` has ever run — called from checkConfig AND directly from a catalog listing, so
// locality is reported correctly either way (User Story 5, Acceptance Scenario 2).
import type { ModelEntry, ParsedConfig } from "./read.ts";

export type Locality = "local" | "remote";

/** `remote` iff the id ends with Ollama's own `:cloud` or `-cloud` tag, case-sensitive — never guessed from
 * anything else about the id. Unchanged by r33 — this stays the Ollama-specific `:cloud` check it always was;
 * `providerLocalityOf` (below) is the three-way check every new role-routing decision actually uses. */
export function localityOf(modelId: string): Locality {
  return modelId.endsWith(":cloud") || modelId.endsWith("-cloud") ? "remote" : "local";
}

/** r33 (data-model.md §1, §6, Clarifications): the explicit, declared `locality` field on a `ProviderFile` —
 * `"local" | "private" | "remote"`, never inferred from `type`. This is the source of truth every per-role
 * routing/egress decision reads (§6/§7); `localityOf` above stays the narrower, Ollama-`:cloud`-only check it
 * always was, used only where that one tag matters (e.g. the pre-network-call refusal in `model-commands.ts`). */
export type ProviderLocality = "local" | "private" | "remote";

export function providerLocalityOf(provider: { locality: unknown }): ProviderLocality {
  return provider.locality as ProviderLocality;
}

/** r33 (T023, data-model.md §6): a MODEL's own effective locality — the one fact every per-role routing
 * decision actually needs, since a `tiers.yaml` binding names a model, never a provider directly. Ollama's
 * own `:cloud`/`-cloud` tag always wins, even over a `locality: local` provider (the SAME provider can serve
 * both ordinary and cloud-routed model ids — the tag, not the provider, is the truthful signal for THAT one
 * model); otherwise resolves through whichever provider the model names (`providers[0]` for an r45-style
 * remote-pinned entry, `provider` for the local/Ollama/private shape). `undefined` only for a malformed entry
 * `schema.ts`'s own checks already refuse elsewhere (never silently treated as local). */
export function modelLocalityOf(parsed: Pick<ParsedConfig, "providers">, model: ModelEntry): ProviderLocality | undefined {
  if (typeof model.id === "string" && localityOf(model.id) === "remote") return "remote";
  if (Array.isArray(model.providers) && model.providers.length > 0) {
    const first = model.providers[0] as { name?: unknown } | undefined;
    const p = typeof first?.name === "string" ? parsed.providers.get(first.name) : undefined;
    return p ? providerLocalityOf(p) : "remote"; // r45's own remote-pinned shape is remote by construction even when the named provider is itself malformed/unresolved (schema.ts refuses that separately)
  }
  if (typeof model.provider === "string") {
    const p = parsed.providers.get(model.provider);
    if (p) return providerLocalityOf(p);
  }
  return undefined;
}
