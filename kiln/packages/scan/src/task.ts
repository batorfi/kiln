// `kiln.scan` (r30, data-model.md §2, research.md R2): the full scan's own durable task. Structural passes
// (1-4, 6-7) run inline — no model, no lane. Between `structure` and `reconciliation`, `understanding-run` and
// `understanding-collect` loop exactly like `durable/src/tasks/row.ts`'s own SCRIPT form: one `kiln.unit` child
// per module, created and waited on one at a time, never all at once — proven, checkpointed, resumable (US3,
// T030).
//
// This task kind lives HERE, not inside `durable`, because its phases call into this package's own pass modules
// (file walks, git log parses) — `durable` cannot import `scan` (the reverse of `scan`'s own import list,
// checks/boundaries.json). Whoever composes a factory that needs to run scans hands `scanKind(services)` into
// `FactoryOptions.tasks` alongside the lane's own `kinds(services)`, exactly as `createLane()`'s own `kiln.lane`
// kind is already registered (research.md R1). `kiln.unit` itself is a built-in kind
// (`durable/tasks/index.ts`'s own `shellKinds`) — never registered here, needed nowhere in this file's own
// `tasks` export.
//
// DURABILITY DESIGN (T026): each phase's real work happens BEFORE `run.commit` (the established `kiln.unit`
// pattern, `durable/tasks/unit.ts`'s own "work" phase) — read files, run a pass module, write its result as a
// raw fact (`pages.ts`'s `writeRawScanFact`, resume-safe), THEN commit the checkpoint transition. A later phase
// that needs an earlier phase's output reads it BACK from the vault's own raw fact (`readRawScanFact`) rather
// than carrying it through the task's own SQLite checkpoint — the vault's git-backed store already is the
// durable, resumable record FR-011 asks for; the checkpoint only ever needs to say which phase is next.
//
// PASS 5'S OWN LANE ACCESS (FR-031, SC-008): `understanding-run` schedules each module's `kiln.unit` through
// the exact SAME `needsLane: true` path every other role already uses (`director/src/planner.ts`'s own
// `schedulePlannerUnit`) — no priority flag, no special-cased queue position. `durable/types.ts`'s own
// `LaneApi.acquire` comment ("waiting its turn") is a plain FIFO queue with no notion of "gate work" to jump
// ahead of; the only way pass 5 could ever run ahead of gate work already waiting is if this file asked for
// special treatment, which it deliberately never does — ordinary queue fairness IS the yielding mechanism "like
// a research step" (brownfield.md §5.3) asks for, with no new priority mechanism added to `lane` itself.
//
// NO LANE/WORKERS WIRED (FR-013, FR-026): a factory opened without `services.lane`/`services.workers` (e.g. no
// real `kiln.config/` provider configured — `cli/src/scan-commands.ts`'s own `startCommand`) is a legitimate,
// honest degraded mode, not a crash: every remaining module is recorded as `"failed"` ("not understood") and
// the scan still completes its other six passes. Pass 5 needing a model was always true (FR-013's own "local by
// default" line is about passes 1-4, never pass 5) — this only decides what happens when nothing enables it.
import { appendEvent } from "#durable/record/append.ts";
import { showRecord } from "#durable/record/tools.ts";
import { appendUnitEvent } from "#durable/record/unit-events.ts";
import type { Services } from "#durable/services.ts";
import { defineKilnTask, type TaskKind } from "#durable/store.ts";
import type { ScanInput } from "#durable/tasks/validate.ts";
import type { BaselineDocData, JSON, TaskId } from "#durable/types.ts";
import { runComplexity, type ComplexityFact } from "./complexity.ts";
import { runBuildCi, type BuildCiResult } from "./build-ci.ts";
import { currentCommit, GitFailure } from "./git.ts";
import { runInventory, type InventoryResult } from "./inventory.ts";
import { buildModulePage, modulePagePath, readRawScanFact, writeRawScanFact, writeScanPage, type ScanPage } from "./pages.ts";
import { readVaultFile } from "#knowledge/vault.ts";
import { runReconciliation, type ProfileCorrectionFact, type ReconciliationResult } from "./reconciliation.ts";
import { runRepository, type RepositoryResult } from "./repository.ts";
import { moduleId, moduleRoot, readStructure, type ImportFact, type ModuleStructure, type StructureResult } from "./structure.ts";
import { runSynthesis } from "./synthesis.ts";
import type { UnderstandingFact } from "./synthesis.ts";
import { withSource, type SourceOptions } from "./source.ts";
import { readFile, realpath, rm } from "node:fs/promises";
import { resolve, sep } from "node:path";
import { checkSources, sourcesSaid, termsIn } from "./described.ts";
import { lastWritten, pageIn, questionsIn, shownTo, stageModuleWorkspace, usedWithin, type Shown } from "./workspace.ts";

