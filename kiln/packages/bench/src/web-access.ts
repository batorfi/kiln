// r34 T043 (FR-034, FR-035, FR-040): which pages one research may read — the addresses its plan names, links that stand literally in pages it has read, and results of the workshop's
// search source; on the plan's hosts, within its limits, and only while the policy still allows it. A page cannot make up an address for the model to send something to.
// Each page is fetched once: after a restart, and in a follow-up, the saved copy is used.
import { writeFileSync, mkdirSync } from "node:fs";
import { join } from "node:path";
import { findSecretLike } from "#record/config/secrets.ts";
import { hostAllowed, SEARCHES_PER_MONTH, type SearchSource, type WebPolicy } from "#record/config/research-policy.ts";
import type { BenchStore, PlanContent, WebRow } from "./store.ts";
import { SearchOver, searchWeb, sourceInfo, type Hit } from "./search.ts";
import { bare, readPage, visible, webAddress, WebError, type Rules, type WebOptions } from "./web.ts";

export interface WebDeps {
  /** Today's policy for the role that asks: it may have been tightened since the plan was confirmed. */
  policy(role: string): WebPolicy;
  search(): SearchSource | undefined;
  /** Told, before each request, which host is contacted (never the address). */
  contact(sessionId: string, host: string, policy: string): void;
  env?: Record<string, string | undefined>;
  /** Test seams of web.ts. */
  net?: Pick<WebOptions, "resolve" | "dial" | "maxMs" | "maxBytes">;
}
const SEARCH = "search:";
const MAX_QUERY = 200;
/** Ends the reason of a failure that every further search would meet. */
const NO_MORE = "; no more searches in this research: read the named pages";

