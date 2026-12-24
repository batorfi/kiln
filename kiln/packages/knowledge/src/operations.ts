// `packages/knowledge/src/operations.ts` (r23): the end-to-end orchestration for each of ingest/query/lint/
// findings/revert — what `cli/src/wiki-port.ts`'s `realWikiPort` actually calls. Schedules a keeper/wiki-lint
// unit (research.md R2), waits for its plain-final-message output (research.md R3), and runs the ONE
// deterministic finalize step (research.md R4) — never a second, independently-tracked copy of any of this.
import { isConceptPath } from "#record/config/concept-paths.ts";
import { restoreConcepts } from "./concepts/set.ts";
import { randomUUID } from "node:crypto";
import type { Factory } from "#durable/factory.ts";
import type { TaskCreateOutcome, WikiFindingDocData, WikiLearningDocData } from "#durable/types.ts";
import { collect, fromReader, readRecord } from "#durable/record/read.ts";
import { withReader } from "#durable/record/tools.ts";
import { createHash } from "node:crypto";
import { ORIGINS, readPageLabels, writePageLabels, type Maturity } from "#record/config/page-labels.ts";
import { actorFor } from "#contracts/events/grammar.ts";
import { awaitKeeperOutput, finalizeKeeperWork, scheduleKeeperUnit, type IngestOutput, type LintOutput, type QueryOutput } from "./keeper.ts";
import { checkCodeGroundedClaims, checkDrift, checkReviewAges, checkWorkshopCopyEdited, lintMechanical, pageIsRestricted } from "./lint.ts";
import type { CommandApi } from "#durable/types.ts";
import {
  commitAnswerFiled,
  commitConformanceFailed,
  commitFindingResolved,
  commitIngestCompleted,
  commitIngestStarted,
  commitLearningAccepted,
  commitLearningProposed,
  commitLearningRefusedRestricted,
  commitLintFinding,
  commitMaturityChanged,
  commitPageDrifted,
  commitPageEdited,
  commitQueryAnswered,
  commitReverted,
  commitSchemaChanged,
  commitWorkshopUpdated,
} from "./store.ts";
import { isMarkedRestricted, restrictedIn } from "#record/config/restricted.ts";
import { runsElsewhere } from "#workers/conversation.ts";
import { committedLabels, markRestricted, pagePaths, routeLabels, stampPages, type Stamp } from "./labels.ts";
import { addRawSource, committedVaultFile, commitUnitWork, ensureVault, filesInCommit, findCommitForUnit, listUncuratedCommits, pageExists, readVaultFile, removeUncommittedSource, revertCommit, VaultGitError, writeVaultFile } from "./vault.ts";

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

/** r34 (research.md R10): what an ingest of material a person confirmed asks for beyond the ordinary one. */
export interface IngestExtras {
  /** Written by KILN, from the source itself, when the keeper names no page it wrote: what a person confirmed always reaches the vault. Asking again for a source that is done then
   * returns what it led to, instead of refusing — a promotion ended before it heard the answer asks again. */
  fallbackPage?: string;
}
async function earlierIngest(storeDir: string, source: string): Promise<IngestOutput & { commit: string | null; unit: string }> {
  const all = await withReader(storeDir, (reader) => collect(readRecord(fromReader(reader))));
  const units = all.filter((e) => e.type === "wiki.ingest-started" && (e.data as { source?: unknown }).source === source).map((e) => String((e.data as { unit?: unknown }).unit));
  const d = all.find((e) => e.type === "wiki.ingest-completed" && units.includes(String((e.data as { unit?: unknown }).unit)))!.data as { unit: string; pagesWritten: string[]; commit: string | null };
  return { operation: "ingest", pagesWritten: d.pagesWritten, summary: "", commit: d.commit, unit: d.unit };
}

/** The unit may name a concept page any way a model names pages; none of them is the keeper's. */
const namesConcept = (name: string): boolean => { const bare = name.replace(/^\[\[(.*?)(\|.*)?\]\]$/, "$1"); return [bare, `${bare}.md`, `pages/${bare}`, `pages/${bare}.md`].some(isConceptPath); };
const restoring = (vaultPath: string, storeDir: string) => (): Promise<void> => withReader(storeDir, (reader) => restoreConcepts(vaultPath, (name, key) => reader.snapshot(name, key)));