/** What the model is given about one module. The last line is only there when its first reply held no page. */
const askedOf = (module: ModuleStructure, shown: Shown, again = false): string[] => [
  `module: ${moduleId(module)}`, `its code:\n\n${shown.text}`, ...(shown.uses.length > 0 ? [`modules that it uses, as described before:\n\n${shown.uses.join("\n")}`] : []),
  ...(again ? ["Your last reply held no page that KILN could read. Reply with the page itself: begin with `# ` and the name of the module, and write nothing before that."] : []),
];
/** What the model sees of one module. A scan of before r43 has no list of imports. */
const shownIn = async (workspace: string, module: ModuleStructure, vaultPath: string, commit: string): Promise<Shown> => { const imports = await readRawScanFact(vaultPath, commit, "imports"); return shownTo(workspace, module, usedWithin(module, imports === undefined ? [] : (JSON.parse(imports) as ImportFact[]))); };
/** The questions of one module that go on the page of open questions. */
const QUESTIONS = 3;

export const SCAN_PASS_NAMES = ["inventory", "structure", "repository", "build-ci", "reconciliation", "synthesis"] as const;
export type ScanPassName = (typeof SCAN_PASS_NAMES)[number];

/** The real, full seven-pass pipeline (BROWN-11) — `SCAN_PASS_NAMES` above names only the six passes that each
 * commit their own single `scan.pass-completed` event; pass 5 (understanding) commits per-module
 * `scan.module-written` events instead, so it was never a member of that narrower list. A person asking "what
 * will run"/"what ran" (`scan start --estimate-only`, `scan.completed`'s own `passesRun`) deserves the honest,
 * complete seven-pass answer, found missing "understanding" while exercising quickstart.md's Scenario 2 live
 * (T043) — `scan start --estimate-only` named only six passes for what is, in truth, always a seven-pass run. */
export const ALL_SCAN_PASS_NAMES = ["inventory", "structure", "repository", "build-ci", "understanding", "reconciliation", "synthesis"] as const;
export type AllScanPassName = (typeof ALL_SCAN_PASS_NAMES)[number];

/** r43 T003: `commit` is fixed by the first phase. A branch that moves on during a scan, or between a stop and a restart, does not change what the scan reads. */
export type ScanCheckpoint = { commit?: string } & ScanPhase;
type ScanPhase =
  | { phase: "inventory" }
  | { phase: "structure" }
  | { phase: "repository" }
  | { phase: "build-ci" }
  | { phase: "understanding-run"; moduleIndex: number; unitIds: TaskId[] }
  // `workspace` (found implementing T030, beyond data-model.md §2's own documented shape): `understanding-collect`
  // must read back the role's own written `module.md` from the exact temp directory `understanding-run` staged —
  // the checkpoint is the one thing that survives a crash/restart, so the staged path has to live here too.
  | { phase: "understanding-collect"; moduleIndex: number; unitIds: TaskId[]; workspace: string }
  | { phase: "reconciliation" }
  | { phase: "synthesis" };

export interface ScanResult {
  commit: string;
  passesRun: AllScanPassName[];
  modulesWritten: number;
  pagesWritten: string[];
  /** r43: absent in the result of an earlier scan. */
  modulePages?: string[];
}
/** A scan begun before r43 has no commit in its checkpoint: it goes on as it began. */
const commitOf = async (task: { input: ScanInput; checkpoint: ScanCheckpoint }): Promise<string> => task.input.commit ?? task.checkpoint.commit ?? currentCommit(task.input.repoPath);
const sourceOf = (input: ScanInput, commit: string): SourceOptions => ({ commit, exclude: input.exclude, ...(input.uncommitted ? { uncommitted: input.uncommitted } : {}) });

