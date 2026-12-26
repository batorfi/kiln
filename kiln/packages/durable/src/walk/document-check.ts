// r63 T016 (FR-010, FR-011, research R6): between the step that wrote a document and the gate. KILN reads the document, checks it without a model, and keeps this version of it: what was sent back is in no commit, but in the record.
// It only reads files and changes nothing outside the store, so after a crash it is simply done again.
import { checkDocument, faultsSaid, type Fault } from "#contracts/documents/check.ts";
import type { GateStep } from "#contracts/flow/work.ts";
import type { GateKey } from "#contracts/moves.ts";
import type { Tx } from "../store.ts";
import type { FeatureCopy, FeatureWorkApi } from "../types.ts";

/** How often a writer may try again. */
export const MORE_TRIES = 2;
/** What a writer has to put right, until its document is without a fault. In the state of the walk. */
export interface Faulty { step: string; tries: number; said: string }
export interface GateFile { name: string; path: string; digest: string; text: string; step: string }
/** `kiln.gate-document`, by gate and round. */
export interface GateDocumentDocData { feature?: string; gate?: GateKey; round?: number; files?: GateFile[]; /** What was looked at and found right. */ fine?: string[]; /** How often a writer had to try again. */ tries?: number; /** The gate whose move made this round. */ after?: string; /** Words of a person that this version changed. */ ownChanged?: { file: string; key: string; was: string; now: string | null }[]; /** Only when the feature stopped here. */ faults?: Fault[]; at?: number }
export const gateDocumentKey = (feature: string, gate: string, round: number): string => `gate:${feature}:${gate}:${round}`;

const TEMPLATES: Record<string, string> = { "spec.md": ".specify/templates/spec-template.md" };
export async function lookAt(work: Required<Pick<FeatureWorkApi, "read">>, copy: FeatureCopy, step: Pick<GateStep, "documents">, name: string): Promise<{ faults: Fault[]; fine: string[]; files: GateFile[] }> {
  const wanted = step.documents.map((d) => ({ name: d, path: `${copy.documents}/${d}` })), besides = [...step.documents.flatMap((d) => (TEMPLATES[d] ? [TEMPLATES[d]] : [])), ...(step.documents.includes("tasks.md") ? [`${copy.documents}/spec.md`] : [])];
  const got = new Map((await work.read(copy, [...wanted.map((w) => w.path), ...besides])).map((f) => [f.path, f])), textOf = (p: string | undefined): string | null => (p === undefined ? null : got.get(p)?.text ?? null);
  const all = wanted.map((w) => checkDocument({ file: w.name, text: textOf(w.path), template: textOf(TEMPLATES[w.name]), spec: w.name === "tasks.md" ? textOf(`${copy.documents}/spec.md`) : null }));
  return { faults: all.flatMap((c) => c.faults), fine: all.flatMap((c, i) => c.fine.map((x) => `${wanted[i]!.name}: ${x}`)), files: wanted.flatMap((w) => { const f = got.get(w.path); return f ? [{ ...w, digest: f.digest, text: f.text, step: name }] : []; }) };
}
export const saidTo = (faults: readonly Fault[]): string => faultsSaid(faults.slice(0, 40)) + (faults.length > 40 ? `\nand ${faults.length - 40} more` : "");
/** Keeps the version that goes to the gate. Two steps of one gate write into one entry, each its own files. */
export async function keepFiles(tx: Tx, o: { feature: string; gate: GateKey; round: number; files: GateFile[]; fine: string[]; tries: number; at: number }): Promise<void> {
  const d = await tx.doc<GateDocumentDocData>("kiln.gate-document", gateDocumentKey(o.feature, o.gate, o.round), {}), mine = new Set(o.files.map((f) => f.name));
  Object.assign(d, { feature: o.feature, gate: o.gate, round: o.round, files: [...(d.files ?? []).filter((f) => !mine.has(f.name)), ...o.files], fine: [...(d.fine ?? []).filter((x) => !mine.has(x.slice(0, x.indexOf(":")))), ...o.fine], tries: (d.tries ?? 0) + o.tries, at: o.at });
}
