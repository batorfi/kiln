// `director/src/roadmap/versions.ts` (r22 US4, FR-030-033/050-053, contracts/versions-and-journey-coverage.md,
// research.md R3): every commit that changes row content produces exactly one new, checked, addressable
// `kiln.roadmap-version` — never mutating a prior one. Lives in `director` (not `durable`) because producing
// one needs `checkDraft` (`director/src/checks.ts`), which `durable` cannot import (boundaries.json).
import { openReader } from "#durable/library/open.ts";
import { appendEvent } from "#durable/record/append.ts";
import { canonicalJson, sha256Hex } from "#durable/canonical.ts";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import type { Tx } from "#durable/store.ts";
import type { CommandApi, CommandOutcome } from "#durable/types.ts";
import type { RoadmapRowDocData, RoadmapVersionDocData } from "#durable/types.ts";
import { newDraft } from "#contracts/director/draft.ts";
import type { DraftCheckResult, DraftFault } from "#contracts/director/draft.ts";
import { checkDraft, type CommittedStateSnapshot } from "../checks.ts";
import { computeCoverage } from "./coverage.ts";
import { runRetrying } from "../store.ts";

export type ProducedBy = { kind: "direct-edit"; by: string } | { kind: "draft"; draftId: string } | { kind: "proposal-decision"; proposalId: string };

/** research.md R3: a row's own `pinned`/`lastChangedBy` folds into `checkDraft`'s `rowOwner`, keyed by the
 * SAME `"roadmap-row:<id>"` string a `DraftProposal.targetRef` already uses (never a bare row id) — this is
 * the only thing `checkDraft`'s own `appliedChanges` check can match against. */
export function rowOwnerOf(rows: readonly RoadmapRowDocData[]): ReadonlyMap<string, "person" | "planner"> {
  const map = new Map<string, "person" | "planner">();
  for (const row of rows) {
    if (typeof row.id !== "string") continue;
    map.set(`roadmap-row:${row.id}`, row.pinned || row.lastChangedBy === "person" ? "person" : "planner");
  }
  return map;
}

/** Builds the synthetic, whole-roadmap "draft" `checkDraft` is fed for a direct edit or an accepted/rejected
 * proposal — neither has a REAL `Draft` of its own; `checkDraft` itself is never modified (research.md R3),
 * this only constructs an input shape it already accepts (`newDraft`, r18, unmodified). `appliedChanges` is
 * always `[]` here: there is no "folded-in change" to attribute for a direct edit (FR-020's own guarantee —
 * nothing here can ever produce an `unattributed-change` fault; that fault is reserved for a REAL planner
 * draft's own `appliedChanges`, checked separately wherever that draft is checked). */
function wholeRoadmapCheck(rows: readonly RoadmapRowDocData[]): DraftCheckResult {
  const ids = rows.map((r) => r.id).filter((id): id is string => typeof id === "string");
  const dependencies = rows.flatMap((r) => (typeof r.id === "string" ? (r.deps ?? []).map((to) => ({ from: r.id as string, to })) : []));
  const snapshot: CommittedStateSnapshot = { roles: new Set(), rows: new Set(ids), rowOwner: new Map() };
  const draft = newDraft({ kind: "roadmap-proposal", unit: "roadmap", tier: "n/a", choices: [], references: { rows: ids, dependencies }, appliedChanges: [] });
  return checkDraft(draft, snapshot);
}

/** Every current `kiln.roadmap-row` document, offline (same "read from outside, never an owner" convention
 * `director/src/store.ts`'s own `readDraft` already uses). */
export async function allRoadmapRows(storeDir: string): Promise<RoadmapRowDocData[]> {
  const reader = await openReader(storeDir);
  try {
    const docs = await reader.docs<RoadmapRowDocData>("kiln.roadmap-row");
    return docs.map((d) => d.value).filter((r) => !r.dropped); // one that a person dropped is on no roadmap: `droppedRows` gives those
  } finally {
    await reader.close();
  }
}

export async function allRoadmapVersions(storeDir: string): Promise<RoadmapVersionDocData[]> {
  const reader = await openReader(storeDir);
  try {
    const docs = await reader.docs<RoadmapVersionDocData>("kiln.roadmap-version");
    return docs.map((d) => d.value);
  } finally {
    await reader.close();
  }
}

const latestFirst = (a: RoadmapVersionDocData, b: RoadmapVersionDocData): number => (b.at ?? 0) - (a.at ?? 0);
/** r61: the rows in the order of the newest version, and what is in no version yet after them. The store gives them in an order of its own, so that a comparison said of rows that nobody had touched that they had moved. */
export async function rowsInOrder(storeDir: string): Promise<RoadmapRowDocData[]> {
  const [rows, versions] = await Promise.all([allRoadmapRows(storeDir), allRoadmapVersions(storeDir)]);
  const place = new Map((versions.sort(latestFirst)[0]?.ordering ?? []).map((id, i) => [id, i]));
  return rows.map((r, i) => ({ r, i })).sort((a, b) => (place.get(a.r.id ?? "") ?? 1e9) - (place.get(b.r.id ?? "") ?? 1e9) || a.i - b.i).map((x) => x.r);
}

/** FR-044: the latest version whose own `checked.result === "pass"` — walking backward, since a failed
 * version is kept and addressable but never the one a gate0 brief names as current. `null` when none exists
 * or none has ever passed. */
export async function latestPassingVersion(storeDir: string): Promise<RoadmapVersionDocData | null> {
  const versions = await allRoadmapVersions(storeDir);
  const passing = versions.filter((v) => v.checked?.result === "pass").sort((a, b) => (b.at ?? 0) - (a.at ?? 0));
  return passing[0] ?? null;
}

