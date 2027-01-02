// r59 T047 (FR-050, FR-053, research.md R9, R18): `kiln concept setup` — a person says on which model the concept-maker runs, and whether research may read and search the public web. Until then no session
// begins. Nothing is written or sent before they accept; the choice is recorded as an ordinary change of configuration.
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { createInterface } from "node:readline/promises";
import { applyConfigChange } from "#durable/record/config-apply.ts";
import { sourceInfo } from "#bench/search.ts";
import { MAKER } from "#knowledge/concepts/page.ts";
import { v2 } from "#contracts/flow/v2.ts";
import { checkConfig, walkAllFiles, type CheckConfigResult } from "#record/config/check.ts";
import { modelLocalityOf } from "#record/config/locality.ts";
import { readConfig, writeFactoryFile, writeSearchPolicy, type FactoryFile, type ParsedConfig } from "#record/config/read.ts";
import { researchPolicy, SEARCHES_PER_MONTH, webChosen, webPolicyFor, withWebChoice, WEB_ROLES, type SearchSource, type WebChoice } from "#record/config/research-policy.ts";
import { ensureBenchRoles } from "#server/setup/knowledge.ts";
import { Usage, type Client } from "./bench-client.ts";
import { benchModelFor } from "./bench-port.ts";

export const PARALLEL: SearchSource = { provider: "parallel", credentialEnv: "PARALLEL_API_KEY", perMonth: SEARCHES_PER_MONTH };
const CATEGORIES = ["source", "spec", "design"]; // what a concept's text can be taken for (R9)
const WHERE = { local: "on this machine", private: "on your own network", remote: "in the cloud: what you write there is sent to it" };

export interface SetupWishes { factoryId: string; store: string; configDir: string; by: string; model?: string; local?: boolean; research?: string; thisFactoryOnly?: boolean; yes?: boolean; at: string; /** The factory, when it runs: then it records the change itself. */ client?: Client; env?: Record<string, string | undefined> }

const searchSource = (p: ParsedConfig): SearchSource => researchPolicy(p).search ?? PARALLEL;
/** Factories other than this one whose web permission would come to include searching, once the workshop has a source. */
export const alsoGain = (p: ParsedConfig, factoryId: string): string[] =>
  researchPolicy(p).search ? [] : [...p.factories.keys()].filter((id) => id !== factoryId && [...p.roles.keys()].some((role) => { const w = webPolicyFor(p, id, role); return w.allow && w.search; })).sort();

/** What accepting public search means, before anybody does. */
export function aboutSearch(p: ParsedConfig, factoryId: string, thisFactoryOnly: boolean): string {
  const source = searchSource(p);
  const { name, host, usdEach } = sourceInfo(source);
  const others = alsoGain(p, factoryId);
  return [
    `Public search asks ${name} (${host}) for addresses; KILN then reads the pages itself.`,
    `  Sent: the search words, up to 200 characters, and the sites a plan is limited to. The model chooses the words from everything it reads, so they can reveal parts of a private draft.`,
    `  Not sent: your draft, the conversation, your name. You confirm a plan before every research, and see afterwards which words were sent.`,
    ...(source.provider === "parallel" ? [
      "  Parallel's documentation says that its EU address keeps nothing and that this traffic is not used for training. Its Customer Terms (2026-11-10) do not confirm it: they allow training and name no exception.",
      "  Ask Parallel to confirm it in writing before you use it for sensitive ideas.",
    ] : []),
    `  Cost: ${usdEach === undefined ? "not known to KILN" : `$${(usdEach * 1000).toFixed(0)} for 1,000 searches`}. KILN stops at ${source.perMonth ?? SEARCHES_PER_MONTH} a month.`,
    `  For: the ${WEB_ROLES.join(" and the ")} in "${factoryId}".${thisFactoryOnly ? "" : " New factories in this workshop will start with it, unless they are created as local-only (to leave them as they are: --this-factory-only)."}`,
    ...(others.length > 0 ? [`  Also: ${others.join(", ")} may read the web already and would be able to search from now on. To prevent it, first set "search: false" under "egress.web" in their files.`] : []),
  ].join("\n");
}