/** What the scans of this commit found out about a module: raw facts are never changed, so a second attempt has a second fact. */
export async function lastUnderstanding(vaultPath: string, commit: string, module: string): Promise<{ fact: UnderstandingFact; next: string } | { fact?: undefined; next: string }> {
  const slug = (n: number): string => `understanding${n === 1 ? "" : `.${n}`}-${module}`;
  let last: string | undefined, n = 1;
  for (let text = await readRawScanFact(vaultPath, commit, slug(1)); text !== undefined; text = await readRawScanFact(vaultPath, commit, slug(n))) { last = text; n++; }
  return last === undefined ? { next: slug(1) } : { fact: JSON.parse(last) as UnderstandingFact, next: slug(n) };
}

async function readFact<T>(vaultPath: string, commit: string, slug: string): Promise<T> {
  const text = await readRawScanFact(vaultPath, commit, slug);
  if (text === undefined) throw new Error(`scan: raw fact "${slug}" for commit ${commit} is missing — an earlier pass did not complete`);
  return JSON.parse(text) as T;
}

/** A unit's result is `{label, results}`; the last of `results` is the model's closing message, the others are what its tools replied (`workers/src/conversation.ts`). */
function stripCodeFence(text: string): string {
  const m = /^```(?:json)?\s*\n([\s\S]*?)\n?```$/.exec(text.trim());
  return m ? m[1] : text;
}
/** Null when it cannot be read: that costs this module its description, never the scan (r43 T055). Text around the JSON is passed over. */
function finalAnswer<T>(results: readonly unknown[]): T | null {
  const last = results.at(-1), text = typeof last === "string" ? stripCodeFence(last) : "", from = text.indexOf("{");
  for (let to = text.lastIndexOf("}"); from >= 0 && to > from; to = text.lastIndexOf("}", to - 1)) {
    try { return JSON.parse(text.slice(from, to + 1)) as T; } catch { /* a shorter piece, then */ }
  }
  return null;
}

/** r43 T053: the file a model says it wrote, when it is in its own workspace, links followed. The code it reads may tell it to name another. */
async function ownFile(workspace: string, name: unknown): Promise<string | null> {
  try {
    const [root, path] = await Promise.all([realpath(workspace), realpath(resolve(workspace, String(name)))]);
    return path.startsWith(root + sep) ? await readFile(path, "utf8") : null;
  } catch { return null; }
}

/** r43 T055: the page that `write-file` was last seen to write, when the model's own report of it is wrong or cannot be read. */
async function lastPage(workspace: string, module: ModuleStructure, results: readonly unknown[]): Promise<string | null> {
  const path = lastWritten(workspace, module, results);
  return path === undefined ? null : ownFile(workspace, path);
}

interface UnderstandingOutput {
  operation: "understand";
  module: string;
  pageWritten: string;
  /** Older role texts ask for a `label`. It is not read: only KILN says that something is measured (r43 T006, FR-021). */
  openQuestions: string[];
}

