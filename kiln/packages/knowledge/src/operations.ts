// `packages/knowledge/src/operations.ts` (r23): the end-to-end orchestration for each of ingest/query/lint/
// findings/revert — what `cli/src/wiki-port.ts`'s `realWikiPort` actually calls. Schedules a keeper/wiki-lint
// unit (research.md R2), waits for its plain-final-message output (research.md R3), and runs the ONE
// deterministic finalize step (research.md R4) — never a second, independently-tracked copy of any of this.
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { isConceptPath } from "#record/config/concept-paths.ts";
import { restoreConcepts } from "./concepts/set.ts";
import { randomUUID } from "node:crypto";
import type { Factory } from "#durable/factory.ts";
import type { FindingKind, TaskCreateOutcome, WikiFindingDocData, WikiLearningDocData } from "#durable/types.ts";
import { collect, fromReader, readRecord } from "#durable/record/read.ts";
import { withReader } from "#durable/record/tools.ts";
import { createHash } from "node:crypto";
import { readPageLabels, writePageLabels, type Maturity } from "#record/config/page-labels.ts";
import { actorFor } from "#contracts/events/grammar.ts";
import { awaitKeeperOutput, finalizeKeeperWork, scheduleKeeperUnit, type IngestOutput, type LintOutput } from "./keeper.ts";
import { checkCodeGroundedClaims, checkDrift, checkReviewAges, checkWorkshopCopyEdited, lintInputs, lintLinks, lintMechanical, MODEL_KINDS, pageIsRestricted } from "./lint.ts";
import type { CommandApi } from "#durable/types.ts";
import {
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
  commitReverted,
  commitSchemaChanged,
  commitWorkshopUpdated,
  commitLintCompleted, commitLintStarted,
} from "./store.ts";
import { isMarkedRestricted, restrictedIn } from "#record/config/restricted.ts";
import { runsElsewhere, whereRuns } from "#workers/conversation.ts";
import { nameInIndex } from "./index-lines.ts";
import { lookAt, missingLink } from "./link-fix.ts";
import { follow, type Place } from "./related/decide.ts";
import { relatedPart, withoutRelated, withRelated } from "./related/section.ts";
import { linksToTake } from "./related/take.ts";
import { takeBack } from "./take-back.ts";
import { markRestricted, pagePaths, routeLabels, stampPages, type Stamp } from "./labels.ts";
import { addRawSource, committedVaultFile, commitUnitWork, ensureVault, filesInCommit, findCommitForUnit, gitWith, headCommitAuthor, inTurn, listUncuratedCommits, readVaultFile, removeUncommittedSource, vaultFileAt, VaultGitError, writeVaultFile } from "./vault.ts";

export interface WikiRefusal {
  refused: "invalid-move";
  detail: string;
}
const refuse = (detail: string): WikiRefusal => ({ refused: "invalid-move", detail });

