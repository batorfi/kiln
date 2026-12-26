// r36 T014 (FR-011, FR-016, research R14): the one place that decides how a number may be shown. A page or a command gets the form ready made, so it cannot show a rate that it must not show: below five cases there is no such number in what it receives.
import { whoIs } from "../in-words.ts";

export const RATE_FROM = 5, FULL_FROM = 20;
export type FormName = "list" | "rate" | "full";
export const formOf = (cases: number): FormName => (cases < RATE_FROM ? "list" : cases < FULL_FROM ? "rate" : "full");

/** One thing that was counted, with the way to it. */
export interface Case {
  factory: string; factoryName: string; feature: string; name: string; at: number; /** The entry that says it. Null: it is no entry of a record, as a request to a model. */ seq: number | null;
  /** What it was, in words. */ what: string; value?: number; /** It is one of those that the share counts. */ hit?: boolean; round?: number; gate?: string; /** Never a name. */ by?: string;
}
export type Unit = "ms" | "usd" | "count";
interface Named { key: string; name: string; cases: number; /** From how many different flows, when from more than one. */ flows?: number }
export type Group = Named & (
  | { form: "list"; list: Case[] }
  | { form: "rate" | "full"; hits: number; percent: number }
  | { form: "rate" | "full"; middle: number }
);
export const middleOf = (values: readonly number[]): number => { const s = [...values].sort((a, b) => a - b), n = s.length >> 1; return s.length % 2 ? s[n]! : (s[n - 1]! + s[n]!) / 2; };
/** `share`: how many of the cases are such. `value`: the middle of what they measure. */
export function groupOf(kind: "share" | "value", key: string, name: string, cases: readonly Case[], flows = 1): Group {
  const base: Named = { key, name, cases: cases.length, ...(flows > 1 ? { flows } : {}) }, form = formOf(cases.length);
  if (form === "list") return { ...base, form, list: [...cases].sort((a, b) => b.at - a.at) };
  if (kind === "value") return { ...base, form, middle: middleOf(cases.map((c) => c.value!)) };
  const hits = cases.filter((c) => c.hit).length; return { ...base, form, hits, percent: Math.round((hits / cases.length) * 100) };
}
/** Who decided, for a number: the reader, or nobody in particular. */
export const someone = (actor: string, me: string): string => { const w = whoIs(actor, me); return w === "you" || w === "KILN" || w === "your delegation" ? w : actor.startsWith("script:") ? "a script" : "a colleague"; };
