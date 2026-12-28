// r56 (FR-003, FR-006, FR-007, FR-013, research R7): what the Knowledge screen and `kiln wiki` both do, once. Reading only, so far: the files are read each time, nothing here asks a model, and nothing is changed.
import { existsSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { DEFAULT_HOST_STORE_PATH } from "#durable/paths.ts";
import { isConceptPath } from "#record/config/concept-paths.ts";
import { lookAt, planLink } from "#knowledge/link-fix.ts";
import type { BenchAbout, FindingKind, WikiFindingDocData } from "#durable/types.ts";
import { describePageLabels, readFront, readPageLabels, type PageLabels } from "#record/config/page-labels.ts";
import { mayWriteKnowledge, type Right } from "#record/config/knowledge-rights.ts";
import { flagsIn, FLAG_WORDS, type Flag, type FlagName } from "#knowledge/flags.ts";
import { KINDS, listPages, pageNamed, searchIn, type Around, type Base, type Entry, type Kind, type Scope } from "#knowledge/find.ts";
import { listFindings } from "#knowledge/operations.ts";
import { linksIn, pageParts, type PagePart } from "#knowledge/page-parts.ts";
import { DEFAULT_FACTORY_VAULT_PATH, DEFAULT_WORKSHOP_VAULT_PATH } from "#knowledge/paths.ts";
import { lastPageCommits } from "#knowledge/vault.ts";
import { git } from "#scan/git.ts";
import { pictureView, type PictureView } from "./concept-view.ts";
import { basesAt, factoryHome, vaultOf } from "./factory-home.ts";
import { toldIn, type Shared } from "./shared-results.ts";
import { judgesFor } from "./labels-port.ts";
import { viewOf, type View } from "#knowledge/related/view.ts";
import { readRelated, withoutRelated } from "#knowledge/related/section.ts";
import { relatedOf, suggestedFor, waiting, type PageRelation, type Suggested } from "./related-service.ts";
import { reviewAges } from "./wiki-port.ts";

export const SCOPES = ["factory", "workshop", "team"] as const satisfies readonly Scope[];
export const SCOPE_WORDS: Record<Scope, string> = { factory: "this factory", workshop: "the workshop", team: "the team" };
export interface KnowledgeCtx {
  bases: Base[];
  /** r35: results that members of the team shared. They are evidence, and no pages of a knowledge base. */
  shared?(): Shared[];
  /** The product's repository. */
  code: string;
  configDir: string;
  /** Null: there is a store and it could not be read. Undefined: none was named. */
  findings(): Promise<WikiFindingDocData[] | null | undefined>;
  /** r64: a knowledge base with what is known of its relations. Null: there is no store, or it cannot be read. */
  view?(scope: Own): Promise<View | null>;
}
type Own = "factory" | "workshop";
const DEFAULT_CONFIG_DIR = new URL("../../../../kiln.config/", import.meta.url).pathname;

/** For a command that needs no running factory. */
export function openKnowledge(o: { store?: string; configDir?: string; hostDir?: string; vaultPath?: string } = {}): KnowledgeCtx {
  const home = o.store === undefined ? undefined : factoryHome(o.store), configDir = resolve(home?.configDir ?? o.configDir ?? DEFAULT_CONFIG_DIR), hostDir = resolve(o.hostDir ?? DEFAULT_HOST_STORE_PATH);
  // opening a store that is not there would make one. A new factory has none yet, and so no findings; any other folder was named by mistake
  const findings: KnowledgeCtx["findings"] = async () => (o.store === undefined ? undefined : existsSync(join(o.store, "factory.sqlite")) ? listFindings(o.store).catch(() => null) : home ? [] : null);
  const vaults = { factory: vaultOf(home, o.vaultPath, DEFAULT_FACTORY_VAULT_PATH), workshop: home?.workshopVault ?? DEFAULT_WORKSHOP_VAULT_PATH }, { store } = o;
  return { bases: basesAt(vaults, hostDir, configDir), view: async (scope) => (store !== undefined && existsSync(join(store, "factory.sqlite")) ? viewOf(vaults, scope, store).catch(() => null) : null), code: home?.repo ?? dirname(configDir), configDir, findings, shared: () => toldIn(hostDir).shared };
}

/** The same, as the running factory says it is. */
export const knowledgeAt = (about: Pick<BenchAbout, "vaults" | "hostDir" | "configDir" | "repoPath">, store: string): KnowledgeCtx => ({ bases: basesAt(about.vaults as { factory: string; workshop: string }, about.hostDir, about.configDir), code: about.repoPath, configDir: about.configDir, shared: () => toldIn(about.hostDir).shared, findings: () => listFindings(store).catch(() => null), view: (scope) => viewOf(about.vaults as { factory: string; workshop: string }, scope, store).catch(() => null) });

export type { Right } from "#record/config/knowledge-rights.ts";
export const mayWrite = (c: Pick<KnowledgeCtx, "configDir">, scope: Scope, person: string): Right => mayWriteKnowledge(c.configDir, scope, person);

export interface FindingLine { id: string; kind: FindingKind; words: string; text: string; since: number | null; scope: "factory" | "workshop"; page: { path: string; name: string; title: string } | null; /** It names a page that is not there now. */ gone?: string; /** What one press would change. */ link?: LinkLine }
/** `ready`: it can be done as shown. `choose`: a person says where it leads. `no`: not here, and why. */
export interface LinkLine { can: "ready" | "choose" | "no"; what: "add" | "update" | "index"; /** The finding in words for a reader, by titles and not by file names. */ says?: string; why?: string; concept?: true; before?: string; words?: string; after?: string; shown?: string; to?: { name: string; title: string }; digest?: string; /** The link can go, and its words stay. */ remove?: true }
export const FINDING_WORDS: Record<FindingKind, string> = { contradiction: "contradicts another page", drift: "the code it cites has changed", due: "due for review", claim: "says more than the code it cites", form: "form", link: "a link or the index", outdated: "out of date", unsourced: "says something without a source", unlinked: "names what another page describes", duplicate: "two pages about the same thing", other: "seen by the model that checks" };
/** Findings from before r56 say their kind only in KILN's own words. */
const kindOf = (f: WikiFindingDocData): FindingKind => f.kind ?? (/contradict/i.test(f.text ?? "") ? "contradiction" : / cites `.*` at [0-9a-f]{7,}/.test(f.text ?? "") ? "drift" : f.id?.startsWith("review-") ? "due" : "other");
/** FR-033: the open ones, the oldest first. Null when they cannot be read, which is not the same as none. */
export async function openFindings(c: KnowledgeCtx): Promise<FindingLine[] | null> {
  const found = await c.findings();
  if (!found) return found === undefined ? [] : null;
  const pages = await listPages(c.bases);
  const looks = new Map<string, ReturnType<typeof lookAt>>(), lookOf = (s: "factory" | "workshop"): ReturnType<typeof lookAt> | null => { const b = c.bases.find((x) => x.scope === s); if (!b) return null; let l = looks.get(s); if (!l) looks.set(s, (l = lookAt(b.path, s))); return l; };
  /** Worked out from the page as it is now, so what is shown is what is done. */
  const saysOf = (f: WikiFindingDocData, pages: Entry[]): string | undefined => {
    if (f.link?.kind === "index") return "The index does not name this page";
    if (f.link?.kind !== "dead") return undefined;
    const to = f.link.to, e = to ? pages.find((p) => p.path === to) : undefined, tail = /and there is no such page: (.+)$/s.exec(f.text ?? "")?.[1];
    return `The link “${f.link.link}” leads nowhere${e && to && tail ? `: ${tail.replace(to, `“${e.title}”`)}` : ", and KILN found no page that it could mean"}`;
  };
  const linkOf = async (f: WikiFindingDocData): Promise<LinkLine | undefined> => {
    const look = f.link && (await lookOf(f.scope ?? "factory"));
    if (!f.link || !look) return undefined;
    const says = saysOf(f, look.pages), said = says ? { says } : {};
    const p = await planLink(look, f), what = f.link.kind === "dead" ? "update" : f.link.kind, remove = f.link.kind === "dead" && (!("state" in p) || p.state === "choose" || p.state === "refused") ? { remove: true as const } : {};
    if ("state" in p) {
      const shown = p.state === "choose" ? await planLink(look, f, { remove: true }) : p; // where it stands, to choose by
      return { can: p.state === "choose" ? "choose" : "no", what, ...said, why: p.why, ...remove, ...(p.state === "elsewhere" && f.page && isConceptPath(f.page) ? { concept: true as const } : {}), ...("state" in shown ? {} : { before: shown.before, words: shown.words, after: shown.after, digest: shown.digest }) };
    }
    return { can: "ready", what, ...said, ...remove, before: p.before, words: p.words, after: p.after, shown: p.shown, digest: p.digest, ...(p.to ? { to: { name: p.to.name, title: p.to.title } } : {}) };
  };
  return (await Promise.all(found.filter((f) => f.status === "open" && f.id).map(async (f): Promise<FindingLine> => {
    const link = await linkOf(f), scope = f.scope ?? "factory", kind = kindOf(f), e = f.page ? pages.find((x) => x.scope === scope && (x.path === f.page || x.name === f.page)) : undefined;
    return { id: f.id!, kind, words: FINDING_WORDS[kind], text: f.text ?? "", since: f.openedAt ?? null, scope, page: e ? { path: e.path, name: e.name, title: e.title } : null, ...(f.page && !e ? { gone: f.page } : {}), ...(link ? { link } : {}) };
  }))).sort((a, b) => (a.since ?? 0) - (b.since ?? 0) || a.id.localeCompare(b.id));
}

/** The pages of a finding are named by path, so it must say whose they are: the factory's, unless it says the workshop's. */
const about = (scope: Scope, all: WikiFindingDocData[] | null): WikiFindingDocData[] | null => all && all.filter((f) => (f.scope ?? "factory") === scope);
export async function judges(c: KnowledgeCtx): Promise<(e: Pick<Entry, "scope" | "path">) => Promise<Flag[]>> {
  const findings = await c.findings(), of = new Map(c.bases.map((b) => [b.scope, flagsIn(b.path, { code: c.code, reviewAfterDays: reviewAges(c.configDir), judges: judgesFor(b.path, c.code), linked: b.scope !== "team", ...(b.scope !== "team" && findings !== undefined ? { findings: about(b.scope, findings) } : {}) })]));
  return (e) => of.get(e.scope)!.of(e.path);
}
const eight = async <T, R>(all: readonly T[], f: (x: T) => Promise<R>): Promise<R[]> => { const out: R[] = []; for (let i = 0; i < all.length; i += 8) out.push(...(await Promise.all(all.slice(i, i + 8).map(f)))); return out; };

export interface PageLine { scope: Scope; name: string; title: string; kind: Kind; labels: string; flags: Flag[]; /** When its file was last changed, where that is known. */ at?: number }
export interface HitLine extends PageLine { around: Around[] }
export const line = async (e: Entry, of: (e: Entry) => Promise<Flag[]>): Promise<PageLine> => ({ scope: e.scope, name: e.name, title: e.title, kind: e.kind, labels: describePageLabels(readPageLabels(e.text)), flags: await of(e) });

export interface Overview { bases: Scope[]; total: number; kinds: { kind: Kind; pages: PageLine[] }[]; flags: { flag: FlagName; words: string; yes: number; unknown: number }[]; /** r64: links that wait for somebody. */ suggested: number }
export async function overview(c: KnowledgeCtx): Promise<Overview> {
  const of = await judges(c), at = new Map(await Promise.all(c.bases.filter((b) => b.scope !== "team").map(async (b) => [b.scope, new Map((await lastPageCommits(b.path)).map((x) => [x.page, x.at]))] as const))), pages = await eight(await listPages(c.bases), async (e): Promise<PageLine> => { const when = at.get(e.scope as "factory")?.get(e.path); return { ...(await line(e, of)), ...(when ? { at: when } : {}) }; });
  const flags = (Object.keys(FLAG_WORDS) as FlagName[]).map((flag) => { const n = (state: Flag["state"]): number => pages.filter((p) => p.flags.some((f) => f.flag === flag && f.state === state)).length; return { flag, words: FLAG_WORDS[flag], yes: n("yes"), unknown: n("unknown") }; }).filter((x) => x.yes + x.unknown > 0);
  return { bases: c.bases.map((b) => b.scope), total: pages.length, kinds: KINDS.map((kind) => ({ kind, pages: pages.filter((p) => p.kind === kind).sort((a, b) => a.title.localeCompare(b.title)) })).filter((k) => k.pages.length > 0), flags, suggested: (await Promise.all((["factory", "workshop"] as const).map(async (s) => { const v = await c.view?.(s); return v ? waiting(v).length : 0; }))).reduce((n, x) => n + x, 0) };
}

/** The approved concepts among the pages that lead to a research. */
const conceptsTo = (all: Entry[], from: PageView["linkedFrom"]): NonNullable<PageView["concepts"]> => all.filter((e) => e.scope === "factory" && e.kind === "concept" && from.some((l) => l.scope === "factory" && l.name === e.name)).flatMap((e) => { const { data } = readFront(e.text); return data.type === "concept" && data.status === "approved" ? [{ name: String(data.concept), title: e.title, version: Number(data.version) }] : []; });
/** The factory's own page beside a research. */
function meaningOf(all: Entry[], e: Entry): Pick<PageView, "meaning"> {
  const m = all.find((x) => x.scope === "factory" && x.kind === "research" && readFront(x.text).data["research-for"] === e.name);
  return m ? { meaning: { name: m.name, title: m.title, parts: shownParts(pageParts(withoutRelated(m.text))) } } : {};
}

/** Flags are worked out for the hits that are shown, not for all. */
export async function search(c: KnowledgeCtx, words: string, scope?: Scope): Promise<{ total: number; hits: HitLine[] }> {
  const found = searchIn(await listPages(c.bases.filter((b) => scope === undefined || b.scope === scope)), words), of = await judges(c);
  return { total: found.total, hits: await eight(found.hits, async (h) => ({ ...(await line(h.entry, of)), around: h.around })) };
}

export type ShownPart = Exclude<PagePart, { kind: "picture" }> | { kind: "picture"; picture: PictureView };
export interface LinkTo { to: string; exists: boolean; scope?: Scope; name?: string; title?: string }
export interface PageView extends Omit<PageLine, "labels"> {
  /** Where the file is, for a person's own editor (FR-007). */
  path: string; file: string; parts: ShownPart[]; links: LinkTo[]; linkedFrom: { scope: Scope; name: string; title: string }[]; sources: string[]; cites: string[]; labels: PageLabels | null; said: string;
  changed?: { at: number; by: string }; problem?: string; findings: { id: string; text: string; since?: number }[]; /** A concept is approved and changed on its own screen (FR-006). */ concept?: true;
  /** r64: the section "Related", and what a person wrote there besides. The parts are without it. */
  related: PageRelation[]; relatedElse: string[]; suggested: Suggested[];
  /** r67 (FR-016d, FR-027), of a research: the concepts of this factory that lead to it, and what it means here. Only people of the factory have them, and neither stands in the page of the workshop. */
  concepts?: { name: string; title: string; version: number }[]; meaning?: { name: string; title: string; parts: ShownPart[] };
}
/** The parts of a page as a screen shows them: a picture as text comes laid out, as on the Concepts screen. */
export const shownParts = (parts: PagePart[]): ShownPart[] => parts.map((p, i): ShownPart => { if (p.kind !== "picture") return p; const next = parts[i + 1]; return { kind: "picture", picture: pictureView({ fence: p.fence, source: p.source, sentence: next?.kind === "paragraph" ? (/^\*\*Picture(?: \(illustrative mock-up\))?:\*\*\s*([\s\S]*)$/i.exec(next.text)?.[1] ?? "") : "" }) }; });
export const partsOf = (text: string): ShownPart[] => shownParts(pageParts(text));
const last = (name: string): string => name.split("/").at(-1)!.replace(/\.md$/i, "").toLowerCase();
const strings = (x: unknown): string[] => (Array.isArray(x) ? x.flat(3) : [x]).filter((v): v is string => typeof v === "string" && v.trim() !== "");
/** The files that a page says it was read from: `src/a.ts@<commit>`. */
export const citesOf = (text: string): string[] => strings(readFront(text).data.code);
export async function pageView(c: KnowledgeCtx, scope: string, name: string): Promise<PageView | null> {
  const all = await listPages(c.bases), e = pageNamed(all, scope, name);
  if (!e) return null;
  const base = c.bases.find((b) => b.scope === e.scope)!, parts = pageParts(e.text), front = readFront(e.text), of = await judges(c), findings = about(e.scope, (await c.findings()) ?? null) ?? [];
  // a name means the page beside it first, then one of the other knowledge bases
  const found = (to: string, from: Scope): Entry | undefined => { const same = all.filter((x) => last(x.name) === last(to)); return same.find((x) => x.scope === from) ?? same[0]; };
  const links = linksIn(parts).map((to): LinkTo => { const x = found(to, e.scope); return x ? { to, exists: true, scope: x.scope, name: x.name, title: x.title } : { to, exists: false }; });
  const linkedFrom = all.filter((x) => x !== e && x.text.toLowerCase().includes(last(e.name)) && linksIn(pageParts(x.text)).some((to) => found(to, x.scope) === e)).map((x) => ({ scope: x.scope, name: x.name, title: x.title }));
  const commit = e.path.startsWith("pages/") ? (await lastPageCommits(base.path)).find((x) => x.page === e.path) : undefined, by = commit && (await git(base.path, ["log", "-1", "--format=%an", commit.commit]).then((s) => s.trim(), () => ""));
  const section = readRelated(e.text), view = e.scope === "team" || !c.view ? null : await c.view(e.scope);
  const related = view ? relatedOf(view, e.name) : section.lines.map((l): PageRelation => { const x = found(l.link, e.scope); return { ...l, to: x ? { scope: x.scope, name: x.name, title: x.title } : null }; });
  return {
    scope: e.scope, name: e.name, title: e.title, kind: e.kind, path: e.path, file: join(base.path, e.path), flags: await of(e),
    parts: shownParts(pageParts(withoutRelated(e.text))), related, relatedElse: section.other, suggested: view ? suggestedFor(view, e.name) : [],
    ...(e.kind === "research" && e.scope === "workshop" ? { concepts: conceptsTo(all, linkedFrom), ...meaningOf(all, e) } : {}),
    links, linkedFrom, sources: strings(front.data.sources), cites: strings(front.data.code), labels: readPageLabels(e.text), said: describePageLabels(readPageLabels(e.text)), ...(front.problem ? { problem: front.problem } : {}),
    ...(commit ? { changed: { at: commit.at, by: by || "unknown" } } : {}), ...(e.kind === "concept" ? { concept: true as const } : {}),
    findings: findings.filter((f) => f.status === "open" && f.page === e.path).map((f) => ({ id: f.id ?? "", text: f.text ?? "", ...(f.openedAt ? { since: f.openedAt } : {}) })),
  };
}
