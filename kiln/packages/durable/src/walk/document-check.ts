// r63 T016 (FR-010, FR-011, research R6): between the step that wrote a document and the gate. KILN reads the document, checks it without a model, and keeps this version of it: what was sent back is in no commit, but in the record.
// It only reads files and changes nothing outside the store, so after a crash it is simply done again.
import { checkDocument, faultsSaid, type Fault } from "#contracts/documents/check.ts";
import { openQuestions, partsOf } from "#contracts/documents/parts.ts";
import type { GateStep } from "#contracts/flow/work.ts";
import type { GateKey } from "#contracts/moves.ts";
import type { Tx } from "../store.ts";
import type { FeatureCopy, FeatureWorkApi } from "../types.ts";

/** How often a writer may try again. */
export const MORE_TRIES = 2;
/** What a writer has to put right, until its document is without a fault. In the state of the walk. */
export interface Faulty { step: string; tries: number; said: string }
export interface GateFile { name: string; path: string; digest: string; text: string; step: string; /** Only of a document that the project had already: what it said before. */ was?: string }
/** The questions that a person has to answer. What looks like one in a document of the project asks nobody. */
export const openIn = (f: Pick<GateFile, "was">, text: string): number => (f.was === undefined ? openQuestions(partsOf(text)).length : 0);
/** `kiln.gate-document`, by gate and round. */
export interface GateDocumentDocData { feature?: string; gate?: GateKey; round?: number; files?: GateFile[]; /** Pages that a person looks at, as they were shown. */ drawings?: GateFile[]; /** What was looked at and found right. */ fine?: string[]; /** How often a writer had to try again. */ tries?: number; /** The gate whose move made this round. */ after?: string; /** Words of a person that this version changed. */ ownChanged?: { file: string; key: string; was: string; now: string | null }[]; /** r65 (FR-016): answers from a clarification that this version does not have any more. */ clarifiedMissing?: { asks: string; answer: string }[]; /** Only when the feature stopped here. */ faults?: Fault[]; at?: number }
export const gateDocumentKey = (feature: string, gate: string, round: number): string => `gate:${feature}:${gate}:${round}`;

