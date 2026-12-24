// r43 T026/T029 (FR-007, FR-012, FR-015, FR-016): what the last finished scan of a space found, read from its raw facts, for the terminal and for `--json`. Nothing here opens the store for writing or needs a model.
import { existsSync } from "node:fs";
import { readLock } from "#durable/owner-lock.ts";
import { answers } from "#durable/channel/client.ts";
import { showRecord, withReader } from "#durable/record/tools.ts";
import type { BaselineDocData } from "#durable/types.ts";
import type { BuildCiResult } from "#scan/build-ci.ts";
import type { ComplexityFact } from "#scan/complexity.ts";
import { git } from "#scan/git.ts";
import type { InventoryResult } from "#scan/inventory.ts";
import { groupModules, MOST } from "#scan/map.ts";
import { readRawScanFact } from "#scan/pages.ts";
import type { RepositoryResult } from "#scan/repository.ts";
import { dependencyIds, moduleId, moduleRoot, type Dependency, type ModuleStructure, type StructureResult } from "#scan/structure.ts";
import { hotSpots, type HotSpot } from "#scan/synthesis.ts";
import { lastUnderstanding, type ScanResult } from "#scan/task.ts";
import { ExploreError } from "./clone.ts";
import type { SpaceDoc } from "./serve.ts";
import type { Space } from "./space.ts";

export interface Facts { commit: string; structure: StructureResult; repository: RepositoryResult; buildCi: BuildCiResult; inventory: InventoryResult; complexity: ComplexityFact }
interface LastScan { commit: string; result: ScanResult }
export async function lastScan(s: Pick<Space, "store">): Promise<LastScan | null> {
  if (!existsSync(s.store)) return null;
  const done = (await withReader(s.store, (r) => r.tasks({ kind: "kiln.scan" }))).filter((t) => t.outcome?.status === "completed").at(-1);
  if (!done) return null;
  const result = (done.outcome as { result: unknown }).result as ScanResult;
  return { commit: result.commit, result };
}
export async function factsOf(s: Space): Promise<Facts> {
  const last = await lastScan(s);
  if (!last) throw new ExploreError(`"${s.name}" has not been scanned yet. Start it with: kiln explore scan ${s.name}`);
  const read = async <T>(slug: string): Promise<T> => {
    const text = await readRawScanFact(s.knowledge, last.commit, slug);
    if (text === undefined) throw new ExploreError(`the knowledge base of "${s.name}" lacks the fact "${slug}" of commit ${last.commit.slice(0, 8)}`);
    return JSON.parse(text) as T;
  };
  const [structure, repository, buildCi, inventory, complexity] = await Promise.all([read<StructureResult>("structure"), read<RepositoryResult>("repository"), read<BuildCiResult>("build-ci"), read<InventoryResult>("inventory"), read<ComplexityFact>("complexity")]);
  return { commit: last.commit, structure, repository, buildCi, inventory, complexity };
}

export interface Citation { file: string; from: number; to: number; commit: string }
const cite = (commit: string, d: string | Dependency): Citation | null => (typeof d === "string" ? null : { file: d.evidence.file, from: d.evidence.line, to: d.evidence.line, commit });
export interface MapModule { id: string; folder: string; language?: string; declaredBy?: string; files: number; entryPoints: string[]; uses: { module: string; onlyInTests: boolean; at: Citation | null }[]; usedBy: string[] }
export interface MapView { commit: string; groups: { name: string; modules: string[] }[] | null; modules: MapModule[]; notResolved: number; notParsed: Record<string, number>; leftOut: number }

