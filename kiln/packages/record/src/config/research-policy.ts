// r34 T006 (data-model.md §6, research.md R7): what a factory's policy allows research to do — reading the web, daily caps, per-research limits, the search source and
// how soon a page is due a fresh look. Pure; shape faults are found by `schema.ts` through the two `check…` functions here, and the readers below assume a checked tree but
// still fail CLOSED on a value they do not recognise.
import type { FactoryFile, ParsedConfig } from "./read.ts";

export type PolicyFault = (code: string, file: string, detail: string) => void;
const EGRESS_FILE = "policies/egress.yaml";
const RESEARCH_FILE = "policies/research.yaml";
const isMap = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
const positive = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v) && v > 0;
/** `*`, a host name, or `*.` and a host name. No scheme, port or path. */
const HOST = /^(\*|(\*\.)?[a-z0-9]([a-z0-9-]*[a-z0-9])?(\.[a-z0-9]([a-z0-9-]*[a-z0-9])?)*)$/;

/** True when every host `inner` matches is also matched by `outer`. */
function covers(outer: string, inner: string): boolean {
  if (outer === "*" || outer === inner) return true;
  return outer.startsWith("*.") && inner.replace(/^\*\./, "").endsWith(outer.slice(1)) && inner !== "*";
}
/** Whether a host name is allowed by a list of patterns. `*.example.com` does not match `example.com` itself. */
export const hostAllowed = (hosts: readonly string[], host: string): boolean => hosts.some((p) => covers(p, host.toLowerCase().replace(/\.$/, "")));

/** r59 (R9): whom a permission is for. No list: every role. A list that cannot be read is for nobody. */
export const permits = (roles: unknown, role: string | undefined): boolean => roles === undefined || (Array.isArray(roles) && role !== undefined && roles.includes(role));
/** r59: a `roles` list must name at least one role, and only roles there are. */
export const rolesFault = (roles: unknown, known: { has(role: string): boolean }): string | null =>
  roles === undefined || (Array.isArray(roles) && roles.length > 0 && roles.every((r) => typeof r === "string" && known.has(r))) ? null : `must be a non-empty list of this configuration's roles, got ${JSON.stringify(roles)}`;

function webOf(egress: unknown): { allow: boolean; hosts: string[]; roles: unknown; search: boolean } | null {
  const web = isMap(egress) ? egress.web : undefined;
  if (!isMap(web)) return null;
  return { allow: web.allow === true, roles: web.roles, search: web.search === undefined || web.search === true, hosts: web.hosts === undefined ? ["*"] : Array.isArray(web.hosts) ? web.hosts.filter((h): h is string => typeof h === "string" && HOST.test(h)) : [] };
}

function checkWeb(file: string, web: unknown, fault: PolicyFault): void {
  if (!isMap(web) || typeof web.allow !== "boolean") return fault("egress-web-invalid", file, `"web" must be a mapping with a boolean "allow", got ${JSON.stringify(web)}`);
  if (web.hosts !== undefined && !(Array.isArray(web.hosts) && web.hosts.length > 0 && web.hosts.every((h) => typeof h === "string" && HOST.test(h)))) {
    fault("egress-web-invalid", file, `"web.hosts" must be a non-empty list of lower-case host names ("example.com", "*.example.com" or "*"), got ${JSON.stringify(web.hosts)}`);
  }
  if (web.search !== undefined && typeof web.search !== "boolean") fault("egress-web-invalid", file, `"web.search" must be true or false, got ${JSON.stringify(web.search)}`);
}

/** The workshop's floor in `policies/egress.yaml`. */
export function checkWebFloor(floor: unknown, fault: PolicyFault): void {
  if (!isMap(floor) || floor.web === undefined) return;
  checkWeb(EGRESS_FILE, floor.web, fault);
  if (isMap(floor.web) && floor.web.roles !== undefined) fault("egress-web-invalid", EGRESS_FILE, 'the workshop\'s floor is for every role: "web.roles" belongs in a factory\'s own file');
}
/** One factory's `egress.web`, against that floor. */
export function checkFactoryWeb(name: string, f: FactoryFile, floor: unknown, known: { has(role: string): boolean }, fault: PolicyFault): void {
  if (!isMap(f.egress) || f.egress.web === undefined) return;
  checkWeb(f.file, f.egress.web, fault);
  const who = isMap(f.egress.web) ? rolesFault(f.egress.web.roles, known) : null;
  if (who) fault("egress-web-invalid", f.file, `"web.roles" ${who}`);
  const own = webOf(f.egress);
  const top = webOf(floor);
  if (!own?.allow || !top) return;
  if (!top.allow) return fault("factory-looser-than-workshop-floor", f.file, `factory "${name}" allows web reading, which ${EGRESS_FILE} forbids`);
  if (isMap(f.egress.web) && f.egress.web.search === true && !top.search) fault("factory-looser-than-workshop-floor", f.file, `factory "${name}" allows searching the web, which ${EGRESS_FILE} forbids`);
  for (const h of own.hosts) if (!top.hosts.some((t) => covers(t, h))) fault("factory-looser-than-workshop-floor", f.file, `factory "${name}" allows web host "${h}", which ${EGRESS_FILE} does not`);
}

