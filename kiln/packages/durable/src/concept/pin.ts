// r60 (data-model.md §1, §3, §4; research.md R1, R4, R5): which versions of the concept set a feature is built from, and what follows from that — what is newer, which waiting rows a change touches, and
// which part each gate gets. Everything here is ids, versions and links; no page is read. A pin holds versions a person approved, so nothing has to be copied: each one is a commit of the vault.
import { Refuse } from "../commands.ts";
import type { Tx } from "../store.ts";
import { refused, type PinnedPage, type RoadmapRowDocData } from "../types.ts";
import type { WalkDoc } from "../walk/doc.ts";
import { readConcepts, readPrd, readSource, type ConceptDocData, type PrdDocData, type SetSource, type Snapshot } from "./documents.ts";

export interface PinnedVersion { id: string; version: number; /** r60 stage 3: of the team's set. Absent: the factory's own. A pin is of one set only. */ source?: "team" }
export interface Adoption { id: string; from: number; to: number; by: string; at: number; reason: string }
export interface ConceptPinDocData {
  feature?: string;
  /** The requirements its row served when it was admitted. */
  serves?: string[];
  versions?: PinnedVersion[];
  /** The concepts those requirements link to. */
  behind?: string[];
  /** Linked, but no version was approved. */
  missing?: string[];
  at?: number;
  adopted?: Adoption[];
  /** r60 (research.md R11): the worktree's head when the feature was admitted. Null: it could not be read. */
  admittedHead?: string | null;
  /** The same when its Merge gate was approved, and the base it stood on: what was built is between the two. */
  merged?: { head: string | null; base: string | null; at: number };
  /** The last comparison with the concept (differences.ts). */
  compared?: { commit: string; at: number; concepts: number; found: number; dropped: number; leftOut?: number };
}
export type Pin = Required<Omit<ConceptPinDocData, "admittedHead" | "merged" | "compared">>;
export interface SetNow { concepts: ConceptDocData[]; prd: Pick<Required<PrdDocData>, "requirements">; /** r60 stage 3. Absent: the factory's own. */ source?: "team"; /** When a person chose this set; every version of it is new to what was approved here before. */ chosenAt?: number }

const ALWAYS = ["vision", "prd", "map", "as-is-map"];
const asOf = (c: ConceptDocData | undefined, at: number): number => (c?.versions ?? []).filter((v) => v.approvedAt <= at).at(-1)?.version ?? 0;
/** r67: the versions that say something new. One that only leads to a research as well is taken when it is there, and is never a reason to ask or to mark anything. */
const saying = (c: ConceptDocData | undefined) => (c?.versions ?? []).filter((v) => !v.linkOnly);
const uniq = (ids: string[]): string[] => [...new Set(ids)];

/** The versions in force at `at` that a row serving these requirements rests on. Null: there was no concept set then (a brief alone may be older than concept sets). */
export function pinOf(feature: string, serves: string[], set: SetNow, at: number): Pin | null {
  const by = new Map(set.concepts.map((c) => [c.conceptId ?? "", c]));
  if (!set.concepts.some((c) => c.part !== "brief" && asOf(c, at) > 0)) return null;
  const linked = new Map(set.prd.requirements.map((r) => [r.id, r.conceptId]));
  const behind = uniq(serves.flatMap((id) => linked.get(id) ?? [])).sort();
  const departs = behind.flatMap((id) => by.get(id)?.departsFrom ?? []);
  const experience = set.concepts.filter((c) => c.experience).map((c) => c.conceptId!).sort();
  const wanted = uniq([...ALWAYS, ...behind, ...departs, ...experience]);
  const versions = wanted.map((id) => ({ id, version: asOf(by.get(id), at), ...(set.source ? { source: set.source } : {}) })).filter((v) => v.version > 0);
  const has = new Set(versions.map((v) => v.id));
  return { feature, serves: uniq(serves), versions, behind: behind.filter((id) => has.has(id)), missing: behind.filter((id) => !has.has(id)), at, adopted: [] };
}

export async function setNow(read: Snapshot, source?: SetSource): Promise<SetNow> {
  const now = await readSource(read), from = source ?? now.source;
  return { concepts: await readConcepts(read, from), prd: await readPrd(read, from), ...(from === "team" ? { source: from } : {}), ...(from === now.source && now.at !== undefined ? { chosenAt: now.at } : {}) };
}
export const sourceOf = (pin: { versions?: PinnedVersion[] }): SetSource => pin.versions?.[0]?.source ?? "own";
/** The set a feature began on, whichever this factory reads by now (FR-073): its text, and what is newer, come from there. */
export const setOf = (read: Snapshot, pin: { versions?: PinnedVersion[] }): Promise<SetNow> => setNow(read, sourceOf(pin));
/** What `walk.ts` writes in the commit that admits the feature. Read before that commit: whatever is approved after `at` is left out by its time. */
export async function pinFor(read: Snapshot, feature: string, at: number): Promise<Pin | null> {
  const row = await read<RoadmapRowDocData>("kiln.roadmap-row", feature);
  return pinOf(feature, row?.serves ?? [], await setNow(read), at);
}
export async function readPin(read: Snapshot, feature: string): Promise<Pin | null> {
  const d = await read<ConceptPinDocData>("kiln.concept-pin", feature);
  return d?.versions ? { feature, serves: d.serves ?? [], behind: d.behind ?? [], missing: d.missing ?? [], at: d.at ?? 0, adopted: d.adopted ?? [], versions: d.versions } : null;
}

