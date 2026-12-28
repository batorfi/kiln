// r61 T061 (FR-052): the scan of a factory's code, out of `scan-commands.ts`: what the command and the page *Code* share. The command writes with a writer of its own and opens the factory; the page asks the factory that runs, with the same events.
import { basename } from "node:path";
import { actorFor } from "#contracts/events/grammar.ts";
import type { Factory } from "#durable/factory.ts";
import { sha256Hex as sha256 } from "#durable/canonical.ts";
import { appendEvent } from "#durable/record/append.ts";
import { showRecord, withReader } from "#durable/record/tools.ts";
import type { CommandOutcome, JSON as Json, Key } from "#durable/types.ts";
import type { Tx } from "#durable/store.ts";
import { adoptedIn } from "#explore/adopt.ts";
import { put } from "#explore/keep.ts";
import { addRawSource, commitUnitWork, readVaultFile } from "#knowledge/vault.ts";
import { modelLocalityOf } from "#record/config/locality.ts";
import { readConfig, type ParsedConfig } from "#record/config/read.ts";
import { alone, correctionSlug, readCorrections, withCorrections, withoutCorrections, type Correction } from "#scan/corrections.ts";
import { currentCommit, git, GitFailure } from "#scan/git.ts";
import type { InventoryResult } from "#scan/inventory.ts";
import { checkPageDrift, driftedPages, modulePagePath, readRawScanFact, sameCode, writeScanPage } from "#scan/pages.ts";
import { estimateMs, renderProfilePage } from "#scan/profile-page.ts";
import { buildProfile, recordCorrection, type CodebaseProfile } from "#scan/profile.ts";
import type { ReconciliationResult } from "#scan/reconciliation.ts";
import { printable, withholdSecrets } from "#scan/secrets.ts";
import type { FactoryPlaces, Shown } from "./place-service.ts";
import { withSource } from "#scan/source.ts";
import { moduleId, type StructureResult } from "#scan/structure.ts";
import { ALL_SCAN_PASS_NAMES, lastUnderstanding, type AllScanPassName, type ScanCheckpoint, type ScanResult } from "#scan/task.ts";
import type { Route } from "#server/http.ts";
import { whoIs } from "#server/in-words.ts";
import { hasInterface } from "#server/setup/artifacts.ts";
import { Fault, twice } from "./confirm.ts";
import { act, look, modelSaid, only, text, type Fields } from "./web-acts.ts";

// ── what the command and the page share ──
/** One entry or more in the record, by whichever writer the caller has. */
export type Commit = <T extends Json>(key: Key, kind: string, request: Json, effect: (tx: Tx) => Promise<T>) => Promise<CommandOutcome<T>>;
export interface Estimate { scope: string; passes: AllScanPassName[]; estimateMs: number; fileCount: number }

/** FR-003 of r30: what a person corrected wins over a fresh reading. It is taken from the record each time. */
export async function profileNow(store: string, repoPath: string): Promise<CodebaseProfile> {
  let profile = await buildProfile(repoPath);
  for (const e of await showRecord(store)) if (e.type === "codebase.profile-corrected") { const d = e.data as { field: string; value: string; by: string }; profile = recordCorrection(profile, d.field, d.value, d.by); }
  return profile;
}
export async function writeProfile(commit: Commit, vaultPath: string, profile: CodebaseProfile): Promise<CommandOutcome<{ ok: boolean }>> {
  await writeScanPage(vaultPath, { relativePath: "pages/codebase/profile.md", citedCommit: profile.commit ?? "HEAD", label: "measured", body: renderProfilePage(profile) });
  return commit("codebase-profile", "codebase.profile", {}, async (tx) => {
    await appendEvent(tx, { type: "codebase.profiled", subject: "codebase", at: Date.now(), actor: "system", cause: "codebase-profile", data: { categories: ["shape", "build-and-test", "conventions", "guidance", "history", "risk"] } });
    return { ok: true };
  });
}
/** `by` is a whole actor, such as `human@anna`. */
export const recordCorrected = (commit: Commit, key: Key, field: string, value: string, by: string): Promise<CommandOutcome<{ ok: boolean }>> => commit(key, "codebase.correct", { field, value }, async (tx) => {
  await appendEvent(tx, { type: "codebase.profile-corrected", subject: "codebase", at: Date.now(), actor: by, cause: `codebase-correct:${field}`.slice(0, 200), data: { field, value, by } });
  return { ok: true };
});