export function makeWeb(d: WebDeps & { store: BenchStore }, sessionId: string, plan: PlanContent) {
  const robots = new Map<string, Rules>();
  const policyNow = (): WebPolicy => d.policy(plan.askedBy ?? plan.role);
  const known = (): WebRow[] => d.store.webPages(sessionId);
  const options = (signal: AbortSignal, hosts: (host: string) => boolean): WebOptions => {
    const policy = policyNow();
    if (!plan.web.allowed) throw new WebError("the web is not part of this plan");
    if (!policy.allow) throw new WebError(`reading the web is no longer allowed (${policy.policy})`);
    return { ...d.net, signal, allowed: hosts, contact: (host) => d.contact(sessionId, host, policy.policy) };
  };
  const inPlan = (host: string): boolean => hostAllowed(policyNow().hosts, host) && (plan.web.hosts.includes(host) || (plan.web.searchHost !== undefined && hostAllowed(plan.web.resultHosts ?? [], host)));

  /** How far `address` is from what a person or the search source gave: 0 for those. Null: nothing read so far names it. */
  function depthOf(address: string): number | null {
    if (plan.web.addresses.includes(address)) return 0;
    const from = known().filter((p) => p.links.includes(address)).map((p) => p.depth + 1);
    return from.length > 0 ? Math.min(...from) : null;
  }
  async function read(text: string, signal: AbortSignal): Promise<WebRow> {
    const { href } = webAddress(text);
    const seen = known().find((p) => p.address === href || p.finalAddress === href);
    if (seen?.refused) throw new WebError(seen.refused);
    if (seen) return seen;
    const o = options(signal, inPlan);
    const depth = depthOf(href);
    if (depth === null) throw new WebError("it is not an address you were given, nor a link in a page you have read");
    if (depth > plan.web.linkDepth) throw new WebError(`it is more than ${plan.web.linkDepth} link${plan.web.linkDepth === 1 ? "" : "s"} away from what the plan names`);
    if (d.store.ownWebPages(sessionId).filter((p) => !p.address.startsWith(SEARCH)).length >= plan.web.maxPages) throw new WebError(`the plan allows ${plan.web.maxPages} pages`);
    try {
      const page = await readPage(href, o, robots);
      const row = d.store.addWebPage({ sessionId, address: href, finalAddress: page.address, depth, title: page.title, text: page.text, links: page.links });
      // a copy its owner can open: text only, since opening the page itself would run it and call the site again. The bytes are beside it, as they came.
      const dir = join(d.store.dir, "web");
      mkdirSync(dir, { recursive: true, mode: 0o700 });
      writeFileSync(join(dir, `${row.id}.txt`), `${page.address}\nread ${new Date(row.readAt).toISOString()}\n\n${page.title ? `${page.title}\n\n` : ""}${page.text}\n`, { mode: 0o600 });
      writeFileSync(join(dir, `${row.id}.original`), page.bytes, { mode: 0o600 });
      return row;
    } catch (e) {
      if (e instanceof WebError) d.store.addWebPage({ sessionId, address: href, finalAddress: href, depth, title: "", text: "", links: [], refused: e.message }); // not asked again
      throw e;
    }
  }
  /** Results of the configured search source, as "title — address" lines. */
  async function search(query: string, signal: AbortSignal): Promise<string> {
    const q = query.replace(/\s+/g, " ").trim();
    const source = d.search();
    if (!source || plan.web.searchHost !== sourceInfo(source).host) throw new WebError("this plan has no search source: use read-web with an address");
    if (!policyNow().search) throw new WebError("searching the web is no longer allowed");
    if (q === "" || q.length > MAX_QUERY) throw new WebError(`a search has 1 to ${MAX_QUERY} characters`);
    if (findSecretLike(q)) throw new WebError("the search words look like a secret");
    const asked = d.store.ownWebPages(sessionId).filter((p) => p.address.startsWith(SEARCH)); // a restart uses the answer again; a follow-up asks again (r59 R17)
    const seen = asked.find((p) => p.address === SEARCH + q);
    if (seen?.refused) throw new WebError(seen.refused);
    if (seen) return seen.text;
    const over = asked.find((p) => p.refused?.endsWith(NO_MORE));
    if (over) throw new WebError(over.refused!);
    const most = plan.web.search?.max ?? plan.web.maxPages;
    if (d.store.searched(sessionId).length >= most) throw new WebError(`the plan allows ${most} searches`);
    const key = source.credentialEnv ? (d.env ?? process.env)[source.credentialEnv]?.trim() : undefined;
    if (source.credentialEnv && !key) throw new WebError(`the search source's key is not set on this machine (${source.credentialEnv})`);
    const o = options(signal, (h) => h === plan.web.searchHost);
    const perMonth = source.perMonth ?? SEARCHES_PER_MONTH;
    if (!d.store.beginSearch(sessionId, q, perMonth, sourceInfo(source).usdEach ?? 0)) throw new WebError(`this month's ${perMonth} searches are used up`);
    let hits: Hit[];
    try {
      hits = await searchWeb(source, q, plan.web.resultHosts ?? [], key, o);
    } catch (e) {
      if (e instanceof WebError) {
        const why = e instanceof SearchOver ? `${e.message}${NO_MORE}` : e.message;
        d.store.addWebPage({ sessionId, address: SEARCH + q, finalAddress: SEARCH + q, depth: -1, title: "", text: "", links: [], refused: why });
        throw new WebError(why);
      }
      throw e;
    }
    const results = hits.flatMap((h) => {
      try {
        const u = webAddress(h.url);
        return inPlan(bare(u.hostname)) ? [{ href: u.href, title: visible(h.title).replace(/\s+/g, " ").slice(0, 150) }] : [];
      } catch { return []; }
    });
    const text = results.length === 0 ? "nothing was found that this plan may read" : results.map((r) => `${r.title ? `${r.title} — ` : ""}${r.href}`).join("\n");
    d.store.addWebPage({ sessionId, address: SEARCH + q, finalAddress: SEARCH + q, depth: -1, title: "", text, links: results.map((r) => r.href) });
    return text;
  }
  return { read, search, page: (id: string): WebRow | undefined => known().find((p) => p.id === id && !p.refused && !p.address.startsWith(SEARCH)) };
}
