// `packages/knowledge/src/operations.ts` (r23): the end-to-end orchestration for each of ingest/query/lint/
// findings/revert — what `cli/src/wiki-port.ts`'s `realWikiPort` actually calls. Schedules a keeper/wiki-lint
// unit (research.md R2), waits for its plain-final-message output (research.md R3), and runs the ONE
// deterministic finalize step (research.md R4) — never a second, independently-tracked copy of any of this.
import { randomUUID } from "node:crypto";
import type { Factory } from "#durable/factory.ts";
import type { TaskCreateOutcome, WikiFindingDocData } from "#durable/types.ts";
import { collect, fromReader, readRecord } from "#durable/record/read.ts";
import { withReader } from "#durable/record/tools.ts";
import { awaitKeeperOutput, finalizeKeeperWork, scheduleKeeperUnit, type IngestOutput, type LintOutput, type QueryOutput } from "./keeper.ts";
import { lintMechanical } from "./lint.ts";
import type { CommandApi } from "#durable/types.ts";
import {
  commitAnswerFiled,
  commitFindingResolved,
  commitIngestCompleted,
  commitIngestStarted,
  commitLintFinding,
  commitPageEdited,
  commitQueryAnswered,
  commitReverted,
  commitSchemaChanged,
} from "./store.ts";
import { addRawSource, ensureVault, findCommitForUnit, listUncuratedCommits, pageExists, revertCommit, VaultGitError } from "./vault.ts";

export interface WikiRefusal {
  refused: "invalid-move";
  detail: string;
}
const refuse = (detail: string): WikiRefusal => ({ refused: "invalid-move", detail });

/** The keeper's own final message is an unsafely-cast model output (research.md R3) — a real local model,
 * run live against T040's own manual quickstart, sometimes produced a shape close to but not exactly
 * `IngestOutput`/`QueryOutput`/`LintOutput` (an array field missing or not actually an array). Rather than
 * let that crash the owner with a raw `TypeError` deep in `runIngest`/`runQuery`/`runLint`, every array field
 * is read defensively here, once, at the one place every operation already trusts the model's shape. */
const arr = (v: unknown): string[] => (Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : []);

const SCHEMA_FILES = new Set(["AGENTS.md", "index.md", "log.md"]);

/** T037 (contracts/lint-and-curator.md): run at the start of every `kiln wiki *` operation that touches the
 * vault — a Curator's direct edit (or any other un-trailered commit) becomes a real `wiki.page-edited`/
 * `wiki.schema-changed` fact, never silently unrecorded. A vault that does not exist yet has nothing to
 * detect (never the error this row's job is to surface). */
export async function detectCuratorEdits(commands: CommandApi, vaultPath: string): Promise<void> {
  let commits: Awaited<ReturnType<typeof listUncuratedCommits>>;
  try {
    commits = await listUncuratedCommits(vaultPath);
  } catch (e) {
    if (e instanceof VaultGitError) return;
    throw e;
  }
  for (const { commit, author, files } of commits) {
    let touchedSchema = false;
    for (const file of files) {
      if (file.startsWith("pages/") && file.endsWith(".md")) await commitPageEdited(commands, file.slice("pages/".length, -3), author, commit);
      else if (SCHEMA_FILES.has(file)) touchedSchema = true;
    }
    if (touchedSchema) await commitSchemaChanged(commands, commit, author);
  }
}

export type IngestLookup = { kind: "done" } | { kind: "resume"; unit: string } | { kind: "retry" } | { kind: "fresh" };

