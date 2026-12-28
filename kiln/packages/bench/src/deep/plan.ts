// r67 (FR-006 to FR-010): the plan a person approves before anything is searched: its sections, the most it may take, and everything that leaves the machine.
import { hostAllowed, type ResearchPolicy, type WebPolicy } from "#record/config/research-policy.ts";
import { sourceInfo } from "../search.ts";
import { bare } from "../web.ts";
import type { PlanContent } from "../store.ts";
import { DeepError, LENGTHS, pagesRead, type Brief, type SourceKind } from "./brief.ts";
import type { DeepRecords, PlanRow } from "./records.ts";

export interface Section { title: string; looksInto: string; /** Numbers of the person's questions, from 1. */ questions: number[]; sources: SourceKind[]; by: "kiln" | "person" }
export interface Limits { sections: number; searches: number; sources: number; usd: number }
export interface DeepPlan {
  title: string; sections: Section[]; limits: Limits; model: string; locality: "local" | "private" | "remote"; /** Who runs the model, in words. */ at: string;
  /** What it will probably cost: reckoned, or the middle of earlier ones. */ likely: { usd?: number; minutes?: number; runs: number };
  web: PlanContent["web"]; /** Why nothing is searched, or no page read. */ without: string | null; leaves: string[];
}
export interface PlanDeps {
  records: DeepRecords;
  model: { model: string; locality: DeepPlan["locality"]; at?: string; /** Dollars for a million tokens. Null: no price is known. */ price: { input: number; output: number } | null };
  web: WebPolicy; research: Pick<ResearchPolicy, "limits" | "search">;
  /** Whether the search source's key is set on this machine. Never the key. */ hasKey: boolean;
}
const MOST = { title: 160, looksInto: 600 };
const line = (v: unknown, most: number): string => (typeof v === "string" ? v.replace(/\s+/g, " ").trim().slice(0, most) : "");
/** Sections as a person or a model gave them. Null: there is not one that can be used. */
export function sectionsOf(all: unknown, brief: Brief, by: Section["by"]): Section[] | null {
  if (!Array.isArray(all)) return null;
  const out = all.flatMap((v): Section[] => {
    const s = (typeof v === "object" && v !== null ? v : {}) as Record<string, unknown>, title = line(s.title, MOST.title), looksInto = line(s.looksInto, MOST.looksInto);
    if (title === "") return [];
    const questions = [...new Set((Array.isArray(s.questions) ? s.questions : []).map(Number))].filter((n) => Number.isInteger(n) && n >= 1 && n <= brief.questions.length).sort();
    const sources = (Array.isArray(s.sources) ? s.sources : []).filter((k): k is SourceKind => brief.sources.includes(k as SourceKind));
    return [{ title, looksInto, questions, sources: sources.length > 0 ? [...new Set(sources)] : brief.sources, by: s.by === "person" || s.by === "kiln" ? s.by : by }];
  });
  return out.length > 0 ? out : null;
}
/** FR-006: questions that no section serves any more. */
export const unserved = (brief: Brief, sections: readonly Section[]): number[] => brief.questions.map((_q, i) => i + 1).filter((n) => !sections.some((s) => s.questions.includes(n)));

