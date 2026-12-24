// r34 T033 (FR-031, FR-034, FR-040): the plan a person sees before anything runs — what will be read, by which model, how long it may take, and everything that would leave the machine.
// An edit makes a new plan. Only the plan that was shown can be confirmed. An estimate comes from earlier runs, or says that there is none.
import { hostAllowed, type ResearchPolicy, type WebPolicy } from "#record/config/research-policy.ts";
import { gitOrNull } from "./local-commands.ts";
import type { Notebook } from "./notebook.ts";
import { checkNotes, type ModelChoice } from "./promote.ts";
import { planFiles, type SourceDeps } from "./sources.ts";
import { bare, webAddress, WebError } from "./web.ts";
import { sourceInfo } from "./search.ts";
import type { BenchStore, Plan, PlanContent, Session } from "./store.ts";

export class PlanError extends Error { override name = "PlanError"; }

export interface PlanWishes {
  noteIds: string[];
  /** Empty: the whole repository. */
  codePaths: string[];
  /** Addresses to read. */
  addresses?: string[];
  noWeb?: boolean;
}
/** r59: the web permission that counts for this research. */
export const webRole = (askedBy?: string): string => askedBy ?? "researcher";
export interface PlanDeps extends Pick<SourceDeps, "repoPath" | "vaults" | "isExcluded"> {
  store: BenchStore;
  notebook: Notebook;
  model: ModelChoice;
  /** For the role in `askedBy`, or the researcher. */
  web: WebPolicy;
  askedBy?: string;
  research: Pick<ResearchPolicy, "limits" | "search">;
}
export interface PlanView { plan: Plan; files: number; webNote: string }

const median = (xs: number[]): number => xs.sort((a, b) => a - b)[Math.floor((xs.length - 1) / 2)];
function estimateFor(store: BenchStore, m: ModelChoice): PlanContent["estimate"] {
  const runs = store.sessions({ kind: "research" }).filter((s) => s.state === "complete" && s.model === m.model).map((s) => store.spentBy(s.id));
  if (runs.length === 0) return {};
  return { minutes: Math.max(1, Math.round(median(runs.map((r) => r.ms)) / 60_000)), ...(m.locality === "local" ? {} : { usd: median(runs.map((r) => r.usd)) }), runs: runs.length };
}

