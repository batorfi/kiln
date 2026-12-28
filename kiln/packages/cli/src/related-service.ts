// r64 (contracts/related.md): what the Knowledge screen and `kiln wiki links` both show of relations: those of one page, the suggestions that wait, what was turned down, and a look through a whole base. Reading only.
import type { RelationDocData } from "#durable/types.ts";
import type { Entry, Scope } from "#knowledge/find.ts";
import { join } from "node:path";
import { readEvents } from "#durable/record/simple-log.ts";
import type { Linking, ModelRequest } from "#knowledge/related/after-adding.ts";
import { digestOfRelation, quotesStand, seenFrom } from "#knowledge/related/decide.ts";
import { lookNow, offerFor, type LookNow, type NoOffer, type Offer } from "#knowledge/related/look.ts";
import { kindOf, KINDS_OF_RELATION, otherWay, readRelated, type RelationKind, type RelationPhrase } from "#knowledge/related/section.ts";
import { named, nameFor, placesFor, relationKey, type Own, type View } from "#knowledge/related/view.ts";

export interface End { scope: Scope; name: string; title: string }
/** A relation as a sentence: `a` `how` `b`. */
export interface RelationLine {
  n: number; key: string; digest: string; a: End; b: End; how: RelationPhrase; kind: RelationKind; reason: string; quotes: { a: string; b: string };
  /** The pages that would get a line, and those that have one. */
  wants: End[]; on: End[]; from: "look" | "added"; /** When it was found. 0: it was decided on since, and that is the time that is kept. */ at: number;
}
/** One line of the section, read from its page. */
export interface PageRelation { phrase: RelationPhrase; to: End | null; link: string; reason: string; key?: string; digest?: string; /** KILN, or who accepted it. Left out: a person wrote it. */ by?: string }
export interface Suggested extends Omit<RelationLine, "a" | "b" | "how"> { phrase: RelationPhrase; to: End }
/** What a phrase says between two pages, and above a list of them. */
const SAYS: Partial<Record<RelationPhrase, string>> = { "part of": "is part of", "example of": "is an example of" };
export const sayPhrase = (p: RelationPhrase): string => SAYS[p] ?? p;
export const headPhrase = (p: RelationPhrase, n = 1): string => { const s = sayPhrase(p), many = p === "has the part" ? "has the parts" : p === "has the example" ? "has the examples" : s; return (n > 1 ? many : s).replace(/^./, (c) => c.toUpperCase()); };

const endOf = (e: Entry): End => ({ scope: e.scope, name: e.name, title: e.title });
function lineOf(v: View, key: string, d: RelationDocData): RelationLine {
  const kind = kindOf(d.kind!), turned = kind !== d.kind, [a, b] = turned ? [d.b!, d.a!] : [d.a!, d.b!], q = d.quotes ?? { a: "", b: "" }, ends = (l?: string[]): End[] => (l ?? []).flatMap((n) => (v.pages.has(n) ? [endOf(v.pages.get(n)!)] : []));
  return { n: d.n ?? 0, key, digest: digestOfRelation(d), a: endOf(v.pages.get(a)!), b: endOf(v.pages.get(b)!), how: turned ? otherWay(d.kind!) : d.kind!, kind, reason: d.reason ?? "", quotes: turned ? { a: q.b, b: q.a } : q, wants: ends(d.wants), on: ends(d.lines), from: d.from?.startsWith("look:") ? "look" : "added", at: !d.last || d.last.what === "found" ? d.at ?? 0 : 0 };
}
const there = (v: View, d: RelationDocData): boolean => v.pages.has(d.a!) && v.pages.has(d.b!);
/** What can be accepted as it stands. One whose place is gone is not shown: KILN drops it when it looks next. */
const open = (v: View, d: RelationDocData): boolean => !d.writing && (d.wants?.length ?? 0) > 0 && there(v, d) && quotesStand(v, d) && d.wants!.every((n) => placesFor(v, d.a!, d.b!).includes(n));
const order = (x: RelationLine, y: RelationLine): number => rank(x.kind) - rank(y.kind) || x.n - y.n, rank = (k: RelationKind): number => KINDS_OF_RELATION.findIndex((x) => x.kind === k);
export const waiting = (v: View): RelationLine[] => [...v.docs].filter(([, d]) => open(v, d)).map(([k, d]) => lineOf(v, k, d)).sort(order);
/** Those that a person did not want, for as long as both pages are there. */
export const turnedDown = (v: View): RelationLine[] => [...v.docs].filter(([, d]) => !d.writing && (d.down?.length ?? 0) > 0 && there(v, d) && placesFor(v, d.a!, d.b!).length > 0).map(([k, d]) => lineOf(v, k, d)).sort(order);

