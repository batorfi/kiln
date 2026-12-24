// r60 T042 (FR-030–FR-034, FR-080; data-model.md §1, §2; research.md R11–R13): where a merged feature and the concept say different things, and what a person made of it. Ids, versions, places and digests: the
// sentence, the quotation and a reason stand on the difference's page. A model's reading finds one; only a person's command resolves one, and nothing here looks at a clock to do it.
import { Refuse } from "../commands.ts";
import { sha256Hex } from "../canonical.ts";
import { appendEvent } from "../record/append.ts";
import type { Tx } from "../store.ts";
import { refused, type RowProposalDocData } from "../types.ts";
import { readPrd, type Snapshot } from "./documents.ts";
import { readPin, type ConceptPinDocData } from "./pin.ts";

/** `digest`: of the sentence, so that the same words in a later version are the same sentence. */
export interface DifferenceIdea { id: string; digest: string }
export interface DifferenceConcept { id: string; version: number; view?: "as-is"; ideas: DifferenceIdea[] }
export interface DifferencePlace { file: string; from: number; to: number; digest: string }
export const RESOLUTIONS = ["revise", "propose", "accept"] as const;
export type How = (typeof RESOLUTIONS)[number];
export interface Difference {
  id: string; fingerprint: string; concepts: DifferenceConcept[]; places: DifferencePlace[]; commit: string; feature: string; at: number; state: "open" | "resolved";
  /** `ref`: the draft's concept, or the row proposal, that came of it. */
  resolution?: { how: How; by: string; at: number; ref?: string };
}
export interface NewDifference { concepts: DifferenceConcept[]; place: DifferencePlace }

const INDEX = "_index"; // no difference's id begins with "_"
export const passageKey = (p: DifferencePlace): string => `${p.file}\0${p.digest}`;
const pairs = (d: { concepts: DifferenceConcept[]; places: DifferencePlace[] }): string[] => d.places.flatMap((p) => d.concepts.flatMap((c) => c.ideas.map((i) => sha256Hex(`${c.id}\0${i.digest}\0${passageKey(p)}`))));
export const fingerprintOf = (d: NewDifference): string => sha256Hex(pairs({ concepts: d.concepts, places: [d.place] }).sort().join("\n"));
export const differenceId = (d: NewDifference): string => `d-${fingerprintOf(d).slice(0, 10)}`;

export async function readDifference(read: Snapshot, id: string): Promise<Difference | undefined> { const d = id.startsWith("_") ? undefined : await read<Partial<Difference>>("kiln.difference", id); return d?.id ? (d as Difference) : undefined; }
export async function readDifferences(read: Snapshot): Promise<Difference[]> {
  const ids = (await read<{ ids?: string[] }>("kiln.difference", INDEX))?.ids ?? [];
  return (await Promise.all(ids.map((id) => readDifference(read, id)))).filter((d) => d !== undefined).sort((a, b) => a.at - b.at || (a.id < b.id ? -1 : 1));
}
export const openDifferences = async (read: Snapshot): Promise<Difference[]> => (await readDifferences(read)).filter((d) => d.state === "open");

export interface Compared { feature: string; commit: string; /** How many concepts were compared. */ concepts: number; found: NewDifference[]; dropped: number; /** Passages that no usable answer is about. */ leftOut?: number }
/** One comparison is one commit: its differences, its place in the feature's record, its events. A sentence and a passage that were reported together before, in whatever state, are not reported again. */
export async function recordComparison(tx: Tx, c: Compared, by: { at: number; actor: string; cause: string }): Promise<string[]> {
  const pin = await tx.doc<ConceptPinDocData>("kiln.concept-pin", c.feature, {});
  if (!pin.versions) throw new Refuse(refused("invalid-move", { detail: `"${c.feature}" has no concept versions to compare with` }));
  const index = await tx.doc<{ ids?: string[] }>("kiln.difference", INDEX, {}), known = new Set<string>(), made: string[] = [];
  for (const id of index.ids ?? []) for (const p of pairs(await tx.doc<Difference>("kiln.difference", id, {} as never))) known.add(p);
  for (const d of c.found) {
    const mine = pairs({ concepts: d.concepts, places: [d.place] });
    if (mine.length === 0 || mine.every((p) => known.has(p))) continue;
    for (const p of mine) known.add(p);
    const id = differenceId(d);
    Object.assign(await tx.doc<Partial<Difference>>("kiln.difference", id, {}), { id, fingerprint: fingerprintOf(d), concepts: d.concepts, places: [d.place], commit: c.commit, feature: c.feature, at: by.at, state: "open" });
    index.ids = [...(index.ids ?? []), id];
    made.push(id);
    await appendEvent(tx, { type: "concept.drift-found", subject: c.feature, at: by.at, actor: by.actor, cause: by.cause, data: { differenceId: id, feature: c.feature, commit: c.commit, concepts: d.concepts.map(({ id, version }) => ({ id, version })) } });
  }
  pin.compared = { commit: c.commit, at: by.at, concepts: c.concepts, found: made.length, dropped: c.dropped, ...(c.leftOut ? { leftOut: c.leftOut } : {}) };
  await appendEvent(tx, { type: "concept.compared", subject: c.feature, at: by.at, actor: by.actor, cause: by.cause, data: { feature: c.feature, commit: c.commit, concepts: c.concepts, found: made.length, dropped: c.dropped } });
  return made;
}