/** The keeper's own final message is an unsafely-cast model output (research.md R3) — a real local model,
 * run live against T040's own manual quickstart, sometimes produced a shape close to but not exactly
 * `IngestOutput`/`LintOutput` (an array field missing or not actually an array). Rather than
 * let that crash the owner with a raw `TypeError` deep in `runIngest`/`runLint`, every array field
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
export async function lookupIngestState(f: Factory, storeDir: string, source: string, scope: "factory" | "workshop" = "factory"): Promise<IngestLookup> {
  let lastUnit: string | null = null;
  let everCompleted = false;
  const all = await withReader(storeDir, (reader) => collect(readRecord(fromReader(reader))));
  const completedUnits = new Set<string>();
  for (const e of all) if (e.type === "wiki.ingest-completed") completedUnits.add(String((e.data as { unit?: unknown }).unit ?? ""));
  for (const e of all) {
    if (e.type !== "wiki.ingest-started") continue;
    const d = e.data as { unit?: unknown; source?: unknown; scope?: unknown };
    if (String(d.source ?? "") !== source || (d.scope ?? scope) !== scope) continue; // r56: the same name in the other knowledge base is another source. Events from before do not say which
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
  /** r35: no keeper is asked. `fallbackPage` is written from the source as it is, and named in the index. */
  asWritten?: boolean;
  /** Pages that KILN writes itself: the keeper is told so, and what it wrote there all the same is put back. */
  notHis?: string[];
  /** With `asWritten`: what the page cites, as `path@commit`. */
  code?: string[];
  /** r56 (FR-062, FR-065): a person gave it, by name. Other words under the same name are refused, and not left out without a word. */
  document?: true;
}
async function earlierIngest(storeDir: string, source: string, scope: "factory" | "workshop"): Promise<IngestOutput & { commit: string | null; unit: string }> {
  const all = await withReader(storeDir, (reader) => collect(readRecord(fromReader(reader))));
  const units = all.filter((e) => e.type === "wiki.ingest-started" && (e.data as { source?: unknown }).source === source && ((e.data as { scope?: unknown }).scope ?? scope) === scope).map((e) => String((e.data as { unit?: unknown }).unit));
  const d = all.find((e) => e.type === "wiki.ingest-completed" && units.includes(String((e.data as { unit?: unknown }).unit)))!.data as { unit: string; pagesWritten: string[]; commit: string | null };
  return { operation: "ingest", pagesWritten: d.pagesWritten, summary: "", commit: d.commit, unit: d.unit };
}

/** The unit may name a concept page any way a model names pages; none of them is the keeper's. */
const namesConcept = (name: string): boolean => { const bare = name.replace(/^\[\[(.*?)(\|.*)?\]\]$/, "$1"); return [bare, `${bare}.md`, `pages/${bare}`, `pages/${bare}.md`].some(isConceptPath); };
const restoring = (vaultPath: string, storeDir: string) => (): Promise<void> => withReader(storeDir, (reader) => restoreConcepts(vaultPath, (name, key) => reader.snapshot(name, key)));