export const TEMPLATES: Record<string, string> = { "spec.md": ".specify/templates/spec-template.md" };
export async function lookAt(work: Required<Pick<FeatureWorkApi, "read">> & Pick<FeatureWorkApi, "list" | "papers">, copy: FeatureCopy, step: Pick<GateStep, "documents" | "drawings"> & Partial<Pick<GateStep, "place" | "project" | "mostWords" | "mostTaskWords">>, name: string, asked = false): Promise<{ faults: Fault[]; fine: string[]; files: GateFile[]; drawings?: GateFile[] }> {
  const wanted = step.documents.map((d) => ({ name: d, path: `${copy.documents}/${d}` })), besides = [...step.documents.flatMap((d) => (TEMPLATES[d] ? [TEMPLATES[d]] : [])), ...(step.documents.includes("tasks.md") ? [`${copy.documents}/spec.md`] : [])];
  const got = new Map((await work.read(copy, [...wanted.map((w) => w.path), ...besides])).map((f) => [f.path, f])), textOf = (p: string | undefined): string | null => (p === undefined ? null : got.get(p)?.text ?? null);
  const all = wanted.map((w) => checkDocument({ file: w.name, text: textOf(w.path), asksNobody: step.place === "before", ...(step.mostWords !== undefined && !asked ? { mostWords: step.mostWords } : {}), ...(step.mostTaskWords !== undefined && !asked ? { mostTaskWords: step.mostTaskWords } : {}), template: textOf(TEMPLATES[w.name]), spec: w.name === "tasks.md" ? textOf(`${copy.documents}/spec.md`) : null }));
  const d = await drawingsOf(work, copy, step.drawings, name), theirs = step.project && work.papers ? (await work.papers(copy)).filter((p) => p.was !== undefined) : [], now = new Map((theirs.length > 0 ? await work.read(copy, theirs.map((p) => p.path)) : []).map((f) => [f.path, f]));
  const project = theirs.flatMap((p): GateFile[] => { const f = now.get(p.path); return f ? [{ name: step.documents.includes(p.path) ? `./${p.path}` : p.path, path: p.path, digest: f.digest, text: f.text, step: name, was: p.was! }] : []; });
  return { ...(d.drawings ? { drawings: d.drawings } : {}), faults: [...all.flatMap((c) => c.faults), ...d.faults, ...project.flatMap((f) => checkDocument({ file: f.name, text: f.text, ofProject: true }).faults)], fine: all.flatMap((c, i) => c.fine.map((x) => `${wanted[i]!.name}: ${x}`)), files: [...wanted.flatMap((w) => { const f = got.get(w.path); return f ? [{ ...w, digest: f.digest, text: f.text, step: name }] : []; }), ...project] };
}
/** r63 T027 (R19): a drawing is a page that a model wrote. It is kept as it was shown, so that nobody approves another one than they looked at. */
export const DRAWING = /^[A-Za-z0-9][A-Za-z0-9._-]{0,99}\.html$/, MOST_DRAWINGS = 40, LARGEST_DRAWING = 300_000, ALL_DRAWINGS = 3_000_000;
/** What it misses the frame still stops. The spaces are counted, so that no file can make this slow. */
const ACTIVE = /<(?:script|iframe|object|embed|link|base)\b|http-equiv\s{0,20}=\s{0,20}["']?refresh|\bsrc(?:set)?\s{0,20}=\s{0,20}["']?\s{0,20}(?:https?:)?\/\/|url\(\s{0,20}["']?\s{0,20}(?:https?:)?\/\//i;
async function drawingsOf(work: Required<Pick<FeatureWorkApi, "read">> & Pick<FeatureWorkApi, "list">, copy: FeatureCopy, folder: string | undefined, step: string): Promise<{ drawings?: GateFile[]; faults: Fault[] }> {
  if (!folder || !work.list) return { faults: [] };
  const names = await work.list(copy, `${copy.documents}/${folder}`), good = names.filter((n) => DRAWING.test(n)).slice(0, MOST_DRAWINGS), fault = (file: string, says: string): Fault => ({ file: `${folder}/${file}`, line: null, kind: "drawing", says });
  const files = (await work.read(copy, good.map((n) => `${copy.documents}/${folder}/${n}`))).map((f): GateFile => ({ name: f.path.slice(copy.documents.length + 1), path: f.path, digest: f.digest, text: f.text, step }));
  let sum = 0; const kept = files.filter((f) => f.text.length <= LARGEST_DRAWING && (sum += f.text.length) <= ALL_DRAWINGS); // each version of them stays in the record
  return { drawings: kept, faults: [...(sum > ALL_DRAWINGS ? [fault("", "all drawings together are larger than 3 MB")] : []), ...names.filter((n) => !DRAWING.test(n)).slice(0, 5).map((n) => fault(n.slice(0, 80), "this is no drawing: each one is a file with a plain name that ends in .html")), ...(names.length > MOST_DRAWINGS ? [fault("", `there are ${names.length} drawings, and a person can look at ${MOST_DRAWINGS} at most`)] : []), ...files.filter((f) => ACTIVE.test(f.text)).map((f) => fault(f.name.slice(folder.length + 1), "this drawing has a script, or loads something from elsewhere. It is shown without both, so draw it as one page that needs neither")), ...files.filter((f) => f.text.length > LARGEST_DRAWING).map((f) => fault(f.name.slice(folder.length + 1), "this drawing is larger than 300 KB"))] };
}
export const saidTo = (faults: readonly Fault[]): string => faultsSaid(faults.slice(0, 40)) + (faults.length > 40 ? `\nand ${faults.length - 40} more` : "");
/** Keeps the version that goes to the gate. Two steps of one gate write into one entry, each its own files. */
export async function keepFiles(tx: Tx, o: { feature: string; gate: GateKey; round: number; files: GateFile[]; drawings?: GateFile[]; fine: string[]; tries: number; at: number }): Promise<void> {
  const d = await tx.doc<GateDocumentDocData>("kiln.gate-document", gateDocumentKey(o.feature, o.gate, o.round), {}), mine = new Set(o.files.map((f) => f.name));
  Object.assign(d, { feature: o.feature, gate: o.gate, round: o.round, files: [...(d.files ?? []).filter((f) => !mine.has(f.name) && !(f.was !== undefined && o.files.some((x) => x.step === f.step))), ...o.files], fine: [...(d.fine ?? []).filter((x) => !mine.has(x.slice(0, x.indexOf(":")))), ...o.fine], tries: (d.tries ?? 0) + o.tries, at: o.at, ...(o.drawings ? { drawings: o.drawings } : {}) });
}