/** r23 T040 (a real `kill -9` mid-ingest, manually verified): what to do about a prior `wiki.ingest-started`
 * for this exact source, read directly from the committed record through a fresh, offline reader (the SAME
 * pattern `listFindings` already uses below, never a second source of truth) plus `f.tasks.list()` for the
 * unit's own current status:
 *   - "done": some unit for this source already has a matching `wiki.ingest-completed` — FR-011 (a source is
 *     never rewritten) must hold; refuse.
 *   - "resume": the latest unit for this source is still running, OR it already settled but nothing ever
 *     finalized it (the owner crashed in between) — await and finalize the SAME unit, never schedule a new
 *     one. Without this, every retry refused outright on `addRawSource`'s own already-exists guard,
 *     permanently stranding the original unit and silently losing the model's real work.
 *   - "retry": the latest unit for this source is terminal and genuinely failed/aborted (a live-model
 *     fault, e.g. a malformed tool call) — a dead end, never worth replaying forever; schedule a fresh unit,
 *     but never re-write `raw/<slug>.md` (FR-011 again: the file is already there from the earlier attempt).
 *   - "fresh": no unit has ever started for this source; the ordinary first-time path.
 */
export async function lookupIngestState(f: Factory, storeDir: string, source: string): Promise<IngestLookup> {
  let lastUnit: string | null = null;
  let everCompleted = false;
  const all = await withReader(storeDir, (reader) => collect(readRecord(fromReader(reader))));
  const completedUnits = new Set<string>();
  for (const e of all) if (e.type === "wiki.ingest-completed") completedUnits.add(String((e.data as { unit?: unknown }).unit ?? ""));
  for (const e of all) {
    if (e.type !== "wiki.ingest-started") continue;
    const d = e.data as { unit?: unknown; source?: unknown };
    if (String(d.source ?? "") !== source) continue;
    lastUnit = String(d.unit ?? "");
    if (completedUnits.has(lastUnit)) everCompleted = true;
  }
  if (everCompleted) return { kind: "done" };
  if (!lastUnit) return { kind: "fresh" };
  const t = (await f.tasks.list()).find((x) => String(x.id) === lastUnit);
  if (t && (t.status !== "terminal" || t.outcome?.status === "completed")) return { kind: "resume", unit: lastUnit };
  return { kind: "retry" };
}

export async function runIngest(f: Factory, vaultPath: string, storeDir: string, model: string | null, sourceSlug: string, sourceContent: string, focus: string | undefined, by: string): Promise<IngestOutput & { commit: string | null } | WikiRefusal> {
  if (!model) return refuse('no model resolves for the "keeper" role — configure kiln.config/tiers.yaml or its models');
  await ensureVault(vaultPath);
  await detectCuratorEdits(f.commands, vaultPath);
  const state = await lookupIngestState(f, storeDir, sourceSlug);
  if (state.kind === "done") return refuse(`raw/${sourceSlug}.md was already ingested — a source is never re-ingested (FR-011)`);
  let unitId: string;
  let created: TaskCreateOutcome;
  if (state.kind === "resume") {
    unitId = state.unit;
    created = { status: "created", id: Number(state.unit) };
  } else {
    if (state.kind === "fresh") await addRawSource(vaultPath, sourceSlug, sourceContent);
    const inputs = [`new source just added at raw/${sourceSlug}.md — read it, then index.md, before writing anything`, ...(focus ? [`focus: ${focus}`] : [])];
    created = await scheduleKeeperUnit(f, `wiki-ingest:${randomUUID()}`, "ingest", model, vaultPath, "keeper", inputs);
    if (created.status === "refused") return refuse(`could not schedule the keeper unit: ${JSON.stringify(created)}`);
    unitId = String((created as { id: number }).id);
    await commitIngestStarted(f.commands, unitId, sourceSlug, by);
  }
  const output = await awaitKeeperOutput<IngestOutput>(f, created);
  const pagesWritten = arr(output?.pagesWritten);
  const paths = [...new Set([`raw/${sourceSlug}.md`, ...pagesWritten])];
  const commit = await finalizeKeeperWork(vaultPath, unitId, paths, output?.summary || `ingest: ${sourceSlug}`);
  await commitIngestCompleted(f.commands, unitId, pagesWritten, commit, by);
  for (const contradiction of arr(output?.contradictions)) {
    await commitLintFinding(f.commands, randomUUID(), null, contradiction, by);
  }
  return { ...output, pagesWritten, commit };
}