export interface Newer { id: string; /** 0: it was not there when the feature was admitted. */ from: number; to: number; /** Of the requirements the feature serves: the ones it is about. */ requirements: string[] }
/** FR-002: what a person may adopt for this feature. */
export function newerThan(pin: Pin, set: SetNow): Newer[] {
  const now = pinOf(pin.feature, pin.serves, set, Number.POSITIVE_INFINITY);
  const had = new Map(pin.versions.map((v) => [v.id, v.version]));
  const linked = new Map(set.prd.requirements.map((r) => [r.id, r.conceptId]));
  // a pinned concept that nothing links to any more is still the feature's: its newer version counts
  const all = new Map((now?.versions ?? []).map((v) => [v.id, v.version]));
  for (const c of set.concepts) if (had.has(c.conceptId!)) all.set(c.conceptId!, asOf(c, Number.POSITIVE_INFINITY));
  const by = new Map(set.concepts.map((c) => [c.conceptId, c]));
  return [...all].filter(([id]) => (saying(by.get(id)).at(-1)?.version ?? 0) > (had.get(id) ?? 0)).map(([id, to]) => {
    const from = had.get(id) ?? 0;
    const touched = id === "prd" ? prdChanges(set, from, to) : null;
    return { id, from, to, requirements: pin.serves.filter((r) => (touched ? touched.has(r) : linked.get(r) === id)) };
  });
}
/** The requirements that PRD versions after `from`, up to `to`, changed or retired. One approved with r59 did not say: then every one may have been. */
function prdChanges(set: SetNow, from: number, to: number): { has(id: string): boolean } {
  const versions = saying(set.concepts.find((c) => c.conceptId === "prd")).filter((v) => v.version > from && v.version <= to);
  if (versions.some((v) => !v.requirements && v.version > 1)) return { has: () => true };
  return new Set(versions.flatMap((v) => [...(v.requirements?.changed ?? []), ...(v.requirements?.retired ?? [])]));
}

/** FR-003: a person's decision, for this feature only. It reaches the steps that begin after it, and no gate that is settled. */
export async function recordAdoption(tx: Tx, read: Snapshot, a: { feature: string; ids: string[]; reason: string; by: string; at: number }): Promise<Adoption[]> {
  const no = (detail: string): never => { throw new Refuse(refused("invalid-move", { detail })); };
  if (typeof a.reason !== "string" || a.reason.trim() === "") no("say why the newer version is adopted");
  const pin = await readPin(read, a.feature);
  if (!pin) return no(`"${a.feature}" was admitted without a concept set, so it has no version to change`);
  const walk = await read<WalkDoc>("kiln.walk", a.feature);
  if (walk?.status !== "active") no(`"${a.feature}" is not in progress`);
  const set = await setOf(read, pin);
  const newer = newerThan(pin, set);
  const wrong = a.ids.filter((id) => !newer.some((n) => n.id === id));
  if (wrong.length > 0) no(`no newer version of ${wrong.join(", ")} for "${a.feature}"`);
  if (newer.length === 0) no(`"${a.feature}" has the newest versions already`);
  const chosen = newer.filter((n) => a.ids.length === 0 || a.ids.includes(n.id));
  if (chosen.some((n) => n.id === "prd")) for (const n of newer) if (n.from === 0 && !chosen.includes(n)) chosen.push(n); // the concepts its new links lead to
  const versions = new Map(pin.versions.map((v) => [v.id, v.version]));
  for (const n of chosen) versions.set(n.id, n.to);
  const now = pinOf(a.feature, pin.serves, set, Number.POSITIVE_INFINITY)!;
  const links = chosen.some((n) => n.id === "prd") ? now.behind : pin.behind;
  const adopted = chosen.map((n) => ({ id: n.id, from: n.from, to: n.to, by: a.by, at: a.at, reason: a.reason }));
  const doc = await tx.doc<ConceptPinDocData>("kiln.concept-pin", a.feature, {});
  const source = sourceOf(pin);
  doc.versions = [...versions].map(([id, version]) => ({ id, version, ...(source === "team" ? { source } : {}) }));
  doc.behind = uniq([...links, ...chosen.filter((n) => now.behind.includes(n.id)).map((n) => n.id)]).filter((id) => versions.has(id)).sort();
  doc.missing = [...now.missing];
  doc.adopted = [...pin.adopted, ...adopted];
  return adopted;
}

