// r59 (data-model.md §4, research.md R5, R7): what the factory's record knows of a concept set — who owns a concept, which versions a person approved and where each one is. NEVER a sentence of
// one: the pages are in the knowledge base, drafts and conversations in their author's private store. What is in force is the approved version's own commit, not the file on disk.
import { Refuse } from "../commands.ts";
import type { DocName, Tx } from "../store.ts";
import { AS_IS } from "#record/config/concept-paths.ts";
import { refused, type ProductBriefDocData } from "../types.ts";

export const PARTS = ["vision", "brief", "prd", "doc", "map", "vocabulary", "decisions"] as const;
export type Part = (typeof PARTS)[number];
/** What a new product needs before its first feature (FR-060). */
export const REQUIRED_PARTS = ["vision", "brief", "prd"] as const satisfies readonly Part[];
/** The parts there is one of: each is a concept named after itself. */
export const partOf = (conceptId: string): Part => (conceptId === "as-is-map" ? "map" : conceptId === "as-is-vocabulary" ? "vocabulary" : (PARTS as readonly string[]).includes(conceptId) && conceptId !== "doc" ? (conceptId as Part) : "doc");
/** r60 (R7): what a concept is about — today, or what should be. One that was recorded before the name meant anything keeps what it was. */
export const viewOf = (conceptId: string, record?: Pick<ConceptDocData, "view" | "version">): "as-is" | undefined => (record?.version ? record.view : conceptId.startsWith(AS_IS) ? "as-is" : undefined);
export const CONCEPT_ID = /^[a-z0-9][a-z0-9-]{0,60}$/;

export interface ConceptVersion { /** The concept on whose page this one stands: a brief may share the vision's. */ page?: string; version: number; digest: string; commit: string; approvedBy: string; approvedAt: number; /** r60, a PRD: what this version made of the one before. */ requirements?: { added: string[]; changed: string[]; retired: string[] } }
export interface ConceptDocData {
  conceptId?: string;
  part?: Part;
  owner?: string;
  /** The version in force; 0 when none was approved yet. */
  version?: number;
  versions?: ConceptVersion[];
  openQuestions?: number;
  /** r60 (data-model.md §1). Absent: as it should be. */
  view?: "as-is";
  /** r60: about how the product feels to use; the Experience design gate shows it. */
  experience?: true;
  /** r60: the as-is concept this one means to change. */
  departsFrom?: string;
  sharedDraft?: { digest: string; commit: string; by: string; at: number } | null;
}
export interface RequirementRecord { id: string; priority: string; conceptId: string | null; state: "active" | "deferred"; reason?: string }
export interface PrdDocData { requirements?: RequirementRecord[]; /** Per area, the highest number ever given out. */ highest?: Record<string, number>; retired?: string[] }
export interface ConceptPolicyDocData { required?: boolean; offerDeclinedBy?: string }

const INDEX = "_index"; // no concept id begins with "_"
export type Snapshot = <T extends object>(name: DocName, key: string) => Promise<T | undefined>;

