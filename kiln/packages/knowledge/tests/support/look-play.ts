// r64: a model that is played, which finds the relations planted in the invented base: the same answers in the test's process and in one that is killed.
import { otherWay } from "#knowledge/related/section.ts";
import { PLANTED, relatedBase } from "./related-base.ts";

const FILES = relatedBase(), BODY = (n: string): string => FILES[`pages/${n}.md`].split("\n# ")[1].split("\n\n").slice(1).join(" ").replace(/\s+/g, " ").trim();
export const quoteOf = (n: string): string => BODY(n).split(" ").slice(0, 6).join(" ");
export const askedPage = (told: string): string => /<page-\w+ name="([^"]+)"/.exec(told)![1];
export function plays(told: string): string {
  const me = askedPage(told), mine = PLANTED.filter(([a, , b]) => a === me || b === me);
  if (told.startsWith("Step 1")) return JSON.stringify({ pages: mine.map(([a, , b]) => (a === me ? b : a)) });
  const others = new Set([...told.matchAll(/<other-\w+ name="([^"]+)"/g)].map((m) => m[1]));
  return JSON.stringify({ related: mine.map(([a, kind, b]) => (a === me ? { page: b, kind } : { page: a, kind: otherWay(kind) })).filter((x) => others.has(x.page)).map((x) => ({ ...x, reason: "They belong together.", here: quoteOf(me), there: quoteOf(x.page) })) });
}