/** FR-010 of r30: a light guess from the number of files. All seven passes always run; whether a model describes the modules shows when it is asked. */
export async function estimateScan(repoPath: string): Promise<Estimate> {
  const fileCount = await withSource(repoPath, {}, async (s) => s.files.length);
  return { scope: "whole-repository", passes: [...ALL_SCAN_PASS_NAMES], estimateMs: estimateMs(fileCount), fileCount };
}
export const recordEstimate = (commit: Commit, e: Estimate): Promise<CommandOutcome<{ ok: boolean }>> => commit(`scan-estimate:${Date.now()}`, "scan.estimate", {}, async (tx) => {
  await appendEvent(tx, { type: "scan.estimated", subject: "scan", at: Date.now(), actor: "system", cause: "scan-estimate", data: { scope: e.scope, passes: e.passes, estimateMs: e.estimateMs } });
  return { ok: true };
});

export interface Came { space: string; commit: string; exclude: string[]; scan: ScanResult; left: number }
export const scansIn = (store: string): Promise<{ id: number; status: string; input: unknown; checkpoint?: unknown; outcome?: { status: string; result?: unknown; message?: string; reason?: string } }[]> => withReader(store, (r) => r.tasks({ kind: "kiln.scan" })) as never;
/** The scan that came with an explore space, when it was of the code as it is now and this factory has not scanned since. `left`: modules that no model has described. */
export async function cameWithSpace(store: string, repoPath: string, vaultPath: string): Promise<Came | undefined> {
  const a = await adoptedIn(store);
  if (!a?.commit || !a.scan || (await scansIn(store)).length > 0) return undefined;
  const commit = a.commit, facts = await Promise.all(["inventory", "structure", "repository", "build-ci", "complexity"].map((x) => readRawScanFact(vaultPath, commit, x)));
  if (facts.includes(undefined) || !(await sameCode(repoPath, commit, await currentCommit(repoPath)))) return undefined;
  return { space: a.space ?? "", commit, exclude: a.exclude ?? [], scan: a.scan, left: Math.max(0, (JSON.parse(facts[1]!) as StructureResult).modules.length - a.scan.modulesWritten) };
}

export interface Wanted { repoPath: string; vaultPath: string; model: string; noModel?: boolean; sentTo?: string }
/** r60 (FR-023): the code goes on, and is read again. One that was cut off goes on; one that read this very commit is not repeated: `same`. */
export async function scanMeant(store: string, wanted: Wanted): Promise<{ same: number | null; numbered: (key: string) => string }> {
  const before = await scansIn(store), last = before.at(-1), had = last?.input as Wanted | undefined;
  const asBefore = had !== undefined && had.repoPath === wanted.repoPath && had.vaultPath === wanted.vaultPath && had.model === wanted.model && had.noModel === wanted.noModel;
  const running = last !== undefined && last.status !== "terminal", read = last?.outcome?.status === "completed" ? (last.outcome.result as ScanResult).commit : undefined;
  const same = running || (asBefore && read !== undefined && read === (await currentCommit(wanted.repoPath))), nth = same ? before.length - 1 : before.length, numbered = (key: string): string => (nth === 0 ? key : `${key}:${nth + 1}`);
  return { same: same ? last!.id : null, numbered };
}
/** `create` is asked for after the start is written down: the command opens the factory only then. */
export async function beginScan(o: { store: string; commit: Commit; create: () => Promise<Factory["tasks"]["create"]>; wanted: Wanted; scope: string; came?: Came }): Promise<{ id: number } | { refused: string }> {
  const { wanted, came } = o, { same, numbered } = await scanMeant(o.store, wanted);
  const said = await o.commit(numbered("scan-start"), "scan.start", {}, async (tx) => { await appendEvent(tx, { type: "scan.started", subject: "scan", at: Date.now(), actor: "system", cause: "scan-start", data: { scope: o.scope } }); return { ok: true }; });
  if (said.status === "refused") return { refused: `commit refused: ${said.reason}` };
  const create = await o.create();
  if (same !== null) return { id: same };
  const made = await create(numbered("kiln-scan"), "kiln.scan", { ...wanted, ...(came ? { commit: came.commit, factsHere: true, exclude: came.exclude } : {}) } as unknown as Json, { kind: "factory" });
  return made.status === "refused" ? { refused: `could not start the scan: ${made.reason}` } : { id: made.id };
}

