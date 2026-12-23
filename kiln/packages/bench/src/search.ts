// r59 T045 (FR-053, FR-057–FR-059, research.md R16, R17): asking the workshop's search source. Only the search words, the plan's site limits and fixed settings are sent; only titles and
// addresses are taken from the answer. Nothing here falls back to another source or address.
import type { SearchSource } from "#record/config/research-policy.ts";
import { askSearch, postJson, WebError, type WebOptions } from "./web.ts";

/** Fixed here, so that no setting can point the key at another host. The provider's default address keeps searches; this one does not (docs/concepts/search-providers.md). */
const PARALLEL = { host: "eu.parallel.ai", address: "https://eu.parallel.ai/v1/search", usdEach: 0.001 }; // $1 per 1,000 in `fast` mode, up to 10 results: read 2026-12-23
const MOST = 10;
const MAX_SITES = 200; // more, and Parallel refuses the request

export const sourceInfo = (s: SearchSource): { name: string; host: string; usdEach?: number } =>
  s.provider === "parallel" ? { name: "Parallel", host: PARALLEL.host, usdEach: PARALLEL.usdEach } : { name: "the workshop's search source", host: new URL(s.endpoint).hostname };

/** The source will answer no other search either: this research asks it nothing more. */
export class SearchOver extends WebError { override name = "SearchOver"; }
const OVER: Record<number, string> = {
  401: "Parallel refused the key; a new key can take about an hour to work on its EU address", 402: "the Parallel account has no credit", 403: "Parallel refused the key",
  429: "Parallel asked to slow down", 422: "Parallel did not understand the request: its interface may have changed",
};

export interface Hit { url: string; title: string }
/** One search. `sites`: where a result may lead, as host patterns; `*` is anywhere. */
export async function searchWeb(s: SearchSource, words: string, sites: string[], key: string | undefined, o: WebOptions): Promise<Hit[]> {
  const at = (v: unknown, path: string): unknown => path.split(".").reduce<unknown>((x, k) => (typeof x === "object" && x !== null ? (x as Record<string, unknown>)[k] : undefined), v);
  const hits = (rows: unknown[], url: string, title?: string): Hit[] => rows.slice(0, MOST).map((r) => { const t = title ? at(r, title) : ""; return { url: String(at(r, url) ?? ""), title: typeof t === "string" ? t : "" }; });
  if (s.provider !== "parallel") {
    const rows = at(await askSearch(s.endpoint, s.queryParam, words, key ? { header: s.credentialHeader ?? "authorization", value: s.credentialHeader ? key : `Bearer ${key}` } : null, o), s.results);
    return hits(Array.isArray(rows) ? rows : [], s.urlField, s.titleField);
  }
  const limited = sites.length > 0 && !sites.includes("*") && sites.length <= MAX_SITES; // whatever comes back is checked against the plan anyway
  const a = await postJson(PARALLEL.address, { search_queries: [words], mode: "fast", advanced_settings: { max_results: MOST, ...(limited ? { source_policy: { include_domains: sites } } : {}) } }, { "x-api-key": key ?? "" }, o);
  if (a.status !== 200) {
    if (OVER[a.status]) throw new SearchOver(OVER[a.status]);
    throw new WebError(a.status >= 300 && a.status < 400 ? "Parallel sent the search on to another address, which was not followed" : `Parallel answered ${a.status}`);
  }
  const rows = at(a.value, "results");
  if (!Array.isArray(rows)) throw new SearchOver(OVER[422]);
  return hits(rows, "url", "title");
}