/** §11.2 of the concept, for the gates whose brief and workers get a part of the set. Every other gate names the versions only. */
export function partFor(gate: string, pin: Pin, concepts: ConceptDocData[]): { ids: string[]; requirements: string[] } {
  const by = new Map(concepts.map((c) => [c.conceptId, c]));
  const has = (ids: string[]): string[] => uniq(ids).filter((id) => pin.versions.some((v) => v.id === id));
  switch (gate) {
    case "1-concept": return { ids: has(["prd", ...pin.behind, "vision"]), requirements: pin.serves };
    case "2-architecture": return { ids: has(["map", ...pin.behind, ...pin.behind.flatMap((id) => by.get(id)?.departsFrom ?? []), "as-is-map"]), requirements: [] };
    case "2a-experience": return { ids: has(concepts.filter((c) => c.experience).map((c) => c.conceptId!)), requirements: [] };
    case "3-spec": return { ids: has(["prd"]), requirements: pin.serves };
    case "8-docs": return { ids: has(pin.behind), requirements: [] };
    default: return { ids: [], requirements: [] };
  }
}
/** Where the text of these versions is. One that the record does not know is left out. */
export function pagesOf(versions: PinnedVersion[], concepts: ConceptDocData[]): PinnedPage[] {
  return versions.flatMap(({ id, version, source }) => {
    const c = concepts.find((x) => x.conceptId === id && x.source === source);
    const v = c?.versions?.find((x) => x.version === version);
    return c && v ? [{ id, part: c.part!, version, commit: v.commit, digest: v.digest, ...(c.view ? { view: c.view } : {}), ...(c.source ? { source: c.source } : {}) }] : [];
  });
}

/** A step's own record of its background: ids and versions, never a word. */
export interface Background { gate: string; requirements: string[]; versions: PinnedVersion[] }
export async function backgroundFor(read: Snapshot, feature: string, gate: string): Promise<Background | undefined> {
  const pin = await readPin(read, feature);
  if (!pin) return undefined;
  const { ids, requirements } = partFor(gate, pin, await readConcepts(read, sourceOf(pin)));
  return ids.length === 0 ? undefined : { gate, requirements, versions: ids.map((id) => pin.versions.find((v) => v.id === id)!) };
}

export interface MarkedRow { rowId: string; because: { concept: string; version: number; /** Of the row. */ requirements: string[] }[] }
/** FR-004: the waiting rows that serve a requirement which changed since `since`, or whose concept did. `since` null: no Roadmap gate was approved yet, so nothing is a change. */
export function markedRows(rows: { id?: string; serves?: string[] }[], admitted: ReadonlySet<string>, set: SetNow, since: number | null): MarkedRow[] {
  if (since === null) return [];
  const linked = new Map(set.prd.requirements.map((r) => [r.id, r.conceptId]));
  const other = (set.chosenAt ?? 0) > since; // the whole set is another one than at that approval
  const fresh = set.concepts.filter((c) => c.versions?.length && (other || (saying(c).at(-1)?.approvedAt ?? 0) > since));
  const prd = fresh.find((c) => c.conceptId === "prd");
  const changed = !prd ? null : other ? { has: () => true } : prdChanges(set, asOf(prd, since), prd.versions!.at(-1)!.version);
  return rows.flatMap((r) => {
    if (r.id === undefined || admitted.has(r.id)) return [];
    const serves = uniq(r.serves ?? []);
    const because = fresh.flatMap((c) => {
      const touched = serves.filter((id) => (c.conceptId === "prd" ? changed!.has(id) : linked.get(id) === c.conceptId));
      return touched.length > 0 ? [{ concept: c.conceptId!, version: c.versions!.at(-1)!.version, requirements: touched }] : [];
    });
    return because.length > 0 ? [{ rowId: r.id, because }] : [];
  });
}

export interface Touched { requirements: string[]; waiting: string[]; inProgress: string[]; merged: string[] }
/** FR-005, from recorded links alone: what a new version of this concept would touch. For the PRD: `changed` names the requirements. */
export function touchedBy(conceptId: string, changed: string[], set: SetNow, rows: { id?: string; serves?: string[] }[], features: { feature: string; status: string; pin: Pin | null }[]): Touched {
  const requirements = conceptId === "prd" ? uniq(changed) : set.prd.requirements.filter((r) => r.conceptId === conceptId).map((r) => r.id);
  const serves = new Set(requirements);
  const known = new Set(features.filter((f) => f.status !== "admitting" && f.status !== "not-admitted").map((f) => f.feature));
  const rests = (f: { pin: Pin | null }): boolean => f.pin !== null && sourceOf(f.pin) === (set.source ?? "own") && f.pin.versions.some((v) => v.id === conceptId) && (conceptId === "prd" ? f.pin.serves.some((r) => serves.has(r)) : true);
  return {
    requirements,
    waiting: rows.filter((r) => r.id !== undefined && !known.has(r.id) && (r.serves ?? []).some((id) => serves.has(id))).map((r) => r.id!),
    inProgress: features.filter((f) => f.status === "active" && rests(f)).map((f) => f.feature),
    merged: features.filter((f) => f.status === "done" && rests(f)).map((f) => f.feature),
  };
}