export async function runIngest(f: Factory, vaultPath: string, storeDir: string, model: string | null, sourceSlug: string, sourceContent: string, focus: string | undefined, by: string, stamp?: Stamp & IngestExtras): Promise<IngestOutput & { commit: string | null; unit: string } | WikiRefusal> {
  if (stamp?.restricted) sourceContent = markRestricted(sourceContent); // r56: the source says it as well, not only the page made from it
  if (!model) return refuse('no model resolves for the "keeper" role — configure kiln.config/tiers.yaml or its models');
  await ensureVault(vaultPath);
  await detectCuratorEdits(f.commands, vaultPath);
  const state = await lookupIngestState(f, storeDir, sourceSlug);
  if (state.kind === "done" && stamp?.fallbackPage) return earlierIngest(storeDir, sourceSlug);
  // r56 (R1): material that may not leave this machine is not given to a keeper elsewhere. What a person confirmed is then written as it is.
  const kept = runsElsewhere(model) && (stamp?.restricted === true || isMarkedRestricted(sourceContent));
  if (kept && !stamp?.fallbackPage) return refuse(`this source is marked restricted, and the keeper's model (${model}) does not run on this machine — nothing was sent. Give the keeper a model on this machine, or write the page by hand`);
  if (state.kind === "done") return refuse(`raw/${sourceSlug}.md was already ingested — a source is never re-ingested (FR-011)`);
  let unitId: string;
  let created: TaskCreateOutcome | undefined;
  if (kept) {
    unitId = `kept-${sourceSlug}`;
    if ((await readVaultFile(vaultPath, `raw/${sourceSlug}.md`)) !== sourceContent) await addRawSource(vaultPath, sourceSlug, sourceContent);
    const recorded = await commitIngestStarted(f.commands, unitId, sourceSlug, by);
    if (recorded.status === "refused") throw new Error(`the ingest could not be recorded: ${recorded.detail ?? recorded.reason}`);
  } else if (state.kind === "resume") {
    unitId = state.unit;
    created = { status: "created", id: Number(state.unit) };
  } else {
    // r34: confirmed material asked for again after a kill between these two steps — the very same text is already there
    const there = state.kind === "fresh" && stamp?.fallbackPage !== undefined && (await readVaultFile(vaultPath, `raw/${sourceSlug}.md`)) === sourceContent;
    if (state.kind === "fresh" && !there) await addRawSource(vaultPath, sourceSlug, sourceContent);
    const inputs = [`new source just added at raw/${sourceSlug}.md — read it, then index.md, before writing anything`, ...(focus ? [`focus: ${focus}`] : [])];
    created = await scheduleKeeperUnit(f, `wiki-ingest:${randomUUID()}`, "ingest", model, vaultPath, "keeper", inputs);
    if (created.status === "refused") {
      if (stamp?.fallbackPage && state.kind === "fresh") await removeUncommittedSource(vaultPath, sourceSlug); // its owner may now change the text and confirm again
      return refuse(`could not schedule the keeper unit: ${JSON.stringify(created)}`);
    }
    unitId = String((created as { id: number }).id);
    const recorded = await commitIngestStarted(f.commands, unitId, sourceSlug, by);
    if (stamp?.fallbackPage && recorded.status === "refused") throw new Error(`the ingest could not be recorded: ${recorded.detail ?? recorded.reason}`); // unrecorded, it would be done twice after a kill
  }
  const output: IngestOutput = created ? await awaitKeeperOutput<IngestOutput>(f, created) : { operation: "ingest", pagesWritten: [], summary: `ingest: ${sourceSlug}, written by KILN` };
  let pagesWritten = arr(output?.pagesWritten).filter((p) => !namesConcept(p));
  if (stamp && !(await findCommitForUnit(vaultPath, unitId))) {
    pagesWritten = (await pagePaths(vaultPath, pagesWritten)).filter((p) => !isConceptPath(p));
    if (pagesWritten.length === 0 && stamp.fallbackPage) {
      await writeVaultFile(vaultPath, stamp.fallbackPage, sourceContent);
      pagesWritten = [stamp.fallbackPage];
    }
    await stampPages(vaultPath, pagesWritten, stamp);
  } else if (stamp) {
    pagesWritten = (await filesInCommit(vaultPath, (await findCommitForUnit(vaultPath, unitId))!)).filter((p) => !p.startsWith("raw/"));
  }
  const paths = [...new Set([`raw/${sourceSlug}.md`, ...pagesWritten])];
  const commit = await finalizeKeeperWork(vaultPath, unitId, paths, output?.summary || `ingest: ${sourceSlug}`, restoring(vaultPath, storeDir));
  await commitIngestCompleted(f.commands, unitId, pagesWritten, commit, by);
  for (const contradiction of arr(output?.contradictions)) {
    await commitLintFinding(f.commands, randomUUID(), null, /contradict/i.test(contradiction) ? contradiction : `contradiction: ${contradiction}`, by); // r56: the flag is known by this word
  }
  return { ...output, pagesWritten, commit, unit: unitId };
}

