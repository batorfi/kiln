// r61 T041 (FR-010, FR-032): settings in words, and why KILN refuses some. The files keep their own names; a person who never opened one reads these.
import type { ParsedConfig, FactoryFile } from "#record/config/read.ts";

export const PROFILES: Record<string, string> = { "local-only": "only on this machine", hybrid: "here, and elsewhere where it is allowed", "remote-first": "elsewhere first" };
/** What a request can hold, as KILN tells them apart. */
export const KINDS: Record<string, string> = { diff: "changes to the code", spec: "specifications", design: "designs", source: "code and all other texts" };
export const named = (role: string): string => { const t = role.replaceAll("-", " ").replace(/\bu[ix]\b/, (x) => x.toUpperCase()); return t.charAt(0).toUpperCase() + t.slice(1); };
export const list = (x: string[]): string => (x.length < 2 ? x.join("") : `${x.slice(0, -1).join(", ")} and ${x.at(-1)}`);
export const money = (n: number): string => `$${n.toFixed(2)}`;

type Rule = Record<string, unknown>;
export const rulesOf = (f: Pick<FactoryFile, "egress"> | undefined): Rule[] => { const r = (f?.egress as { rules?: unknown } | undefined)?.rules; return Array.isArray(r) ? r.filter((x): x is Rule => typeof x === "object" && x !== null) : []; };
/** The first rule that says something about this kind for every role. It is the first that counts. */
export const ruleFor = (rules: Rule[], kind: string, where: "private" | "remote"): number => rules.findIndex((r) => r.roles === undefined && r.category === kind && (r.locality === where || r.locality === "any"));
export const mayGo = (f: Pick<FactoryFile, "egress" | "profile"> | undefined, kind: string, where: "private" | "remote"): boolean => { if ((f?.profile ?? "local-only") === "local-only") return false; const rules = rulesOf(f), n = ruleFor(rules, kind, where); return n >= 0 && rules[n]!.allow === true; };
/** The same rules with one of them said otherwise. What a person wrote for single roles stays as it is. */
export function withRule(rules: Rule[], kind: string, where: "private" | "remote", allow: boolean): Rule[] {
  const n = ruleFor(rules, kind, where); if ((n >= 0 ? rules[n]!.allow === true : false) === allow) return rules;
  if (n >= 0 && rules[n]!.locality === where) return rules.map((r, i) => (i === n ? { ...r, allow } : r));
  const own = { category: kind, locality: where, allow }; return n < 0 ? [...rules, own] : [...rules.slice(0, n), own, ...rules.slice(n)];
}

/** Everything of a factory's settings that a person can change here, line by line, so that what is different can be shown. */
export function settingsInWords(f: FactoryFile | undefined): Map<string, string> {
  const out = new Map<string, string>(), b = (f?.budget ?? {}) as { factory_usd?: unknown; rows?: Record<string, unknown> }, profile = String(f?.profile ?? "local-only");
  out.set("Models may run", PROFILES[profile] ?? profile);
  for (const [where, name] of [["remote", "to a model elsewhere"], ["private", "to a model on your own network"]] as const) for (const [k, words] of Object.entries(KINDS)) if (where === "remote" || ruleFor(rulesOf(f), k, where) >= 0) out.set(`${words.charAt(0).toUpperCase()}${words.slice(1)}, ${name}`, mayGo(f, k, where) ? "may go" : "never");
  const single = rulesOf(f).filter((r) => r.roles !== undefined || r.category === "path-pattern").length; if (single > 0) out.set("Rules for single roles or texts, written in the file", String(single));
  out.set("Budget of the factory", typeof b.factory_usd === "number" ? money(b.factory_usd) : "none of its own");
  for (const [row, usd] of Object.entries(b.rows ?? {})) out.set(`Budget of the feature ${row}`, money(Number(usd)));
  for (const [role, tier] of Object.entries((f?.tierOverrides ?? {}) as Record<string, unknown>)) out.set(`Model of the ${role.replaceAll("-", " ")}`, `the one for "${String(tier)}"`);
  return out;
}
export function differences(was: FactoryFile | undefined, now: FactoryFile): { what: string; before: string; after: string }[] {
  const a = settingsInWords(was), b = settingsInWords(now), none = (what: string): string => (what.startsWith("Model of") ? "the usual one" : what.startsWith("Budget of the feature") ? "none of its own" : what.startsWith("Rules for") ? "none" : "never");
  return [...new Set([...a.keys(), ...b.keys()])].flatMap((what) => { const before = a.get(what) ?? none(what), after = b.get(what) ?? none(what); return before === after ? [] : [{ what, before, after }]; });
}