export interface Status { started: boolean; status?: string; phase?: string | null; moduleIndex?: number | null; waitingOnLane?: boolean; fromSpace?: string; commit?: string }
export async function scanStatus(store: string): Promise<Status> {
  const latest = (await scansIn(store)).at(-1);
  if (!latest) { const a = await adoptedIn(store); return a?.commit ? { started: true, status: "terminal", phase: null, moduleIndex: null, waitingOnLane: false, fromSpace: a.space, commit: a.commit } : { started: false }; }
  const c = latest.checkpoint as { phase?: string; moduleIndex?: number } | undefined;
  // Waiting while a module is with the model means that the scan waits for its turn, as any other step does. It is no state of its own.
  return { started: true, status: latest.status, phase: c?.phase ?? null, moduleIndex: c?.moduleIndex ?? null, waitingOnLane: latest.status === "waiting" && c?.phase === "understanding-collect" };
}
export type Report = ScanResult & { drifted?: string[]; fromSpace?: string };
/** The last scan that ended, when it was completed. With the repository and the knowledge base: which of its pages may no longer hold. */
export async function scanReport(store: string, at?: { repoPath: string; vaultPath: string }): Promise<Report | null> {
  const latest = [...(await scansIn(store))].reverse().find((t) => t.status === "terminal"), a = latest ? undefined : await adoptedIn(store);
  if (!a?.scan && latest?.outcome?.status !== "completed") return null;
  const result = a?.scan ?? (latest!.outcome!.result as ScanResult); let drifted: string[] | undefined;
  if (at) {
    const now = await currentCommit(at.repoPath);
    drifted = a ? (await driftedPages(at.vaultPath, now, at.repoPath)).map((d) => d.page) : []; // what a space brought holds more pages than its last scan wrote
    if (!a) for (const p of [...result.pagesWritten, ...(result.modulePages ?? [])]) if ((await checkPageDrift(at.vaultPath, p, now, at.repoPath))?.drifted) drifted.push(p);
  }
  return { ...result, drifted, ...(a ? { fromSpace: a.space } : {}) };
}

// ── the page ──
/** Set by a person, read by the scan before each module. It holds for the scan that runs now, and as long as this process does. */
export interface Stops { now: boolean }
export interface ScanServiceDeps { f: Factory; storeDir: string; configDir: string; repoPath: string; vaultPath: string; me: () => string; stops: Stops; /** r44. Left out: places are shown as text. */ places?: FactoryPlaces }
const ROLE = "codebase-understanding", QUESTIONS = "pages/codebase/Open questions.md", MOST = 200;
const PHASE: Record<string, string> = { inventory: "KILN looks at every file", structure: "KILN reads what the modules are and use", repository: "KILN reads the history", "build-ci": "KILN reads how it is built and tested", reconciliation: "KILN compares the documents with the code", synthesis: "KILN writes the pages" };
const clean = (s: string): string => withholdSecrets(printable(s)).text;
/** A field of the profile, as a person reads it. */
const FIELDS: { field: string; name: string; says: (p: CodebaseProfile, repo: string) => string[]; code?: true }[] = [
  { field: "shape.languages", name: "Languages", says: (p) => [p.shape.languages.join(", ")] }, { field: "shape.modules", name: "Main folders", says: (p) => [p.shape.modules.join(", ")] }, { field: "shape.entryPoints", name: "It starts in", says: (p) => p.shape.entryPoints, code: true },
  { field: "buildAndTest.buildCommands", name: "Build", says: (p) => p.buildAndTest.buildCommands, code: true }, { field: "buildAndTest.testCommands", name: "Tests", says: (p) => p.buildAndTest.testCommands, code: true },
  { field: "shape.interface", name: "Has screens", says: (_p, repo) => [hasInterface(repo) ? "yes" : "no"] }, { field: "conventions.formatter", name: "Formatter", says: (p) => [p.conventions.formatter ?? ""], code: true }, { field: "conventions.linter", name: "Linter", says: (p) => [p.conventions.linter ?? ""], code: true },
];
interface Question { id: string; about: string; page: string; text: string }

