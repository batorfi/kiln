// r34 T033 (FR-031, FR-034, FR-040): the plan a person sees before anything runs — what will be read, by which model, how long it may take, and everything that would leave the machine.
// An edit makes a new plan. Only the plan that was shown can be confirmed. An estimate comes from earlier runs, or says that there is none.
import type { WebPolicy } from "#record/config/research-policy.ts";
import { gitOrNull } from "./local-commands.ts";
import type { Notebook } from "./notebook.ts";
import { checkNotes, type ModelChoice } from "./promote.ts";
import { planFiles, type SourceDeps } from "./sources.ts";
import type { BenchStore, Plan, PlanContent, Session } from "./store.ts";

export class PlanError extends Error { override name = "PlanError"; }

export interface PlanWishes {
  noteIds: string[];
  /** Empty: the whole repository. */
  codePaths: string[];
  noWeb?: boolean;
}
export interface PlanDeps extends Pick<SourceDeps, "repoPath" | "vaults" | "isExcluded"> {
  store: BenchStore;
  notebook: Notebook;
  model: ModelChoice;
  web: WebPolicy;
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
  return {
    commit, codePaths: commit ? codePaths : [], vaults: (["factory", "workshop"] as const).filter((v) => d.vaults[v]), noteIds: [...new Set(w.noteIds)],
    web: { allowed: false, addresses: [], hosts: [], maxPages: 0, linkDepth: 0 },
    role: "researcher", model: d.model.model, locality: d.model.locality, estimate: estimateFor(d.store, d.model),
    leaves: d.model.locality === "local" ? [] : [`the question, the attached notes and everything that is read, to ${d.model.model} (not on this machine)`],
  };
}

const view = (d: PlanDeps, plan: Plan, w: PlanWishes): PlanView => ({
  plan, files: planFiles(d, plan).length,
  webNote: w.noWeb ? "off, as you asked" : d.web.allow ? "not available yet in this version; the research runs without it" : `not allowed (${d.web.policy}); the research runs without it`,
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
  return view(d, plan, { noteIds: plan.noteIds, codePaths: plan.codePaths });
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
  const wishes = { noteIds: [...before.noteIds, ...more.noteIds], codePaths: [...new Set([...before.codePaths, ...more.codePaths])], noWeb: more.noWeb };
  const c = content(d, wishes, before.commit);
  const covered = pathsCovered(before, more.codePaths);
  const same = covered && c.noteIds.length === before.noteIds.length && c.model === before.model && c.locality === before.locality && c.vaults.every((v) => before.vaults.includes(v));
  const session = d.store.createSession({ kind: "research", factoryId: parent.factoryId, question, parentId });
  const plan = d.store.addPlan(session.id, c);
  if (same) d.store.confirmPlan(session.id, plan.digest);
  return { session, confirmed: same, ...view(d, d.store.plan(plan.id)!, wishes) };
}
const pathsCovered = (before: Plan, more: string[]): boolean => before.codePaths.includes("**") || more.every((p) => before.codePaths.includes(p));

export function describePlan(v: PlanView): string {
  const p = v.plan;
  const paths = p.codePaths.length === 0 ? "no code" : `code at ${p.commit!.slice(0, 7)}: ${p.codePaths.includes("**") ? "the whole repository" : p.codePaths.join(", ")} (${v.files} files)`;
  const { minutes, usd, runs } = p.estimate;
  const about = minutes === undefined ? "not known yet: no earlier research ran on this model" : `about ${minutes} minute${minutes === 1 ? "" : "s"} (from ${runs} earlier run${runs === 1 ? "" : "s"})`;
  return [
    `Reads     ${[paths, ...(p.vaults.length > 0 ? [`${p.vaults.join(" and ")} knowledge`] : []), ...(p.noteIds.length > 0 ? [`${p.noteIds.length} of your notes (${p.noteIds.join(", ")})`] : ["none of your notes"])].join("; ")}`,
    `Web       ${v.webNote}`,
    `Model     ${p.role} on ${p.model} (${p.locality === "local" ? "this machine" : p.locality === "private" ? "your own server" : "a remote provider"})`,
    `Estimate  ${about} · ${p.locality === "local" ? "no cost" : usd === undefined ? "cost not known yet" : `about $${usd.toFixed(2)}`}`,
    `Leaves    ${p.leaves.length === 0 ? "nothing leaves this machine" : `${p.leaves.join("; ")}. Nothing else.`}`,
  ].join("\n");
}
