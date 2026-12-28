// r64: a knowledge base as linking sees it: its pages, what is restricted, and what is known of each pair. Read from the files and the store as they are now, once for each use.
import { createHash } from "node:crypto";
import { withReader } from "#durable/record/tools.ts";
import type { RelatedReadDocData, RelationDocData } from "#durable/types.ts";
import { restrictedIn, speaksOf } from "#record/config/restricted.ts";
import { changedElsewhere } from "../edit-page.ts";
import { lastName, listPages, nameIn, type Entry } from "../find.ts";
import { linksIn, pageParts } from "../page-parts.ts";
import { readRelated, withoutRelated } from "./section.ts";

export type Own = "factory" | "workshop";
export interface Vaults { factory: string; workshop: string }
export interface View {
  scope: Own; vault: string;
  /** By name; one of the workshop has `workshop/` before it when the base is the factory's. */
  pages: Map<string, Entry>;
  closed: Set<string>;
  /** Whether a text names something restricted. */
  tells: (text: string) => boolean;
  docs: Map<string, RelationDocData>; read: Map<string, RelatedReadDocData>;
  /** Pairs that a file says are related, whoever wrote it. */
  inFiles: Set<string>;
  /** r67: which pages may get a line, where this is not about a page that KILN writes into by itself. */
  takes?: (name: string) => boolean;
}
export const nameFor = (scope: Own, e: Pick<Entry, "scope" | "name">): string => (e.scope === scope ? e.name : `workshop/${e.name}`);
export const pairOf = (x: string, y: string): [string, string] => (x < y ? [x, y] : [y, x]);
export const relationKey = (scope: Own, x: string, y: string): string => createHash("sha256").update([scope, ...pairOf(x, y)].join("\n")).digest("hex");
export const pageKey = (scope: Own, name: string): string => `${scope}:${name}`;
export const digestOf = (text: string): string => createHash("sha256").update(text).digest("hex");
/** What tells whether a page has changed since it was read: its words, without the section, and whatever blank lines stand around it. */
export const wordsDigest = (text: string): string => digestOf(withoutRelated(text).trimEnd());
const leaf = (link: string): string => lastName(link).replace(/\.md$/i, "").toLowerCase();

export async function viewOf(vaults: Vaults, scope: Own, storeDir: string): Promise<View> {
  const vault = vaults[scope], bases = scope === "factory" ? [{ scope, path: vault } as const, { scope: "workshop", path: vaults.workshop } as const] : [{ scope, path: vault } as const];
  const [all, closed, kept] = await Promise.all([listPages(bases), Promise.all(bases.map(async (b) => ({ scope: b.scope, ...(await restrictedIn(b.path)) }))), withReader(storeDir, async (r) => ({ docs: await r.docs<RelationDocData>("kiln.relation"), read: await r.docs<RelatedReadDocData>("kiln.related-read") }))]);
  const v: View = {
    scope, vault, pages: new Map(all.map((e) => [nameFor(scope, e), e])), inFiles: new Set(),
    closed: new Set(all.filter((e) => closed.find((c) => c.scope === e.scope)!.paths.has(e.path)).map((e) => nameFor(scope, e))), tells: speaksOf({ names: new Set(closed.flatMap((c) => [...c.names])) }),
    docs: new Map(kept.docs.filter((d) => d.value.scope === scope && d.value.a).map((d) => [d.key, d.value])), read: new Map(kept.read.filter((d) => d.key.startsWith(`${scope}:`)).map((d) => [d.key.slice(scope.length + 1), d.value])),
  };
  for (const [name, e] of v.pages) if (e.scope === scope) for (const l of readRelated(e.text).lines) { const to = named(v, l.link); if (to && to !== name) v.inFiles.add(relationKey(scope, name, to)); }
  return v;
}
/** The page that a link means: by its whole name, else by the last part of it, first in the same base. */
export function named(v: Pick<View, "scope" | "pages">, link: string): string | null {
  const wanted = nameIn(link.trim());
  if (v.pages.has(wanted)) return wanted;
  const all = [...v.pages].filter(([, e]) => leaf(e.name) === leaf(wanted));
  return (all.find(([, e]) => e.scope === v.scope) ?? all[0])?.[0] ?? null;
}
/** What a link to this page says: as little as leads there. Null: another page of the same name would be meant as well. */
export function linkTo(v: Pick<View, "scope" | "pages">, name: string): string | null {
  const e = v.pages.get(name);
  if (!e) return null;
  const same = [...v.pages].filter(([n, x]) => n !== name && leaf(x.name) === leaf(e.name));
  return same.length === 0 ? lastName(e.name) : same.some(([, x]) => x.scope !== e.scope) || !e.name.includes("/") ? null : e.name;
}
/** Whether KILN may write a line into this page. Not into one of the other base, an approved concept, or a page that KILN makes anew from the code. */
export function takesLines(v: Pick<View, "scope" | "pages" | "takes">, name: string): boolean {
  if (v.takes) return v.takes(name);
  const e = v.pages.get(name);
  return e !== undefined && e.scope === v.scope && e.kind !== "reference" && e.kind !== "codebase" && changedElsewhere(e.scope, e.path) === null;
}
/** The pages of a pair that may show the relation: those that take lines, and an open one never beside a restricted one (FR-019). */
export const placesFor = (v: View, a: string, b: string): string[] => [a, b].filter((n) => takesLines(v, n) && (v.closed.has(n) || !v.closed.has(n === a ? b : a)));
/** Whether a sentence of either page links them already. */
export const linkedInText = (v: View, a: string, b: string): boolean => ([[a, b], [b, a]] as const).some(([x, y]) => { const e = v.pages.get(x)!; return e.scope === v.scope && linksIn(pageParts(withoutRelated(e.text))).some((l) => named(v, l) === y); });
/** Why a pair is not asked about, or null. A pair that was dropped may come again. */
export function whyNotAsked(v: View, a: string, b: string): "related" | "turned-down" | "waiting" | "nowhere" | null {
  const key = relationKey(v.scope, a, b), d = v.docs.get(key);
  if (v.inFiles.has(key) || d?.state === "set") return "related";
  if (d?.state === "turned-down") return "turned-down";
  if (d?.state === "open") return "waiting";
  return linkTo(v, a) === null || linkTo(v, b) === null || placesFor(v, a, b).length === 0 ? "nowhere" : null;
}