export function describeChoice(p: ParsedConfig, factoryId: string, at: string): string {
  const m = benchModelFor(p, factoryId, MAKER);
  const web = webPolicyFor(p, factoryId, MAKER);
  const now = !webChosen(p.factories.get(factoryId)) ? "not chosen yet: nothing leaves this machine" : !web.allow ? "off" : web.search && researchPolicy(p).search ? `public search with ${sourceInfo(searchSource(p)).name}` : "only pages you name, and links in them";
  return [
    `Concept work in "${factoryId}"`, `Model:    ${m.model}, ${WHERE[m.locality]}`, `Research: ${now}`, "",
    "Choose for research:", `  search  public search as well (proposed)    kiln concept setup --research search ${at}`, `  named   only pages you name                 kiln concept setup --research named ${at}`, `  off     nothing leaves this machine         kiln concept setup --research off ${at}`, "",
    aboutSearch(p, factoryId, false), "", `A cloud model is a choice of its own: kiln concept setup --model <id> ${at}`,
  ].join("\n");
}
/** What a person is told when a session would begin before they chose. Null: they have. */
export function notChosen(configDir: string, factoryId: string, at: string): string | null {
  const p = readConfig(configDir);
  return webChosen(p.factories.get(factoryId)) ? null : `Before the first conversation, choose what may leave this machine. Nothing was sent.\n\n${describeChoice(p, factoryId, at)}`;
}

/** FR-053: what research cannot do here, said before anybody relies on it. Null: it can search. */
export function searchMissing(configDir: string, factoryId: string, env: Record<string, string | undefined> = process.env): string | null {
  const p = readConfig(configDir);
  const web = webPolicyFor(p, factoryId, MAKER);
  if (!web.allow) return `Research cannot read the web here (${web.policy}): only the code, the knowledge base and your notes.`;
  const source = web.search ? researchPolicy(p).search : undefined;
  if (!source) return "Research can read only the pages you name and the links the plan allows: public search is not on here.";
  return source.credentialEnv && !env[source.credentialEnv] ? `${source.credentialEnv} is not set in this terminal. If it is not set where the factory runs either, research can read only the pages you name and the links the plan allows.` : null;
}

type Settings = Pick<FactoryFile, "profile" | "egress" | "budget" | "tierOverrides">;
function withModel(p: ParsedConfig, f: Settings, w: SetupWishes): { settings: Settings; sends: string | null } {
  const { [MAKER]: _was, ...others } = (f.tierOverrides ?? {}) as Record<string, unknown>;
  const egress = f.egress as { rules?: Record<string, unknown>[] } | undefined;
  const rules = (Array.isArray(egress?.rules) ? egress.rules : []).filter((r) => !(Array.isArray(r.roles) && r.roles.length === 1 && r.roles[0] === MAKER));
  const settle = (tierOverrides: Record<string, unknown>, own: Record<string, unknown>[]): Settings => ({ ...f, tierOverrides: Object.keys(tierOverrides).length > 0 ? tierOverrides : undefined, egress: egress || own.length > 0 ? { ...egress, rules: [...own, ...rules] } : undefined });
  if (w.local) {
    const settings = settle(others, []);
    const left = benchModelFor({ ...p, factories: new Map([...p.factories, [w.factoryId, { ...settings, file: "" }]]) }, w.factoryId, MAKER);
    if (left.locality !== "local") throw new Error(`without a model of its own the ${MAKER} runs on ${left.model}, ${WHERE[left.locality]}. Name a local one: --model <id>`);
    return { settings, sends: null };
  }
  const entry = [...p.models.values()].find((m) => String(m.id) === w.model);
  if (!entry) throw new Error(`"${w.model}" is not in models.yaml. Add it there with its provider and a tier of its own, for example "tier: concept"; KILN never asks for a provider's key.\nKnown: ${[...p.models.values()].map((m) => String(m.id)).join(", ")}`);
  if (typeof entry.tier !== "string" || [...p.models.values()].find((m) => m.tier === entry.tier) !== entry) throw new Error(`"${w.model}" shares its tier (${String(entry.tier)}) with another model: give it one of its own in models.yaml, for example "tier: concept"`);
  const locality = modelLocalityOf(p, entry) ?? "remote";
  const own = locality === "local" ? [] : CATEGORIES.map((category) => ({ category, locality, allow: true, roles: [MAKER] })); // first, so that no wider rule decides before them
  const settings = { ...settle({ ...others, [MAKER]: entry.tier }, own), profile: f.profile === "hybrid" || f.profile === "remote-first" ? f.profile : "hybrid" };
  const provider = typeof entry.provider === "string" ? entry.provider : "its provider";
  return { settings: { ...settings, egress: settings.egress ?? { rules: [] } }, sends: locality === "local" ? null : [
    `The ${MAKER} would run on ${w.model} (${provider}), ${WHERE[locality]}.`,
    "  Sent, with every message: your draft, the conversation, and what the approved concepts say. Anything that looks like a secret stops the message.",
    `  Only the ${MAKER} may use it. Workers, judges and the researcher stay where they are.`,
    ...(f.profile === undefined || f.profile === "local-only" ? ["  The factory stops being local-only for this: its profile becomes hybrid."] : []),
  ].join("\n") };
}

