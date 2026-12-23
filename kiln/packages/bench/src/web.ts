// r34 T042 (FR-034, FR-035, research.md R6): the only file in KILN that reads the web. It fetches one address, for a caller that says which hosts are allowed.
//   · a name is resolved ONCE, every address it has must be public, and the connection goes to that checked address: a second lookup cannot change it;
//   · redirects are followed by hand, each checked like the first;
//   · no cookies, sign-in, scripts or referrer; one generic User-Agent; `robots.txt` is honoured, and a refusal by the site is reported, never worked around;
//   · size, time and type are limited while reading, not afterwards.
import { lookup } from "node:dns";
import http from "node:http";
import https from "node:https";
import { BlockList, isIP } from "node:net";

export class WebError extends Error { override name = "WebError"; }
export const USER_AGENT = "KILN-research";
const MAX_BYTES = 5 * 1024 * 1024;
const MAX_MS = 20_000;
const MAX_REDIRECTS = 5;
const MAX_URL = 2048;

const closed = new BlockList();
for (const [net, bits] of [["0.0.0.0", 8], ["10.0.0.0", 8], ["100.64.0.0", 10], ["127.0.0.0", 8], ["169.254.0.0", 16], ["172.16.0.0", 12], ["192.0.0.0", 24], ["192.0.2.0", 24], ["192.88.99.0", 24], ["192.168.0.0", 16], ["198.18.0.0", 15], ["198.51.100.0", 24], ["203.0.113.0", 24], ["224.0.0.0", 4], ["240.0.0.0", 4]] as const) closed.addSubnet(net, bits, "ipv4");
for (const [net, bits] of [["2001::", 23], ["2001:db8::", 32], ["2002::", 16], ["3fff::", 20]] as const) closed.addSubnet(net, bits, "ipv6");
const globalV6 = new BlockList();
globalV6.addSubnet("2000::", 3, "ipv6"); // everything else in IPv6 is local, mapped, translated or reserved
/** Only an address of the public internet. Anything not recognised is not public. */
export function isPublicAddress(address: string): boolean {
  const family = isIP(address);
  if (family === 4) return !closed.check(address, "ipv4");
  return family === 6 && !address.includes("%") && globalV6.check(address, "ipv6") && !closed.check(address, "ipv6");
}

/** An address as KILN compares it: http or https on its own port, without a sign-in or a fragment. Throws with the reason. */
export function webAddress(text: string, base?: string): URL {
  let url: URL;
  try { url = new URL(text, base); } catch { throw new WebError("it is not a web address"); }
  if (url.protocol !== "http:" && url.protocol !== "https:") throw new WebError("only http and https are read");
  if (url.username !== "" || url.password !== "") throw new WebError("an address with a sign-in is not read");
  if (url.port !== "") throw new WebError("only the standard ports are read");
  const host = bare(url.hostname);
  if ((isIP(host) !== 0 && !isPublicAddress(host)) || /(^|\.)localhost\.?$/i.test(host)) throw new WebError("it is on this machine or a private network");
  url.hash = "";
  if (url.href.length > MAX_URL) throw new WebError("the address is too long");
  return url;
}
/** A host name without the brackets an IPv6 address has in a URL. */
export const bare = (hostname: string): string => hostname.replace(/^\[|\]$/g, "");

export interface WebOptions {
  /** Asked for every host before it is contacted, redirects included. */
  allowed(host: string): boolean;
  /** Told before every request leaves. */
  contact?(host: string): void;
  signal?: AbortSignal;
  /** Test seams: how a name is resolved, and where a CHECKED address is really connected to. */
  resolve?(host: string): Promise<string[]>;
  dial?(address: string, port: number): { host: string; port: number; /** Without TLS, for a test's own server. */ plain?: boolean };
  maxBytes?: number;
  maxMs?: number;
}
export interface WebPage { address: string; type: string; bytes: Buffer; title: string; text: string; links: string[] }

const system = (host: string): Promise<string[]> => new Promise((done, fail) => lookup(host, { all: true, verbatim: true }, (e, found) => (e ? fail(new WebError("the name could not be found")) : done(found.map((f) => f.address)))));