export async function runIngest(f: Factory, vaultPath: string, storeDir: string, model: string | null, sourceSlug: string, sourceContent: string, focus: string | undefined, by: string, stamp?: Stamp & IngestExtras, scope: "factory" | "workshop" = "factory"): Promise<IngestOutput & { commit: string | null; unit: string } | WikiRefusal> {
  if (stamp?.restricted) sourceContent = markRestricted(sourceContent); // r56: the source says it as well, not only the page made from it
  if (!model && !stamp?.asWritten) return refuse('no model resolves for the "keeper" role — configure kiln.config/tiers.yaml or its models');
  await ensureVault(vaultPath);
  await detectCuratorEdits(f.commands, vaultPath);
  const state = await lookupIngestState(f, storeDir, sourceSlug, scope), started = { scope, commit: (await headCommitAuthor(vaultPath))?.commit ?? null, ...(model && !stamp?.asWritten ? { model, where: whereRuns(model) } : {}), ...(stamp?.document ? { kind: "document" as const } : {}) };
  if (state.kind === "done" && stamp?.fallbackPage) return earlierIngest(storeDir, sourceSlug, scope);
  // r56 (R1): material that may not leave this machine is not given to a keeper elsewhere. What a person confirmed is then written as it is.
  const kept = stamp?.asWritten === true || (runsElsewhere(model!) && (stamp?.restricted === true || isMarkedRestricted(sourceContent)));
  if (kept && !stamp?.fallbackPage) return refuse(`this source is marked restricted, and the keeper's model (${model}) does not run on this machine — nothing was sent. Give the keeper a model on this machine, or write the page by hand`);
  if (state.kind === "done") return refuse(`raw/${sourceSlug}.md was already ingested — a source is never re-ingested (FR-011)`);
  if (stamp?.document) {
    const there = await readVaultFile(vaultPath, `raw/${sourceSlug}.md`);
    if (there !== undefined && (there !== sourceContent || (state.kind === "fresh" && (await committedVaultFile(vaultPath, `raw/${sourceSlug}.md`)) !== null))) return refuse(`there is a source "${sourceSlug}" already, and a source is never rewritten: choose another name`);
  }
  let unitId: string;
  let created: TaskCreateOutcome | undefined;
  if (kept) {
    unitId = `kept-${sourceSlug.replaceAll("/", "-")}`; // the record's names have no slash, and a promotion's source has one
    if ((await readVaultFile(vaultPath, `raw/${sourceSlug}.md`)) !== sourceContent) await addRawSource(vaultPath, sourceSlug, sourceContent);
    const recorded = await commitIngestStarted(f.commands, unitId, sourceSlug, by, started);
    if (recorded.status === "refused") throw new Error(`the ingest could not be recorded: ${recorded.detail ?? recorded.reason}`);
  } else if (state.kind === "resume") {
    unitId = state.unit;
    created = { status: "created", id: Number(state.unit) };
  } else {
    // r34: confirmed material asked for again after a kill between these two steps — the very same text is already there
    const there = state.kind === "fresh" && (stamp?.fallbackPage !== undefined || stamp?.document) && (await readVaultFile(vaultPath, `raw/${sourceSlug}.md`)) === sourceContent;
    if (state.kind === "fresh" && !there) await addRawSource(vaultPath, sourceSlug, sourceContent);
    const inputs = [`new source just added at raw/${sourceSlug}.md — read it, then index.md, before writing anything`, ...(focus ? [`focus: ${focus}`] : [])];
    created = await scheduleKeeperUnit(f, `wiki-ingest:${randomUUID()}`, "ingest", model!, vaultPath, "keeper", inputs);
    if (created.status === "refused") {
      if (stamp?.fallbackPage && state.kind === "fresh") await removeUncommittedSource(vaultPath, sourceSlug); // its owner may now change the text and confirm again
      return refuse(`could not schedule the keeper unit: ${JSON.stringify(created)}`);
    }
    unitId = String((created as { id: number }).id);
    const recorded = await commitIngestStarted(f.commands, unitId, sourceSlug, by, started);
    if (stamp?.fallbackPage && recorded.status === "refused") throw new Error(`the ingest could not be recorded: ${recorded.detail ?? recorded.reason}`); // unrecorded, it would be done twice after a kill
  }
  const output: IngestOutput = created ? await awaitKeeperOutput<IngestOutput>(f, created) : { operation: "ingest", pagesWritten: [], summary: `ingest: ${sourceSlug}, written by KILN` };
  // r66: from here on in one turn: what the keeper wrote, its labels, the list and the commit
  const { pagesWritten, commit } = await inTurn(vaultPath, async () => {
    let pagesWritten = arr(output?.pagesWritten).filter((p) => !namesConcept(p));
    if (created && !(await findCommitForUnit(vaultPath, unitId))) await withTheOthers(vaultPath, await pagePaths(vaultPath, pagesWritten), state.kind === "resume" ? await startedAt(storeDir, unitId) : started.commit);
    if (stamp && !(await findCommitForUnit(vaultPath, unitId))) {
      pagesWritten = (await pagePaths(vaultPath, pagesWritten)).filter((p) => !isConceptPath(p));
      for (const p of pagesWritten.filter((x) => stamp.notHis?.includes(x))) { const was = await committedVaultFile(vaultPath, p); if (was !== null) await writeVaultFile(vaultPath, p, was); }
      pagesWritten = pagesWritten.filter((p) => !stamp.notHis?.includes(p));
      if (pagesWritten.length === 0 && stamp.fallbackPage) {
        if (stamp.asWritten) await mkdir(dirname(join(vaultPath, stamp.fallbackPage)), { recursive: true }); // r67: a research has a folder of its own
        await writeVaultFile(vaultPath, stamp.fallbackPage, stamp.asWritten && stamp.code?.length ? `---\ncode: [${stamp.code.map((c) => `"${c}"`).join(", ")}]\n---\n${sourceContent}` : sourceContent);
        pagesWritten = [stamp.fallbackPage];
      }
      await stampPages(vaultPath, pagesWritten, stamp);
    } else if (stamp) {
      pagesWritten = (await filesInCommit(vaultPath, (await findCommitForUnit(vaultPath, unitId))!)).filter((p) => !p.startsWith("raw/"));
    }
    if (!(await findCommitForUnit(vaultPath, unitId))) for (const p of await pagePaths(vaultPath, pagesWritten)) if (p.startsWith("pages/")) await nameInIndex(vaultPath, p);
    if (!(await findCommitForUnit(vaultPath, unitId))) await keepRelated(vaultPath, await pagePaths(vaultPath, pagesWritten));
    const paths = [...new Set([`raw/${sourceSlug}.md`, ...pagesWritten, "index.md"])];
    return { pagesWritten, commit: await finalizeKeeperWork(vaultPath, unitId, paths, output?.summary || `ingest: ${sourceSlug}`, restoring(vaultPath, storeDir)) };
  });
  await commitIngestCompleted(f.commands, unitId, pagesWritten, commit, by);
  for (const contradiction of arr(output?.contradictions)) {
    await commitLintFinding(f.commands, randomUUID(), null, /contradict/i.test(contradiction) ? contradiction : `contradiction: ${contradiction}`, by, { kind: "contradiction", scope }); // r56: the flag is known by this word
  }
  return { ...output, pagesWritten, commit, unit: unitId };
}

