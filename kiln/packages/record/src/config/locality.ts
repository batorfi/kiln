// `record/src/config/locality.ts` (r17, T013, research R9, FR-023/024): a pure string check, independent of
// whether `kiln check config` has ever run — called from checkConfig AND directly from a catalog listing, so
// locality is reported correctly either way (User Story 5, Acceptance Scenario 2).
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
