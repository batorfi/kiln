// r61 T059, T060 (FR-051, research R13): what a product is built on: constitution, experience charter, design system, technology decisions, walking skeleton and the first roadmap. The rules are here once, for the commands `constitution`, `charter`, `design-system`, `decision`, `skeleton` and `init`, and for the page *Foundations*.
// Drafting is a step of the factory that runs. A person approves the very text they read, by its digest. The concept and the product requirements have their own pages: Concepts.
import { existsSync, mkdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { CHARTER_HEADINGS, checkCharter, checkConstitutionPrinciples, checkDesignSystem, DESIGN_SYSTEM_HEADINGS, parseOpenChoices, parsePrinciples, renderPrinciples, TOKEN_TIERS, type FramingFault, type ParsedOpenChoice } from "#director/framing-checks.ts";
import { FramingDraftError, runFramingUnit, type FramingSource } from "#director/framing.ts";
import type { FirstRoadmapInput } from "#director/roadmap/first-draft.ts";
import { allRoadmapVersions, rowsInOrder } from "#director/roadmap/versions.ts";
import { missingParts, REQUIRED_PARTS, type Part } from "#durable/concept/documents.ts";
import { putDecision, putOpenChoice } from "#durable/framing/docs.ts";
import type { Factory } from "#durable/factory.ts";
import { appendEvent } from "#durable/record/append.ts";
import { showRecord, withReader } from "#durable/record/tools.ts";
import { commitCleanClone } from "#durable/tasks/clean-clone-task.ts";
import type { CleanCloneApi, CleanCloneDocData, CommandOutcome, DecisionDocData, DecisionEvidence, OpenChoiceDocData } from "#durable/types.ts";
import { labelled } from "#knowledge/labels.ts";
import { commitUnitWork, ensureVault, writeVaultFile, inTurn } from "#knowledge/vault.ts";
import { readConfig, readSetupState } from "#record/config/read.ts";
import { parseSkeleton, SKELETON_FILE } from "#record/config/skeleton-file.ts";
import { currentCommit, git } from "#scan/git.ts";
import { buildBuildAndTest, runnable } from "#scan/profile.ts";
import { withSource } from "#scan/source.ts";
import type { Route } from "#server/http.ts";
import { whoIs } from "#server/in-words.ts";
import { hasInterface } from "#server/setup/artifacts.ts";
import { requireDecider } from "#server/setup/approver.ts";
import { commitCharterApproved, commitConstitutionApproved, commitDesignSystemApproved } from "#server/setup/registry.ts";
import { amendmentAllowed, openGateSubjects } from "./amendment-guard.ts";
import { digestOf } from "./bench-views.ts";
import { Fault, twice } from "./confirm.ts";
import { approvedSources, draftPath, readTextFile, writeDraftFile } from "./framing-common.ts";
import { partsOf } from "./knowledge-service.ts";
import { firstRoadmapIn, openFirstGateIn } from "./roadmap-draft.ts";
import type { Commit } from "./scan-service.ts";
import { act, look, modelSaid, only, plannerIn, text, type Fields } from "./web-acts.ts";

// ── the three documents ──
export type Kind = "constitution" | "charter" | "design-system";
export const HOME: Record<Kind, string> = { constitution: join(".specify", "memory", "constitution.md"), charter: join(".specify", "memory", "experience-charter.md"), "design-system": join(".specify", "memory", "design-system", "design-system.md") };
const EVENT: Record<Kind, string> = { constitution: "constitution.approved", charter: "charter.approved", "design-system": "design-system.approved" };

const numbers = (v: string): number[] => v.split(".").map((n) => Number.parseInt(n, 10) || 0);
export function compareVersions(a: string, b: string): number { const [pa, pb] = [numbers(a), numbers(b)]; for (let i = 0; i < 3; i++) if ((pa[i] ?? 0) !== (pb[i] ?? 0)) return (pa[i] ?? 0) - (pb[i] ?? 0); return 0; }
export function nextVersion(prior: string | undefined, major: boolean): string { if (!prior) return "1.0.0"; const [ma, mi] = numbers(prior); return major ? `${ma! + 1}.0.0` : `${ma}.${mi! + 1}.0`; }
const FRONT = /^---\n([\s\S]*?)\n---\n/;
/** Sets `version:` in a document's front matter, and adds the front matter when there is none. */
export function withVersion(doc: string, version: string): string {
  const fm = FRONT.exec(doc); if (!fm) return `---\nversion: ${version}\n---\n\n${doc}`;
  const body = /^version:/m.test(fm[1]!) ? fm[1]!.replace(/^version:.*$/m, `version: ${version}`) : `${fm[1]}\nversion: ${version}`; return `---\n${body}\n---\n${doc.slice(fm[0].length)}`;
}
interface Approved { version: string; at: string; by: string }
async function approvals(store: string, kind: Kind): Promise<Approved[]> { return (await showRecord(store)).filter((e) => e.type === EVENT[kind]).map((e) => ({ version: String((e.data as { version: string }).version), at: e.time, by: String((e.data as { by?: string }).by ?? e.actor) })).sort((a, b) => compareVersions(a.version, b.version)); }
/** The highest version that was approved, or undefined when none was. */
export const latestVersion = async (store: string, kind: Kind): Promise<string | undefined> => (await approvals(store, kind)).at(-1)?.version;
export async function briefState(store: string): Promise<{ approved: boolean; hasInterface: boolean }> { const latest = (await showRecord(store)).filter((e) => e.type === "brief.approved").pop(); return { approved: latest !== undefined, hasInterface: (latest?.data as { hasInterface?: boolean } | undefined)?.hasInterface === true }; }
export function faultsOf(kind: Kind, doc: string): FramingFault[] { return kind === "constitution" ? checkConstitutionPrinciples(parsePrinciples(doc)) : kind === "charter" ? checkCharter(doc) : checkDesignSystem(doc); }

/** Why KILN does not let a document be approved now. `why` is for a page, which says it in its own words. */
export interface No { why: "decider" | "brief" | "approved-already" | "none-yet" | "gate" | "faults" | "record"; detail: string; faults?: FramingFault[] }
export interface Settle { store: string; configDir: string; worktree: string; kind: Kind; mode: "approve" | "amend"; by: string; /** A design system is given something new at this feature's own gate. */ addition?: boolean; feature?: string; /** The repository had it before KILN came: it is taken as it is. */ adopted?: boolean }
/** Whether this person may, now. The text itself is looked at when it is approved. */
export async function maySettle(o: Settle): Promise<{ prior?: string } | No> {
  const { store, kind, mode } = o;
  const who = requireDecider(o.configDir, o.by); if (!who.ok) return { why: "decider", detail: who.detail }; // r70: the constitution too, as human@batorfi decided on 2027-01-02
  if (kind !== "constitution" && !o.adopted && !(await briefState(store)).approved) return { why: "brief", detail: "approve the product brief first" };
  const prior = await latestVersion(store, kind);
  if (mode === "approve" && prior !== undefined) return { why: "approved-already", detail: `a ${kind} is already approved at ${prior} — a later change is an amendment: kiln ${kind} amend` };
  if (mode === "amend" && prior === undefined) return { why: "none-yet", detail: `no ${kind} has been approved yet — approve the first one with: kiln ${kind} approve` };
  if (mode === "amend" && kind !== "constitution") { const allowed = await amendmentAllowed(store, kind, { addition: o.addition, feature: o.feature }); if (!allowed.ok) return { why: "gate", detail: allowed.detail }; }
  return prior === undefined ? {} : { prior };
}
export async function settleDocument(o: Settle & { text: string; major?: boolean; /** The commands of the factory that runs. Without them the store is opened for this one entry. */ commit?: Commit }): Promise<{ version: string } | No> {
  const { kind, by } = o, may = await maySettle(o); if ("why" in may) return may; const faults = o.adopted ? [] : faultsOf(kind, o.text); if (faults.length > 0) return { why: "faults", detail: faults.map((f) => f.detail).join("; "), faults };
  const version = nextVersion(may.prior, o.major ?? false), content = kind === "constitution" ? o.text : withVersion(o.text, version), home = join(o.worktree, HOME[kind]), where = o.commit ?? o.store, before = readTextFile(home);
  mkdirSync(dirname(home), { recursive: true }); writeFileSync(home, content, "utf8");
  const r = kind === "constitution" ? await commitConstitutionApproved(where, { by, origin: o.adopted ? "adopted" : "drafted", version }) : kind === "charter" ? await commitCharterApproved(where, { by, version, content }) : await commitDesignSystemApproved(where, { by, version, content });
  if (r.status === "refused") { if (before === undefined) rmSync(home, { force: true }); else writeFileSync(home, before, "utf8"); return { why: "record", detail: `it could not be written down: ${r.reason}` }; }
  return { version };
}

// ── technology decisions ──
export const DRAFT_MARKER = "<!-- kiln:drafted -->";
export async function readDecisions(store: string): Promise<{ choices: OpenChoiceDocData[]; decisions: DecisionDocData[] }> {
  return withReader(store, async (r) => ({ choices: (await r.docs<OpenChoiceDocData>("kiln.open-choice")).filter((d) => d.key !== "_index").map((d) => d.value), decisions: (await r.docs<DecisionDocData>("kiln.decision")).filter((d) => d.key !== "_index").map((d) => d.value) }));
}
/** None of them is decided by being listed. */
export const recordChoices = (commit: Commit, choices: ParsedOpenChoice[], listedBy: "planner" | "person"): Promise<CommandOutcome<{ count: number }>> => commit(`open-choices:${Date.now()}`, "decision.list", {}, async (tx) => { for (const c of choices) await putOpenChoice(tx, { ...c, listedBy }); return { count: choices.length }; });
export interface Deciding { choiceId: string; option: string; consequences: string; evidence: DecisionEvidence[]; binds: boolean; by: string }
/** A page of the knowledge base, a document and an entry in the record. A later decision takes the place of the earlier one and leaves it readable. */
export async function recordDecision(commit: Commit, store: string, vault: string, d: Deciding): Promise<{ outcome: CommandOutcome<{ decisionId: string; supersededId: string | null }>; pagePath: string }> {
  const { choiceId, option, consequences, evidence, binds, by } = d, { decisions } = await readDecisions(store); let n = 1; while (decisions.some((x) => x.decisionId === `${choiceId}-${n}`)) n++; const decisionId = `${choiceId}-${n}`, pagePath = `pages/decision-${decisionId}.md`;
  const page = ["---", "origin: person", "status: decided", `decided-by: ${by}`, `choice: ${choiceId}`, "---", "", `# ${choiceId}: ${option}`, "", "## Decision", option, "", "## Consequences", consequences, "", "## Evidence", ...(evidence.length ? evidence.map((e) => `- ${e.kind}: ${e.text}`) : ["- none recorded"]), ""].join("\n");
  await ensureVault(vault); await inTurn(vault, async () => { await writeVaultFile(vault, pagePath, labelled(page, "person")); await commitUnitWork(vault, `decision-${decisionId}`, [pagePath], `decision ${decisionId} recorded`); });
  const outcome = await commit(`decision:${decisionId}`, "decision.record", { choiceId }, async (tx) => {
    const rec = await putDecision(tx, { choiceId, choice: option, evidence, consequences, bindsConstitution: binds, decidedBy: by, decidedAt: Date.now(), pagePath: (id) => `pages/decision-${id}.md` });
    await appendEvent(tx, { type: "decision.recorded", subject: "factory", at: Date.now(), actor: by, data: { decisionId: rec.decisionId, choiceId, by, bindsConstitution: binds } });
    if (rec.supersededId) await appendEvent(tx, { type: "decision.superseded", subject: "factory", at: Date.now(), actor: by, data: { decisionId: rec.supersededId, supersededBy: rec.decisionId } });
    return { decisionId: rec.decisionId, supersededId: rec.supersededId };
  });
  return { outcome, pagePath };
}

// ── the walking skeleton ──
export const FOUNDATION_FLOW = "foundation", FOUNDATION_FLOW_YAML = "extends: standard\nno_triage_skip: true\nverify_from_clean_clone: true\nversion: 1\n", SKELETON_ROW = "skeleton";
export const SKELETON_SHORT = "Walking skeleton: layout, build, tests, CI, formatter and linter, one end-to-end path, quickstart and conventions page — verified from a clean clone";
/** Framing comes first: undefined when the skeleton may be begun. */
export async function beforeSkeleton(store: string): Promise<"brief" | "constitution" | undefined> { const events = await showRecord(store); return !events.some((e) => e.type === "brief.approved") ? "brief" : !events.some((e) => e.type === "constitution.approved") ? "constitution" : undefined; }
export function writeFoundationFlow(configDir: string): { path: string; existed: boolean } { const path = join(configDir, "flows", `${FOUNDATION_FLOW}.yaml`), existed = existsSync(path); if (!existed) { mkdirSync(dirname(path), { recursive: true }); writeFileSync(path, FOUNDATION_FLOW_YAML, "utf8"); } return { path, existed }; }
export const walkInputPath = (worktree: string): string => join(worktree, ".specify", "drafts", "skeleton-walk.json");
/** What starts the feature on the foundation flow. */
export function writeWalkInput(out: string, screens: boolean): void { mkdirSync(dirname(out), { recursive: true }); writeFileSync(out, `${JSON.stringify({ flow: FOUNDATION_FLOW, facts: { paths: screens ? ["web/app.tsx"] : [], labels: screens ? ["ui"] : [], journeys: [] } }, null, 2)}\n`, "utf8"); }
/** Runs it in a fresh clone and writes down what came of it. It settles no gate. */
export async function verifySkeleton(port: CleanCloneApi, commit: () => Promise<{ run: Commit; done?: () => Promise<void> }>, feature: string): Promise<{ commit: string; steps: CleanCloneDocData["steps"]; outcome: CommandOutcome<{ result: "pass" | "fail" }> }> {
  const ran = await port.run(feature), w = await commit(); try { return { ...ran, outcome: await w.run(`skeleton-verify:${feature}:${Date.now()}`, "skeleton.verify", { feature }, async (tx) => ({ result: await commitCleanClone(tx, { now: Date.now } as never, feature, ran) })) }; } finally { await w.done?.(); }
}

// ── the page ──
type Task = Kind | "open-choices" | "first-roadmap" | "skeleton";
interface Work { what: Task; since: number; state: "working" | "done" | "failed"; say?: string }
export interface FoundationDeps { f: Factory; storeDir: string; configDir: string; repoPath: string; vaultPath: string; me: () => string; cleanClone: CleanCloneApi }
const CALLED: Record<Kind, string> = { constitution: "constitution", charter: "experience charter", "design-system": "design system" }, KINDS = Object.keys(HOME) as Kind[], PART: Partial<Record<Part, string>> = { vision: "the vision", brief: "the product brief", prd: "the product requirements" };
const flat = (s: string): string => s.replace(/\s+/g, " ").trim(), upper = (s: string): string => s.charAt(0).toUpperCase() + s.slice(1), and = (l: string[]): string => (l.length < 2 ? l.join("") : `${l.slice(0, -1).join(", ")} and ${l.at(-1)}`);
const bodyOf = (doc: string): string => doc.replace(FRONT, "").replace(/^\n+/, "");
/** What stands in the editor of somebody who writes it alone. */
const FORM: Record<Kind, string> = { constitution: "### Principle 1\n\n*Cited from:* \n", charter: CHARTER_HEADINGS.map((x) => `## ${x}\n`).join("\n"), "design-system": DESIGN_SYSTEM_HEADINGS.map((x) => (x === "Tokens" ? `## Tokens\n\n${TOKEN_TIERS.map((t) => `${upper(t)}: `).join("\n\n")}\n` : `## ${x}\n`)).join("\n") };
const faultSaid = (kind: Kind | "open-choices", f: FramingFault): string => {
  const quoted = /"([^"]+)"/.exec(f.detail)?.[1] ?? "", n = /principle (\d+)/.exec(f.detail)?.[1];
  switch (f.code) { case "constitution-empty": return "It needs at least one principle."; case "constitution-empty-principle": return `Principle ${n} has no text.`; case "constitution-uncited": return `Principle ${n} does not say where it comes from.`; case "design-system-missing-tier": return `Under “Tokens” one of the three kinds is not named: ${/name the (\S+) tier/.exec(f.detail)?.[1]}.`; default: return /missing-section/.test(f.code) ? `The part “${quoted}” is missing.` : /empty-section/.test(f.code) ? `The part “${quoted}” is empty.` : /no-options/.test(f.code) ? "One of the choices has nothing to choose from." : kind === "open-choices" ? "The list names no choice that KILN can read." : `${upper(f.detail)}.`; }
};
const slug = (title: string, taken: Set<string>): string => { const base = title.toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 36).replace(/-+$/, "") || "choice"; let id = base; for (let i = 2; taken.has(id); i++) id = `${base}-${i}`; taken.add(id); return id; };