/** Where the history stood when this unit began. Null: from before r66, or not recorded. */
async function startedAt(storeDir: string, unit: string): Promise<string | null> {
  const all = await withReader(storeDir, (reader) => collect(readRecord(fromReader(reader))));
  return (all.find((e) => e.type === "wiki.ingest-started" && String((e.data as { unit?: unknown }).unit) === unit)?.data as { commit?: string | null } | undefined)?.commit ?? null;
}
/** r66 (R9): a page that somebody else committed since this keeper began is brought together with what the keeper wrote, line by line. Where both changed one place, both texts stay. */
async function withTheOthers(vaultPath: string, paths: readonly string[], began: string | null): Promise<void> {
  for (const p of began ? paths.filter((x) => x.startsWith("pages/") && !isConceptPath(x)) : []) {
    const before = (await vaultFileAt(vaultPath, began!, p)) ?? "", theirs = await committedVaultFile(vaultPath, p), mine = await readVaultFile(vaultPath, p);
    if (theirs === null || mine === undefined || theirs === before || theirs === mine) continue;
    const mineHas = new Set(mine.split("\n")); if (theirs.split("\n").every((l) => mineHas.has(l))) continue; // it had read them
    const front = (t: string): string => /^---\n[\s\S]*?\n---\n/.exec(t)?.[0] ?? "", body = (t: string): string => withoutRelated(t).slice(front(t).length); // KILN writes the labels and the lines under "Related" itself, right after this
    await writeVaultFile(vaultPath, p, `${front(theirs) || front(mine)}${await bothTexts(body(mine), body(before), body(theirs))}`);
  }
}
async function bothTexts(mine: string, before: string, theirs: string): Promise<string> {
  const dir = await mkdtemp(join(tmpdir(), "kiln-both-"));
  try {
    const files = await Promise.all([mine, before, theirs].map(async (t, i) => { const p = join(dir, String(i)); await writeFile(p, t, "utf8"); return p; }));
    const r = await gitWith(dir, ["merge-file", "-p", "--union", ...files]);
    if (r.code !== 0) throw new VaultGitError(`two texts of one page could not be brought together: ${r.err}`);
    return r.out;
  } finally { await rm(dir, { recursive: true, force: true }); }
}

/** r64 (R7): a keeper that writes a page anew as a whole forgets what belongs with it. The lines under "Related" are not its own to drop. */
async function keepRelated(vaultPath: string, paths: readonly string[]): Promise<void> {
  for (const p of paths.filter((x) => x.startsWith("pages/") && !isConceptPath(x))) {
    const part = relatedPart((await committedVaultFile(vaultPath, p)) ?? ""), now = await readVaultFile(vaultPath, p);
    if (part !== "" && now !== undefined && relatedPart(now) !== part) await writeVaultFile(vaultPath, p, withRelated(now, part));
  }
}
/** r56 (R1): how many pages a keeper elsewhere was not given. Absent when there is none, or it runs here. */
async function heldBack(vaultPath: string, model: string): Promise<{ heldBack?: number }> {
  const n = runsElsewhere(model) ? [...(await restrictedIn(vaultPath)).paths].filter((p) => p.startsWith("pages/")).length : 0;
  return n > 0 ? { heldBack: n } : {};
}