interface Answer { status: number; headers: http.IncomingHttpHeaders; bytes: Buffer }
/** One request to one checked address. A redirect is returned, not followed. */
async function request(url: URL, o: WebOptions, signal: AbortSignal, headers: Record<string, string>, wantBody: (h: http.IncomingHttpHeaders) => void, body?: string): Promise<Answer> {
  const host = bare(url.hostname);
  if (!o.allowed(host)) throw new WebError(`${host} is not in the plan`);
  const found = isIP(host) ? [host] : await abortable((o.resolve ?? system)(host), signal);
  if (found.length === 0) throw new WebError("the name could not be found");
  if (!found.every(isPublicAddress)) throw new WebError("it is on this machine or a private network");
  o.contact?.(host);
  const to = (o.dial ?? ((address: string, port: number): ReturnType<NonNullable<WebOptions["dial"]>> => ({ host: address, port })))(found[0], url.protocol === "https:" ? 443 : 80);
  const secure = url.protocol === "https:" && !to.plain;
  return new Promise((done, fail) => {
    const req = (secure ? https : http).request({
      host: to.host, port: to.port, path: url.pathname + url.search, method: body === undefined ? "GET" : "POST", signal, agent: false, setHost: false, insecureHTTPParser: false,
      headers: { host: url.host, "user-agent": USER_AGENT, accept: "text/html, text/*;q=0.9, application/json;q=0.8", "accept-encoding": "identity", connection: "close", ...headers },
      ...(secure ? { servername: isIP(host) ? "" : host, rejectUnauthorized: true } : {}),
    }, (res) => {
      const status = res.statusCode ?? 0;
      const end = (bytes: Buffer): void => { done({ status, headers: res.headers, bytes }); };
      const stop = (e: Error): void => { res.destroy(); fail(e); };
      res.on("error", fail);
      if (status !== 200) { res.destroy(); return end(Buffer.alloc(0)); }
      try { wantBody(res.headers); } catch (e) { return stop(e as Error); }
      const max = o.maxBytes ?? MAX_BYTES;
      const parts: Buffer[] = [];
      let size = 0;
      res.on("data", (d: Buffer) => { size += d.length; if (size > max) stop(new WebError("it is too large")); else parts.push(d); });
      res.on("end", () => (res.complete ? end(Buffer.concat(parts)) : fail(new WebError("the page ended too early"))));
    });
    req.on("error", fail);
    req.end(body);
  });
}
function abortable<T>(p: Promise<T>, signal: AbortSignal): Promise<T> {
  return new Promise((done, fail) => {
    if (signal.aborted) return fail(signal.reason);
    signal.addEventListener("abort", () => fail(signal.reason), { once: true });
    p.then(done, fail);
  });
}
const REFUSED: Record<number, string> = { 401: "the site asks for a sign-in", 403: "the site refused", 404: "there is no such page", 410: "the page is gone", 429: "the site asks to slow down" };
const isRedirect = (status: number): boolean => [301, 302, 303, 307, 308].includes(status);

/** Runs with one time limit over everything it does, and turns every failure into words that carry nothing from the site. */
async function limited<T>(o: WebOptions, run: (signal: AbortSignal) => Promise<T>): Promise<T> {
  const timeout = AbortSignal.timeout(o.maxMs ?? MAX_MS);
  try {
    return await run(o.signal ? AbortSignal.any([o.signal, timeout]) : timeout);
  } catch (e) {
    if (o.signal?.aborted) throw o.signal.reason; // the caller stopped it: not the site's failure
    if (e instanceof WebError) throw e;
    throw new WebError(timeout.aborted ? "it took too long" : "it could not be reached");
  }
}

