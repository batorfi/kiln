// `record/src/config/locality.ts` (r17, T013, research R9, FR-023/024): a pure string check, independent of
// whether `kiln check config` has ever run — called from checkConfig AND directly from a catalog listing, so
// locality is reported correctly either way (User Story 5, Acceptance Scenario 2).
export type Locality = "local" | "remote";

/** `remote` iff the id ends with Ollama's own `:cloud` or `-cloud` tag, case-sensitive — never guessed from
 * anything else about the id. */
export function localityOf(modelId: string): Locality {
  return modelId.endsWith(":cloud") || modelId.endsWith("-cloud") ? "remote" : "local";
}