/** r29 (research.md R4): THIS factory's own experience charter, read from ITS repository root — never KILN's own. `null` when the factory has none (the honest "no journeys to cover" case). */
export function charterTextAt(repoRoot: string | undefined): string | null {
  if (!repoRoot) return null;
  const path = join(repoRoot, ".specify", "memory", "experience-charter.md");
  return existsSync(path) ? readFileSync(path, "utf8") : null;
}

/** The in-transaction core: given a row set ALREADY known (fresh within the caller's own commit — e.g. a
 * direct edit's own just-written row, folded into the rest), checks it and writes one new
 * `kiln.roadmap-version`. Exported so `rows.ts`'s `editRoadmapRow` can fold a row-edit and its own version
 * into ONE atomic `commands.run` transaction (contracts/versions-and-journey-coverage.md's "same
 * transaction" requirement) — `produceVersion` below is the standalone, read-then-commit wrapper the
 * proposal-accept follow-up uses instead, since `decideProposal` (r18, unmodified) cannot itself call this
 * (durable cannot import director — boundaries.json). */
export async function produceVersionEffect(tx: Tx, rows: readonly RoadmapRowDocData[], producedBy: ProducedBy, actor: string, at: number, charterText: string | null = null): Promise<{ versionId: string; result: "pass" | "fail" }> {
  const ids = rows.map((r) => r.id).filter((id): id is string => typeof id === "string");
  const structural = wholeRoadmapCheck(rows);
  const { coverage, faults: coverageFaults } = computeCoverage(charterText, rows);
  const faults: DraftFault[] = [...structural.faults, ...coverageFaults];
  const checked: DraftCheckResult = { result: faults.length === 0 ? "pass" : "fail", faults };
  const versionId = crypto.randomUUID();
  const rowsDigest = sha256Hex(canonicalJson({ ids, deps: rows.map((r) => ({ id: r.id, deps: r.deps ?? [] })) }));
  const rowDigests: Record<string, string> = {};
  const said: NonNullable<RoadmapVersionDocData["said"]> = {};
  for (const r of rows) if (typeof r.id === "string") said[r.id] = { short: r.short ?? "", deps: [...(r.deps ?? [])], pinned: !!r.pinned, serves: [...(r.serves ?? [])] };
  for (const r of rows) if (typeof r.id === "string") rowDigests[r.id] = sha256Hex(canonicalJson({ short: r.short, deps: r.deps ?? [], pinned: !!r.pinned, origin: r.origin, ...(r.serves ? { serves: r.serves } : {}) /* r59: only when there, so that earlier versions keep their digests */ }));
  const doc = await tx.doc<RoadmapVersionDocData>("kiln.roadmap-version", versionId, {});
  doc.versionId = versionId;
  doc.rowIds = ids;
  doc.ordering = ids;
  doc.producedBy = producedBy;
  doc.checked = checked;
  doc.coverage = coverage;
  doc.rowDigests = rowDigests;
  doc.said = said;
  doc.at = at;
  await appendEvent(tx, { type: "roadmap.version-produced", subject: "factory", at, actor, cause: `roadmap-version:${versionId}`, data: { versionId, result: checked.result, producedByKind: producedBy.kind, rowsDigest } });
  return { versionId, result: checked.result };
}

/** Reads every current row, then runs `produceVersionEffect` in its OWN transaction — the read-then-commit
 * shape every OTHER committer in this codebase already accepts for a whole-tree snapshot (`Tx` itself has no
 * "list every doc of a kind", only `.doc()` by key; `cli/src/config-commands.ts`'s own `applyConfigChange`
 * reads its whole tree the same way, outside the commit it then makes). A row changing between this read and
 * the commit is the same bounded, accepted risk a single-engineer editing session already has elsewhere in
 * this row's own design (never a correctness issue multiple concurrent engineers would hit, out of scope per
 * spec Assumptions). */
export async function produceVersion(commands: CommandApi, storeDir: string, producedBy: ProducedBy, actor = "director", charterText: string | null = null): Promise<CommandOutcome<{ versionId: string; result: "pass" | "fail" }>> {
  const rows = await rowsInOrder(storeDir);
  const key = `roadmap-version:${crypto.randomUUID()}`;
  return runRetrying(commands, key, "roadmap.version.produce", { producedByKind: producedBy.kind }, (tx: Tx) => produceVersionEffect(tx, rows, producedBy, actor, Date.now(), charterText));
}

export interface RowDiff {
  rowId: string;
  change: "added" | "removed" | "reordered" | "changed" | "unchanged";
}

/** contracts/versions-and-journey-coverage.md "Comparing two versions": pure over the two versions' own
 * `rowIds`/`ordering` — never re-fetching "live" row content, which may have moved past either version. */
export function diffVersions(a: RoadmapVersionDocData, b: RoadmapVersionDocData): RowDiff[] {
  const aIds = a.rowIds ?? [];
  const bIds = b.rowIds ?? [];
  const aSet = new Set(aIds);
  const bSet = new Set(bIds);
  const out: RowDiff[] = [];
  for (const id of bIds) if (!aSet.has(id)) out.push({ rowId: id, change: "added" });
  for (const id of aIds) if (!bSet.has(id)) out.push({ rowId: id, change: "removed" });
  for (const id of aIds) {
    if (!bSet.has(id)) continue;
    const aDigest = a.rowDigests?.[id];
    const bDigest = b.rowDigests?.[id];
    if (aDigest !== undefined && bDigest !== undefined && aDigest !== bDigest) out.push({ rowId: id, change: "changed" });
    else if ((a.ordering ?? []).indexOf(id) !== (b.ordering ?? []).indexOf(id)) out.push({ rowId: id, change: "reordered" });
    else out.push({ rowId: id, change: "unchanged" });
  }
  return out;
}