function content(d: PlanDeps, w: PlanWishes, commit: string | null): PlanContent {
  checkNotes([...new Set(w.noteIds)].map((id) => d.notebook.read(id).note), "used in research");
  const codePaths = w.codePaths.length > 0 ? w.codePaths : ["**"];
  if (commit && w.codePaths.length > 0 && planFiles(d, { commit, codePaths }).length === 0) throw new PlanError(`no file at ${commit.slice(0, 12)} matches ${w.codePaths.join(", ")}`);
  const web = webFor(d, w);
  return {
    commit, codePaths: commit ? codePaths : [], vaults: (["factory", "workshop"] as const).filter((v) => d.vaults[v]), noteIds: [...new Set(w.noteIds)],
    web,
    role: "researcher", ...(d.askedBy ? { askedBy: d.askedBy } : {}), model: d.model.model, locality: d.model.locality, estimate: estimateFor(d.store, d.model),
    leaves: [...(d.model.locality === "local" ? [] : [`the question, the attached notes and everything that is read, to ${d.model.model} (not on this machine), except what is marked restricted`]), ...webLeaves(web)],
  };
}
const NO_WEB: PlanContent["web"] = { allowed: false, addresses: [], hosts: [], maxPages: 0, linkDepth: 0 };
/** The web part: the addresses given and links on their hosts, and, where the workshop has a search source, what that finds. */
function webFor(d: PlanDeps, w: PlanWishes): PlanContent["web"] {
  const given = [...new Set((w.addresses ?? []).map((a) => { try { return webAddress(a).href; } catch (e) { throw e instanceof WebError ? new PlanError(`${a}: ${e.message}`) : e; } }))];
  if (w.noWeb || !d.web.allow) return NO_WEB;
  const addresses = given.filter((a) => hostAllowed(d.web.hosts, hostOf(a)));
  const search = d.web.search ? d.research.search : undefined;
  if (addresses.length === 0 && !search) return NO_WEB;
  return { allowed: true, addresses, hosts: [...new Set(addresses.map(hostOf))], ...d.research.limits, ...(search ? searching(sourceInfo(search), d) : {}) };
}
const searching = ({ name, host, usdEach }: ReturnType<typeof sourceInfo>, d: PlanDeps): Partial<PlanContent["web"]> => ({ searchHost: host, resultHosts: d.web.hosts, search: { name, max: d.research.limits.maxPages, ...(usdEach === undefined ? {} : { usdEach }) } });
const hostOf = (address: string): string => bare(new URL(address).hostname);
const anySite = (hosts: string[]): string => (hosts.includes("*") ? "any public site" : hosts.join(", "));
const webLeaves = (w: PlanContent["web"]): string[] => (!w.allowed ? [] : [
  ...(w.hosts.length > 0 ? [`requests for pages, to ${w.hosts.join(", ")}`] : []),
  ...(w.searchHost ? [`search words the model chooses from everything it reads, to ${w.searchHost} (they can reveal parts of your notes and drafts)`, `requests for the pages it finds, to ${anySite(w.resultHosts ?? [])}`] : []),
]);
function webNote(d: PlanDeps, w: PlanWishes, web: PlanContent["web"]): string {
  const left = (w.addresses ?? []).map((a) => webAddress(a).href).filter((a) => !web.addresses.includes(a));
  const without = "the research runs without it";
  if (w.noWeb) return "off, as you asked";
  if (!d.web.allow) return `not allowed (${d.web.policy}); ${without}`;
  const not = left.length > 0 ? `not allowed (${d.web.policy}): ${left.map(hostOf).join(", ")}` : "";
  if (!web.allowed) return not ? `${not}; ${without}` : "not used: give an address with --web";
  const n = web.addresses.length;
  return [
    ...(n > 0 ? [`${n} address${n === 1 ? "" : "es"} you gave, on ${web.hosts.join(", ")}`] : []), ...(web.searchHost ? [`searches at ${web.searchHost}`] : []),
    `up to ${web.maxPages} pages, ${web.linkDepth === 0 ? "no links followed" : `links ${web.linkDepth} deep`}`, ...(not ? [not] : []),
  ].join("; ");
}

const view = (d: PlanDeps, plan: Plan, w: PlanWishes): PlanView => ({
  plan, files: planFiles(d, plan).length,
  webNote: webNote(d, w, plan.web),
});

export function askQuestion(d: PlanDeps, question: string, factoryId: string, w: PlanWishes): PlanView & { session: Session } {
  if (question.trim() === "") throw new PlanError("ask a question");
  const c = content(d, w, gitOrNull(d.repoPath, "rev-parse", "--verify", "-q", "HEAD")?.trim() ?? null);
  const session = d.store.createSession({ kind: "research", factoryId, question });
  return { session, ...view(d, d.store.addPlan(session.id, c), w) };
}
/** Changes what a plan covers, before it is confirmed. */
export function editPlan(d: PlanDeps, sessionId: string, w: PlanWishes): PlanView {
  const { plan } = current(d.store, sessionId);
  return view(d, d.store.addPlan(sessionId, content(d, w, plan.commit)), w);
}
export function showPlan(d: PlanDeps, sessionId: string): PlanView {
  const { plan } = current(d.store, sessionId);
  return view(d, plan, { noteIds: plan.noteIds, codePaths: plan.codePaths, addresses: plan.web.addresses });
}
function current(store: BenchStore, sessionId: string): { session: Session; plan: Plan } {
  const session = store.session(sessionId);
  const plan = session?.planId ? store.plan(session.planId) : undefined;
  if (!session || session.kind !== "research" || !plan) throw new PlanError(`no research ${sessionId}`);
  return { session, plan };
}