export async function conceptSetup(w: SetupWishes, say: (text: string, data: unknown) => void): Promise<number> {
  if (w.model !== undefined && w.local) throw new Usage("--model or --local, not both");
  if (w.research !== undefined && !["off", "named", "search"].includes(w.research)) throw new Usage("--research is off, named or search");
  const p = readConfig(w.configDir);
  const f = p.factories.get(w.factoryId);
  let research = w.research as WebChoice | undefined;
  let yes = w.yes === true;
  if (research === undefined && w.model === undefined && !w.local) {
    if (!process.stdin.isTTY) { say(describeChoice(p, w.factoryId, w.at), { chosen: webChosen(f) }); return webChosen(f) ? 0 : 1; }
    console.log(describeChoice(p, w.factoryId, w.at));
    const rl = createInterface({ input: process.stdin, output: process.stdout });
    const said = (await rl.question("\nResearch: press Enter for search, or type named or off: ").finally(() => rl.close())).trim().toLowerCase();
    if (!["", "search", "named", "off"].includes(said)) { say("Nothing was changed.", { changed: false }); return 1; }
    [research, yes] = [(said || "search") as WebChoice, true]; // they have just read what it means
  }

  const plan = planSetup({ ...w, research });
  if (plan.toConfirm.length > 0 && !yes) {
    say(`${plan.toConfirm.join("\n\n")}\n\nNothing was changed. To accept this, run the same command with --yes.`, { changed: false, accept: "--yes" });
    return 1;
  }
  const { model, locality, source, noKey, searchByDefault } = await settleSetup(w, plan), { makeDefault } = plan;
  say([
    `Recorded for "${w.factoryId}", by ${w.by}.`, `Model:    ${model}, ${WHERE[locality]}`,
    ...(research ? [`Research: ${research === "off" ? "off: nothing leaves this machine for it" : research === "named" ? "only pages you name, and links in them" : `public search with ${sourceInfo(source!).name}`}`] : []),
    ...(plan.opened ? [plan.opened] : []),
    ...(makeDefault ? ["New factories in this workshop start with search, unless they are created as local-only."] : []),
    ...(noKey ? [`${source!.credentialEnv} is not set in this terminal. Set it where the factory runs; until then research reads only the pages you name. KILN never asks for the key.`] : []),
  ].join("\n"), { changed: true, model, locality, ...(research ? { research } : {}), searchByDefault });
  return 0;
}

