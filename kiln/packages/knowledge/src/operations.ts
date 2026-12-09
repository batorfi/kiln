// `packages/knowledge/src/operations.ts` (r23): the end-to-end orchestration for each of ingest/query/lint/
// findings/revert — what `cli/src/wiki-port.ts`'s `realWikiPort` actually calls. Schedules a keeper/wiki-lint
// unit (research.md R2), waits for its plain-final-message output (research.md R3), and runs the ONE
// deterministic finalize step (research.md R4) — never a second, independently-tracked copy of any of this.
import { randomUUID } from "node:crypto";
import type { Factory } from "#durable/factory.ts";
import type { WikiFindingDocData } from "#durable/types.ts";
import { openReader } from "#durable/library/open.ts";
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

export async function runIngest(f: Factory, vaultPath: string, model: string | null, sourceSlug: string, sourceContent: string, focus: string | undefined, by: string): Promise<IngestOutput & { commit: string | null } | WikiRefusal> {
  if (!model) return refuse('no model resolves for the "keeper" role — configure kiln.config/tiers.yaml or its models');
  await ensureVault(vaultPath);
  await detectCuratorEdits(f.commands, vaultPath);
  await addRawSource(vaultPath, sourceSlug, sourceContent);
  const created = await scheduleKeeperUnit(f, `wiki-ingest:${randomUUID()}`, "ingest", model, vaultPath, "keeper");
  if (created.status === "refused") return refuse(`could not schedule the keeper unit: ${JSON.stringify(created)}`);
  const unitId = String((created as { id: number }).id);
  await commitIngestStarted(f.commands, unitId, sourceSlug, by);
  const output = await awaitKeeperOutput<IngestOutput>(f, created);
  const paths = [...new Set([`raw/${sourceSlug}.md`, ...output.pagesWritten])];
  const commit = await finalizeKeeperWork(vaultPath, unitId, paths, output.summary || `ingest: ${sourceSlug}`);
  await commitIngestCompleted(f.commands, unitId, output.pagesWritten, commit, by);
  for (const contradiction of output.contradictions ?? []) {
    await commitLintFinding(f.commands, randomUUID(), null, contradiction, by);
  }
  return { ...output, commit };
}

export async function runQuery(f: Factory, vaultPath: string, model: string | null, question: string, featureId: string | undefined, fileAs: string | undefined, by: string): Promise<QueryOutput & { commit: string | null } | WikiRefusal> {
  if (!model) return refuse('no model resolves for the "keeper" role — configure kiln.config/tiers.yaml or its models');
  await detectCuratorEdits(f.commands, vaultPath);
  if (fileAs && await pageExists(vaultPath, fileAs)) return refuse(`pages/${fileAs}.md already exists — a filed answer never overwrites an existing page`);
  const created = await scheduleKeeperUnit(f, `wiki-query:${randomUUID()}`, "query", model, vaultPath, "keeper");
  if (created.status === "refused") return refuse(`could not schedule the keeper unit: ${JSON.stringify(created)}`);
  const unitId = String((created as { id: number }).id);
  const output = await awaitKeeperOutput<QueryOutput>(f, created);
  if (!output.citedPages || output.citedPages.length === 0) return refuse("no page in the wiki supports an answer to this question");
  let commit: string | null = null;
  if (fileAs) commit = await finalizeKeeperWork(vaultPath, unitId, [`pages/${fileAs}.md`], `file answer: ${fileAs}`);
  await commitQueryAnswered(f.commands, unitId, question, output.answer, output.citedPages, featureId ?? null, by);
  if (fileAs && commit) await commitAnswerFiled(f.commands, unitId, fileAs, commit, by);
  return { ...output, filedAsPage: fileAs, commit };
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
  const created = await scheduleKeeperUnit(f, `wiki-lint:${randomUUID()}`, "lint", model, vaultPath, "wiki-lint");
  if (created.status === "refused") return refuse(`could not schedule the wiki-lint unit: ${JSON.stringify(created)}`);
  const output = await awaitKeeperOutput<LintOutput>(f, created);
  for (const finding of output.findings) {
    await commitLintFinding(f.commands, randomUUID(), finding.page ?? null, finding.text, by);
    count++;
  }
  return { findings: count };
}

export async function listFindings(storeDir: string): Promise<WikiFindingDocData[]> {
  const reader = await openReader(storeDir);
  try {
    return (await reader.docs<WikiFindingDocData>("kiln.wiki-finding")).map((d) => d.value);
  } finally {
    await reader.close();
  }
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