export class ScanService {
  private readonly d: ScanServiceDeps;
  /** Reading a repository takes a while, and what one commit says does not change. */
  private read?: { commit: string; profile: Promise<CodebaseProfile>; files: Promise<number> };
  constructor(d: ScanServiceDeps) { this.d = d; }
  private readonly commit: Commit = (key, kind, request, effect) => this.d.f.commands.run(key, kind, request, effect);
  private did(r: { status: string }): void { if (r.status === "refused") throw new Fault(500, "KILN could not write it down, so nothing was done"); }

  private async head(): Promise<string> { try { return await currentCommit(this.d.repoPath); } catch (e) { if (e instanceof GitFailure) throw new Fault(422, `the repository could not be read: ${e.reason}`); throw e; } }
  private async fresh(): Promise<{ commit: string; profile: CodebaseProfile; files: number }> {
    const commit = await this.head(); if (this.read?.commit !== commit) this.read = { commit, profile: buildProfile(this.d.repoPath), files: estimateScan(this.d.repoPath).then((e) => e.fileCount) };
    try { return { commit, profile: await this.read!.profile, files: await this.read!.files }; } catch (e) { this.read = undefined; if (e instanceof GitFailure) throw new Fault(422, `the repository could not be read: ${e.reason}`); throw e; }
  }
  private config(): ParsedConfig | null { try { return readConfig(this.d.configDir); } catch { return null; } }
  /** Which model describes a module: the one that the workshop set for it. Another one can be taken for a scan. */
  private models(): { model: string | null; all: string[]; why?: string } {
    const c = this.config(); if (!c) return { model: null, all: [], why: "the settings of this workshop cannot be read" };
    const all = [...c.models.keys()].map(String), tier = c.tiers[ROLE]; if (!c.roles.has(ROLE) || typeof tier !== "string") return { model: null, all: [], why: "no model is set for describing modules. Choose one on Models & policy" };
    const own = [...c.models.values()].find((m) => m.tier === tier); return { model: own ? String(own.id) : all[0] ?? null, all, ...(all.length === 0 ? { why: "this workshop has no model yet. Choose one on Models & policy" } : {}) };
  }

  /** What a scan of `commit` found out, module by module, as far as it came. */
  private async found(commit: string): Promise<{ modules: string[]; described: number; not: { module: string; why: string }[]; questions: Question[] }> {
    const s = await readRawScanFact(this.d.vaultPath, commit, "structure"), modules = s === undefined ? [] : (JSON.parse(s) as StructureResult).modules.map(moduleId), not: { module: string; why: string }[] = [], questions: Question[] = []; let described = 0;
    for (const m of modules) {
      const { fact } = await lastUnderstanding(this.d.vaultPath, commit, m); if (!fact) continue; if (fact.status === "failed") { not.push({ module: m, why: clean(fact.reason) }); continue; }
      described++; for (const q of fact.openQuestions) questions.push({ id: sha256(`${m}\n${q}`).slice(0, 12), about: m, page: modulePagePath(m), text: q });
    }
    return { modules, described, not, questions };
  }