export function mapView(f: Facts): MapView {
  const all = f.structure.modules;
  const one = (m: ModuleStructure): MapModule => ({
    id: moduleId(m), folder: moduleRoot(m), ...(m.language ? { language: m.language } : {}), ...(m.declaredBy ? { declaredBy: m.declaredBy } : {}), files: m.files.length, entryPoints: m.entryPoints,
    uses: m.dependsOn.map((d) => ({ module: typeof d === "string" ? d : d.module, onlyInTests: typeof d !== "string" && d.testsOnly === true, at: cite(f.commit, d) })),
    usedBy: all.filter((x) => dependencyIds(x).includes(moduleId(m))).map(moduleId),
  });
  return { commit: f.commit, groups: all.length > MOST ? groupModules(all).map((g) => ({ name: g.name, modules: g.members.map(moduleId) })) : null, modules: all.map(one), notResolved: f.structure.unresolved?.length ?? 0, notParsed: f.structure.notParsed ?? {}, leftOut: f.structure.leftOut?.length ?? 0 };
}
export interface HotSpotView extends HotSpot { period: { from?: string; to?: string; commits: number; shallow: boolean } }
export const hotSpotView = (f: Facts): { commit: string; period: RepositoryResult["period"]; files: HotSpot[]; failed?: string } => ({ commit: f.commit, period: f.repository.period, files: hotSpots(f.repository, f.complexity), ...(f.repository.failed ? { failed: f.repository.failed } : {}) });

/** The modules of the last scan that no model described, each with the reason. */
export async function undescribed(s: Space): Promise<{ module: string; reason: string }[]> {
  const last = await lastScan(s), text = last ? await readRawScanFact(s.knowledge, last.commit, "structure") : undefined;
  if (!last || text === undefined) return [];
  const facts = await Promise.all((JSON.parse(text) as StructureResult).modules.map((m) => lastUnderstanding(s.knowledge, last.commit, moduleId(m))));
  return facts.flatMap(({ fact }) => (fact?.status === "failed" ? [{ module: fact.module, reason: fact.reason }] : []));
}

export interface StatusView {
  space: string; repository: string; repositoryFound: boolean; copied: string; openedBy: string; openedAt: string; excluded: string[]; model: string | null;
  scan: { state: "never" | "running" | "interrupted" | "done"; phase?: string; module?: number };
  scanned: { commit: string; at: string | null; modulesDescribed: number; modules: number } | null;
  /** Commits that the original has now and the last scan did not see; null when it cannot be said. */
  behind: number | null;
  process: number | null;
}
export async function statusView(s: Space): Promise<StatusView> {
  const lock = readLock(s.store), serving = lock !== null && (await answers(lock.socket));
  const [{ tasks, doc }, last, events] = await Promise.all([withReader(s.store, async (r) => ({ tasks: await r.tasks({ kind: "kiln.scan" }), doc: await r.snapshot<SpaceDoc>("kiln.space", "space") })), lastScan(s), showRecord(s.store)]);
  const live = tasks.find((t) => t.status !== "terminal"), c = live?.checkpoint as { phase?: string; moduleIndex?: number } | undefined;
  let behind: number | null = null;
  if (last) behind = await git(s.repository, ["rev-list", "--count", `${last.commit}..HEAD`]).then((t) => Number(t.trim()), () => null);
  const structure = last ? await readRawScanFact(s.knowledge, last.commit, "structure") : undefined;
  return {
    space: s.name, repository: s.repository, repositoryFound: existsSync(s.repository), copied: s.commit, openedBy: s.openedBy, openedAt: s.openedAt, excluded: s.exclude, model: doc?.model ?? null,
    scan: live ? { state: serving ? "running" : "interrupted", ...(c?.phase ? { phase: c.phase } : {}), ...(c?.moduleIndex === undefined ? {} : { module: c.moduleIndex + 1 }) } : { state: last ? "done" : "never" },
    scanned: last ? { commit: last.commit, at: events.filter((e) => e.type === "scan.completed").at(-1)?.time ?? null, modulesDescribed: last.result.modulesWritten, modules: structure === undefined ? 0 : (JSON.parse(structure) as StructureResult).modules.length } : null,
    behind, process: serving ? lock.pid : null,
  };
}
export const baselineOf = (s: Space): Promise<BaselineDocData | undefined> => withReader(s.store, (r) => r.snapshot<BaselineDocData>("kiln.baseline", "baseline"));