/** A further question in the same conversation. It needs no new confirmation when it reads nothing more and nothing new leaves the machine: then `confirmed` is true. */
export function followUp(d: PlanDeps, parentId: string, question: string, more: PlanWishes): PlanView & { session: Session; confirmed: boolean } {
  const { session: parent, plan: before } = current(d.store, parentId);
  if (!["complete", "stopped", "cancelled"].includes(parent.state) || !before.confirmedAt) throw new PlanError(`research ${parentId} is ${parent.state}: ask further when it has ended`);
  if (question.trim() === "") throw new PlanError("ask a question");
  const wishes = { noteIds: [...before.noteIds, ...more.noteIds], codePaths: [...new Set([...before.codePaths, ...more.codePaths])], addresses: [...before.web.addresses, ...(more.addresses ?? [])], noWeb: more.noWeb };
  const c = content(d, wishes, before.commit);
  const covered = pathsCovered(before, more.codePaths);
  const same = covered && c.noteIds.length === before.noteIds.length && c.model === before.model && c.locality === before.locality && c.vaults.every((v) => before.vaults.includes(v)) && webCovered(before.web, c.web);
  if (same && c.web.allowed) { // what is left of what was confirmed
    const asked = d.store.searched(parentId).length;
    c.web.maxPages = Math.max(0, before.web.maxPages - d.store.ownWebPages(parentId).filter((p) => !p.address.startsWith("search:")).length);
    if (c.web.search) c.web.search.max = Math.max(0, (before.web.search?.max ?? before.web.maxPages) - asked);
  }
  const session = d.store.createSession({ kind: "research", factoryId: parent.factoryId, question, parentId });
  const plan = d.store.addPlan(session.id, c);
  if (same) d.store.confirmPlan(session.id, plan.digest);
  return { session, confirmed: same, ...view(d, d.store.plan(plan.id)!, wishes) };
}
const webCovered = (b: PlanContent["web"], c: PlanContent["web"]): boolean => !c.allowed || (b.allowed && c.addresses.every((a) => b.addresses.includes(a)) && c.searchHost === b.searchHost && c.linkDepth <= b.linkDepth && (c.resultHosts ?? []).every((h) => hostAllowed(b.resultHosts ?? [], h)));
const pathsCovered = (before: Plan, more: string[]): boolean => before.codePaths.includes("**") || more.every((p) => before.codePaths.includes(p));

const searchLine = (w: PlanContent["web"]): string => {
  const { name, max, usdEach } = w.search ?? { name: "the workshop's search source", max: w.maxPages, usdEach: undefined };
  return `${name} (${w.searchHost}), up to ${max} search${max === 1 ? "" : "es"}, ${usdEach === undefined ? "cost not known" : `at most $${(max * usdEach).toFixed(max * usdEach < 0.01 && max > 0 ? 3 : 2)}`}`;
};
export function describePlan(v: PlanView): string {
  const p = v.plan;
  const paths = p.codePaths.length === 0 ? "no code" : `code at ${p.commit!.slice(0, 7)}: ${p.codePaths.includes("**") ? "the whole repository" : p.codePaths.join(", ")} (${v.files} files)`;
  const { minutes, usd, runs } = p.estimate;
  const about = minutes === undefined ? "not known yet: no earlier research ran on this model" : `about ${minutes} minute${minutes === 1 ? "" : "s"} (from ${runs} earlier run${runs === 1 ? "" : "s"})`;
  return [
    `Reads     ${[paths, ...(p.vaults.length > 0 ? [`${p.vaults.join(" and ")} knowledge`] : []), ...(p.noteIds.length > 0 ? [`${p.noteIds.length} of your notes (${p.noteIds.join(", ")})`] : ["none of your notes"])].join("; ")}`,
    `Web       ${v.webNote}`,
    ...(p.web.searchHost ? [`Search    ${searchLine(p.web)}`] : []),
    `Model     ${p.role} on ${p.model} (${p.locality === "local" ? "this machine" : p.locality === "private" ? "your own server" : "a remote provider"})`,
    `Estimate  ${about} · ${p.locality === "local" ? (p.web.search?.usdEach === undefined ? "no cost" : "no cost for the model") : usd === undefined ? "cost not known yet" : `about $${usd.toFixed(2)}`}`,
    `Leaves    ${p.leaves.length === 0 ? "nothing leaves this machine" : `${p.leaves.join("; ")}. Nothing else.`}`,
  ].join("\n");
}