export interface WebPolicy {
  allow: boolean;
  hosts: string[];
  /** r59: whether a search source may be asked too, where the workshop has one. */
  search: boolean;
  /** Which setting decided it — what a plan and a `bench.web-read` event name. */
  policy: string;
}
/** Off unless this factory's own file turns it on for this role, the floor permits it, and the factory is not local-only (FR-034; r59 R9). */
export function webPolicyFor(parsed: ParsedConfig, factoryId: string, role?: string): WebPolicy {
  const no = (policy: string): WebPolicy => ({ allow: false, hosts: [], search: false, policy });
  const top = webOf(parsed.policies?.egress);
  if (top && !top.allow) return no(`${EGRESS_FILE}: web`);
  const f = parsed.factories.get(factoryId);
  if (!f || (f.profile !== "hybrid" && f.profile !== "remote-first")) return no("profile: local-only");
  const own = webOf(f.egress);
  if (!own?.allow) return no(`${f.file}: egress.web`);
  if (!permits(own.roles, role)) return no(`${f.file}: egress.web.roles`);
  return { allow: true, search: own.search && (top?.search ?? true), hosts: top ? own.hosts.filter((h) => top.hosts.some((t) => covers(t, h))) : own.hosts, policy: `${f.file}: egress.web` };
}

/** r59 T044 (R16): Parallel, by name. Its address is fixed in the code (`bench/src/search.ts`): no setting can send the key elsewhere. */
export interface NamedSearch { provider: "parallel"; credentialEnv: string; /** Searches in one month, over everything on this machine. */ perMonth?: number }
/** r59 T047 (FR-050, R18): what a person chose for research on the web in one factory. */
export type WebChoice = "off" | "named" | "search";
export const WEB_ROLES = ["concept-maker", "researcher"];
/** Whether a person has chosen: the factory's file says that nothing leaves, or what may. */
export const webChosen = (f: FactoryFile | undefined): boolean => f !== undefined && (f.profile === "local-only" || (isMap(f.egress) && f.egress.web !== undefined));
/** The factory's settings with that choice. Only the web part and, where it must, the profile change. */
export function withWebChoice(parsed: ParsedConfig, f: FactoryFile | undefined, choice: WebChoice): Pick<FactoryFile, "profile" | "egress" | "budget" | "tierOverrides"> {
  const keep = { budget: f?.budget, tierOverrides: f?.tierOverrides };
  const open = f?.profile === "hybrid" || f?.profile === "remote-first";
  if (choice === "off" && !open) return { profile: "local-only", egress: undefined, ...keep };
  const egress = isMap(f?.egress) ? f.egress : {};
  const hosts = [webOf(egress)?.hosts, webOf(parsed.policies?.egress)?.hosts].find((h) => h !== undefined && h.length > 0) ?? ["*"];
  return { profile: open ? f!.profile : "hybrid", egress: { rules: [], ...egress, web: choice === "off" ? { allow: false } : { allow: true, hosts, roles: WEB_ROLES, search: choice === "search" } }, ...keep };
}

export type SearchSource = NamedSearch | EndpointSearch;
/** r34's own form: any source that answers a GET with JSON. */
export interface EndpointSearch {
  provider?: undefined;
  perMonth?: number;
  endpoint: string;
  queryParam: string;
  results: string;
  urlField: string;
  titleField?: string;
  /** The NAME of the environment variable that holds the key; never the key. */
  credentialEnv?: string;
  /** The header that carries the key as it is. Default: `Authorization: Bearer <key>`. */
  credentialHeader?: string;
}
export interface ResearchPolicy {
  caps: { minutesPerPersonPerDay?: number; usdPerPersonPerDay?: number };
  limits: { maxPages: number; linkDepth: number };
  search?: SearchSource;
  /** r59 (R18): a person accepted that new factories start with search. */
  searchByDefault: boolean;
  reviewAfterDays: { exploratory: number; validated: number };
}
const ENV_REF = /^env:([A-Za-z_][A-Za-z0-9_]*)$/;
export const SEARCHES_PER_MONTH = 1000;
const PARALLEL_KEY = "PARALLEL_API_KEY";
const onOff = (v: unknown): boolean => v === true || v === false || v === "on" || v === "off"; // YAML 1.1 reads `on` as true, 1.2 as a word
const filled = (v: unknown): v is string => typeof v === "string" && v.trim() !== "";
function httpsUrl(v: unknown): boolean {
  try {
    const u = new URL(String(v));
    return u.protocol === "https:" && u.username === "" && u.password === "";
  } catch {
    return false;
  }
}

