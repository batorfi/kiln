// r44 T021 (FR-033, FR-034, research R8): what of a factory or a space may go to another agent. For one whose model does not run on this machine, the rules count that the factory has for KILN's own models. They are read anew for each answer.
// A secret is taken out for every agent, wherever its model runs.
import { EXPLORER } from "#explore/ask.ts";
import type { Entry } from "#knowledge/find.ts";
import { readConfig, type FactoryFile } from "#record/config/read.ts";
import { isMarkedRestricted, restrictedIn, type Restricted } from "#record/config/restricted.ts";
import { printable, withholdSecrets } from "#scan/secrets.ts";
import { checkEgress } from "#workers/conversation.ts";
import type { AllowedClient } from "#server/factory-registry.ts";
import type { Served } from "./agent-service.ts";
import type { Thing, Where as At } from "./agent-things.ts";
import { rulesOf } from "./policy-words.ts";

export type Where = "here" | "elsewhere";
export interface Terms {
  where: Where;
  /** Why nothing at all may go there. */ nothing: string | null;
  /** The rules that hold paths back, as they are written. */ patterns: string[];
  /** Whether lines of code, and what pages say, may go there. */ texts: boolean;
  /** Whether a path may be named. */ path(p: string): boolean;
  /** Whether a title, or the name of a feature or a function, may be told: only a rule about names holds it back. */ name(n: string): boolean;
  /** The text, or null when a rule holds it back. */ words(text: string, path?: string): string | null;
  /** The pages of a knowledge base that stay here. */ closed(vault: string): Promise<(e: Pick<Entry, "path" | "text">) => boolean>;
}
const ALL: Terms = { where: "here", nothing: null, patterns: [], texts: true, path: () => true, name: () => true, words: (t) => t, closed: async () => () => false };

/** `configDir` and `own`: where the settings stand, and under which name. `excluded`: what a person left out of what KILN reads. */
export function termsFor(o: { where: Where; name: string; kind: "factory" | "space"; configDir: string; own: string; excluded(path: string): boolean }): Terms {
  if (o.where === "here") return ALL;
  let f: FactoryFile | undefined, nothing: string | null = null;
  try { f = readConfig(o.configDir).factories.get(o.own); } catch { nothing = `KILN cannot read the rules of ${o.name}, so nothing of it may leave this machine`; }
  if (nothing === null && String(f?.profile ?? "local-only") === "local-only") nothing = `${o.name} works only on this machine. Your model does not run here, so KILN tells you nothing about it`;
  // A rule that names roles is for these roles. In a space, what a person let its model read elsewhere is what an agent asks about.
  const role = o.kind === "space" ? EXPLORER : "another-agent", patterns = rulesOf(f).filter((r) => r.category === "path-pattern" && (r.locality === "remote" || r.locality === "any") && (!Array.isArray(r.roles) || r.roles.includes(role)));
  const name = (n: string): boolean => { if (nothing !== null) return false; try { return patterns.find((r) => typeof r.pattern === "string" && new RegExp(r.pattern).test(n))?.allow !== false; } catch { return false; } }; // a rule that cannot be read holds back
  const path = (p: string): boolean => name(p) && !o.excluded(p.replace(/\/?\*.*$/, "") || p);
  const words = (text: string, at?: string): string | null => {
    if (nothing !== null || (at !== undefined && !path(at)) || !name(text)) return null; // a rule about names counts here wherever it stands among the others
    const head = at === undefined ? "" : `${at}\n`; try { return checkEgress({ role, content: `${head}${withholdSecrets(text, at).text}`, locality: "remote", factory: f }).slice(head.length); } catch { return null; }
  };
  const known = new Map<string, Promise<Restricted>>();
  return { where: "elsewhere", nothing, patterns: patterns.filter((r) => !r.allow).map((r) => String(r.pattern)), texts: words("a line of code") !== null, path, name, words, closed: async (vault) => { let r = known.get(vault); if (!r) known.set(vault, (r = restrictedIn(vault))); const { paths } = await r; return (e) => paths.has(e.path) || isMarkedRestricted(e.text); } };
}
/** What cannot be a name or a number of KILN's own is looked through once more, last of all: every text of an answer. */
export function wash<T>(x: T): { clean: T; took: boolean } {
  let took = false;
  const go = (v: unknown): unknown => {
    if (typeof v === "string") { const w = withholdSecrets(printable(v)); if (w.lines.length > 0) took = true; return w.text; }
    if (Array.isArray(v)) return v.map(go); return v !== null && typeof v === "object" ? Object.fromEntries(Object.entries(v).map(([k, y]) => [k, go(y)])) : v;
  };
  return { clean: go(x) as T, took };
}

/** An answer that was not given. `why`: as it is noted; without it, the call itself was not in order, and nothing was looked up. */
export class No extends Error { readonly why: "not allowed" | "not this one" | "rules" | "busy" | "no model" | "not known" | null; constructor(why: No["why"], say: string) { super(say); this.why = why; } }
export interface Given { text: string; data: object; held: boolean; served: Served; model?: string; seconds?: number }
export interface About { t: Thing; at: At; terms: Terms; client: AllowedClient }