export interface SetupPlan { settings: Settings; /** What a person has to know before they accept it. Empty: nothing new leaves this machine. */ toConfirm: string[]; research?: WebChoice; firstSearch: boolean; makeDefault: boolean; /** What changed without being asked, in words for the answer. */ opened?: string }
/** r61 T041: what a choice would come to. Nothing is written. */
export function planSetup(w: SetupWishes): SetupPlan {
  const p = readConfig(w.configDir), f = p.factories.get(w.factoryId), research = w.research as WebChoice | undefined;
  let settings: Settings = { profile: f?.profile, egress: f?.egress, budget: f?.budget, tierOverrides: f?.tierOverrides };
  const toConfirm: string[] = [];
  const firstSearch = research === "search" && !researchPolicy(p).search;
  const makeDefault = research === "search" && !w.thisFactoryOnly && !researchPolicy(p).searchByDefault;
  if (research !== undefined) settings = withWebChoice(p, f, research);
  if (firstSearch || makeDefault) toConfirm.push(aboutSearch(p, w.factoryId, w.thisFactoryOnly === true));
  // r70: the setting that people rely on most does not change without a word. Search asks first; named pages need no yes (r59), so there it stands in the answer
  const opened = research !== undefined && research !== "off" && (f?.profile ?? "local-only") === "local-only" ? `"${w.factoryId}" worked only on this machine until now. For research on the web that setting becomes "here, and elsewhere where it is allowed". No model elsewhere gets any text by this.` : undefined;
  if (opened && research === "search") toConfirm.push(opened);
  if (w.model !== undefined || w.local) {
    const m = withModel(p, settings, w);
    settings = m.settings;
    const web = research ?? (f?.profile === "local-only" ? "off" : undefined); // a factory that stops being local-only for its model keeps saying that research may not leave
    if (web && settings.profile !== "local-only") settings = withWebChoice(p, { ...settings, file: "" }, web);
    if (m.sends) toConfirm.push(m.sends);
  }
  return { settings, toConfirm, research, firstSearch, makeDefault, ...(opened && research === "named" ? { opened } : {}) };
}
/** All that a choice writes. Returns the roles that were not there before. */
function writeSetup(dir: string, factoryId: string, { settings, firstSearch, makeDefault }: SetupPlan): string[] {
  const added = ensureBenchRoles(dir);
  if (firstSearch) writeSearchPolicy(dir, { provider: "parallel", default: makeDefault ? "on" : "off", credentials: "env:PARALLEL_API_KEY", searches_per_month: SEARCHES_PER_MONTH });
  else if (makeDefault) writeSearchPolicy(dir, { default: "on" });
  writeFactoryFile(dir, factoryId, settings); return added;
}
/** r61 T041: the choice, tried on a copy of the settings: whether it would be accepted, before anything of it is written. */
export function trySetup(w: SetupWishes, plan: SetupPlan): { check: CheckConfigResult; added: string[] } {
  const copy = mkdtempSync(join(tmpdir(), "kiln-settings-"));
  try { for (const f of walkAllFiles(w.configDir)) { mkdirSync(dirname(join(copy, f)), { recursive: true }); copyFileSync(join(w.configDir, f), join(copy, f)); } const added = writeSetup(copy, w.factoryId, plan); return { check: checkConfig(copy, v2.roster), added }; } finally { rmSync(copy, { recursive: true, force: true }); }
}
/** Does exactly that: both files or neither. */
export async function settleSetup(w: SetupWishes, plan: SetupPlan): Promise<{ model: string; locality: "local" | "private" | "remote"; source?: SearchSource; noKey: boolean; searchByDefault: boolean }> {
  const paths = [join(w.configDir, "policies", "research.yaml"), join(w.configDir, "factories", `${w.factoryId}.yaml`)];
  const before = paths.map((x) => (existsSync(x) ? readFileSync(x) : null));
  const undo = (): void => paths.forEach((x, i) => { if (before[i]) writeFileSync(x, before[i]); else rmSync(x, { force: true }); });
  let out: Awaited<ReturnType<typeof applyConfigChange>>;
  try {
    writeSetup(w.configDir, w.factoryId, plan);
    out = w.client ? await w.client.configApply(w.by) : await applyConfigChange(w.store, w.configDir, w.by);
  } catch (e) { undo(); throw e; }
  if ("refused" in out) {
    if (!out.applied?.length) undo();
    throw new Error(`${out.applied?.length ? "only part of it could be recorded" : "nothing was changed"}: ${out.refused.map((r) => r.detail).join("; ")}`);
  }
  const now = readConfig(w.configDir);
  const m = benchModelFor(now, w.factoryId, MAKER);
  const source = plan.research === "search" ? researchPolicy(now).search : undefined;
  return { model: m.model, locality: m.locality, source, noKey: Boolean(source?.credentialEnv && !(w.env ?? process.env)[source.credentialEnv]), searchByDefault: researchPolicy(now).searchByDefault };
}