export interface Refused { code: string; file?: string; detail: string }
const ROLE = /(?:role|judge role|routes role) "([^"]+)"/;
/** Why the settings are refused. A reason without words of its own is said as the check wrote it. */
export function whyNot(f: Refused): string {
  const role = named(ROLE.exec(f.detail)?.[1] ?? "").toLowerCase(), model = /model "([^"]+)"/.exec(f.detail)?.[1];
  switch (f.code) {
    case "judge-tier": return `The ${role || "judge"} judges work, and a judge must use the strongest model. No setting can change that`;
    case "judge-tier-model": return `The strongest model is not ready to judge: ${f.detail.replace(/^[^:]+: /, "")}`;
    case "judge-same-family-as-author": return `A judge may not be of the same family of models as the one whose work it judges, because this factory asks for that: ${f.detail.replace(/^[^:]+: /, "")}`;
    case "factory-egress-under-local-only": return "This factory still has rules about what may go elsewhere, or roles with a model of their own. They have to go too when models may run only on this machine";
    case "locality-remote-under-local-only": return `The ${role || "role"} uses ${model ?? "a model"}, which does not run on this machine. As long as that is so, the factory cannot be kept to this machine`;
    case "factory-looser-than-workshop-floor": return /factory_usd/.test(f.detail) ? `The budget is above the limit of the workshop${/\((\d[\d.]*)\)$/.exec(f.detail) ? `, which is ${money(Number(/\((\d[\d.]*)\)$/.exec(f.detail)![1]))}` : ""}` : `The rules of the workshop forbid that ${KINDS[/allows "([a-z-]+)"/.exec(f.detail)?.[1] ?? ""] ?? "this"} ${/allows "source"/.test(f.detail) ? "goes" : "go"} there`;
    case "factory-budget-invalid": return "A budget is an amount in dollars, more than zero";
    case "role-provider-trains-on-data": return `The provider of ${model ?? "this model"} trains its models on what it receives. KILN sends nothing there`;
    case "agent-version-not-bumped": return `The instructions in ${f.file} were changed, and their version was not raised. Raise the number after "version:" in the file`;
    case "secret-material": return `${f.file} seems to hold a password or a key. Take it out, and name the place where it is kept instead`;
    case "config-parse-error": return `A file cannot be read: ${f.detail}`;
    case "config-dir-differs": return "This factory runs with other settings than those shown here. Look at how it was started";
    default: return f.detail;
  }
}
export const whyNotAll = (all: Refused[]): string => [...new Set(all.map(whyNot))].join(". ");

/** The names under which a person finds a file of the settings. */
export function fileInWords(file: string): string {
  const m = /^(factories|providers|policies|agents)\/(.+)\.(?:ya?ml|md)$/.exec(file);
  return m ? { factories: `The settings of ${m[2]}`, providers: `The provider ${m[2]}`, policies: ({ egress: "What the workshop lets leave this machine", budgets: "The budgets of the workshop", research: "The search in the web" } as Record<string, string>)[m[2]!] ?? `The rules of the workshop: ${m[2]}`, agents: `The instructions of the ${named(m[2]!).replace(/^[A-Z](?=[a-z])/, (x) => x.toLowerCase())}` }[m[1]!]! : file === "workshop.yaml" ? "The name and the owner of the workshop" : file === "tiers.yaml" ? "Which role uses which kind of model" : file === "models.yaml" ? "The list of models" : file;
}
/** Two versions of a file as one list of lines. Long unchanged parts are left out. */
export function lines(was: string, now: string): { cls: "gone" | "new" | null; text: string }[] {
  const a = was === "" ? [] : was.replace(/\n$/, "").split("\n"), b = now === "" ? [] : now.replace(/\n$/, "").split("\n"); let s = 0, e = 0;
  while (s < a.length && s < b.length && a[s] === b[s]) s++; while (e < a.length - s && e < b.length - s && a.at(-1 - e) === b.at(-1 - e)) e++;
  const x = a.slice(s, a.length - e), y = b.slice(s, b.length - e), out: { cls: "gone" | "new" | null; text: string }[] = [];
  if (x.length * y.length > 1_000_000) out.push(...x.map((text) => ({ cls: "gone" as const, text })), ...y.map((text) => ({ cls: "new" as const, text }))); // too long to compare line by line
  else {
    const t = Array.from({ length: x.length + 1 }, () => new Uint32Array(y.length + 1)); for (let i = x.length - 1; i >= 0; i--) for (let j = y.length - 1; j >= 0; j--) t[i]![j] = x[i] === y[j] ? t[i + 1]![j + 1]! + 1 : Math.max(t[i + 1]![j]!, t[i]![j + 1]!);
    for (let i = 0, j = 0; i < x.length || j < y.length; ) if (i < x.length && j < y.length && x[i] === y[j]) { out.push({ cls: null, text: x[i]! }); i++; j++; } else if (j >= y.length || (i < x.length && t[i + 1]![j]! >= t[i]![j + 1]!)) out.push({ cls: "gone", text: x[i++]! }); else out.push({ cls: "new", text: y[j++]! });
  }
  return [...a.slice(Math.max(0, s - 3), s).map((text) => ({ cls: null, text })), ...out, ...a.slice(a.length - e, a.length - e + 3).map((text) => ({ cls: null, text }))];
}
/** Which model a role of this factory runs on. A judge is not asked what the factory's file says. */
export function roleModel(c: ParsedConfig, factoryId: string, role: string): { tier: string; model: string | null; own: boolean } {
  const over = c.factories.get(factoryId)?.tierOverrides, judge = c.roles.get(role)?.kind === "judge", mine = !judge && typeof over === "object" && over !== null ? (over as Record<string, unknown>)[role] : undefined, tier = String(mine ?? c.tiers[role] ?? "strongest"), m = [...c.models.values()].find((x) => x.tier === tier);
  return { tier, model: m ? String(m.id) : null, own: mine !== undefined };
}