export class FoundationService {
  private readonly d: FoundationDeps;
  /** What the planner writes now, or what came of the last time. */
  private work: Work | null = null;
  constructor(d: FoundationDeps) { this.d = d; }
  private readonly commit: Commit = (key, kind, request, effect) => this.d.f.commands.run(key, kind, request, effect);
  private file(kind: Kind | "open-choices"): string { return draftPath(this.d.repoPath, `${kind}.md`); }

  // ── reading ──
  /** Whether setup found the document in the repository and nobody has changed it since. */
  private adopted(kind: Kind): boolean {
    const key = { constitution: "constitution", charter: "charter", "design-system": "designSystem" }[kind]; let c: Record<string, any> | undefined; try { c = (readSetupState(this.d.configDir)?.steps.first_factory as { choices?: Record<string, any> } | undefined)?.choices; } catch { return false; }
    return c?.factory?.factoryId === this.d.f.factoryId && c?.[key]?.origin === "adopted";
  }
  /** What waits to be read: a draft, or what stands in the repository and was not approved yet. */
  private waiting(kind: Kind, approved: boolean): { text: string; from: "draft" | "repository" | "setup"; at: number } | null {
    const at = this.file(kind), draft = readTextFile(at); if (draft !== undefined) return { text: draft, from: "draft", at: statSync(at).mtimeMs }; if (approved) return null; const home = join(this.d.repoPath, HOME[kind]), found = readTextFile(home); return found === undefined || found.trim() === "" ? null : { text: found, from: this.adopted(kind) ? "repository" : "setup", at: statSync(home).mtimeMs };
  }
  private planner(): { can: false; why: string } | ({ can: true; id: string } & ReturnType<typeof modelSaid>) { const p = plannerIn(this.d.configDir, this.d.f.factoryId); return "why" in p ? { can: false, why: p.why } : { can: true, id: p.model, ...modelSaid(readConfig(this.d.configDir), p.model) }; }
  private shown(kind: Kind, doc: string): object { const body = bodyOf(doc), principles = kind === "constitution" ? parsePrinciples(body) : []; return { text: body, ...(principles.length > 0 ? { principles: principles.map((p) => ({ parts: partsOf(p.text), from: p.citedFrom ?? null })) } : { parts: partsOf(body) }) }; }
  /** The feature at whose Experience design gate something may be added to the design system. */
  private async additionFor(): Promise<string | undefined> { return openGateSubjects(await showRecord(this.d.storeDir), "2a-experience").map((s) => /^gate:(.+):2a-experience:/.exec(s)?.[1]).find((x) => x !== undefined); }
  private async terms(kind: Kind, amend: boolean, adopted: boolean): Promise<Settle> { const feature = amend && kind === "design-system" ? await this.additionFor() : undefined; return { store: this.d.storeDir, configDir: this.d.configDir, worktree: this.d.repoPath, kind, mode: amend ? "amend" : "approve", by: this.d.me(), ...(feature ? { addition: true, feature } : {}), ...(adopted ? { adopted } : {}) }; }
  private refusal(kind: Kind, no: No): Fault {
    const name = CALLED[kind], more = { stale: true };
    switch (no.why) {
      case "decider": return new Fault(403, `only a person who may decide in this workshop approves the ${name}. Who may is on the page People`); case "brief": return new Fault(422, "the product brief is not approved yet. Its place is Concepts"); case "approved-already": case "none-yet": return new Fault(409, `the ${name} was changed in the meantime. Look at it again`, more);
      case "gate": return new Fault(422, `a change of the ${name} is approved while a Roadmap gate is open${kind === "design-system" ? ", and an addition also at the Experience design gate of a feature" : ""}. None is open now. Your text stays here`); case "faults": return new Fault(422, `it cannot be approved yet. ${no.faults!.map((f) => faultSaid(kind, f)).join(" ")}`, { field: "text" }); default: return new Fault(500, "KILN could not write it down, so nothing was done");
    }
  }
  private async document(kind: Kind, screens: boolean, briefed: boolean): Promise<object> {
    const all = await approvals(this.d.storeDir, kind), last = all.at(-1), now = last ? readTextFile(join(this.d.repoPath, HOME[kind])) : undefined, w = this.waiting(kind, last !== undefined), me = this.d.me(), taken = w?.from === "repository", may = w ? await maySettle(await this.terms(kind, last !== undefined, taken)) : {}, before = kind === "design-system" && !last && (await latestVersion(this.d.storeDir, "charter")) === undefined;
    const drafted = w?.from === "draft" ? await this.draftedBy(kind) : null, needed = kind === "constitution" || screens;
    return {
      kind, needed, state: w ? "draft" : last ? "approved" : !needed ? "not-needed" : "none", approved: last ? { version: last.version, at: last.at, by: whoIs(last.by, me), before: all.length - 1, ...(now === undefined ? { gone: true } : { seen: digestOf(bodyOf(now)), ...this.shown(kind, now) }) } : null, form: FORM[kind],
      draft: w ? { ...this.shown(kind, w.text), seen: digestOf(w.text), from: w.from, at: w.at, by: drafted, faults: taken ? [] : faultsOf(kind, w.text).map((f) => faultSaid(kind, f)), may: "why" in may ? { ok: false, why: `${upper(this.refusal(kind, may).message)}.` } : { ok: true } } : null,
      canDraft: !briefed ? { ok: false, why: "KILN drafts it from the product brief. Approve that first, in Concepts." } : !needed ? { ok: false, why: "The product brief says that this product has no screens." } : before ? { ok: false, why: "KILN drafts it from the experience charter. Approve that first." } : { ok: true },
    };
  }
  /** The model of the last draft of this kind. */
  private async draftedBy(kind: string): Promise<{ model: string; place: string } | null> {
    const t = (await withReader(this.d.storeDir, (r) => r.tasks({ kind: "kiln.unit" }))).filter((x) => (x.input as { inputs?: unknown[] } | null)?.inputs?.[0] === `framing:${kind}` && (x.outcome as { status?: string } | undefined)?.status === "completed").at(-1), id = (t?.input as { model?: string } | undefined)?.model;
    if (!id) return null; try { const m = modelSaid(readConfig(this.d.configDir), id); return { model: id, place: m.place }; } catch { return { model: id, place: "" }; }
  }
  private choicesDraft(): { text: string; seen: string; choices: ParsedOpenChoice[]; faults: FramingFault[] } | null { const raw = readTextFile(this.file("open-choices")); if (raw === undefined) return null; return { text: raw, seen: digestOf(raw), ...parseOpenChoices(raw.replace(DRAFT_MARKER, "")) }; }
  private async decisions(): Promise<object> {
    const { choices, decisions } = await readDecisions(this.d.storeDir), me = this.d.me(), newest = [...decisions].sort((a, b) => (b.decidedAt ?? 0) - (a.decidedAt ?? 0)), said = (d: DecisionDocData): object => ({ choice: d.choice ?? "", consequences: d.consequences ?? "", evidence: (d.evidence ?? []).map((e) => ({ kind: e.kind, text: e.text })), binds: !!d.bindsConstitution, at: d.decidedAt ?? null, by: whoIs(d.decidedBy ?? "", me), page: d.pagePath ? `factory/${d.pagePath.replace(/^pages\//, "").replace(/\.md$/, "")}` : null });
    const row = (c: { choiceId?: string; title?: string; options?: string[] }): object => { const mine = newest.filter((d) => d.choiceId === c.choiceId), now = mine.find((d) => d.status === "current"); return { id: c.choiceId, title: c.title ?? c.choiceId, options: c.options ?? [], now: now ? said(now) : null, earlier: mine.filter((d) => d !== now).map(said) }; }, d = this.choicesDraft();
    return { choices: [...choices.map(row), ...[...new Set(decisions.map((x) => x.choiceId!))].filter((id) => !choices.some((c) => c.choiceId === id)).map((choiceId) => row({ choiceId }))], draft: d ? { seen: d.seen, choices: d.choices.map((c) => ({ title: c.title, options: c.options })), by: d.text.startsWith(DRAFT_MARKER) ? await this.draftedBy("open-choices") : null } : null };
  }
  private async skeleton(): Promise<object> {
    const [first, rows, check] = await Promise.all([beforeSkeleton(this.d.storeDir), rowsInOrder(this.d.storeDir), withReader(this.d.storeDir, (r) => r.snapshot<CleanCloneDocData>("kiln.clean-clone", SKELETON_ROW))]);
    return { waits: first === "brief" ? "the product brief" : first === "constitution" ? "the constitution" : null, begun: rows.some((r) => r.id === SKELETON_ROW), check: check?.result ? { ok: check.result === "pass", at: check.verifiedAt ?? null, commit: (check.commit ?? "").slice(0, 7), steps: (check.steps ?? []).map((s) => ({ name: s.name, command: s.command, ok: s.ok, tail: s.ok ? "" : s.tail })) } : null };
  }
  private async first(): Promise<{ missing: Part[]; constitution: boolean; begun: boolean }> { const [missing, versions, c] = await Promise.all([withReader(this.d.storeDir, (r) => missingParts((name, key) => r.snapshot(name, key))), allRoadmapVersions(this.d.storeDir), latestVersion(this.d.storeDir, "constitution")]); return { missing, constitution: c !== undefined, begun: versions.length > 0 }; }
  async page(): Promise<object> {
    const work = this.work && { ...this.work }, brief = await briefState(this.d.storeDir), screens = brief.approved ? brief.hasInterface : hasInterface(this.d.repoPath), [constitution, charter, design, decisions, skeleton, first, required] = await Promise.all([this.document("constitution", screens, brief.approved), this.document("charter", screens, brief.approved), this.document("design-system", screens, brief.approved), this.decisions(), this.skeleton(), this.first(), withReader(this.d.storeDir, async (r) => (await r.snapshot<{ required?: boolean }>("kiln.concept-policy", "policy"))?.required === true)]);
    const p = this.planner(), events = (await showRecord(this.d.storeDir)).filter((e) => e.type === "brief.approved");
    return { factory: this.d.f.factoryId, work, planner: p.can ? { can: true, model: p.model, place: p.place } : p, concept: { required, approved: brief.approved, at: events.at(-1)?.time ?? null, missing: required ? first.missing.map((x) => PART[x] ?? x) : [], of: REQUIRED_PARTS.length, screens }, documents: [constitution, charter, design], decisions, skeleton, roadmap: { begun: first.begun, waits: [...first.missing.map((x) => PART[x] ?? x), ...(first.constitution ? [] : ["the constitution"])] } };
  }