export async function runQuery(f: Factory, vaultPath: string, model: string | null, question: string, featureId: string | undefined, fileAs: string | undefined, by: string): Promise<QueryOutput & { commit: string | null } | WikiRefusal> {
  if (!model) return refuse('no model resolves for the "keeper" role — configure kiln.config/tiers.yaml or its models');
  await detectCuratorEdits(f.commands, vaultPath);
  if (fileAs && await pageExists(vaultPath, fileAs)) return refuse(`pages/${fileAs}.md already exists — a filed answer never overwrites an existing page`);
  const inputs = [`question: ${question}`, "read index.md first, then whatever pages it points to", ...(fileAs ? [`if you can answer, file it at pages/${fileAs}.md`] : [])];
  const created = await scheduleKeeperUnit(f, `wiki-query:${randomUUID()}`, "query", model, vaultPath, "keeper", inputs);
  if (created.status === "refused") return refuse(`could not schedule the keeper unit: ${JSON.stringify(created)}`);
  const unitId = String((created as { id: number }).id);
  const output = await awaitKeeperOutput<QueryOutput>(f, created);
  const citedPages = arr(output?.citedPages);
  if (citedPages.length === 0) return refuse("no page in the wiki supports an answer to this question");
  let commit: string | null = null;
  if (fileAs) commit = await finalizeKeeperWork(vaultPath, unitId, [`pages/${fileAs}.md`], `file answer: ${fileAs}`);
  await commitQueryAnswered(f.commands, unitId, question, String(output?.answer ?? ""), citedPages, featureId ?? null, by);
  if (fileAs && commit) await commitAnswerFiled(f.commands, unitId, fileAs, commit, by);
  return { ...output, citedPages, filedAsPage: fileAs, commit };
}

export async function runLint(f: Factory, vaultPath: string, model: string | null, by: string): Promise<{ findings: number } | WikiRefusal> {
  if (!model) return refuse('no model resolves for the "wiki-lint" role — configure kiln.config/tiers.yaml or its models');
  await ensureVault(vaultPath);
  await detectCuratorEdits(f.commands, vaultPath);
  let count = 0;
  for (const finding of await lintMechanical(vaultPath)) {
    await commitLintFinding(f.commands, randomUUID(), finding.page ?? null, finding.text, by);
    count++;
  }
  const created = await scheduleKeeperUnit(f, `wiki-lint:${randomUUID()}`, "lint", model, vaultPath, "wiki-lint", ["read index.md, then every page it points to, looking for stale claims, missing citations, contradictions"]);
  if (created.status === "refused") return refuse(`could not schedule the wiki-lint unit: ${JSON.stringify(created)}`);
  const output = await awaitKeeperOutput<LintOutput>(f, created);
  const findings = Array.isArray(output?.findings) ? output.findings : [];
  for (const finding of findings) {
    if (!finding || typeof finding.text !== "string") continue;
    await commitLintFinding(f.commands, randomUUID(), finding.page ?? null, finding.text, by);
    count++;
  }
  return { findings: count };
}

export async function listFindings(storeDir: string): Promise<WikiFindingDocData[]> {
  return withReader(storeDir, async (reader) => (await reader.docs<WikiFindingDocData>("kiln.wiki-finding")).map((d) => d.value));
}

export async function resolveFinding(f: Factory, findingId: string, resolvedBy: string): Promise<{ status: "resolved" } | WikiRefusal> {
  const outcome = await commitFindingResolved(f.commands, findingId, resolvedBy);
  if (outcome.status === "refused") return refuse(`could not resolve finding ${findingId}: ${JSON.stringify(outcome)}`);
  return { status: "resolved" };
}

export async function runRevert(f: Factory, vaultPath: string, ingestUnit: string, by: string): Promise<{ commit: string } | WikiRefusal> {
  await detectCuratorEdits(f.commands, vaultPath);
  const original = await findCommitForUnit(vaultPath, ingestUnit);
  if (!original) return refuse(`no vault commit is known for ingest unit ${ingestUnit}`);
  const commit = await revertCommit(vaultPath, original);
  await commitReverted(f.commands, ingestUnit, commit, by);
  return { commit };
}