const readable = (h: http.IncomingHttpHeaders): void => {
  const type = typeOf(h);
  if (!/^text\/|^application\/(xhtml\+xml|json)$/.test(type)) throw new WebError(`it is not a text page (${/^[\w.+-]+\/[\w.+-]+$/.test(type) ? type : "unknown type"})`);
  if (h["content-encoding"] && h["content-encoding"].toLowerCase() !== "identity") throw new WebError("the site sent it compressed, which was not asked for");
};
const typeOf = (h: http.IncomingHttpHeaders): string => (h["content-type"] ?? "").split(";")[0].trim().toLowerCase();

/** Reads one page. `robots` remembers each site's rules for as long as the caller keeps it. */
export function readPage(address: string, o: WebOptions, robots: Map<string, Rules> = new Map()): Promise<WebPage> {
  return limited(o, async (signal) => {
    let url = webAddress(address);
    for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
      let rules = robots.get(url.origin);
      if (!rules) robots.set(url.origin, (rules = await robotsOf(url, o, signal)));
      if (!mayRead(rules, url.pathname + url.search)) throw new WebError("the site asks programs not to read it (robots.txt)");
      const a = await request(url, o, signal, {}, readable);
      if (isRedirect(a.status) && a.headers.location) {
        const next = webAddress(a.headers.location, url.href);
        if (!o.allowed(bare(next.hostname))) throw new WebError(`it leads to ${bare(next.hostname)}, which is not in the plan`);
        url = next;
        continue;
      }
      if (a.status !== 200) throw new WebError(REFUSED[a.status] ?? `the site answered ${a.status}`);
      const raw = visible(decode(a.bytes, a.headers["content-type"] ?? ""));
      const page = /html/.test(typeOf(a.headers)) ? fromHtml(raw, url.href) : { title: "", text: raw, links: [] as string[] };
      return { address: url.href, type: typeOf(a.headers), bytes: a.bytes, title: page.title, text: page.text, links: linksIn([...page.links, ...(page.text.match(/https?:\/\/[^\s<>"'`)\]}]+/g) ?? []).filter((l) => l.length <= MAX_URL).map((l) => l.replace(/[.,;:!?]+$/, ""))], url.href) };
    }
    throw new WebError("it redirects too often");
  });
}

/** One request to the search source the workshop configured. Never redirected: its key would go along. */
export function askSearch(endpoint: string, param: string, query: string, key: { header: string; value: string } | null, o: WebOptions): Promise<unknown> {
  return limited(o, async (signal) => {
    const url = webAddress(endpoint);
    if (url.protocol !== "https:" && !o.dial) throw new WebError("a search source must be https");
    url.searchParams.set(param, query);
    const a = await request(url, o, signal, { accept: "application/json", ...(key ? { [key.header]: key.value } : {}) }, readable);
    if (a.status !== 200) throw new WebError(isRedirect(a.status) ? "the search source redirects" : (REFUSED[a.status] ?? `the search source answered ${a.status}`));
    try { return JSON.parse(a.bytes.toString("utf8")) as unknown; } catch { throw new WebError("the search source did not answer with JSON"); }
  });
}

/** r59 T043 (R16): one JSON request, under the same rules as a page: https, a checked public address, limits on size and time, and never a redirect, since the key would go along. What the site answered
 * to a refused request is not read. */
export function postJson(address: string, body: unknown, headers: Record<string, string>, o: WebOptions): Promise<{ status: number; value?: unknown }> {
  return limited(o, async (signal) => {
    const url = webAddress(address);
    if (url.protocol !== "https:") throw new WebError("it must be https");
    const text = JSON.stringify(body);
    const a = await request(url, o, signal, { accept: "application/json", "content-type": "application/json", "content-length": String(Buffer.byteLength(text)), ...headers }, readable, text);
    if (a.status !== 200) return { status: a.status };
    try { return { status: 200, value: JSON.parse(a.bytes.toString("utf8")) as unknown }; } catch { return { status: 200 }; }
  });
}

// ── robots.txt ──────────────────────────────────────────────────────────────
export type Rules = { allow: boolean; pattern: string }[] | "closed";
async function robotsOf(page: URL, o: WebOptions, signal: AbortSignal): Promise<Rules> {
  let url = new URL("/robots.txt", page);
  for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
    let text = "";
    const a = await request(url, { ...o, maxBytes: 512 * 1024 }, signal, {}, () => {});
    if (isRedirect(a.status) && a.headers.location) {
      const next = webAddress(a.headers.location, url.href);
      if (!o.allowed(bare(next.hostname))) return "closed"; // its rules cannot be read, so the site is left alone
      url = next;
      continue;
    }
    if (a.status >= 500 || a.status === 429) return "closed";
    if (a.status === 200) text = a.bytes.toString("utf8");
    return parseRobots(text);
  }
  return "closed";
}
/** The rules of the group that names KILN, else of `*`. */
export function parseRobots(text: string): Exclude<Rules, "closed"> {
  const groups: { agents: string[]; rules: { allow: boolean; pattern: string }[] }[] = [];
  let open = false; // still naming agents
  for (const line of text.split(/\r\n|\r|\n/)) {
    const m = /^\s*([a-z-]+)\s*:\s*([^#]*)/i.exec(line);
    if (!m) continue;
    const [key, value] = [m[1].toLowerCase(), m[2].trim()];
    if (key === "user-agent") {
      if (!open) groups.push({ agents: [], rules: [] });
      groups.at(-1)!.agents.push(value.toLowerCase());
      open = true;
    } else if (key === "allow" || key === "disallow") {
      open = false;
      if (value !== "") groups.at(-1)?.rules.push({ allow: key === "allow", pattern: value });
    }
  }
  const named = groups.filter((g) => g.agents.includes(USER_AGENT.toLowerCase()));
  return (named.length > 0 ? named : groups.filter((g) => g.agents.includes("*"))).flatMap((g) => g.rules);
}
/** The longest rule that matches decides; with two equally long, the permitting one. */
export function mayRead(rules: Rules, path: string): boolean {
  if (rules === "closed") return false;
  const best = rules.filter((r) => matches(r.pattern, path)).sort((a, b) => b.pattern.length - a.pattern.length || Number(b.allow) - Number(a.allow))[0];
  return best?.allow ?? true;
}
function matches(pattern: string, path: string): boolean {
  const end = pattern.endsWith("$");
  const parts = (end ? pattern.slice(0, -1) : pattern).split("*");
  if (!path.startsWith(parts[0])) return false;
  let at = parts[0].length;
  for (const [i, part] of parts.slice(1).entries()) {
    const last = end && i === parts.length - 2;
    const found = last ? (path.length - part.length >= at && path.endsWith(part) ? path.length - part.length : -1) : path.indexOf(part, at);
    if (found < 0) return false;
    at = found + part.length;
  }
  return !end || at === path.length;
}

/** Without what a terminal would obey (escape sequences) or what hides or reorders text. Every line end becomes "\n". */
export const visible = (s: string): string => s.replace(/\r\n?/g, "\n").replace(/[\x00-\x08\x0b-\x1f\x7f-\x9f\u200b\u200e\u200f\u202a-\u202e\u2060-\u2069\ufeff]/g, "");
/** Not `/[ \t]+$/`: on a long run of spaces inside a line that takes the square of its length. */
function withoutEnd(l: string): string {
  let end = l.length;
  while (end > 0 && (l[end - 1] === " " || l[end - 1] === "\t")) end--;
  return l.slice(0, end);
}

// ── text ────────────────────────────────────────────────────────────────────
function decode(bytes: Buffer, contentType: string): string {
  const name = /charset\s*=\s*["']?([\w-]+)/i.exec(contentType)?.[1] ?? /<meta[^>]{0,200}charset\s*=\s*["']?([\w-]+)/i.exec(bytes.subarray(0, 2048).toString("latin1"))?.[1] ?? "utf-8";
  try { return new TextDecoder(name).decode(bytes); } catch { return new TextDecoder().decode(bytes); }
}
const NAMED: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ", ndash: "–", mdash: "—", hellip: "…", lsquo: "‘", rsquo: "’", ldquo: "“", rdquo: "”", copy: "©", reg: "®", trade: "™", times: "×", middot: "·", bull: "•", rarr: "→", larr: "←", laquo: "«", raquo: "»", euro: "€", deg: "°" };
const unescape = (s: string): string => s.replace(/&(?:#x([0-9a-f]{1,6})|#(\d{1,7})|([a-z]{2,8}));/gi, (all, hex?: string, dec?: string, name?: string) => {
  if (name) return NAMED[name.toLowerCase()] ?? all;
  const n = hex ? parseInt(hex, 16) : Number(dec);
  return n > 0 && n <= 0x10ffff && !(n >= 0xd800 && n <= 0xdfff) ? visible(String.fromCodePoint(n)) : "";
});
const HIDDEN = new Set(["script", "style", "noscript", "template", "svg", "iframe", "textarea", "select", "object"]);
const LINES = new Set(["p", "div", "br", "hr", "tr", "table", "ul", "ol", "dl", "dt", "dd", "section", "article", "header", "footer", "main", "aside", "nav", "blockquote", "figure", "figcaption", "form", "details", "summary"]);

/** The words of a page and the addresses it links to. One pass, so a hostile page costs no more than its size. Nothing in it is run. */
export function fromHtml(html: string, base: string): { title: string; text: string; links: string[] } {
  const lower = html.replace(/[A-Z]/g, (c) => c.toLowerCase()); // not toLowerCase(): it can change the length
  const links: string[] = [];
  let [out, title, at, pre] = ["", "", 0, 0];
  const add = (s: string): void => { out += pre > 0 ? unescape(s) : unescape(s).replace(/\s+/g, " "); };
  while (at < html.length) {
    const open = html.indexOf("<", at);
    if (open < 0) { add(html.slice(at)); break; }
    if (open > at) add(html.slice(at, open));
    if (html.startsWith("<!--", open)) { const end = html.indexOf("-->", open + 4); if (end < 0) break; at = end + 3; continue; }
    if (!/[a-z/!?]/i.test(html[open + 1] ?? "")) { add("<"); at = open + 1; continue; }
    let close = open + 1; // the end of the tag, skipping ">" inside a quoted value
    for (let quote = ""; close < html.length && (quote !== "" || html[close] !== ">"); close++) { const c = html[close]; if (quote) { if (c === quote) quote = ""; } else if ((c === '"' || c === "'") && html[close - 1] === "=") quote = c; }
    if (close >= html.length) break;
    const tag = html.slice(open + 1, close);
    const name = /^\/?([a-z][a-z0-9-]*)/i.exec(tag)?.[1].toLowerCase() ?? "";
    const closing = tag.startsWith("/");
    at = close + 1;
    if (!closing && (HIDDEN.has(name) || name === "title")) {
      const end = lower.indexOf(`</${name}`, at);
      if (name === "title" && end >= 0 && title === "") title = unescape(html.slice(at, end)).replace(/\s+/g, " ").trim();
      if (end < 0) break;
      const after = html.indexOf(">", end);
      if (after < 0) break;
      at = after + 1;
      continue;
    }
    if (name === "pre") { pre = Math.max(0, pre + (closing ? -1 : 1)); out += "\n"; }
    else if (/^h[1-6]$/.test(name)) out += closing ? "\n" : `\n\n${"#".repeat(Number(name[1]))} `;
    else if (name === "li") out += closing ? "" : "\n- ";
    else if (name === "td" || name === "th") out += closing ? " | " : "";
    else if (LINES.has(name)) out += "\n";
    else if (name === "a" && !closing) { const href = /\shref\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'>]+))/i.exec(tag); if (href) links.push(unescape(href[1] ?? href[2] ?? href[3]).trim()); }
  }
  const text = out.split("\n").map((l) => withoutEnd(l).replace(/^ (?=\S)/, "")).join("\n").replace(/\n{3,}/g, "\n\n").trim();
  return { title, text, links: linksIn(links, base) };
}
function linksIn(links: string[], base: string): string[] {
  const out = new Set<string>();
  for (const l of links) { if (out.size >= 2000) break; try { out.add(webAddress(l, base).href); } catch { /* not something KILN would read */ } }
  return [...out];
}