  // ── acts ──
  private kind(a: Fields): Kind { if (!KINDS.includes(a.kind as Kind)) throw new Fault(400, "KILN does not know this document"); return a.kind as Kind; }
  private idle(): void { if (this.work?.state === "working") throw new Fault(409, "the planner writes something else now. Ask when it is done"); }
  private begin(what: Task, go: () => Promise<string>, wrong: (e: Error) => string): void {
    const work: Work = { what, since: Date.now(), state: "working" }; this.work = work;
    void go().then((say) => { work.say = say; work.state = "done"; }, (e: Error) => { console.error(`note: ${what} did not come about: ${e.message}`); work.say = wrong(e); work.state = "failed"; });
  }
  private readonly failedAs = (what: Kind | "open-choices") => (e: Error): string => e instanceof FramingDraftError && e.faults.length > 0 ? `What the model wrote cannot be used, also not the second time. ${e.faults.map((f) => faultSaid(what, f)).join(" ")} Ask again, or write it yourself.` : /did not finish within/.test(e.message) ? "The model did not finish in ten minutes. Nothing was changed." : "The model did not finish. Nothing was changed. What went wrong is in the terminal.";
  private seen(a: Fields, now: { text: string } | null): string { if (!now) throw new Fault(409, "there is nothing to read here any more", { stale: true }); if (a.seen !== digestOf(now.text)) throw new Fault(409, "the text was changed since you read it. Look at it again", { stale: true }); return now.text; }

