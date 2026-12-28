// r67 (FR-002 to FR-005): what a person wants to know, for whom, how long and from which sources. Pure. Nothing here asks a model or reads a file.
import { findSecretLike } from "#record/config/secrets.ts";
import { sha256 } from "../store.ts";
import { webAddress } from "../web.ts";

export class DeepError extends Error { override name = "DeepError"; }
export type Length = "short" | "standard" | "deep";
export type SourceKind = "industrial" | "academic";
/** What a length may take at most. `pages` and `sections` are what the page is planned for; time is not promised, because only earlier researches can tell it. */
export interface Size { pages: number; sources: number; searches: number; sections: number; usd: number }
export const LENGTHS: Readonly<Record<Length, Size>> = {
  short: { pages: 2, sources: 8, searches: 16, sections: 3, usd: 1.25 },
  standard: { pages: 6, sources: 20, searches: 40, sections: 6, usd: 2.5 },
  deep: { pages: 15, sources: 45, searches: 90, sections: 12, usd: 4.5 },
};
export const MOST_QUESTIONS = 3;
/** A page of the factory that the agent may read, at the version that was in force when it was offered. `read`: the person left it in. */
export interface BriefPage { id: string; title: string; version: number; read: boolean }
export interface Brief {
  scope: string; questions: string[]; length: Length; audience: string; sources: SourceKind[];
  /** Addresses and notes to begin with. */
  addresses: string[]; notes: string[];
  /** The concept it starts from. */
  concept: BriefPage | null;
  /** The factory it is for, by the name its people use. Null: for none, and the page has no part about one. */
  factory: string | null;
  pages: BriefPage[];
}
const MOST = { scope: 4_000, question: 500, audience: 500, listed: 20 };
const words = (v: unknown): string => (typeof v === "string" ? v.replace(/\r\n/g, "\n").trim() : "");
const list = (v: unknown): string[] => (Array.isArray(v) ? [...new Set(v.map(words).filter(Boolean))] : []);
const page = (v: unknown): BriefPage | null => { const p = v as Partial<BriefPage> | null; return p && typeof p === "object" && typeof p.id === "string" && Number.isInteger(p.version) ? { id: p.id, title: words(p.title) || p.id, version: p.version!, read: p.read === true } : null; };

/** The brief as it is kept, from whatever a screen or the terminal gave. What is missing stays empty: a brief grows. */
export function briefOf(v: Partial<Record<keyof Brief, unknown>>): Brief {
  const length = words(v.length) as Length, kinds = list(v.sources).filter((s): s is SourceKind => s === "industrial" || s === "academic");
  if (v.length !== undefined && !Object.hasOwn(LENGTHS, length)) throw new DeepError(`a research is short, standard or deep, and not "${words(v.length).slice(0, 40)}"`);
  const b: Brief = {
    scope: words(v.scope), questions: list(v.questions), length: v.length === undefined ? "standard" : length, audience: words(v.audience), sources: v.sources === undefined ? ["industrial", "academic"] : kinds,
    addresses: list(v.addresses).map((a) => { try { return webAddress(a).href; } catch (e) { throw new DeepError(`${a.slice(0, 200)}: ${(e as Error).message}`); } }), notes: list(v.notes),
    concept: page(v.concept), factory: words(v.factory) || null, pages: Array.isArray(v.pages) ? v.pages.map(page).filter((p): p is BriefPage => p !== null) : [],
  };
  if (b.scope.length > MOST.scope) throw new DeepError(`the scope has ${b.scope.length} characters, and at most ${MOST.scope} are read`);
  if (b.questions.length > MOST_QUESTIONS) throw new DeepError(`a research answers at most ${MOST_QUESTIONS} questions`);
  if (b.questions.some((q) => q.length > MOST.question) || b.audience.length > MOST.audience) throw new DeepError(`a question and the audience have at most ${MOST.question} characters`);
  if (b.addresses.length > MOST.listed || b.notes.length > MOST.listed) throw new DeepError(`at most ${MOST.listed} addresses and ${MOST.listed} notes`);
  const secret = [b.scope, ...b.questions, b.audience].find((t) => findSecretLike(t));
  if (secret !== undefined) throw new DeepError("it holds what looks like a password or a key: take it out before anything is sent");
  if (b.addresses.some((a) => findSecretLike(a) || /[?&](?:key|token|secret|password|sig|signature)=/i.test(a))) throw new DeepError("an address holds what looks like a password or a key: take it out");
  return b;
}
/** What stands in the way of going on, in words. */
export function missingIn(b: Brief): string[] {
  return [...(b.scope === "" ? ["what it is about"] : []), ...(b.questions.length === 0 ? ["at least one question"] : []), ...(b.audience === "" ? ["who reads it"] : []), ...(b.sources.length === 0 ? ["which kinds of sources"] : [])];
}
export const briefDigest = (b: Brief, answers: readonly { question: string; answer: string | null }[]): string => sha256(JSON.stringify([b, answers.map((a) => [a.question, a.answer])]));
/** The pages of the factory that the person left in, with the concept it starts from. */
export const pagesRead = (b: Brief): BriefPage[] => [...(b.concept ? [b.concept] : []), ...(b.factory ? b.pages : [])].filter((p, i, all) => p.read && all.findIndex((x) => x.id === p.id) === i);