/** FR-032: a person's act. The same one again answers as before; another one is refused. `propose` puts one row down for the Roadmap gate, and admits nothing. */
export async function recordResolution(tx: Tx, r: { difference: string; how: How; by: string; at: number; cause: string; ref?: string; row?: { short: string; reason: string } }): Promise<{ ref?: string }> {
  const no = (detail: string): never => { throw new Refuse(refused("invalid-move", { detail })); };
  if (!RESOLUTIONS.includes(r.how)) no("a difference is resolved by revise, propose or accept");
  if (typeof r.difference !== "string" || !/^d-[0-9a-f]+$/.test(r.difference)) no("name the difference");
  const d = await tx.doc<Partial<Difference>>("kiln.difference", r.difference, {});
  if (!d.id) return no(`there is no difference "${r.difference}"`);
  if (d.state !== "open") { if (d.resolution!.how === r.how && d.resolution!.by === r.by) return d.resolution!.ref ? { ref: d.resolution!.ref } : {}; no(`${d.id} was resolved already: ${d.resolution!.how}, by ${d.resolution!.by}`); }
  if (r.ref !== undefined && typeof r.ref !== "string") no("name what came of it");
  let ref = r.ref;
  if (r.how === "propose") {
    if (!r.row || typeof r.row.short !== "string" || typeof r.row.reason !== "string" || r.row.short.trim() === "") return no("say what the feature is to do");
    const read: Snapshot = (name, key) => tx.doc(name, key, {} as never), about = new Set(d.concepts!.map((c) => c.id)), linked = (await readPrd(read)).requirements;
    const id = `row-${sha256Hex(r.difference).slice(0, 10)}`, serves = linked.filter((x) => x.conceptId !== null && about.has(x.conceptId)).map((x) => x.id), served = new Set((await readPin(read, d.feature!))?.serves);
    const narrow = serves.filter((x) => served.has(x)); // the requirements of the feature that was compared, where it names any
    Object.assign(await tx.doc<RowProposalDocData>("kiln.row-proposal", id, {}), { id, op: "add", short: r.row.short.trim(), serves: narrow.length > 0 ? narrow : serves, reason: r.row.reason, from: { kind: "difference", id: d.id, by: r.by }, state: "open", at: r.at });
    await appendEvent(tx, { type: "roadmap.row-proposed", subject: "factory", at: r.at, actor: r.by, cause: r.cause, data: { proposalId: id, op: "add", from: "difference" } });
    ref = id;
  }
  d.state = "resolved";
  d.resolution = { how: r.how, by: r.by, at: r.at, ...(ref ? { ref } : {}) };
  await appendEvent(tx, { type: "concept.drift-resolved", subject: d.feature!, at: r.at, actor: r.by, cause: r.cause, data: { differenceId: d.id!, how: r.how, by: r.by } });
  return ref ? { ref } : {};
}

/** A feature whose Merge gate was approved. `done`: compared at that commit. */
export interface MergedFeature { feature: string; done: boolean; pin: ConceptPinDocData }
/** The merged features that have a comparison, or wait for one. One that was admitted before a concept set, or before this was recorded, is not among them. */
export const mergedFeatures = (pins: { key: string; value: ConceptPinDocData }[]): MergedFeature[] =>
  pins.filter((p) => p.value.versions && p.value.merged).map((p) => ({ feature: p.key, done: p.value.compared !== undefined && p.value.compared.commit === (p.value.merged!.head ?? ""), pin: p.value })).sort((a, b) => a.pin.merged!.at - b.pin.merged!.at);