export function checkResearchPolicy(r: unknown, fault: PolicyFault): void {
  if (r === undefined || r === null) return;
  const bad = (what: string, got: unknown): void => fault("research-policy-invalid", RESEARCH_FILE, `${what}, got ${JSON.stringify(got)}`);
  if (!isMap(r)) return bad("must be a mapping", r);
  const groups: Record<string, string[]> = { caps: ["minutes_per_person_per_day", "usd_per_person_per_day"], limits: ["max_pages", "link_depth"], review_after_days: ["exploratory", "validated"] };
  for (const key of Object.keys(r)) if (!(key in groups) && key !== "search") bad(`has an unknown key "${key}"`, "(not shown)"); // it may be a key someone pasted
  for (const [group, keys] of Object.entries(groups)) {
    const g = r[group];
    if (g === undefined) continue;
    if (!isMap(g)) { bad(`"${group}" must be a mapping`, g); continue; }
    for (const [k, v] of Object.entries(g)) {
      if (!keys.includes(k)) bad(`"${group}" has an unknown key "${k}"`, "(not shown)");
      else if (k === "link_depth" ? !(Number.isInteger(v) && (v as number) >= 0) : k === "max_pages" ? !(Number.isInteger(v) && positive(v)) : !positive(v)) bad(`"${group}.${k}" must be a ${k === "link_depth" ? "whole number, 0 or more" : k === "max_pages" ? "positive whole number" : "positive number"}`, v);
    }
  }
  const s = r.search;
  if (s === undefined) return;
  if (!isMap(s)) return bad('"search" must be a mapping', s);
  if (s.default !== undefined && !onOff(s.default)) bad('"search.default" must be on or off', "(not shown)");
  if (s.searches_per_month !== undefined && !(Number.isInteger(s.searches_per_month) && positive(s.searches_per_month))) bad('"search.searches_per_month" must be a positive whole number', "(not shown)");
  if (s.provider !== undefined) {
    if (s.provider !== "parallel") bad('"search.provider" must be "parallel"', "(not shown)");
    for (const k of Object.keys(s)) if (!["provider", "default", "credentials", "searches_per_month"].includes(k)) bad(`"search.${k}" cannot stand beside "search.provider", whose address and form are fixed`, "(not shown)");
  } else if (!httpsUrl(s.endpoint)) bad('"search.endpoint" must be an https address without credentials', "(not shown)");
  if (s.provider === undefined) for (const k of ["query_param", "results", "url_field"]) if (!filled(s[k])) bad(`"search.${k}" must be a non-empty string`, s[k]);
  if (s.title_field !== undefined && !filled(s.title_field)) bad('"search.title_field" must be a non-empty string', s.title_field);
  if (s.credential_header !== undefined && !(typeof s.credential_header === "string" && /^(authorization|x-[a-z0-9-]+)$/i.test(s.credential_header))) bad('"search.credential_header" must be "authorization" or a name that begins with "x-"', s.credential_header);
  // the value itself is never repeated: it may be the key someone pasted by mistake
  if (s.credentials !== undefined && !(typeof s.credentials === "string" && ENV_REF.test(s.credentials))) bad('"search.credentials" must be a reference such as "env:SEARCH_KEY", never the key itself', "(not shown)");
}

/** The policy in force, with defaults for everything left out: no caps, 10 pages, link depth 1, no search source, 30 and 180 days. */
export function researchPolicy(parsed: ParsedConfig): ResearchPolicy {
  const r = isMap(parsed.policies?.research) ? parsed.policies.research : {};
  const of = (g: string): Record<string, unknown> => (isMap(r[g]) ? (r[g] as Record<string, unknown>) : {});
  const [caps, limits, review, s] = [of("caps"), of("limits"), of("review_after_days"), of("search")];
  const env = typeof s.credentials === "string" ? ENV_REF.exec(s.credentials)?.[1] : undefined;
  const perMonth = Number.isInteger(s.searches_per_month) && positive(s.searches_per_month) ? s.searches_per_month : SEARCHES_PER_MONTH;
  const keyUsable = s.credentials === undefined || env !== undefined;
  const named = s.provider === "parallel" && s.endpoint === undefined && keyUsable;
  const usable = s.provider === undefined && httpsUrl(s.endpoint) && filled(s.query_param) && filled(s.results) && filled(s.url_field) && keyUsable;
  return {
    caps: { ...(positive(caps.minutes_per_person_per_day) ? { minutesPerPersonPerDay: caps.minutes_per_person_per_day } : {}), ...(positive(caps.usd_per_person_per_day) ? { usdPerPersonPerDay: caps.usd_per_person_per_day } : {}) },
    limits: { maxPages: positive(limits.max_pages) ? limits.max_pages : 10, linkDepth: typeof limits.link_depth === "number" && limits.link_depth >= 0 ? limits.link_depth : 1 },
    ...(named ? { search: { provider: "parallel" as const, credentialEnv: env ?? PARALLEL_KEY, perMonth } } : {}),
    searchByDefault: s.default === "on" || s.default === true,
    ...(usable ? { search: { perMonth, endpoint: s.endpoint as string, queryParam: s.query_param as string, results: s.results as string, urlField: s.url_field as string, ...(filled(s.title_field) ? { titleField: s.title_field } : {}), ...(env ? { credentialEnv: env } : {}), ...(env && typeof s.credential_header === "string" ? { credentialHeader: s.credential_header.toLowerCase() } : {}) } } : {}),
    reviewAfterDays: { exploratory: positive(review.exploratory) ? review.exploratory : 30, validated: positive(review.validated) ? review.validated : 180 },
  };
}
