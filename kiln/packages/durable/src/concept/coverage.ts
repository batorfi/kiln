// r59 T052, T055 (FR-071–FR-073, SC-009, research.md R11): what the roadmap leaves out of the PRD, and how settled the concepts behind each row are. Computed from recorded facts alone — no page is read, no
// model asked — and shown at the Roadmap gate, where it stops nothing.
import { inForce, missingParts, readConcepts, readPolicy, readPrd, type ConceptDocData, type Part, type PrdDocData, type Snapshot } from "./documents.ts";

export interface ServingRow { id?: string; short?: string; serves?: string[] }
export interface Coverage {
  covered: { id: string; rows: string[] }[];
  deferred: { id: string; reason: string }[];
  uncovered: string[];
  rowsServingNone: string[];
  /** Rows that name a requirement which is gone since. It counts for nothing. */
  gone: { rowId: string; ids: string[] }[];
}
export interface Readiness { rowId: string; concepts: { id: string; status: "approved" | "draft" | "missing"; openQuestions: number }[] }
export interface ConceptEvidence { required: boolean; missing: Part[]; /** Nobody has begun a set here or declined to. */ offered: boolean; /** Null: there is no approved PRD to compare with. */ coverage: Coverage | null; readiness: Readiness[]; /** What each row is called: ids alone tell a person nothing. */ rows: Record<string, string> }

export function coverageOf(prd: Pick<Required<PrdDocData>, "requirements">, rows: ServingRow[]): Coverage {
  const known = new Map(prd.requirements.map((r) => [r.id, r]));
  const own = rows.flatMap((r) => (r.id === undefined ? [] : [{ id: r.id, serves: [...new Set(r.serves ?? [])] }]));
  const active = prd.requirements.filter((r) => r.state === "active").map((r) => ({ id: r.id, rows: own.filter((x) => x.serves.includes(r.id)).map((x) => x.id) }));
  return {
    covered: active.filter((r) => r.rows.length > 0),
    deferred: prd.requirements.filter((r) => r.state === "deferred").map((r) => ({ id: r.id, reason: r.reason ?? "" })),
    uncovered: active.filter((r) => r.rows.length === 0).map((r) => r.id),
    rowsServingNone: own.filter((r) => !r.serves.some((id) => known.has(id))).map((r) => r.id),
    gone: own.map((r) => ({ rowId: r.id, ids: r.serves.filter((id) => !known.has(id)) })).filter((r) => r.ids.length > 0),
  };
}
/** The concepts that a row's requirements link to. A requirement without a link has none. */
export function readinessOf(prd: Pick<Required<PrdDocData>, "requirements">, concepts: ConceptDocData[], rows: ServingRow[]): Readiness[] {
  const linked = new Map(prd.requirements.map((r) => [r.id, r.conceptId]));
  const by = new Map(concepts.map((c) => [c.conceptId, c]));
  return rows.flatMap((r) => (r.id === undefined ? [] : [{
    rowId: r.id,
    concepts: [...new Set((r.serves ?? []).flatMap((id) => linked.get(id) ?? []))].sort().map((id) => {
      const c = by.get(id);
      return { id, status: !c ? "missing" as const : inForce(c) ? "approved" as const : "draft" as const, openQuestions: c?.openQuestions ?? 0 };
    }),
  }]));
}
/** Null: there is no set here, and nobody wants to be asked. */
export async function conceptEvidence(read: Snapshot, rows: ServingRow[]): Promise<ConceptEvidence | null> {
  const [policy, concepts, prd, missing] = [await readPolicy(read), await readConcepts(read), await readPrd(read), await missingParts(read)];
  const begun = concepts.some((c) => c.part !== "brief"); // a brief alone may be older than concept sets
  const required = policy.required === true;
  const offered = !required && !begun && policy.offerDeclinedBy === undefined;
  if (!required && !begun && !offered) return null;
  const hasPrd = prd.requirements.length > 0;
  return { required, missing, offered, coverage: hasPrd ? coverageOf(prd, rows) : null, readiness: hasPrd ? readinessOf(prd, concepts, rows) : [], rows: Object.fromEntries(rows.flatMap((r) => (r.id && r.short ? [[r.id, r.short]] : []))) };
}
/** Why these cannot be named by a row; null when they can. */
export function servesProblem(prd: Required<PrdDocData>, ids: string[]): string | null {
  const known = new Set(prd.requirements.map((r) => r.id));
  const wrong = ids.filter((id) => !known.has(id));
  if (wrong.length === 0) return null;
  if (known.size === 0) return "there is no approved PRD here, so a row cannot name requirements yet";
  return wrong.map((id) => `${id} ${prd.retired.includes(id) ? "is retired" : "is not a requirement of the approved PRD"}`).join("; ");
}
