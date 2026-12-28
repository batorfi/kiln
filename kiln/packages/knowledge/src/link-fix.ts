// r63 (design g13): links between pages, set right by one press of a person. The check finds them; what would change is worked out here, from the page as it is now, and shown before anything is written. A model names words and a page at
// most: KILN looks whether both are there and sets the link itself. Only links change, so a page keeps its labels: no statement of it is another one than before.
import type { Factory } from "#durable/factory.ts";
import type { FindingLink, WikiFindingDocData } from "#durable/types.ts";
import { actorFor } from "#contracts/events/grammar.ts";
import { restrictedIn, type Restricted } from "#record/config/restricted.ts";
import { changedElsewhere } from "./edit-page.ts";
import { digestOfPage } from "./file-answer.ts";
import { lastName, listPages, nameIn, type Entry } from "./find.ts";
import { withIndexLine } from "./index-lines.ts";
import { detectCuratorEdits, listFindings } from "./operations.ts";
import { blank, linksIn, pageParts, withoutBlocks } from "./page-parts.ts";
import { commitFindingResolved, commitLintFinding } from "./store.ts";
import { relatedPart } from "./related/section.ts";
import { listWithout } from "./take-back.ts";
import { commitPersonsPage, committedVaultFile, ensureVault, filesInCommit, gitWith, inTurn, readVaultFile, vaultFileAt, writeVaultFile } from "./vault.ts";

type Own = "factory" | "workshop";
/** What a person chose for a link that leads nowhere. */
export interface LinkChoice { to?: string; remove?: boolean }
export interface LinkPlan {
  path: string; was: string; text: string;
  /** Of the page as it is: a change is made only to exactly this. */
  digest: string;
  /** The words around the place, for a person to read. */
  before: string; words: string; after: string;
  /** What stands there afterwards, and the page it leads to: null when the link goes. */
  shown: string; to: { name: string; title: string; path: string } | null;
}
/** `done`: it is so already. `choose`: a person has to say where it leads. `elsewhere`: this page is changed in another way. */
export interface NoLink { state: "done" | "gone" | "choose" | "elsewhere" | "refused"; why: string }
/** One look at a knowledge base, for as many findings as there are. */
export interface LinkLook { vault: string; scope: Own; pages: Entry[]; closed: Restricted }
export const lookAt = async (vault: string, scope: Own): Promise<LinkLook> => { const [pages, closed] = await Promise.all([listPages([{ scope, path: vault }]), restrictedIn(vault)]); return { vault, scope, pages, closed }; };

const leaf = (link: string): string => link.split("/").at(-1)!.replace(/\.md$/i, "").toLowerCase();
/** The text with everything blanked in which no link may be set: front matter, code, headings, and what is a link or an address already. Each sign keeps its place. */
export const proseOf = (text: string): string => { const part = relatedPart(text), at = part === "" ? -1 : text.lastIndexOf(part); return prose(at < 0 ? text : text.slice(0, at) + blank(part) + text.slice(at + part.length)); }; // the lines under "Related" are links with their reasons already
const prose = (text: string): string => withoutCode(text).replace(/^#{1,6}[ \t].*$/gm, blank).replace(/!?\[\[[^\]\n]*\]\]/g, blank).replace(/!?\[[^\]\n]*\]\([^)\n]*\)/g, blank).replace(/<[^>\n]*>|https?:\/\/\S+/g, blank);
const withoutCode = (text: string): string => withoutBlocks(text).replace(/`[^`\n]*`/g, blank);
/** Where whole words stand in the prose of a page, whatever their case, or -1. */
export function wordsAt(text: string, words: string): number {
  const w = words.trim();
  if (w.length < 2 || w.length > 120 || /[\n\[\]|\0`]/.test(w)) return -1;
  const m = new RegExp(`(?<![\\p{L}\\p{N}_])${w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(?![\\p{L}\\p{N}_])`, "iu").exec(proseOf(text));
  return m ? m.index : -1;
}
function around(text: string, from: number, to: number): { before: string; after: string } {
  const start = text.lastIndexOf("\n", from - 1) + 1, end = text.indexOf("\n", to) < 0 ? text.length : text.indexOf("\n", to);
  const head = text.slice(start, from).replace(/^[ \t]*(?:[-*+>|]|\d+[.)])[ \t]+/, ""), tail = text.slice(to, end), cut = Math.max(head.lastIndexOf(". "), head.lastIndexOf("? "), head.lastIndexOf("! ")), stop = /[.!?](?=\s|$)/.exec(tail);
  const b = cut < 0 ? head : head.slice(cut + 2), a = stop ? tail.slice(0, stop.index + 1) : tail;
  return { before: b.length > 160 ? `… ${b.slice(-150)}` : b, after: a.length > 160 ? `${a.slice(0, 150)} …` : a };
}
const pageIn = (pages: readonly Entry[], wanted: string): Entry | undefined => pages.find((p) => p.path === wanted || p.name === nameIn(wanted)) ?? pages.find((p) => leaf(p.name) === leaf(wanted));