export async function runLint(f: Factory, vaultPath: string, model: string | null, by: string, reviewAfterDays: { exploratory: number; validated: number } = { exploratory: 30, validated: 180 }, codeRoot?: string, scope: "factory" | "workshop" = "factory", storeDir?: string): Promise<{ findings: number; heldBack?: number; unit?: string } | WikiRefusal> {
  if (!model) return refuse('no model resolves for the "wiki-lint" role — configure kiln.config/tiers.yaml or its models');
  await ensureVault(vaultPath);
  await detectCuratorEdits(f.commands, vaultPath);
  // r56: what stands open already is counted, and not written a second time: or every check doubles the list
  const everything = (storeDir ? await listFindings(storeDir) : []).filter((x) => (x.scope ?? "factory") === scope);
  const suggested = new Set(everything.flatMap((x) => (x.link?.kind === "add" ? [`${x.page}\n${x.link.to}`] : []))); // also settled ones: what a person did not want is not suggested to them again
  const standing = everything.filter((x) => x.status === "open");
  let count = standing.filter((x) => x.kind && MODEL_KINDS.has(x.kind)).length; // the model is told of these and reports only new ones, so they are counted here
  const open = new Set(standing.map((x) => `${x.page ?? ""}\n${x.text}`));
  const known = (page: string | null | undefined, text: string): boolean => { const key = `${page ?? ""}\n${text}`, there = open.has(key); open.add(key); return there; };
  for (const finding of await lintMechanical(vaultPath)) {
    if (!known(finding.page, finding.text)) await commitLintFinding(f.commands, randomUUID(), finding.page ?? null, finding.text, by, { kind: "form", scope });
    count++;
  }
  for (const finding of await lintLinks(vaultPath)) {
    if (!known(finding.page, finding.text)) await commitLintFinding(f.commands, randomUUID(), finding.page ?? null, finding.text, by, { kind: "link", scope, link: finding.link });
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
    const text = drift.unknown ? `${drift.page} cites \`${drift.path}\` at ${drift.citedCommit}, and that commit cannot be read here, so it cannot be told whether the code has changed` : `${drift.page} cites \`${drift.path}\` at ${drift.citedCommit}, but it has changed since (now at ${drift.currentCommit})`;
    count++;
    if (known(drift.page, text)) continue;
    const findingId = randomUUID();
    if (!drift.unknown) await commitPageDrifted(f.commands, drift.page, drift.citedCommit, drift.currentCommit, findingId);
    await commitLintFinding(f.commands, findingId, drift.page, text, by, { kind: "drift", scope });
  }
  // r34 (FR-064): a page that has had no update for longer than its maturity allows. One finding for one state of a page: the same id again is the same finding, so a resolved one stays resolved.
  for (const due of await checkReviewAges(vaultPath, reviewAfterDays)) {
    const findingId = `review-${createHash("sha256").update(`${due.commit}\n${due.page}`).digest("hex").slice(0, 24)}`;
    if ((await commitLintFinding(f.commands, findingId, due.page, due.text, by, { kind: "due", scope })).status === "applied") count++;
  }
  // r24 T037-T038: an explainer/how-to page whose own prose outruns the code excerpt it cites — its own
  // dedicated event AND a kiln.wiki-finding row, exactly like drift above.
  const claims = await checkCodeGroundedClaims(f, vaultPath, model);
  for (const claim of claims) {
    count++;
    if (known(claim.page, claim.text)) continue;
    const findingId = randomUUID();
    await commitConformanceFailed(f.commands, "code-grounded-claims", claim.page ?? "", findingId);
    await commitLintFinding(f.commands, findingId, claim.page ?? null, claim.text, by, { kind: "claim", scope });
  }
  const head = (await headCommitAuthor(vaultPath))?.commit ?? null;
  /** What a unit found, written once for each: again after a kill gives the same ids. */
  const written = async (unit: string, output: LintOutput | undefined): Promise<number> => {
    let n = 0, links = 0;
    const look = await lookAt(vaultPath, scope);
    for (const [i, finding] of (Array.isArray(output?.findings) ? output.findings : []).entries()) {
      if (!finding || typeof finding.text !== "string") continue;
      const page = typeof finding.page === "string" ? ((await pagePaths(vaultPath, [finding.page]))[0] ?? finding.page) : null; // a model leaves out the folder or the extension
      const kind = MODEL_KINDS.has(finding.kind ?? "") && finding.kind !== "other" ? (finding.kind as FindingKind) : /contradict/i.test(finding.text) ? "contradiction" : "other";
      if (kind === "unlinked") { // KILN looks whether it is so; at most ten in one check, or nobody reads them
        const link = page === null || links >= 10 ? null : await missingLink(look, page, finding.words, finding.to), pair = link?.kind === "add" ? `${page}\n${link.to}` : "";
        if (!link || suggested.has(pair)) continue;
        suggested.add(pair); n++; links++;
        await commitLintFinding(f.commands, `lint-${unit}-${i}`, page, finding.text, by, { kind, scope, link });
        continue;
      }
      if (known(page, finding.text)) continue;
      n++;
      await commitLintFinding(f.commands, `lint-${unit}-${i}`, page, finding.text, by, { kind, scope });
    }
    await commitLintCompleted(f.commands, unit, count + n, by);
    return n;
  };
  // r56: a check whose process ended runs on after the next start, and nobody waited for it any more. It is waited for here; when the pages are still the same, it is this check.
  for (const left of storeDir ? await lintsLeft(f, storeDir, scope) : []) {
    const output = await awaitKeeperOutput<LintOutput>(f, { status: "created", id: Number(left.unit) } as TaskCreateOutcome).catch(() => null);
    if (!output) continue;
    const n = await written(left.unit, output);
    if (left.commit === head) return { findings: count + n, unit: left.unit, ...(await heldBack(vaultPath, model)) };
  }
  const created = await scheduleKeeperUnit(f, `wiki-lint:${randomUUID()}`, "lint", model, vaultPath, "wiki-lint", await lintInputs(vaultPath, model, [...standing, ...claims.filter((c) => !standing.some((x) => x.text === c.text)).map((c) => ({ ...c, kind: "claim" as const }))]));
  if (created.status === "refused") return refuse(`could not schedule the wiki-lint unit: ${JSON.stringify(created)}`);
  const unit = String((created as { id: number }).id);
  await commitLintStarted(f.commands, unit, by, { scope, model, where: whereRuns(model), commit: head });
  const n = await written(unit, await awaitKeeperOutput<LintOutput>(f, created));
  return { findings: count + n, unit, ...(await heldBack(vaultPath, model)) };
}
/** Checks that were begun, and whose findings nobody wrote: still running, or finished meanwhile. */
async function lintsLeft(f: Factory, storeDir: string, scope: "factory" | "workshop"): Promise<{ unit: string; commit: string | null }[]> {
  const all = await withReader(storeDir, (reader) => collect(readRecord(fromReader(reader)))), done = new Set(all.filter((e) => e.type === "wiki.lint-completed").map((e) => (e.data as { unit: string }).unit)), tasks = new Map((await f.tasks.list()).map((t) => [String(t.id), t]));
  return all.filter((e) => e.type === "wiki.lint-started").map((e) => e.data as { unit: string; scope: string; commit?: string | null }).filter((d) => d.scope === scope && !done.has(d.unit) && tasks.has(d.unit) && (tasks.get(d.unit)!.status !== "terminal" || tasks.get(d.unit)!.outcome?.status === "completed")).map((d) => ({ unit: d.unit, commit: d.commit ?? null }));
}