/** `stopped`: a person wants it to end. It is asked before each module, so that none is lost half described; the next scan of the same code goes on from there. */
export function scanKind(s: Services, stopped: () => boolean = () => false): TaskKind<ScanInput, ScanCheckpoint, ScanResult> {
  return defineKilnTask<ScanInput, ScanCheckpoint, ScanResult>({
    name: "kiln.scan",
    version: 1,
    initial: (input) => (input.factsHere && input.commit ? { commit: input.commit, phase: "understanding-run", moduleIndex: 0, unitIds: [] } : { phase: "inventory" }),
    phases: {
      inventory: async (task, run) => {
        const { repoPath, vaultPath } = task.input;
        let commit: string, result: InventoryResult;
        try {
          commit = await commitOf(task);
          result = await withSource(repoPath, sourceOf(task.input, commit), runInventory);
        } catch (e) {
          if (!(e instanceof GitFailure)) throw e;
          await run.commit(() => ({ status: "terminal", outcome: { status: "failed", message: `the repository could not be read: ${e.reason}` } }));
          return;
        }
        await writeRawScanFact(vaultPath, commit, "inventory", JSON.stringify(result));
        await run.commit(async (tx) => {
          await appendEvent(tx, { type: "scan.pass-completed", subject: "scan", at: Date.now(), actor: `task:${task.id}`, cause: `task:${task.id}`, data: { pass: "inventory", pagesWritten: [] } });
          return { status: "running", checkpoint: { commit, phase: "structure" } };
        });
      },
      structure: async (task, run) => {
        const { repoPath, vaultPath } = task.input;
        const commit = await commitOf(task);
        const { structure: result, definitions, imports, entries } = await withSource(repoPath, sourceOf(task.input, commit), (source) => readStructure(source, source.entries));
        // First: a scan that stops between the two does the phase again, and `structure` is what the next phases wait for.
        await writeRawScanFact(vaultPath, commit, "definitions", JSON.stringify(definitions));
        await writeRawScanFact(vaultPath, commit, "imports", JSON.stringify(imports));
        await writeRawScanFact(vaultPath, commit, "entries", JSON.stringify(entries));
        await writeRawScanFact(vaultPath, commit, "structure", JSON.stringify(result));
        await run.commit(async (tx) => {
          await appendEvent(tx, { type: "scan.pass-completed", subject: "scan", at: Date.now(), actor: `task:${task.id}`, cause: `task:${task.id}`, data: { pass: "structure", pagesWritten: [] } });
          return { status: "running", checkpoint: { commit, phase: "repository" } };
        });
      },
      repository: async (task, run) => {
        const { repoPath, vaultPath } = task.input;
        const commit = await commitOf(task);
        const structure = await readFact<StructureResult>(vaultPath, commit, "structure");
        const result = await runRepository(repoPath, structure.modules.map((m) => ({ name: moduleId(m), root: moduleRoot(m) })), 2, commit);
        await writeRawScanFact(vaultPath, commit, "repository", JSON.stringify(result));
        await run.commit(async (tx) => {
          await appendEvent(tx, { type: "scan.pass-completed", subject: "scan", at: Date.now(), actor: `task:${task.id}`, cause: `task:${task.id}`, data: { pass: "repository", pagesWritten: [] } });
          return { status: "running", checkpoint: { commit, phase: "build-ci" } };
        });
      },
      "build-ci": async (task, run) => {
        const { repoPath, vaultPath } = task.input;
        const commit = await commitOf(task);
        const structure = await readFact<StructureResult>(vaultPath, commit, "structure");
        const [result, complexity] = await withSource(repoPath, sourceOf(task.input, commit), async (source) => [await runBuildCi(source, structure.modules, { paths: source.files.map((f) => f.relPath), testUses: structure.testUses }), await runComplexity(source)] as const);
        await writeRawScanFact(vaultPath, commit, "complexity", JSON.stringify(complexity));
        await writeRawScanFact(vaultPath, commit, "build-ci", JSON.stringify(result));
        await run.commit(async (tx) => {
          await appendEvent(tx, { type: "scan.pass-completed", subject: "scan", at: Date.now(), actor: `task:${task.id}`, cause: `task:${task.id}`, data: { pass: "build-ci", pagesWritten: [] } });
          return { status: "running", checkpoint: { commit, phase: "understanding-run", moduleIndex: 0, unitIds: [] } };
        });
      },
      "understanding-run": async (task, run) => {
        const { repoPath, vaultPath, model } = task.input;
        const { moduleIndex } = task.checkpoint;
        const commit = await commitOf(task);
        if (stopped()) {
          await run.commit(() => ({ status: "terminal", outcome: { status: "aborted", reason: "a person stopped it" } }));
          return;
        }
        const structure = await readFact<StructureResult>(vaultPath, commit, "structure");
        if (moduleIndex >= structure.modules.length) {
          await run.commit(() => ({ status: "running", checkpoint: { commit, phase: "reconciliation" } }));
          return;
        }
        const done = await lastUnderstanding(vaultPath, commit, moduleId(structure.modules[moduleIndex]!));
        if (done.fact?.status === "completed" && (await readVaultFile(vaultPath, modulePagePath(done.fact.module))) !== undefined) {
          await run.commit(() => ({ status: "running", checkpoint: { commit, phase: "understanding-run", moduleIndex: moduleIndex + 1, unitIds: [] } })); // an earlier scan of this commit described it
          return;
        }
        if (task.input.noModel || !s.lane || !s.workers) {
          // no model configured for this scan run (see this file's own header comment) — every remaining
          // module is recorded "failed" once, then the scan moves on to its own remaining passes.
          for (let i = moduleIndex; i < structure.modules.length; i++) {
            const m = structure.modules[i]!;
            const { fact: before, next } = await lastUnderstanding(vaultPath, commit, moduleId(m));
            if (before) continue;
            const fact: UnderstandingFact = { module: moduleId(m), status: "failed", reason: task.input.noModel ? "this scan ran without a model, as asked" : "no model configured for this scan run (pass 5 needs a lane/workers-wired factory)" };
            await writeRawScanFact(vaultPath, commit, next, JSON.stringify(fact));
          }
          await run.commit(() => ({ status: "running", checkpoint: { commit, phase: "reconciliation" } }));
          return;
        }
        const module = structure.modules[moduleIndex]!;
        const workspace = await withSource(repoPath, sourceOf(task.input, commit), (source) => stageModuleWorkspace(source, vaultPath, module, structure))
        const shown = await shownIn(workspace, module, vaultPath, commit);
        if (shown.text === null) {
          const { next } = await lastUnderstanding(vaultPath, commit, moduleId(module));
          await writeRawScanFact(vaultPath, commit, next, JSON.stringify({ module: moduleId(module), status: "failed", reason: "none of its files can be read as text" } satisfies UnderstandingFact));
          await rm(workspace, { recursive: true, force: true }).catch(() => {});
          await run.commit(() => ({ status: "running", checkpoint: { commit, phase: "understanding-run", moduleIndex: moduleIndex + 1, unitIds: [] } }));
          return;
        }
        await run.commit(async (tx) => {
          const id = await tx.createTask("kiln.unit", { label: "codebase-understanding", steps: 1, needsLane: true, model, workspace, role: "codebase-understanding", inputs: askedOf(module, shown) } as unknown as JSON, { kind: "task", taskId: task.id });
          await appendUnitEvent(tx, s, "unit.queued", { unit: id, label: "codebase-understanding", owner: task.id, actor: `task:${task.id}`, cause: `task:${task.id}`, correlation: `scan:${task.id}` });
          return { status: "waiting", checkpoint: { commit, phase: "understanding-collect", moduleIndex, unitIds: [id], workspace }, on: [id] };
        });
      },
      "understanding-collect": async (task, run) => {
        const { repoPath, vaultPath } = task.input;
        const { moduleIndex, unitIds, workspace } = task.checkpoint;
        const commit = await commitOf(task);
        const structure = await readFact<StructureResult>(vaultPath, commit, "structure");
        const module = structure.modules[moduleIndex]!;
        const unitId = unitIds[unitIds.length - 1]!;
        // a prior attempt may have already finished this module's own real work and crashed only before
        // advancing the checkpoint (FR-011) — redo nothing in that case, just read back what it already wrote.
        const { fact: existing, next: slug } = await lastUnderstanding(vaultPath, commit, moduleId(module));
        let fact: UnderstandingFact;
        if (existing !== undefined && (existing.unit === undefined ? existing.status === "completed" : existing.unit === unitId)) {
          fact = existing;
        } else {
          const [outcome] = await run.outcomes([unitId]);
          if (outcome!.status === "completed") {
            const said = (outcome!.result as { results?: unknown } | undefined)?.results, results = Array.isArray(said) ? said : [];
            const parsed = finalAnswer<UnderstandingOutput>(results), // The reply is the page. A factory's older role text has the model write a file instead: the one it names, or else the last one that it was seen to write.
              body = pageIn(results.at(-1)) ?? (parsed && (await ownFile(workspace, parsed.pageWritten))) ?? (await lastPage(workspace, module, results));
            if (body === null && unitIds.length < 2 && !stopped()) { // once more, with the reason: small models sometimes answer with a remark, or with JSON
              const shown = await shownIn(workspace, module, vaultPath, commit);
              if (shown.text !== null) return void (await run.commit(async (tx) => {
                const id = await tx.createTask("kiln.unit", { label: "codebase-understanding", steps: 1, needsLane: true, model: task.input.model, workspace, role: "codebase-understanding", inputs: askedOf(module, shown, true) } as unknown as JSON, { kind: "task", taskId: task.id });
                await appendUnitEvent(tx, s, "unit.queued", { unit: id, label: "codebase-understanding", owner: task.id, actor: `task:${task.id}`, cause: `task:${task.id}`, correlation: `scan:${task.id}` });
                return { status: "waiting", checkpoint: { commit, phase: "understanding-collect", moduleIndex, unitIds: [...unitIds, id], workspace }, on: [id] };
              }));
            }
            if (body === null) {
              fact = { module: moduleId(module), status: "failed", reason: `there was no page in the model's reply${unitIds.length > 1 ? ", also when it was asked again" : ""}` };
            } else {
              const shown = await shownIn(workspace, module, vaultPath, commit), checked = checkSources(body.trimEnd(), shown.lines), terms = termsIn(checked.page);
              await writeScanPage(vaultPath, buildModulePage(commit, module, `${checked.page}\n\n${shown.note} ${sourcesSaid(checked)}*\n`));
              fact = { module: moduleId(module), status: "completed", label: "inferred", openQuestions: (Array.isArray(parsed?.openQuestions) ? parsed.openQuestions.filter((q) => typeof q === "string") : questionsIn(checked.page)).slice(0, QUESTIONS), ...(terms.length > 0 ? { terms } : {}) };
            }
          } else {
            fact = { module: moduleId(module), status: "failed", reason: outcome!.status === "failed" ? outcome!.message : (outcome!.reason ?? "aborted") };
          }
          fact.unit = unitId;
          await writeRawScanFact(vaultPath, commit, slug, JSON.stringify(fact));
          await rm(workspace, { recursive: true, force: true }).catch(() => {});
        }
        await run.commit(async (tx) => {
          if (fact.status === "completed") {
            await appendEvent(tx, { type: "scan.module-written", subject: "scan", at: Date.now(), actor: `task:${task.id}`, cause: `task:${task.id}`, data: { module: fact.module, label: fact.label } });
          }
          return { status: "running", checkpoint: { commit, phase: "understanding-run", moduleIndex: moduleIndex + 1, unitIds: [] } };
        });
      },
      reconciliation: async (task, run) => {
        const { repoPath, vaultPath } = task.input;
        const commit = await commitOf(task);
        const structure = await readFact<StructureResult>(vaultPath, commit, "structure");
        const buildCi = await readFact<BuildCiResult>(vaultPath, commit, "build-ci");
        // FR-003/Edge Cases: a person's own prior `kiln scan correct` — read back from this SAME store's own
        // record via a fresh, ownerless reader (`record/tools.ts`'s own header: "works beside a running
        // owner"), never through this task's own transactional `tx` (that is for writing this task's own
        // events, not replaying another command's).
        const corrections: ProfileCorrectionFact[] = (await showRecord(s.storeDir))
          .filter((e) => e.type === "codebase.profile-corrected")
          .map((e) => e.data as unknown as ProfileCorrectionFact);
        const result = await withSource(repoPath, sourceOf(task.input, commit), (source) => runReconciliation(source, source.entries, buildCi, structure.modules, corrections));
        // Not one of data-model.md §3's own four named RawScanFact passes (that list predates this phase being
        // written) — stored the same way regardless, since `synthesis` needs it back durably, same as the rest.
        await writeRawScanFact(vaultPath, commit, "reconciliation", JSON.stringify(result));
        await run.commit(async (tx) => {
          await appendEvent(tx, { type: "scan.pass-completed", subject: "scan", at: Date.now(), actor: `task:${task.id}`, cause: `task:${task.id}`, data: { pass: "reconciliation", pagesWritten: [] } });
          return { status: "running", checkpoint: { commit, phase: "synthesis" } };
        });
      },
      synthesis: async (task, run) => {
        const { repoPath, vaultPath, model } = task.input;
        const commit = await commitOf(task);
        const [inventory, structure, repository, buildCi, reconciliation] = await Promise.all([
          readFact<InventoryResult>(vaultPath, commit, "inventory"),
          readFact<StructureResult>(vaultPath, commit, "structure"),
          readFact<RepositoryResult>(vaultPath, commit, "repository"),
          readFact<BuildCiResult>(vaultPath, commit, "build-ci"),
          readFact<ReconciliationResult>(vaultPath, commit, "reconciliation"),
        ]);
        // T034: every module pass 5 looped over (US3's own `understanding-run`/`understanding-collect`) wrote
        // exactly one raw fact, read back here rather than threaded through the checkpoint (this file's own
        // header comment) — `undefined` only for a module genuinely never reached, which should not happen by
        // the time this phase runs (every module index between 0 and `structure.modules.length` is visited).
        const understanding: UnderstandingFact[] = [];
        for (const m of structure.modules) {
          const { fact } = await lastUnderstanding(vaultPath, commit, moduleId(m));
          if (fact) understanding.push(fact);
        }
        // `startedAt` here measures only this phase's own work, not the whole scan's wall-clock time since
        // `scan.started` — `task.input` carries no start timestamp to measure the real total from. A later row
        // can thread one through if the scan report's own duration needs to be the whole run's, not just this phase's.
        const prose: Record<string, string> = {};
        for (const u of understanding) if (u.status === "completed") { const text = await readVaultFile(vaultPath, modulePagePath(u.module)); if (text !== undefined) prose[u.module] = text; }
        const readme = await withSource(repoPath, sourceOf(task.input, commit), async (source) => { const path = source.files.map((f) => f.relPath).find((p) => /^readme(\.(md|rst|txt|markdown))?$/i.test(p)); const text = path ? await source.text(path) : null; return path && text !== null ? { path, text } : null; });
        const complexity = await readRawScanFact(vaultPath, commit, "complexity");
        const baseline = await s.store.snapshot<BaselineDocData>("kiln.baseline", "baseline");
        const synthesis = runSynthesis({ ...(baseline ? { baseline } : {}), ...(task.input.sentTo ? { sentTo: task.input.sentTo } : {}), commit, inventory, structure, repository, buildCi, reconciliation, understanding, model, startedAt: Date.now(), prose, readme, ...(complexity === undefined ? {} : { complexity: JSON.parse(complexity) as ComplexityFact }) });
        const { report } = synthesis, pages: ScanPage[] = [];
        for (const page of synthesis.pages) {
          // A scan without a model never replaces what a model wrote in an earlier one. That page says itself that the code has moved on.
          const old = page.label === "measured" && page.relativePath.startsWith("pages/codebase/modules/") ? await readVaultFile(vaultPath, page.relativePath) : undefined;
          if (old !== undefined && /^---\r?\n[\s\S]*?^label: inferred$[\s\S]*?^---$/m.test(old)) continue;
          await writeScanPage(vaultPath, page);
          pages.push(page);
        }
        const pagesWritten = pages.map((p) => p.relativePath);
        const modulesWritten = understanding.filter((u) => u.status === "completed").length;
        await run.commit(async (tx) => {
          await appendEvent(tx, { type: "scan.pass-completed", subject: "scan", at: Date.now(), actor: `task:${task.id}`, cause: `task:${task.id}`, data: { pass: "synthesis", pagesWritten } });
          await appendEvent(tx, { type: "scan.completed", subject: "scan", at: Date.now(), actor: `task:${task.id}`, cause: `task:${task.id}`, data: { passesRun: [...ALL_SCAN_PASS_NAMES], modulesWritten, durationMs: report.durationMs } });
          return { status: "terminal", outcome: { status: "completed", result: { commit, passesRun: [...ALL_SCAN_PASS_NAMES], modulesWritten, pagesWritten, modulePages: understanding.filter((u) => u.status === "completed").map((u) => modulePagePath(u.module)) } } };
        });
      },
    },
    abort: async (_task, run) => {
      await run.commit(() => ({ status: "terminal", outcome: { status: "aborted" } }));
    },
  });
}