  async page(): Promise<object> {
    const { storeDir: store, vaultPath: vault, repoPath: repo } = this.d, me = this.d.me(), [fresh, tasks, came] = await Promise.all([this.fresh(), scansIn(store), adoptedIn(store)]), last = tasks.at(-1), running = last !== undefined && last.status !== "terminal";
    const done = await scanReport(store, { repoPath: repo, vaultPath: vault }), commit = running ? (last.checkpoint as ScanCheckpoint).commit ?? null : null, now = commit ? await this.found(commit) : null, c = last?.checkpoint as { phase?: string; moduleIndex?: number } | undefined;
    const at = running ? { phase: c?.phase ?? "inventory", n: c?.moduleIndex ?? null } : null, withModel = at !== null && at.phase.startsWith("understanding");
    const models = this.models(), conf = this.config(), corrections = (await showRecord(store)).filter((e) => e.type === "codebase.profile-corrected").map((e) => ({ ...(e.data as { field: string; value: string; by: string }), at: e.time }));
    return {
      commit: fresh.commit.slice(0, 7), files: fresh.files, takesMs: estimateMs(fresh.files), left: fresh.profile.uncommitted ?? null,
      model: models.model && conf ? modelSaid(conf, models.model) : null, models: conf ? models.all.map((m) => modelSaid(conf, m)) : [], why: models.why ?? null,
      running: at && { says: withModel ? null : PHASE[at.phase] ?? "KILN works on it", module: withModel ? now?.modules[at.n ?? 0] ?? null : null, n: withModel ? (at.n ?? 0) + 1 : null, of: now?.modules.length ?? null, written: now?.described ?? 0, questions: now?.questions.length ?? 0, waits: last!.status === "waiting" && at.phase === "understanding-collect", stopping: this.d.stops.now, model: (last!.input as Wanted).noModel ? null : (last!.input as Wanted).model },
      ended: !running && last?.outcome && last.outcome.status !== "completed" ? (last.outcome.status === "aborted" ? "It was stopped. What it had written stays, and the next scan goes on from there." : `It came to nothing: ${clean(last.outcome.message ?? "the reason was not kept")}`) : null,
      last: done ? await this.report(done, fresh.commit) : null, came: done?.fromSpace ?? (came?.commit ? came.space ?? null : null),
      profile: FIELDS.map((x) => { const own = corrections.filter((k) => k.field === x.field).at(-1); return { field: x.field, name: x.name, code: x.code === true, says: x.says(fresh.profile, repo).filter((s) => s !== "").slice(0, 12).map(clean), corrected: own ? { text: clean(own.value), by: whoIs(own.by, me), at: own.at } : null }; }),
      risks: Object.fromEntries(await Promise.all(([["secrets", "secrets-like"], ["fixed", "frequently-fixed"]] as const).map(async ([name, kind]) => [name, await Promise.all(fresh.profile.risks.filter((r) => r.kind === kind).slice(0, 20).map(async (r) => ({ text: clean(r.location), at: await this.spot(r.location, fresh.commit) })))]))),
    };
  }
  /** r44: `src/a.ts:12` or a file alone, as it stood at a commit. */
  private async spot(where: string, commit: string, line?: number): Promise<Shown | null> { const m = /^(.+):(\d+)$/.exec(where), from = line ?? Number(m?.[2] ?? 0); return this.d.places ? this.d.places.at("own", { file: m?.[1] ?? where, from, to: from, commit }) : null; }
  private async report(r: Report, head: string): Promise<object> {
    const { vaultPath: vault, repoPath: repo } = this.d, me = this.d.me(), [inv, rec, f, corrections, behind] = await Promise.all([readRawScanFact(vault, r.commit, "inventory"), readRawScanFact(vault, r.commit, "reconciliation"), this.found(r.commit), readCorrections(vault), r.commit === head ? 0 : git(repo, ["rev-list", "--count", `${r.commit}..${head}`]).then((n) => Number(n.trim()), () => null)]);
    const inventory = inv === undefined ? null : (JSON.parse(inv) as InventoryResult), why: Record<string, string[]> = {}; for (const s of inventory?.skipped ?? []) (why[s.reason] ??= []).push(clean(s.relPath));
    return {
      commit: r.commit.slice(0, 7), behind, fromSpace: r.fromSpace ?? null, read: inventory?.totalFiles ?? null, skipped: Object.entries(why).map(([reason, files]) => ({ reason, count: files.length, files: files.slice(0, MOST) })), modules: f.modules.length, described: f.described, not: f.not,
      pages: [...new Set([...r.pagesWritten, ...(r.modulePages ?? [])])].filter((p) => p.startsWith("pages/") && p.endsWith(".md")).map((p) => ({ name: basename(p, ".md"), ref: `factory/${p.slice(6, -3)}`, old: r.drifted?.includes(p) ?? false })),
      questions: f.questions.map((q) => { const a = corrections.filter((x) => x.page === q.page && x.replaces === q.text).at(-1); return { id: q.id, about: q.about, ref: `factory/${q.page.slice(6, -3)}`, text: clean(q.text), answer: a ? { text: clean(a.text), by: whoIs(a.by, me), at: a.at } : null }; }),
      disagree: rec === undefined ? [] : await Promise.all((JSON.parse(rec) as ReconciliationResult).contradictions.slice(0, MOST).map(async (x) => ({ source: clean(x.source), line: x.line ?? null, at: await this.spot(x.source, r.commit, x.line ?? 0), says: clean(x.docClaim), found: clean(x.actualFinding) }))),
      about: `factory/${QUESTIONS.slice(6, -3)}`,
    };
  }

