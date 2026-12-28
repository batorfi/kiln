// r67 (FR-016, FR-017): what KILN knows of a research beside its parts: the sources with their kinds, what was not read, and how it was done. Read from the store, never from a model.
import type { BenchStore } from "../store.ts";
import { DeepError, type SourceKind } from "./brief.ts";
import { numbering, type Method, type PageFacts } from "./page.ts";
import { readPlan } from "./plan.ts";
import type { Part } from "./records.ts";
import { openSections } from "./review.ts";
import type { SourceMeta } from "./sources.ts";

export type KnownSource = SourceMeta & { n: number; address: string | null; readAt: number };
const day = (ms: number): string => new Date(ms).toISOString().slice(0, 10);
/** The sources by their number in this research, not on the page. */
export function sourcesOf(store: BenchStore, id: string): KnownSource[] {
  const last = store.deep.sessions(id).at(-1);
  return last === undefined ? [] : store.numberedSources(last).flatMap((s, i) => { const m = store.deep.note<SourceMeta>(id, "sources", String(i + 1)); return m ? [{ ...m, n: i + 1, address: s.url, readAt: s.readAt }] : []; });
}
export const searchesOf = (store: BenchStore, id: string): string[] => store.deep.sessions(id).flatMap((s) => store.searched(s));
/** Pages and notes that could not be read, with the reason, each once. */
export const notReadOf = (store: BenchStore, id: string): Method["notRead"] => [...new Map(store.deep.sessions(id).flatMap((s) => store.refusals(s)).filter((r) => !r.what.startsWith("search ")).map((r) => [r.what, { what: r.what, why: r.why }])).values()];
export function factsOf(store: BenchStore, id: string): PageFacts {
  const { deep } = store, r = deep.must(id), plan = deep.approved(id), findings = deep.findings(id);
  if (!plan) throw new DeepError(`${id} has no page yet`);
  const p = readPlan(plan), open = openSections(deep, id);
  return {
    title: r.title ?? p.title, brief: deep.brief(id), findings, metas: new Map(sourcesOf(store, id).map((s) => [s.n, s])),
    method: { on: day(plan.approvedAt ?? r.createdAt), searches: searchesOf(store, id).length, dropped: findings.filter((f) => f.dropped).length, notRead: notReadOf(store, id), wanted: deep.brief(id).sources, model: p.model, open: open.map((n) => p.sections[n - 1]!.title) },
  };
}
/** How many sources of each kind a page cites. */
export function kindsOn(parts: readonly Part[], f: PageFacts): Record<SourceKind, number> & { abstractOnly: number } {
  const all = numbering(parts, f.findings).sources.map((n) => f.metas.get(n));
  return { industrial: all.filter((m) => m?.kind === "industrial").length, academic: all.filter((m) => m?.kind === "academic").length, abstractOnly: all.filter((m) => m?.abstractOnly).length };
}
/** FR-017: a person says that a source is of the other kind. */
export function correctKind(store: BenchStore, id: string, n: number, kind: SourceKind): void {
  const s = store.deep.note<SourceMeta>(id, "sources", String(n));
  if (!s) throw new DeepError(`there is no source ${n}`);
  store.deep.put(id, "sources", String(n), { ...s, kind, why: "you said so", corrected: true, ...(kind === "industrial" ? { abstractOnly: false } : {}) });
}