/** r56 (R1): how many pages a keeper elsewhere was not given. Absent when there is none, or it runs here. */
async function heldBack(vaultPath: string, model: string): Promise<{ heldBack?: number }> {
  const n = runsElsewhere(model) ? [...(await restrictedIn(vaultPath)).paths].filter((p) => p.startsWith("pages/")).length : 0;
  return n > 0 ? { heldBack: n } : {};
}

export async function runQuery(f: Factory, vaultPath: string, model: string | null, question: string, featureId: string | undefined, fileAs: string | undefined, by: string): Promise<QueryOutput & { commit: string | null; heldBack?: number } | WikiRefusal> {
  if (!model) return refuse('no model resolves for the "keeper" role — configure kiln.config/tiers.yaml or its models');
  await detectCuratorEdits(f.commands, vaultPath);
  if (fileAs && isConceptPath(`pages/${fileAs}.md`)) return refuse(`pages/${fileAs}.md is a place for concepts — only a person's approval writes there (kiln concept)`);
  if (fileAs && await pageExists(vaultPath, fileAs)) return refuse(`pages/${fileAs}.md already exists — a filed answer never overwrites an existing page`);
  const inputs = [`question: ${question}`, "read index.md first, then whatever pages it points to", ...(fileAs ? [`if you can answer, file it at pages/${fileAs}.md`] : [])];
  const created = await scheduleKeeperUnit(f, `wiki-query:${randomUUID()}`, "query", model, vaultPath, "keeper", inputs);
  if (created.status === "refused") return refuse(`could not schedule the keeper unit: ${JSON.stringify(created)}`);
  const unitId = String((created as { id: number }).id);
  const output = await awaitKeeperOutput<QueryOutput>(f, created);
  const citedPages = arr(output?.citedPages);
  if (citedPages.length === 0) return refuse("no page in the wiki supports an answer to this question");
  let commit: string | null = null;
  if (fileAs) {
    const cited = await Promise.all(citedPages.map((p) => committedLabels(vaultPath, p)));
    const own = routeLabels("factory");
    await stampPages(vaultPath, [`pages/${fileAs}.md`], { labels: { ...own, origins: ORIGINS.filter((o) => own.origins.includes(o) || cited.some((l) => l?.origins.includes(o))) } });
  }
  if (fileAs) commit = await finalizeKeeperWork(vaultPath, unitId, [`pages/${fileAs}.md`], `file answer: ${fileAs}`);
  await commitQueryAnswered(f.commands, unitId, question, String(output?.answer ?? ""), citedPages, featureId ?? null, by);
  if (fileAs && commit) await commitAnswerFiled(f.commands, unitId, fileAs, commit, by);
  return { ...output, citedPages, filedAsPage: fileAs, commit, ...(await heldBack(vaultPath, model)) };
}