/** What every recorded concept has; the rest says something only when it is there. */
export type ConceptRecord = Required<Omit<ConceptDocData, "view" | "experience" | "departsFrom">> & Pick<ConceptDocData, "view" | "experience" | "departsFrom">;
const VISIBLE = (d: ConceptDocData | undefined): d is ConceptRecord => d?.conceptId !== undefined;
/** A brief approved before concepts existed is version 1 of the set's brief: nobody is asked for it again. */
function earlierBrief(b: ProductBriefDocData | undefined): ConceptDocData | undefined {
  if (!b?.digest || !b.approvedBy) return undefined;
  return { conceptId: "brief", part: "brief", owner: b.approvedBy, version: 1, versions: [{ version: 1, digest: b.digest, commit: "", approvedBy: b.approvedBy, approvedAt: b.approvedAt ?? 0 }], openQuestions: 0, sharedDraft: null };
}
export async function readConcept(read: Snapshot, conceptId: string): Promise<ConceptRecord | undefined> {
  const own = await read<ConceptDocData>("kiln.concept", conceptId);
  if (VISIBLE(own)) return own;
  const earlier = conceptId === "brief" ? earlierBrief(await read<ProductBriefDocData>("kiln.product-brief", "brief")) : undefined;
  return VISIBLE(earlier) ? earlier : undefined;
}
export async function readConcepts(read: Snapshot): Promise<ConceptRecord[]> {
  const ids = new Set((await read<{ ids?: string[] }>("kiln.concept", INDEX))?.ids ?? []);
  const out: ConceptRecord[] = [];
  for (const id of ids.add("brief")) { const c = await readConcept(read, id); if (c) out.push(c); }
  return out.sort((a, b) => PARTS.indexOf(a.part) - PARTS.indexOf(b.part) || a.conceptId.localeCompare(b.conceptId));
}
export const readPrd = async (read: Snapshot): Promise<Required<PrdDocData>> => ({ requirements: [], highest: {}, retired: [], ...(await read<PrdDocData>("kiln.prd", "prd")) });
export const readPolicy = async (read: Snapshot): Promise<ConceptPolicyDocData> => (await read<ConceptPolicyDocData>("kiln.concept-policy", "policy")) ?? {};
export const inForce = (c: ConceptDocData | undefined): ConceptVersion | undefined => c?.versions?.at(-1);

/** The parts a new product still lacks. Empty where the step is not required. */
export async function missingParts(read: Snapshot): Promise<Part[]> {
  if (!(await readPolicy(read)).required) return [];
  const missing: Part[] = [];
  for (const p of REQUIRED_PARTS) if (!inForce(await readConcept(read, p))) missing.push(p);
  return missing;
}

/** Inside a command. The concept's document, made with `owner` when it is new — for the brief, from what r29 recorded. */
async function open(tx: Tx, conceptId: string, owner: string): Promise<ConceptRecord> {
  if (!CONCEPT_ID.test(conceptId)) throw new Refuse(refused("invalid-move", { detail: `"${conceptId}" is not a concept's name: use lower-case letters, digits and dashes` }));
  const doc = await tx.doc<ConceptDocData>("kiln.concept", conceptId, {});
  if (doc.conceptId === undefined) {
    const before = conceptId === "brief" ? earlierBrief(await tx.doc<ProductBriefDocData>("kiln.product-brief", "brief", {})) : undefined;
    Object.assign(doc, before ? JSON.parse(JSON.stringify(before)) : { conceptId, part: partOf(conceptId), owner, version: 0, versions: [], openQuestions: 0, sharedDraft: null });
    const index = await tx.doc<{ ids?: string[] }>("kiln.concept", INDEX, {});
    index.ids = [...new Set([...(index.ids ?? []), conceptId])];
  }
  return doc as ConceptRecord;
}

