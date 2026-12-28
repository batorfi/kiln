// r67 (R3, FR-017): what a source is: industrial or academic and how KILN knows, who wrote it and when, whether only its abstract was open, and the passages of it that a request gets.
import { bare, visible } from "../web.ts";
import { pages } from "../sources.ts";
import type { SourceKind } from "./brief.ts";

export interface SourceMeta { title: string; by: string; date: string; kind: SourceKind; /** How KILN knows the kind. */ why: string; abstractOnly: boolean; /** A person said so. */ corrected?: true }
/** Publishers, archives and conferences of papers. A university's address counts too. */
const ACADEMIC = ["arxiv.org", "acm.org", "ieee.org", "usenix.org", "springer.com", "sciencedirect.com", "nature.com", "science.org", "jstor.org", "plos.org", "wiley.com", "tandfonline.com", "sagepub.com", "openreview.net", "hal.science", "nih.gov", "biorxiv.org", "medrxiv.org", "aclanthology.org", "vldb.org", "semanticscholar.org", "mdpi.com", "ceur-ws.org", "dagstuhl.de", "oup.com", "cambridge.org", "ssrn.com", "zenodo.org", "jmlr.org"];
const UNIVERSITY = /\.(?:edu|ac)(?:\.[a-z]{2})?$/;
export function academicHost(address: string): string | null {
  let host: string;
  try { host = bare(new URL(address).hostname).toLowerCase(); } catch { return null; }
  if (ACADEMIC.some((h) => host === h || host.endsWith(`.${h}`))) return `${host} publishes papers`;
  return UNIVERSITY.test(host) ? `${host} belongs to a university` : null;
}
const decoded = (s: string): string => visible(s.replace(/&(?:amp|#38);/g, "&").replace(/&(?:quot|#34);/g, '"').replace(/&(?:apos|#39|#x27);/g, "'").replace(/&lt;/g, "<").replace(/&gt;/g, ">")).replace(/\s+/g, " ").trim().slice(0, 300);
/** What the page says about itself in its head: name to values. */
export function marksOf(html: string): Map<string, string[]> {
  const out = new Map<string, string[]>();
  for (const [tag] of html.slice(0, 400_000).matchAll(/<meta\b[^>]{0,2000}>/gi)) {
    const value = (name: string): string | undefined => { const m = new RegExp(`\\b${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)')`, "i").exec(tag); return m?.[1] ?? m?.[2]; };
    const [key, content] = [value("name") ?? value("property"), value("content")];
    if (key && content?.trim()) out.set(key.toLowerCase(), [...(out.get(key.toLowerCase()) ?? []), decoded(content)]);
  }
  return out;
}
/** `said`: what the model read in the text. It counts only where the page itself has these words. */
export function describe(p: { address: string; title: string; text: string; html?: string }, said: { title?: string; by?: string; date?: string } = {}): SourceMeta {
  const marks = marksOf(p.html ?? ""), first = (...names: string[]): string => names.flatMap((n) => marks.get(n) ?? [])[0] ?? "", low = p.text.replace(/\s+/g, " ").toLowerCase();
  const stands = (v = ""): string => (v !== "" && low.includes(v.toLowerCase()) ? v : "");
  const paper = marks.has("citation_title") || marks.has("citation_doi"), host = academicHost(p.address), authors = marks.get("citation_author") ?? [];
  const kind: SourceKind = paper || host ? "academic" : "industrial";
  const names = authors.length > 3 ? `${authors[0]} and others` : authors.join(", "), where = first("citation_journal_title", "citation_conference_title", "og:site_name"), year = /\b(?:19|20)\d\d\b/.exec(said.date ?? "")?.[0];
  return {
    title: first("citation_title") || (stands(p.title) ? p.title : stands(said.title) || p.title) || p.address, /* a page's own title can be a leftover of its template: one that the text does not have gives way to one that it has */ by: ((who: string) => [who, ...(who.toLowerCase().includes(where.toLowerCase()) ? [] : [where])].filter(Boolean).join(", "))(names || first("author") || stands(said.by)) || (/^https?:/.test(p.address) ? bare(new URL(p.address).hostname) : ""),
    date: first("citation_publication_date", "citation_date", "citation_online_date", "article:published_time", "date").slice(0, 10) || (year && low.includes(year) ? said.date! : ""),
    kind, why: paper ? "the page carries the marks of a scientific article" : host ?? "nothing on it says that it is a scientific article",
    abstractOnly: kind === "academic" && p.text.length < 6_000 && /\babstract\b/i.test(p.text) && !/^\W*(?:references|bibliography|literature)\W*$/im.test(p.text),
  };
}
const STOP = new Set("the a an and or of to in on for with without is are was were be been by from as at that this it its which what when where how why who do does not no can may".split(" "));
export const wordsOf = (s: string): string[] => [...new Set(s.toLowerCase().split(/[^\p{L}\p{N}]+/u).filter((w) => w.length > 2 && !STOP.has(w)))];
/** Of a long text: its beginning, and the passages that use the words most, in their order. */
export function passages(text: string, about: string, most = 24_000, size = 4_000): string {
  if (text.length <= most) return text;
  const want = wordsOf(about), all = pages(text, size).map((p, i) => { const low = p.text.toLowerCase(); return { i, text: p.text, hits: want.reduce((n, w) => n + Math.min(5, low.split(w).length - 1), 0) }; });
  const chosen = [all[0]!, ...all.slice(1).toSorted((a, b) => b.hits - a.hits || a.i - b.i)].slice(0, Math.floor(most / size)).toSorted((a, b) => a.i - b.i);
  return chosen.map((p, k) => (k > 0 && p.i !== chosen[k - 1]!.i + 1 ? `[… a part is left out …]\n${p.text}` : p.text)).join("\n");
}
/** Numbers as they stand in a text, without the marks that separate thousands. */
export const figures = (s: string): string[] => [...new Set((s.match(/\d+(?:[.,]\d+)*/g) ?? []).map((n) => n.replace(/[.,](?=\d{3}(?:\D|$))/g, "").replace(",", ".")))];