export async function runLint(f: Factory, vaultPath: string, model: string | null, by: string, reviewAfterDays: { exploratory: number; validated: number } = { exploratory: 30, validated: 180 }, codeRoot?: string): Promise<{ findings: number; heldBack?: number } | WikiRefusal> {
  if (!model) return refuse('no model resolves for the "wiki-lint" role — configure kiln.config/tiers.yaml or its models');
  await ensureVault(vaultPath);
  await detectCuratorEdits(f.commands, vaultPath);
  let count = 0;
  for (const finding of await lintMechanical(vaultPath)) {
    await commitLintFinding(f.commands, randomUUID(), finding.page ?? null, finding.text, by);
    count++;
  }
  // r24 T025 (FR-045): a direct edit to this vault's own pinned `workshop/` copy is its own, dedicated
  // conformance check — never folded into the generic mechanical findings above.
  for (const finding of await checkWorkshopCopyEdited(vaultPath)) {
    await commitConformanceFailed(f.commands, "workshop-copy-edited", finding.page ?? "", randomUUID());
    count++;
  }
  // r24 T035-T036 (contracts/drift-and-learnings.md): drift is its own dedicated event (`wiki.page-drifted`)
  // AND a `kiln.wiki-finding` row (data-model.md §5) — never folded into the generic mechanical findings.
  for (const drift of await checkDrift(vaultPath, codeRoot)) {
    const findingId = randomUUID();
    if (!drift.unknown) await commitPageDrifted(f.commands, drift.page, drift.citedCommit, drift.currentCommit, findingId);
    await commitLintFinding(f.commands, findingId, drift.page, drift.unknown ? `${drift.page} cites \`${drift.path}\` at ${drift.citedCommit}, and that commit cannot be read here, so it cannot be told whether the code has changed` : `${drift.page} cites \`${drift.path}\` at ${drift.citedCommit}, but it has changed since (now at ${drift.currentCommit})`, by);
    count++;
  }
  // r34 (FR-064): a page that has had no update for longer than its maturity allows. One finding for one state of a page: the same id again is the same finding, so a resolved one stays resolved.
  for (const due of await checkReviewAges(vaultPath, reviewAfterDays)) {
    const findingId = `review-${createHash("sha256").update(`${due.commit}\n${due.page}`).digest("hex").slice(0, 24)}`;
    if ((await commitLintFinding(f.commands, findingId, due.page, due.text, by)).status === "applied") count++;
  }
  // r24 T037-T038: an explainer/how-to page whose own prose outruns the code excerpt it cites — its own
  // dedicated event AND a kiln.wiki-finding row, exactly like drift above.
  for (const claim of await checkCodeGroundedClaims(f, vaultPath, model)) {
    const findingId = randomUUID();
    await commitConformanceFailed(f.commands, "code-grounded-claims", claim.page ?? "", findingId);
    await commitLintFinding(f.commands, findingId, claim.page ?? null, claim.text, by);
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
  return { findings: count, ...(await heldBack(vaultPath, model)) };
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

/** r24 T044-T046 (contracts/drift-and-learnings.md §Learnings.4, FR-030-032, Clarification 1): `kiln wiki
 * propose --learning <id>` — the ONE place a page ever crosses from a factory wiki to the workshop wiki.
 * Reads the learning's own factory page's front-matter (transitively, via `pageIsRestricted`) for
 * `restricted: true` BEFORE touching the workshop vault at all: set anywhere in that chain, the proposal is
 * refused outright, no human review step either direction (an automatic block, not a pending draft). */
export async function proposeLearning(f: Factory, factoryVaultPath: string, workshopVaultPath: string, storeDir: string, model: string | null, learningId: string, by: string): Promise<{ status: "accepted" | "refused-restricted" } | WikiRefusal> {
  const learning = await withReader(storeDir, (reader) => reader.snapshot<WikiLearningDocData>("kiln.wiki-learning", learningId));
  if (!learning?.factoryPage) return refuse(`no recorded learning ${learningId}`);
  if (await pageIsRestricted(factoryVaultPath, learning.factoryPage)) {
    await commitLearningRefusedRestricted(f.commands, learningId, by);
    return { status: "refused-restricted" };
  }
  if (!model) return refuse('no model resolves for the "keeper" role — configure kiln.config/tiers.yaml or its models');
  const content = await readVaultFile(factoryVaultPath, learning.factoryPage);
  if (content === null) return refuse(`${learning.factoryPage} no longer exists in the factory vault`);
  await commitLearningProposed(f.commands, learningId);
  const focus = "this page was already written for one factory's own wiki and is being proposed to the workshop wiki because it may hold true beyond that one factory — write it (or something very close to it) as a workshop page.";
  // r34 (FR-023, FR-062): what it came from goes with it; how settled it was does not — a model rewrites it on the way.
  const labels = { ...routeLabels("factory"), ...(readPageLabels(content)?.origins ? { origins: readPageLabels(content)!.origins } : {}) };
  const result = await runIngest(f, workshopVaultPath, storeDir, model, learningId, content, focus, by, { labels });
  if ("refused" in result) return result;
  await commitWorkshopUpdated(f.commands, result.unit, result.pagesWritten, result.commit, by);
  await commitLearningAccepted(f.commands, learningId, by);
  return { status: "accepted" };
}

const CHECKED = /^(?:code|measurement|source):\s*\S/;

/** r34 (FR-062, contracts/bench.md): a PERSON says how settled a page is. `validated` names what it was checked against; `decided` comes from a gate or a recorded decision, never from here. */
export async function setMaturity(f: Factory, vaultPath: string, name: string, to: string, checkedAgainst: string | undefined, by: string): Promise<{ page: string; from: Maturity; to: Maturity; commit: string } | WikiRefusal> {
  if (to === "decided") return refuse("a page becomes decided only through a gate or a recorded decision (kiln decision decide)");
  if (to !== "exploratory" && to !== "validated") return refuse('a maturity is "exploratory" or "validated"');
  const against = checkedAgainst?.trim();
  if (to === "validated" && !(against && CHECKED.test(against) && against.length <= 300 && !/[\u0000-\u001f\u007f]/.test(against))) return refuse("validated needs what the page was checked against: code:<path@commit>, measurement:<what> or source:<which>");
  if (to === "exploratory" && against) return refuse("an exploratory page is not checked against anything");
  await ensureVault(vaultPath);
  await detectCuratorEdits(f.commands, vaultPath);
  const [page] = (await pagePaths(vaultPath, [name])).filter((p) => p.startsWith("pages/"));
  if (!page) return refuse(`no page "${name}" in this vault`);
  if (isConceptPath(page)) return refuse(`${page} is a concept: it becomes decided when it is approved (kiln concept approve), and changes in no other way`);
  const text = await committedVaultFile(vaultPath, page);
  if (text === null || text !== (await readVaultFile(vaultPath, page))) return refuse(`${page} has changes that are not committed — commit or undo them first`);
  const labels = readPageLabels(text);
  if (!labels) return refuse(`${page} is not labelled: where it came from is not known. It gets its labels when it is next updated`);
  if (labels.maturity === to && labels.checkedAgainst === against) return refuse(`${page} is already ${to}`);
  const { checkedAgainst: _before, ...rest } = labels;
  await writeVaultFile(vaultPath, page, writePageLabels(text, { ...rest, maturity: to, ...(against ? { checkedAgainst: against } : {}) }));
  const actor = actorFor(by);
  const commit = (await commitUnitWork(vaultPath, `maturity-${randomUUID()}`, [page], `${page}: ${labels.maturity} to ${to}, by ${actor}${against ? `, checked against ${against}` : ""}`))!;
  const recorded = await commitMaturityChanged(f.commands, page, labels.maturity, to, against ?? null, commit, actor);
  if (recorded.status === "refused") throw new Error(`${page} was changed (${commit.slice(0, 10)}), but this could not be recorded: ${recorded.detail ?? recorded.reason}`);
  return { page, from: labels.maturity, to, commit };
}