export async function listFindings(storeDir: string): Promise<WikiFindingDocData[]> {
  return withReader(storeDir, async (reader) => (await reader.docs<WikiFindingDocData>("kiln.wiki-finding")).map((d) => d.value));
}

/** r56 (FR-034, FR-035): settled once, by one person. A finding that does not exist is not made by settling it, and the second person is told who was first. */
export async function resolveFinding(f: Factory, findingId: string, resolvedBy: string): Promise<{ status: "resolved" } | WikiRefusal> {
  const outcome = await commitFindingResolved(f.commands, findingId, resolvedBy), name = (by: string | undefined): string => (by ?? "somebody").replace(/^human@/, "");
  if (outcome.status === "refused") return refuse(outcome.reason === "key-conflict" ? "somebody has settled this finding already" : outcome.reason === "invalid-move" ? `there is no finding ${findingId}` : `the finding could not be settled: ${outcome.detail ?? outcome.reason}`); // the first: settled before r56, by another person
  const by = outcome.result?.by ?? resolvedBy;
  return by === resolvedBy ? { status: "resolved" } : refuse(`${name(by)} has settled this finding already`);
}

/** r56 (FR-074): `digest` is what a person was shown of it; then only that is done. */
export async function runRevert(f: Factory, vaultPath: string, ingestUnit: string, by: string, digest?: string, related?: Place): Promise<{ commit: string } | WikiRefusal> {
  await detectCuratorEdits(f.commands, vaultPath);
  if (related) await inTurn(vaultPath, () => follow(related)); // what people did to the files counts, and what a kill left is brought to its end
  const done = await takeBack(vaultPath, ingestUnit, digest, related && linksToTake(related));
  if ("why" in done) return refuse(done.why);
  await commitReverted(f.commands, ingestUnit, done.commit, by);
  if (related) await inTurn(vaultPath, () => follow(related)); // the suggestions for these pages end with them
  return done;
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
  if (content === undefined) return refuse(`${learning.factoryPage} no longer exists in the factory vault`);
  await commitLearningProposed(f.commands, learningId);
  const focus = "this page was already written for one factory's own wiki and is being proposed to the workshop wiki because it may hold true beyond that one factory — write it (or something very close to it) as a workshop page.";
  // r34 (FR-023, FR-062): what it came from goes with it; how settled it was does not — a model rewrites it on the way.
  const labels = { ...routeLabels("factory"), ...(readPageLabels(content)?.origins ? { origins: readPageLabels(content)!.origins } : {}) };
  const result = await runIngest(f, workshopVaultPath, storeDir, model, learningId, content, focus, by, { labels }, "workshop");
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
  const actor = actorFor(by), done = await inTurn(vaultPath, async () => {
    const text = await committedVaultFile(vaultPath, page);
    if (text === null || text !== (await readVaultFile(vaultPath, page))) return refuse(`${page} has changes that are not committed — commit or undo them first`);
    const labels = readPageLabels(text);
    if (!labels) return refuse(`${page} is not labelled: where it came from is not known. It gets its labels when it is next updated`);
    if (labels.maturity === to && labels.checkedAgainst === against) return refuse(`${page} is already ${to}`);
    const { checkedAgainst: _before, ...rest } = labels;
    await writeVaultFile(vaultPath, page, writePageLabels(text, { ...rest, maturity: to, ...(against ? { checkedAgainst: against } : {}) }));
    return { from: labels.maturity, commit: (await commitUnitWork(vaultPath, `maturity-${randomUUID()}`, [page], `${page}: ${labels.maturity} to ${to}, by ${actor}${against ? `, checked against ${against}` : ""}`))! };
  });
  if ("refused" in done) return done;
  const { from, commit } = done, recorded = await commitMaturityChanged(f.commands, page, from, to, against ?? null, commit, actor);
  if (recorded.status === "refused") throw new Error(`${page} was changed (${commit.slice(0, 10)}), but this could not be recorded: ${recorded.detail ?? recorded.reason}`);
  return { page, from, to, commit };
}