/** What setting this link right would change, or why nothing can be done. Nothing is written. */
export async function planLink(look: LinkLook, f: Pick<WikiFindingDocData, "page" | "link">, choice: LinkChoice = {}): Promise<LinkPlan | NoLink> {
  const link = f.link, { vault, scope, pages, closed } = look;
  if (!link || !f.page) return { state: "refused", why: "this finding is about no link" };
  const path = link.kind === "index" ? "index.md" : f.page, was = await readVaultFile(vault, path);
  if (path !== "index.md") { const why = changedElsewhere(scope, path); if (why) return { state: "elsewhere", why }; }
  if (was === undefined || (link.kind === "index" && !pages.some((p) => p.path === f.page))) return { state: "gone", why: `${f.page} is not there any more` };
  /** `words`: what a reader sees at the place now, without the signs of a link. */
  const plan = (text: string, from: number, to: number, shown: string, e: Entry | null, words = was.slice(from, to)): LinkPlan => ({ path, was, text, digest: digestOfPage(was), ...around(was, from, to), words, shown, to: e && { name: e.name, title: e.title, path: e.path } });
  /** A name says something too: an open page does not get that of a restricted one. */
  const secret = (e: Entry): NoLink | null => (path !== "index.md" && closed.paths.has(e.path) && !closed.paths.has(path) ? { state: "refused", why: "that page is restricted, and this one is not: its name stays off open pages" } : null);
  if (link.kind === "index") {
    const text = withIndexLine(was, f.page, (await readVaultFile(vault, f.page)) ?? ""), e = pages.find((p) => p.path === f.page)!;
    return text === null ? { state: "done", why: "the index names this page" } : { path, was, text, digest: digestOfPage(was), before: "", words: "", after: "", shown: e.title, to: { name: e.name, title: e.title, path: e.path } };
  }
  if (link.kind === "add") {
    const e = pages.find((p) => p.path === link.to);
    if (!e) return { state: "gone", why: `${link.to} is not there any more` };
    if (e.path === path) return { state: "refused", why: "a page does not link to itself" };
    if (linksIn(pageParts(was)).some((l) => leaf(l) === leaf(e.name))) return { state: "done", why: `this page links to “${e.title}”` };
    const no = secret(e), at = wordsAt(was, link.words);
    if (no) return no;
    if (at < 0) return { state: "gone", why: "the page has changed since the check: these words are not there any more" };
    const words = was.slice(at, at + link.words.trim().length), bar = /^[ \t]*\|/.test(was.slice(was.lastIndexOf("\n", at - 1) + 1)) ? "\\|" : "|"; // in a table a bare one would end the cell
    return plan(`${was.slice(0, at)}[[${lastName(e.name)}${words === lastName(e.name) ? "" : `${bar}${words}`}]]${was.slice(at + words.length)}`, at, at + words.length, words, e);
  }
  const found = [...withoutCode(was).matchAll(/\[\[([^\]|#\\\n]+)(?:#[^\]|\\\n]*)?(?:(\\?\|)([^\]\n]*))?\]\]/g)].filter((m) => m[1].trim() === link.link);
  if (found.length === 0) return { state: "done", why: "this link is not on the page any more" };
  if (pages.some((p) => leaf(p.name) === leaf(link.link))) return { state: "done", why: "the page it leads to is there now" };
  const first = found[0], words = first[2] ? first[3].trim() : "";
  let text = was;
  const each = (put: (bar: string, words: string) => string): string => { for (const m of [...found].reverse()) text = text.slice(0, m.index) + put(m[2] ?? "|", m[2] ? m[3].trim() : "") + text.slice(m.index + m[0].length); return text; };
  if (choice.remove) {
    if (path === "index.md") { const gone = new Set(found.map((m) => was.slice(0, m.index).split("\n").length - 1)); return plan(was.split("\n").filter((_, i) => !gone.has(i)).join("\n"), first.index, first.index + first[0].length, "", null, words || link.link); } // a line of a list of pages, of a page that is not there
    return plan(each((_, w) => w || link.link), first.index, first.index + first[0].length, words || link.link, null, words || link.link);
  }
  const e = choice.to ? pageIn(pages, choice.to) : link.to ? pages.find((p) => p.path === link.to) : undefined;
  if (!e) return choice.to ? { state: "refused", why: `there is no page "${choice.to.slice(0, 80)}"` } : { state: "choose", why: "KILN cannot tell where this link should lead" };
  if (e.path === path) return { state: "refused", why: "a page does not link to itself" };
  return secret(e) ?? plan(each((bar, w) => `[[${lastName(e.name)}${w ? `${bar}${w}` : ""}]]`), first.index, first.index + first[0].length, words || e.title, e, words || link.link);
}

/** Pages that were renamed, by the name they had: the page they are now, and the day. Git tells it, so a rename by hand counts too. */
export async function renamedPages(vault: string): Promise<Map<string, { path: string; on: string }>> {
  const r = await gitWith(vault, ["-c", "core.quotepath=false", "log", "--reverse", "-M", "--diff-filter=R", "--name-status", "--format=@%cs"]), now = new Map<string, { path: string; on: string }>();
  let on = "";
  for (const l of r.code === 0 ? r.out.split("\n") : []) {
    if (l.startsWith("@")) on = l.slice(1);
    const m = /^R\d*\t(pages\/[^\t]+\.md)\t(pages\/[^\t]+\.md)$/i.exec(l);
    if (!m) continue;
    for (const [k, v] of now) if (v.path === m[1]) now.set(k, { path: m[2], on });
    now.set(leaf(m[1]), { path: m[2], on });
  }
  return now;
}
const plain = (s: string): string => s.normalize("NFKD").toLowerCase().replace(/[^\p{L}\p{N}]+/gu, "");
/** Where a link that leads nowhere should lead, if KILN can tell: the page was renamed, or exactly one page has this name or title when signs and case are left out. */
export function whereTo(link: string, pages: readonly Entry[], renamed: Map<string, { path: string; on: string }>): { path: string; why: string } | null {
  const moved = renamed.get(leaf(link)), there = moved && pages.find((p) => p.path === moved.path);
  if (moved && there) return { path: there.path, why: `it was renamed to ${there.path} on ${moved.on}` };
  const w = plain(leaf(link)), same = w === "" ? [] : pages.filter((p) => plain(leaf(p.name)) === w || plain(p.title) === w);
  return same.length === 1 ? { path: same[0].path, why: `${same[0].path} has nearly the same name` } : null;
}

export type Linked = { status: "linked"; finding: string; page: string; commit: string | null; to: string | null } | { refused: "invalid-move"; detail: string };
const refuse = (detail: string): Linked => ({ refused: "invalid-move", detail });
const byWhom = (v: Own, storeDir: string, id: string): Promise<WikiFindingDocData | undefined> => listFindings(storeDir).then((all) => all.find((x) => x.id === id && (x.scope ?? "factory") === v));

/** Sets one link right, as one commit under the person's name, and settles the finding. After a kill in between the page has its link and the finding is open: asked again, only the finding is settled. */
export async function setLink(f: Pick<Factory, "commands">, vault: string, scope: Own, storeDir: string, id: string, o: LinkChoice & { digest?: string }, by: string): Promise<Linked> {
  const finding = await byWhom(scope, storeDir, id), person = actorFor(by);
  if (!finding) return refuse(`there is no finding ${id.slice(0, 80)}`);
  if (finding.status !== "open") return refuse(`${(finding.resolvedBy ?? "somebody").replace(/^human@/, "")} has settled this finding already`);
  await ensureVault(vault);
  await detectCuratorEdits(f.commands, vault);
  const done = await inTurn(vault, async (): Promise<Linked> => {
    const p = await planLink(await lookAt(vault, scope), finding, o);
    if ("state" in p) return p.state === "done" ? { status: "linked", finding: id, page: finding.page!, commit: null, to: null } : refuse(p.why);
    if (o.digest !== undefined && o.digest !== p.digest) return refuse(`${p.path} has changed since you saw it: look again`);
    return write(vault, p.path, p.was, p.text, person, `${p.to ? `link ${p.path} to ${p.to.path}` : `take a dead link out of ${p.path}`}, by ${person}\n\nkiln-link: ${id}`).then((r) => ("why" in r ? refuse(r.why) : { status: "linked", finding: id, page: p.path, commit: r.commit, to: p.to?.path ?? null }));
  });
  if ("refused" in done) return done;
  await detectCuratorEdits(f.commands, vault);
  await commitFindingResolved(f.commands, id, person);
  return done;
}
async function write(vault: string, path: string, was: string, text: string, person: string, summary: string): Promise<{ commit: string } | { why: string }> {
  if ((await committedVaultFile(vault, path)) !== was) return { why: `${path} has changes that are not committed: commit or undo them first` };
  await writeVaultFile(vault, path, text);
  try { return { commit: await commitPersonsPage(vault, path, person, summary) }; } catch (e) { await writeVaultFile(vault, path, was); throw e; }
}

/** Takes such a change back, as long as nobody has changed the page since. The finding is open again, as a new one: a settled one stays settled. */
export async function takeLinkBack(f: Pick<Factory, "commands">, vault: string, scope: Own, storeDir: string, id: string, by: string): Promise<Linked> {
  const finding = await byWhom(scope, storeDir, id), person = actorFor(by), commitOf = async (word: string): Promise<string | undefined> => (/^[\w-]+$/.test(id) ? (await gitWith(vault, ["log", `--grep=^${word}: ${id}$`, "--format=%H"])).out.split("\n")[0] || undefined : undefined);
  const commit = finding && (await commitOf("kiln-link"));
  if (!finding || !commit) return refuse(`no link was set for finding ${id.slice(0, 80)}`);
  const done = await inTurn(vault, async (): Promise<Linked> => {
    if (await commitOf("kiln-unlink")) return refuse("this was taken back already");
    const [path] = await filesInCommit(vault, commit), parent = (await gitWith(vault, ["rev-parse", `${commit}^`])).out.trim(), after = await vaultFileAt(vault, commit, path), before = await vaultFileAt(vault, parent, path), now = await readVaultFile(vault, path);
    if (before === null || after === null || now === undefined || (now !== after && path !== "index.md")) return refuse(`${path} has changed since: correct it by hand`);
    const r = await write(vault, path, now, now === after ? before : listWithout(now, before, after), person, `take back a link in ${path}, by ${person}\n\nkiln-unlink: ${id}`);
    return "why" in r ? refuse(r.why) : { status: "linked", finding: `${id}-again`, page: path, commit: r.commit, to: null };
  });
  if ("refused" in done) return done;
  await detectCuratorEdits(f.commands, vault);
  await commitLintFinding(f.commands, `${id}-again`, finding.page ?? null, finding.text ?? "", person, { kind: finding.kind, scope, link: finding.link });
  return done;
}

/** What a model said about a link that is missing, when KILN finds it to be so: both pages are there, the words stand in the text, and there is no link yet. */
export async function missingLink(look: LinkLook, page: string, words: unknown, to: unknown): Promise<FindingLink | null> {
  if (typeof words !== "string" || typeof to !== "string") return null;
  const e = pageIn(look.pages, to.replace(/^\[\[|\]\]$/g, "").split(/[|#]/)[0].trim()), link: FindingLink | null = e ? { kind: "add", words: words.trim(), to: e.path } : null;
  if (!link) return null;
  const p = await planLink(look, { page, link });
  if (!("state" in p)) return link;
  return p.state === "elsewhere" && e!.path !== page && page.startsWith("pages/") && wordsAt((await readVaultFile(look.vault, page)) ?? "", link.words) >= 0 && !linksIn(pageParts((await readVaultFile(look.vault, page)) ?? "")).some((l) => leaf(l) === leaf(e!.name)) ? link : null; // a concept: said, and changed on its own screen
}