  async act(a: Fields): Promise<object> {
    switch (a.act) {
      case "start": return this.start(a);
      case "stop": { only(a, []); const last = (await scansIn(this.d.storeDir)).at(-1); if (!last || last.status === "terminal") throw new Fault(409, "no scan runs any more", { stale: true }); this.d.stops.now = true; return { done: "stop" }; }
      case "correct": return this.correct(a);
      case "answer": return this.answer(a);
      default: throw new Fault(400, "KILN does not know this act");
    }
  }
  /** What is read, by whom, where and at what price is said first. */
  private async start(a: Fields): Promise<object> {
    only(a, ["model", "without"]); const { storeDir: store, repoPath, vaultPath } = this.d; if (a.without !== undefined && typeof a.without !== "boolean") throw new Fault(400, "without is yes or no", { field: "without" });
    const without = a.without === true, m = this.models(), named = text(a, "model", 200, false); if (!without && m.why) throw new Fault(422, m.why, { field: "model" }); if (named !== undefined && !m.all.includes(named)) throw new Fault(422, "this workshop has no such model", { field: "model" });
    if ((await scansIn(store)).some((t) => t.status !== "terminal")) throw new Fault(409, "a scan runs already", { stale: true }); const { commit, files } = await this.fresh(), came = await cameWithSpace(store, repoPath, vaultPath);
    if (came && (came.left === 0 || without)) throw new Fault(409, `the explore space “${came.space}” has read this very code already, and its pages are here. There is nothing to repeat${came.left > 0 ? ". A model could still describe its modules" : ""}`);
    const id = without ? m.model ?? m.all[0] ?? "none" : named ?? m.model!, c = this.config(), said = !without && c ? modelSaid(c, id) : undefined, wanted: Wanted = { repoPath, vaultPath, model: id, ...(without ? { noModel: true } : {}), ...(said?.left ? { sentTo: said.place.replace(/^elsewhere, at /, "") } : {}) };
    if ((await scanMeant(store, wanted)).same !== null) throw new Fault(409, `this very code was read already, ${without ? "without a model" : "with this model"}. There is nothing to repeat`);
    const says = [came ? `The files were read by the explore space “${came.space}”. ${came.left} of the modules have no description yet.` : `KILN reads ${files.toLocaleString("en")} files at commit ${commit.slice(0, 7)}, in about ${inTime(estimateMs(files))}. It changes nothing in them.`,
      ...(said ? ["Then the model describes each module, one after another. How long that takes is not known before.", ...(said.left ? ["The model receives the text of each module’s files, and the first files of the modules it uses with what was written about those. Lines in which KILN recognises a secret are taken out. It does not recognise every secret."] : [])] : ["No model is asked. The pages hold what KILN reads by itself."]), "The pages go into the knowledge base of this factory."];
    return twice(a, { title: "Start the scan?", says, ...(said ? { model: said } : {}) }, [commit, id, without, said?.place ?? null, said?.price ?? null, came?.left ?? null], async () => {
      this.d.stops.now = false; const e: Estimate = { scope: "whole-repository", passes: [...ALL_SCAN_PASS_NAMES], estimateMs: estimateMs(files), fileCount: files }; this.did(await recordEstimate(this.commit, e));
      const r = await beginScan({ store, commit: this.commit, create: async () => this.d.f.tasks.create, wanted, scope: e.scope, ...(came ? { came } : {}) }); if ("refused" in r) { console.error(`note: ${r.refused}`); throw new Fault(500, "KILN could not start the scan"); }
      return { done: "start" };
    });
  }
  private async correct(a: Fields): Promise<object> {
    only(a, ["field", "text"]); const field = text(a, "field", 100, true)!, x = FIELDS.find((f) => f.field === field), said = text(a, "text", 1000, true, "say what is right")!.replace(/\s+/g, " ").trim(); if (!x) throw new Fault(404, "KILN says nothing of that kind");
    this.did(await recordCorrected(this.commit, `codebase-correct:${field}:${Date.now()}`, field, said, this.d.me())); this.did(await this.rewrite()); return { done: "correct" };
  }
  private async rewrite(): Promise<{ status: string }> { return writeProfile(this.commit, this.d.vaultPath, await profileNow(this.d.storeDir, this.d.repoPath)); }
  /** An answer stands on the page of the module, above the question it answers, and no later scan takes it away. */
  private async answer(a: Fields): Promise<object> {
    only(a, ["question", "text"]); const id = text(a, "question", 40, true)!, said = withholdSecrets(text(a, "text", 1000, true, "write the answer")!.replace(/\s+/g, " ").trim()).text, vault = this.d.vaultPath, by = this.d.me(), done = await scanReport(this.d.storeDir), q = done ? (await this.found(done.commit)).questions.find((x) => x.id === id) : undefined;
    if (!q) throw new Fault(404, "that question is not asked any more", { stale: true });
    const mark = sha256(JSON.stringify([q.page, q.text, said, by])).slice(0, 12);
    await alone(vault, async () => {
      const now = await readVaultFile(vault, q.page); if (now === undefined) throw new Fault(409, "the page of that module is not there any more", { stale: true }); const before = await readCorrections(vault, q.page), plain = withoutCorrections(now, before);
      if (!before.some((c) => c.id === mark)) { const c: Correction = { id: mark, page: q.page, replaces: q.text, text: said, by: actorFor(by), at: new Date().toISOString() }; await addRawSource(vault, correctionSlug(mark), JSON.stringify(c, null, 2)); }
      await put(vault, q.page, withCorrections(plain, await readCorrections(vault, q.page))); await commitUnitWork(vault, `scan-answer-${mark}`, [q.page, `raw/${correctionSlug(mark)}.md`], "a person answered a question about the code");
    });
    this.did(await recordCorrected(this.commit, `codebase-answer:${mark}`, `${q.about}: ${q.text}`.slice(0, 500), said, by)); return { done: "answer" };
  }

  routes(): Route[] { return [look("/scan", () => this.page()), act("/scan/act", (a) => this.act(a))]; }
}
const inTime = (ms: number): string => (ms < 90_000 ? `${Math.max(1, Math.round(ms / 1000))} seconds` : `${Math.round(ms / 60_000)} minutes`);