const NO_WEB: PlanContent["web"] = { allowed: false, addresses: [], hosts: [], maxPages: 0, linkDepth: 0 };
/** What of the web it may use, and what it goes without. The researcher's permission counts: it is the same act, only longer. */
export function webOf(d: PlanDeps, brief: Brief): { web: PlanContent["web"]; without: string | null } {
  if (!d.web.allow) return { web: NO_WEB, without: `this factory reads nothing from the web (${d.web.policy})` };
  const hostOf = (a: string): string => bare(new URL(a).hostname), addresses = brief.addresses.filter((a) => hostAllowed(d.web.hosts, hostOf(a))), size = LENGTHS[brief.length];
  const source = d.research.search, info = source && sourceInfo(source), search = d.web.search && info && d.hasKey ? info : undefined;
  const without = search ? null : !d.web.search ? "this factory allows no search" : !source ? "no search service is set" : "the key of the search service is not set on this machine";
  if (!search && addresses.length === 0) return { web: NO_WEB, without };
  return {
    web: { allowed: true, addresses, hosts: [...new Set(addresses.map(hostOf))], maxPages: size.sources, linkDepth: 0, ...(search ? { searchHost: search.host, resultHosts: d.web.hosts, search: { name: search.name, max: size.searches, ...(search.usdEach === undefined ? {} : { usdEach: search.usdEach }) } } : {}) },
    without,
  };
}
/** Tokens in and out that one request of each kind is reckoned with, thinking included. Measured on 2026-12-28 with gemini-4-neon, except for what comes after the chapters. The brief and the plan are paid from the same limit. */
const ASKS = { ask: [1_000, 2_300], plan: [1_500, 4_600], words: [1_500, 750], choice: [2_000, 1_100], enough: [2_500, 800], source: [5_000, 1_700], chapter: [5_000, 4_000], again: [3_500, 800], around: [8_000, 3_500], meaning: [9_000, 2_500] } as const;
export function reckoned(price: { input: number; output: number } | null, sections: number, sources: number, meaning: boolean, usdEach = 0): number | undefined {
  if (!price) return undefined;
  const one = (k: keyof typeof ASKS, n: number): number => (n * (ASKS[k][0] * price.input + ASKS[k][1] * price.output)) / 1e6;
  const usd = (["words", "choice", "enough", "chapter", "again"] as const).reduce((n, k) => n + one(k, sections), 0) + one("ask", 1) + one("plan", 1) + one("source", sources) + one("around", 1) + (meaning ? one("meaning", 1) : 0) + sections * 4 * usdEach;
  return Math.round(usd * 100) / 100;
}
const median = (xs: number[]): number => xs.toSorted((a, b) => a - b)[Math.floor((xs.length - 1) / 2)]!;
/** Of researches of this length with this model that came to a page. */
function earlier(d: PlanDeps, length: Brief["length"]): { usd: number; minutes: number }[] {
  return d.records.all().filter((r) => r.length === length && r.model === d.model.model).flatMap((r) => { const took = d.records.note<{ usd: number; minutes: number }>(r.id, "around", "took"); return took ? [took] : []; });
}
const many = (n: number, one: string): string => `${n} ${one}${n === 1 ? "" : "s"}`;
function leavesOf(d: PlanDeps, brief: Brief, web: PlanContent["web"]): string[] {
  const read = pagesRead(brief), pages = read.filter((p) => p.id !== brief.concept?.id).length, at = d.model.at ?? d.model.model;
  return [
    ...(web.search ? [`To ${web.search.name}: search words that the agent chooses, and limits on sites. The words can reveal parts of your brief.`] : []),
    ...(d.model.locality === "local" ? [] : [`To ${at}: ${["the brief and your answers", ...(brief.concept?.read ? ["the concept"] : []), ...(pages > 0 ? [`${many(pages, "page")} of ${brief.factory}`] : []), ...(brief.notes.length > 0 ? ["your notes"] : []), "what is read", "the page"].join(", ")}. Nothing that is marked restricted.`]),
    ...(web.hosts.length > 0 || web.searchHost ? [`To ${web.searchHost ? "the sites it finds" : web.hosts.join(", ")}: requests for their pages.`] : []),
  ];
}
/** The whole of what a person sees and approves, made from the sections. */
export function planFrom(d: PlanDeps, brief: Brief, title: string, sections: Section[]): DeepPlan {
  const size = LENGTHS[brief.length];
  if (sections.length === 0) throw new DeepError("a plan has at least one section");
  if (sections.length > size.sections) throw new DeepError(`a ${brief.length} research has at most ${size.sections} sections`);
  const { web, without } = webOf(d, brief), runs = earlier(d, brief.length), free = d.model.locality === "local";
  if (!web.allowed && brief.notes.length === 0) throw new DeepError(`there is nothing to research with: ${without}, and no note is given`);
  const usd = runs.length >= 3 ? median(runs.map((r) => r.usd)) : reckoned(free ? { input: 0, output: 0 } : d.model.price, sections.length, size.sources, brief.factory !== null, web.search?.usdEach);
  return {
    title, sections, limits: { sections: sections.length, searches: web.search?.max ?? 0, sources: size.sources, usd: size.usd }, model: d.model.model, locality: d.model.locality, at: free ? "this machine" : (d.model.at ?? d.model.model),
    likely: { ...(usd === undefined ? {} : { usd: Math.min(usd, size.usd) }), ...(runs.length >= 1 ? { minutes: Math.max(1, Math.round(median(runs.map((r) => r.minutes)))) } : {}), runs: runs.length }, web, without, leaves: leavesOf(d, brief, web),
  };
}
export const readPlan = (row: Pick<PlanRow, "content">): DeepPlan => JSON.parse(row.content) as DeepPlan;
/** Keeps a new plan as the one to approve. */
export function addPlan(d: PlanDeps, id: string, title: string, sections: Section[], asked?: string): PlanRow {
  const plan = planFrom(d, d.records.brief(id), line(title, MOST.title) || d.records.must(id).title || "Research", sections);
  d.records.set(id, { title: plan.title, model: plan.model, locality: plan.locality });
  return d.records.addPlan(id, JSON.stringify(plan), asked);
}
/** What the reading and searching of one session goes by: what is left of the approved plan. */
export function webPlan(plan: DeepPlan, brief: Brief, left: { pages: number; searches: number }): PlanContent {
  return {
    commit: null, codePaths: [], vaults: [], noteIds: brief.notes, role: "deep-researcher", askedBy: "researcher", model: plan.model, locality: plan.locality, estimate: {}, leaves: [],
    web: { ...plan.web, maxPages: Math.max(0, left.pages), ...(plan.web.search ? { search: { ...plan.web.search, max: Math.max(0, left.searches) } } : {}) },
  };
}