/** The section of a page, with what is known of each line. */
export function relatedOf(v: View, me: string): PageRelation[] {
  const e = v.pages.get(me); if (!e) return [];
  return readRelated(e.text).lines.map((l): PageRelation => {
    const to = named(v, l.link), key = to && to !== me ? relationKey(v.scope, me, to) : undefined, d = key === undefined ? undefined : v.docs.get(key), known = d !== undefined && !d.writing && (d.lines ?? []).includes(me);
    return { phrase: l.phrase, link: l.link, reason: l.reason, to: to ? endOf(v.pages.get(to)!) : null, ...(key && e.scope === v.scope ? { key, ...(known ? { digest: digestOfRelation(d), by: d.last?.what === "found" || !d.by || d.by === "factory" ? "KILN" : d.by } : {}) } : {}) };
  });
}
/** What waits for this page. An open page is never told of a restricted one: it is not among the places then. */
export const suggestedFor = (v: View, me: string): Suggested[] => [...v.docs].filter(([, d]) => open(v, d) && d.wants!.includes(me)).map(([k, d]) => { const { a: _a, b: _b, how: _how, ...l } = lineOf(v, k, d), s = seenFrom(d, me); return { ...l, phrase: s.phrase, to: endOf(v.pages.get(s.other)!) }; }).sort((x, y) => x.n - y.n);

/** What came of an addition: the lines on its own pages, and what waits on older ones. */
export interface OfAddition { state: "looking" | "done" | "failed"; model?: string; usd?: number; /** Lines and suggestions that were made for it, whatever became of them. */ count: number; set: { page: End; lines: { phrase: RelationPhrase; to: End; reason: string }[] }[]; wants: (RelationLine & { page: End; phrase: RelationPhrase; to: End })[] }
export function ofAddition(v: View, unit: string, pages: readonly string[], found: { set: number; suggested: number; failed?: boolean; model?: string; usd?: number } | undefined, looking: boolean): OfAddition | null {
  if (!found && !looking) return null;
  const mine = new Set(pages.filter((p) => /^pages\/.+\.md$/.test(p)).map((p) => p.slice(6, -3))), docs = [...v.docs].filter(([, d]) => d.from === unit && there(v, d));
  return {
    state: looking ? "looking" : found!.failed ? "failed" : "done", count: found ? Math.max(found.set, found.suggested) : 0, ...(found?.model ? { model: found.model } : {}), ...(found?.usd ? { usd: found.usd } : {}),
    set: [...mine].filter((n) => v.pages.has(n)).map((n) => ({ page: endOf(v.pages.get(n)!), lines: docs.filter(([, d]) => (d.lines ?? []).includes(n)).map(([, d]) => { const s = seenFrom(d, n); return { phrase: s.phrase, to: endOf(v.pages.get(s.other)!), reason: d.reason ?? "" }; }) })).filter((x) => x.lines.length > 0),
    wants: docs.filter(([, d]) => open(v, d)).flatMap(([k, d]) => { const n = d.wants!.find((w) => !mine.has(w)) ?? d.wants![0], s = seenFrom(d, n); return [{ ...lineOf(v, k, d), page: endOf(v.pages.get(n)!), phrase: s.phrase, to: endOf(v.pages.get(s.other)!) }]; }).sort((x, y) => x.n - y.n),
  };
}

/** What a factory asked of models, from the log of its workshop: what linking cost, and how long a look may take. */
export const requestsIn = (hostDir: string, factory: string) => (): ModelRequest[] => readEvents(join(hostDir, "events.jsonl")).flatMap((e) => { const d = e.data as { factory?: string; unit?: number; role?: string; requestedModel?: string; tokens?: { output?: number }; ms?: number; costUsd?: number }; return e.type === "model.request-settled" && d.factory === factory ? [{ unit: d.unit ?? null, role: String(d.role), model: String(d.requestedModel), answered: d.tokens?.output ?? 0, ms: d.ms ?? null, usd: d.costUsd ?? 0 }] : []; });
export interface Looks { /** What is new or changed. */ offer: Offer | NoOffer; /** Every page once more. */ full: Offer | NoOffer; look: LookNow | null; /** Of a look that stopped: the pages that are left, and what they would cost. `mostUsd`: of the whole look. */ rest?: { pages: number; likelyUsd: number; mostUsd: number } }
const cents = (n: number): number => Math.ceil(n * 100 - 1e-6) / 100;
export async function looksNow(d: Linking, scope: Own): Promise<Looks> {
  const look = await lookNow(d.storeDir, scope); if (look?.state === "running") { const why = { why: "a look through this base runs now" }; return { offer: why, full: why, look }; } // asked for again and again while it runs, and what it would cost is much to work out
  const [offer, full] = await Promise.all([offerFor(d, scope), offerFor(d, scope, true)]), left = look && look.state !== "done" ? look.pages - look.read : 0;
  if (!look || left <= 0 || "why" in full) return { offer, full, look };
  const by = !("why" in offer) && offer.pages > 0 ? offer : full, likely = by.pages === 0 ? 0 : (by.likelyUsd / by.pages) * left;
  return { offer, full, look, rest: { pages: left, likelyUsd: likely, mostUsd: likely === 0 ? look.mostUsd : cents(look.mostUsd + Math.max(0.05, likely * 3)) } };
}
/** "$0.10": never less than it is, and never "$0.00" for something that costs. */
export const dollars = (usd: number): string => (usd === 0 ? "$0" : usd < 0.01 ? "less than $0.01" : `$${usd.toFixed(2)}`);
export const nameIn = (scope: Own, e: End): string => nameFor(scope, e as Pick<Entry, "scope" | "name">);