export type Approval = { conceptId: string; digest: string; commit: string; by: string; at: number; openQuestions: number; /** The version the text was made from. */ baseVersion: number; owner?: string; page?: string } & Pick<ConceptDocData, "view" | "experience" | "departsFrom">
/** One approval is one version: the same text approved again is the version it already is, and text made from another version is refused. */
export async function recordApproval(tx: Tx, a: Approval): Promise<{ version: number; repeated: boolean }> {
  const doc = await open(tx, a.conceptId, a.owner ?? a.by);
  const last = doc.versions.at(-1);
  if (last?.digest === a.digest) return { version: last.version, repeated: true };
  if (doc.version !== a.baseVersion) throw new Refuse(refused("stale", { detail: `"${a.conceptId}" is at version ${doc.version} now, and this text was made from version ${a.baseVersion}` }));
  const version = doc.version + 1;
  doc.versions = [...doc.versions, { version, digest: a.digest, commit: a.commit, approvedBy: a.by, approvedAt: a.at, ...(a.page ? { page: a.page } : {}) }];
  doc.version = version;
  for (const k of ["view", "experience", "departsFrom"] as const) { if (a[k] === undefined) delete doc[k]; else Object.assign(doc, { [k]: a[k] }); }
  doc.openQuestions = a.openQuestions;
  doc.sharedDraft = null;
  return { version, repeated: false };
}
export async function recordShared(tx: Tx, d: { conceptId: string; digest: string; commit: string; by: string; at: number; openQuestions: number; owner?: string }): Promise<void> {
  const doc = await open(tx, d.conceptId, d.owner ?? d.by);
  doc.sharedDraft = { digest: d.digest, commit: d.commit, by: d.by, at: d.at };
  if (doc.version === 0) doc.openQuestions = d.openQuestions;
}
/** Returns who owned it before. */
export async function recordOwner(tx: Tx, conceptId: string, to: string): Promise<string> {
  const doc = await tx.doc<ConceptDocData>("kiln.concept", conceptId, {});
  if (doc.conceptId === undefined && conceptId !== "brief") throw new Refuse(refused("invalid-move", { detail: `there is no shared concept "${conceptId}"` }));
  const mine = await open(tx, conceptId, to);
  const from = mine.owner;
  mine.owner = to;
  return from;
}
/** A PRD's requirements as its approved version has them: ids, priorities and links, never a sentence. What a person deferred stays deferred. An id that was retired does not come back. */
export async function recordRequirements(tx: Tx, now: { id: string; priority: string; conceptId: string | null }[]): Promise<{ added: string[]; retired: string[] }> {
  const doc = await tx.doc<PrdDocData>("kiln.prd", "prd", {});
  const before = new Map((doc.requirements ?? []).map((r) => [r.id, r]));
  const number = (id: string): string => id.replace(/-0+(?=\d)/, "-"); // FR-001 and FR-1 are one id
  const gone = new Set(doc.retired ?? []);
  const goneNumbers = new Set([...gone].map(number));
  const highest = { ...(doc.highest ?? {}) };
  const [ids, numbers] = [new Set<string>(), new Set<string>()];
  for (const r of now) {
    const m = /^([A-Z][A-Z0-9]{1,9})-(\d+)$/.exec(r.id);
    if (!m || numbers.has(number(r.id))) throw new Refuse(refused("invalid-move", { detail: `"${r.id}" is ${m ? "there twice" : "not a requirement's id"}` }));
    if (goneNumbers.has(number(r.id))) throw new Refuse(refused("invalid-move", { detail: `${r.id} was the id of a requirement that is gone` }));
    ids.add(r.id);
    numbers.add(number(r.id));
    highest[m[1]] = Math.max(highest[m[1]] ?? 0, Number(m[2]));
  }
  const retired = [...before.keys()].filter((id) => !ids.has(id));
  doc.requirements = now.map(({ id, priority, conceptId }) => ({ ...(before.get(id) ?? { state: "active" as const }), id, priority, conceptId }));
  doc.highest = highest;
  doc.retired = [...gone, ...retired];
  return { added: now.filter((r) => !before.has(r.id)).map((r) => r.id), retired };
}
/** FR-071: a person puts a requirement off, or takes that back. Approving the PRD again keeps it. */
export async function recordDeferral(tx: Tx, id: string, reason: string | null): Promise<void> {
  const doc = await tx.doc<PrdDocData>("kiln.prd", "prd", {});
  const r = doc.requirements?.find((x) => x.id === id);
  if (!r) throw new Refuse(refused("invalid-move", { detail: `${id} ${doc.retired?.includes(id) ? "is retired" : "is not a requirement of the approved PRD"}` }));
  if (reason === null && r.state !== "deferred") throw new Refuse(refused("invalid-move", { detail: `${id} is not deferred` }));
  const { reason: _was, ...rest } = r;
  const now: RequirementRecord = reason === null ? { ...rest, state: "active" } : { ...rest, state: "deferred", reason };
  doc.requirements = doc.requirements!.map((x) => (x.id === id ? now : x));
}
export async function setPolicy(tx: Tx, change: ConceptPolicyDocData): Promise<void> {
  Object.assign(await tx.doc<ConceptPolicyDocData>("kiln.concept-policy", "policy", {}), change);
}