  /** What the planner said of its last draft is old once a person has done something with it. */
  async act(a: Fields): Promise<object> { const r = await this.go(a), what = a.act === "choices" ? "open-choices" : a.kind; if (["save", "approve", "drop", "choices"].includes(a.act as string) && "done" in r && this.work?.what === what && this.work?.state !== "working") this.work = null; return r; }
  private async go(a: Fields): Promise<object> {
    switch (a.act) {
      case "draft": return this.draft(a);
      case "save": {
        only(a, ["kind", "seen", "text"]); const kind = this.kind(a), said = text(a, "text", 200_000, true, "write something first")!, w = this.waiting(kind, (await latestVersion(this.d.storeDir, kind)) !== undefined), home = readTextFile(join(this.d.repoPath, HOME[kind])); if (this.work?.state === "working" && this.work.what === kind) throw new Fault(409, "the planner writes this very text now. Wait until it is done");
        if (w) this.seen(a, w); else if (a.seen !== undefined) throw new Fault(409, "there is nothing to read here any more", { stale: true }); // front matter is not shown in the editor, and is not lost by it
        const front = FRONT.exec(w?.text ?? home ?? "")?.[0], next = `${front ? `${front}\n` : ""}${bodyOf(said).trimEnd()}\n`; writeDraftFile(this.file(kind), next); return { done: "save", seen: digestOf(next) };
      }
      case "drop": {
        only(a, ["kind", "seen"]); const kind = this.kind(a), at = this.file(kind), doc = readTextFile(at); this.seen(a, doc === undefined ? null : { text: doc });
        return twice(a, { title: "Throw this draft away?", says: [`The draft of the ${CALLED[kind]} is deleted, with what was changed in it. It cannot be had back. What is approved stays.`] }, [kind, a.seen], async () => { rmSync(at, { force: true }); return { done: "drop" }; });
      }
      case "approve": return this.approve(a);
      case "choices": return this.choices(a);
      case "decide": return this.decide(a);
      case "roadmap": return this.roadmap(a);
      case "skeleton": return this.beginSkeleton(a);
      case "check": return this.check(a);
      default: throw new Fault(400, "KILN does not know this act");
    }
  }
  private async draft(a: Fields): Promise<object> {
    only(a, ["kind", "notes"]); const what = a.kind === "open-choices" ? "open-choices" : this.kind(a), notes = text(a, "notes", 20_000, false), { storeDir: store, repoPath } = this.d; this.idle(); const p = this.planner(); if (!p.can) throw new Fault(422, p.why); if (notes !== undefined && what !== "design-system") throw new Fault(400, "notes belong to the design system");
    const sources: FramingSource[] = await approvedSources(store, this.d.vaultPath), brief = await briefState(store); if (!brief.approved || sources.length === 0) throw new Fault(422, "KILN drafts it from the product brief. Approve that first, in Concepts");
    if ((what === "charter" || what === "design-system") && !brief.hasInterface) throw new Fault(422, "the product brief says that this product has no screens"); if (what === "design-system") { if ((await latestVersion(store, "charter")) === undefined) throw new Fault(422, "KILN drafts it from the experience charter. Approve that first"); const charter = readTextFile(join(repoPath, HOME.charter)); if (charter === undefined) throw new Fault(422, "the file of the experience charter is gone"); sources.push({ name: "Experience charter", text: charter }); if (notes?.trim()) sources.push({ name: "Brand notes", text: notes }); }
    const old = readTextFile(this.file(what)), name = what === "open-choices" ? "the technology choices that are open" : `the ${CALLED[what]}`, model = { model: p.model, place: p.place, price: p.price, left: p.left };
    return twice(a, { title: `Draft ${name}?`, says: [`The model reads: ${sources.map((s) => `“${s.name}”`).join(", ")}.`, ...(old === undefined ? [] : ["The draft that is here now is replaced, with what was changed in it."]), "Nothing is approved by it. You read it first."], model }, [what, notes ?? null, model, old === undefined ? null : digestOf(old), sources.map((s) => digestOf(s.text))], async () => {
      this.idle(); this.begin(what, async () => { const out = await runFramingUnit(this.d.f, `framing-${what}-${Date.now()}`, p.id, repoPath, what, sources); writeDraftFile(this.file(what), what === "constitution" ? renderPrinciples(out.citations) : what === "open-choices" ? `${DRAFT_MARKER}\n${out.markdown}` : out.markdown); return what === "open-choices" ? "The list is there for you to read." : `The draft of ${name} is there for you to read.`; }, this.failedAs(what)); return { done: "draft" };
    });
  }
  private async approve(a: Fields): Promise<object> {
    only(a, ["kind", "seen", "major"]); if (a.major !== undefined && typeof a.major !== "boolean") throw new Fault(400, "major is yes or no"); const kind = this.kind(a), amend = (await latestVersion(this.d.storeDir, kind)) !== undefined, w = this.waiting(kind, amend), doc = this.seen(a, w);
    const r = await settleDocument({ ...(await this.terms(kind, amend, w!.from === "repository")), text: doc, major: a.major === true, commit: this.commit }); if ("why" in r) throw this.refusal(kind, r); rmSync(this.file(kind), { force: true }); return { done: "approve", version: r.version };
  }
  /** The list as the person leaves it. What it is called inside KILN comes from its title. */
  private async choices(a: Fields): Promise<object> {
    only(a, ["seen", "choices"]); const d = this.choicesDraft(), list = a.choices; if (d ? a.seen !== d.seen : a.seen !== undefined) throw new Fault(409, "the list was changed since you read it. Look at it again", { stale: true }); if (!Array.isArray(list) || list.length === 0 || list.length > 30) throw new Fault(400, "name at least one choice", { field: "choices" });
    const { choices: known } = await readDecisions(this.d.storeDir), taken = new Set(known.map((c) => c.choiceId!)), out: ParsedOpenChoice[] = list.map((x: unknown) => { const c = x as { title?: unknown; options?: unknown }; if (typeof c !== "object" || c === null || typeof c.title !== "string" || flat(c.title) === "" || c.title.length > 200) throw new Fault(422, "say what is to be chosen", { field: "choices" }); const options = Array.isArray(c.options) && c.options.every((o) => typeof o === "string" && o.length <= 300) ? [...new Set((c.options as string[]).map(flat).filter((o) => o !== ""))] : []; if (options.length < 2 || options.length > 12) throw new Fault(422, `“${flat(c.title)}” needs two possibilities or more`, { field: "choices" }); const title = flat(c.title); return { choiceId: known.find((k) => k.title === title)?.choiceId ?? slug(title, taken), title, options }; });
    if (new Set(out.map((c) => c.choiceId)).size < out.length) throw new Fault(422, "two of the choices are the same", { field: "choices" }); this.did(await recordChoices(this.commit, out, d?.text.startsWith(DRAFT_MARKER) ? "planner" : "person")); rmSync(this.file("open-choices"), { force: true }); return { done: "choices", count: out.length };
  }
  private did(r: { status: string }): void { if (r.status === "refused") throw new Fault(500, "KILN could not write it down, so nothing was done"); }
  private async decide(a: Fields): Promise<object> {
    only(a, ["choice", "option", "consequences", "evidence", "constitution", "seen"]); const id = text(a, "choice", 60, true)!, option = flat(text(a, "option", 300, true, "choose one first")!), consequences = text(a, "consequences", 5000, true, "say what follows from it")!.trim(), found = text(a, "evidence", 2000, false)?.trim(), next = text(a, "constitution", 200_000, false), { choices, decisions } = await readDecisions(this.d.storeDir), c = choices.find((x) => x.choiceId === id); if (!c) throw new Fault(404, "that choice is not in the list any more", { stale: true });
    const now = decisions.find((x) => x.choiceId === id && x.status === "current"), by = this.d.me(), evidence: DecisionEvidence[] = (found ?? "").split("\n").map((l) => l.trim()).filter((l) => l !== "").map((l) => ({ kind: /^https?:\/\/\S+$/.test(l) ? "link" as const : "note" as const, text: l }));
    if (next !== undefined) { const faults = faultsOf("constitution", next); if (faults.length > 0) throw new Fault(422, `the constitution cannot stand like this. ${faults.map((f) => faultSaid("constitution", f)).join(" ")}`, { field: "constitution" }); if ((await latestVersion(this.d.storeDir, "constitution")) === undefined) throw new Fault(422, "there is no approved constitution yet that it could change", { field: "constitution" }); const cur = readTextFile(join(this.d.repoPath, HOME.constitution)); if (a.seen !== digestOf(bodyOf(cur ?? ""))) throw new Fault(409, "the constitution was changed since you read it. Look at it again", { stale: true }); }
    const go = async (): Promise<object> => {
      if (next !== undefined) { const r = await settleDocument({ ...(await this.terms("constitution", true, false)), text: next, commit: this.commit }); if ("why" in r) throw this.refusal("constitution", r); } // first: when it fails, nothing is decided
      const r = await recordDecision(this.commit, this.d.storeDir, this.d.vaultPath, { choiceId: id, option, consequences, evidence, binds: next !== undefined, by }); this.did(r.outcome); return { done: "decide" };
    };
    return now ? twice(a, { title: `Decide “${c.title}” again?`, says: [`Until now it is: ${now.choice}. From now on it is: ${option}.`, "The earlier decision stays readable, and is marked as replaced."] }, [id, option, consequences, now.decisionId, evidence, next ?? null], go) : go();
  }
  private async roadmap(a: Fields): Promise<object> {
    only(a, ["goal", "mustHaves", "constraints", "order", "fromCode"]); if (a.fromCode !== undefined && typeof a.fromCode !== "boolean") throw new Fault(400, "fromCode is yes or no"); this.idle(); const first = await this.first(); if (first.begun) throw new Fault(409, "there is a roadmap already. It is changed on its own page", { stale: true }); const waits = [...first.missing.map((x) => PART[x] ?? x), ...(first.constitution ? [] : ["the constitution"])]; if (waits.length > 0) throw new Fault(422, `the first roadmap waits for ${and(waits)}`);
    const p = this.planner(); if (!p.can) throw new Fault(422, p.why); const lines = (n: string): string[] | undefined => { const v = text(a, n, 5000, false)?.split("\n").map((l) => l.trim()).filter((l) => l !== ""); return v?.length ? v : undefined; }, input: FirstRoadmapInput = a.fromCode === true ? { fromOpenIssues: true } : { goal: text(a, "goal", 5000, true, "say what should be reached first")!.trim(), mustHaves: lines("mustHaves"), constraints: lines("constraints"), orderPreferences: lines("order") }, model = { model: p.model, place: p.place, price: p.price, left: p.left }, { storeDir: store, configDir, repoPath, vaultPath: vault, f } = this.d, by = this.d.me();
    return twice(a, { title: "Ask the planner for the first roadmap?", says: [a.fromCode === true ? "It reads the approved concepts, the names of the files and the lines that are marked TODO, and may look into the files of this factory." : "It reads what you wrote here and the approved concepts, and may look into the files of this factory.", "It proposes two to four features. Then the first Roadmap gate opens, and you decide there.", "If its answer cannot be used, KILN asks it once more. That costs again."], model }, [input, model, first], async () => {
      this.idle(); this.begin("first-roadmap", async () => {
        const r = await firstRoadmapIn(f, { store, configDir, factoryId: f.factoryId, workspace: repoPath, model: p.id, by, input, vault }); if (r.refused) throw new Error(r.detail); const gate = await openFirstGateIn(f, f.factoryId); if (!gate.opened) throw new Error(gate.detail ?? "the Roadmap gate did not open");
        return `The planner proposes ${r.rowIds.length} features. The first Roadmap gate is open.${r.draft.leftOut ? ` There was no room for all of the approved concepts. It did not read: ${r.draft.leftOut.join("; ")}.` : ""}`;
      }, (e) => /did not contain 2 to 4/.test(e.message) ? "What the planner wrote could not be read as a roadmap. Nothing was taken from it. Ask again." : /requirements that the approved PRD does not have/.test(e.message) ? "The planner named requirements that do not exist. Nothing was taken from it. Ask again." : "The planner did not finish. What went wrong is in the terminal."); return { done: "roadmap" };
    });
  }
  private async beginSkeleton(a: Fields): Promise<object> {
    only(a, []); const s = await this.skeleton() as { waits: string | null; begun: boolean }; if (s.waits) throw new Fault(422, `the walking skeleton waits for ${s.waits}`); if (s.begun) throw new Fault(409, "it stands on the roadmap already", { stale: true });
    return twice(a, { title: "Put the walking skeleton on the roadmap?", says: ["It is a feature of its own: layout, build, tests, formatter and one path through the whole product.", "KILN writes a way of working for it, in which no step is left out and the result has to build in a fresh copy of the repository."] }, ["skeleton"], async () => {
      const { hasInterface: screens } = await briefState(this.d.storeDir); writeFoundationFlow(this.d.configDir); this.did(await this.d.f.editRoadmapRow(SKELETON_ROW, { short: SKELETON_SHORT, deps: [] }, this.d.me())); writeWalkInput(walkInputPath(this.d.repoPath), screens); return { done: "skeleton" };
    });
  }
  /** Commands of the repository run on this machine: they are shown as they are, and only exactly those run. */
  private async check(a: Fields): Promise<object> {
    only(a, []); this.idle(); const { repoPath } = this.d, commit = await currentCommit(repoPath).catch(() => null); if (!commit) throw new Fault(422, "nothing is committed in this factory yet, so there is nothing to check");
    const found = await withSource(repoPath, { commit }, (s) => buildBuildAndTest(s)), path = await git(repoPath, ["show", `${commit}:${SKELETON_FILE}`]).then((t) => parseSkeleton(t)?.thinPath, () => undefined), commands = [...found.buildCommands, ...found.testCommands].map(runnable); if (commands.length === 0) throw new Fault(422, "KILN found no command here that builds or tests");
    return twice(a, { title: "Check it in a fresh copy?", says: [`KILN copies commit ${commit.slice(0, 7)} into an empty folder and runs these commands of the repository there, on this machine.${path ? "" : " The repository does not say yet which command goes through the whole product, so the check cannot pass."}`, "The copy is deleted afterwards. No gate is decided by it."], commands: [...commands, ...(path ? [path] : [])] }, [commit, commands, path ?? null], async () => {
      this.idle(); this.begin("skeleton", async () => { const r = await verifySkeleton(this.d.cleanClone, async () => ({ run: this.commit }), SKELETON_ROW); if (r.outcome.status === "refused") throw new Error(r.outcome.reason); return r.outcome.result.result === "pass" ? "It builds and runs in a fresh copy." : "It did not pass in a fresh copy. What failed is below."; }, () => "The check did not finish. What went wrong is in the terminal."); return { done: "check" };
    });
  }

  routes(): Route[] { return [look("/foundations", () => this.page()), act("/foundations/act", (a) => this.act(a))]; }
}
