// r60 T070 (FR-054): from a concept forward to its requirements, rows, features and code, and from a feature back. From recorded links alone: ids, versions and commits. Pure.
import type { Pin, SetNow } from "./pin.ts";

export interface TracedFeature { feature: string; status: "in progress" | "merged" | "stopped"; /** Of the concept, or null: it was admitted without it. */ version: number | null; /** What was built stands between these two commits. */ base: string | null; head: string | null }
export interface TracedRow { id: string; short: string; feature: TracedFeature | null }
export interface TracedRequirement { id: string; priority: string; state: "active" | "deferred"; reason?: string; conceptId: string | null; rows: TracedRow[] }
export interface KnownFeature { feature: string; status: string; pin: Pin | null; merged?: { head: string | null; base: string | null } }
type Row = { id?: string; short?: string; serves?: string[] };

const STATUS: Record<string, TracedFeature["status"]> = { active: "in progress", done: "merged" };
const featureOf = (f: KnownFeature, conceptId: string | null): TracedFeature => ({
  feature: f.feature, status: STATUS[f.status] ?? "stopped", version: f.pin?.versions.find((v) => v.id === conceptId)?.version ?? null, base: f.merged?.base ?? null, head: f.merged?.head ?? null,
});
const admitted = (fs: KnownFeature[]): KnownFeature[] => fs.filter((f) => f.status !== "admitting" && f.status !== "not-admitted");

/** Every requirement of the PRD with the rows that name it and what was built from them. `conceptId`: whose version is told. */
export function requirementsTraced(set: SetNow, rows: Row[], features: KnownFeature[], conceptId?: string): TracedRequirement[] {
  const by = new Map(admitted(features).map((f) => [f.feature, f]));
  return set.prd.requirements.map((r) => ({
    id: r.id, priority: r.priority, state: r.state, ...(r.reason ? { reason: r.reason } : {}), conceptId: r.conceptId,
    rows: rows.flatMap((x) => (x.id !== undefined && (x.serves ?? []).includes(r.id) ? [{ id: x.id, short: x.short ?? x.id, feature: by.has(x.id) ? featureOf(by.get(x.id)!, conceptId ?? r.conceptId) : null }] : [])),
  }));
}
export interface Forward { conceptId: string; version: number; requirements: TracedRequirement[]; /** Built with this page beside them, though no requirement leads there: a vision, a map. */ features: TracedFeature[] }
export function forwardFrom(conceptId: string, set: SetNow, rows: Row[], features: KnownFeature[]): Forward {
  const requirements = requirementsTraced(set, rows, features, conceptId).filter((r) => r.conceptId === conceptId || conceptId === "prd");
  const named = new Set(requirements.flatMap((r) => r.rows.map((x) => x.id)));
  return {
    conceptId, version: set.concepts.find((c) => c.conceptId === conceptId)?.version ?? 0, requirements,
    features: admitted(features).filter((f) => !named.has(f.feature) && f.pin?.versions.some((v) => v.id === conceptId)).map((f) => featureOf(f, conceptId)),
  };
}
export interface Back { feature: TracedFeature; short: string; requirements: { id: string; priority: string | null; /** Null: it is retired, or links to no concept. */ conceptId: string | null }[]; versions: { id: string; version: number; now: number }[] }
/** Null: there is no such feature, or it was admitted without a concept set. */
export function backFrom(feature: string, set: SetNow, rows: Row[], features: KnownFeature[]): Back | null {
  const f = admitted(features).find((x) => x.feature === feature);
  if (!f?.pin) return null;
  const known = new Map(set.prd.requirements.map((r) => [r.id, r]));
  return {
    feature: featureOf(f, null), short: rows.find((r) => r.id === feature)?.short ?? feature,
    requirements: f.pin.serves.map((id) => ({ id, priority: known.get(id)?.priority ?? null, conceptId: known.get(id)?.conceptId ?? null })),
    versions: f.pin.versions.map((v) => ({ ...v, now: set.concepts.find((c) => c.conceptId === v.id)?.version ?? 0 })),
  };
}
