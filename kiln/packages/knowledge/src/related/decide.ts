// r64 (FR-006, FR-009, FR-016, FR-017, research R4): what becomes of a relation. The files of the pages say what is related; the store says what waits and what was decided. So every change goes one way: what shall be is kept in the
// store, the files change in one commit that names the decision, and the store is brought up to it. A kill at any of these places is brought to its end by whoever comes next.
import { randomUUID } from "node:crypto";
import type { Factory } from "#durable/factory.ts";
import { Refuse } from "#durable/commands.ts";
import { appendEvent } from "#durable/record/append.ts";
import type { Tx } from "#durable/store.ts";
import { refused, type RelatedCommand, type RelatedReadDocData, type RelationDocData, type RelationStand, type RelationWriting } from "#durable/types.ts";
import { lastName } from "../find.ts";
import { renamedPages } from "../link-fix.ts";
import { commitFindingResolved, commitLintFinding } from "../store.ts";
import { commitRelations, committedVaultFile, ensureVault, findCommitForUnit, gitWith, inTurn, readVaultFile, writeVaultFile } from "../vault.ts";
import { quoteIn, type Found } from "./ask.ts";
import { kindOf, otherWay, readRelated, relinked, withLine, withoutLines } from "./section.ts";
import { digestOf, linkTo, named, pageKey, pairOf, placesFor, relationKey, takesLines, viewOf, type Own, type Vaults, type View } from "./view.ts";

/** Where a kill would hurt most, in the order in which a decision passes them. The proof kills at each. */
export const RELATED_KILL_POINTS = ["related.intended", "related.written", "related.committed", "related.stored"] as const;
export interface Place {
  f: Pick<Factory, "commands">; vaults: Vaults; scope: Own; storeDir: string;
  at?: (point: string) => void | Promise<void>;
}
export interface Left { relation: string; why: string }
export interface Decided { status: "decided"; decision: string; done: string[]; left: Left[]; commit: string | null; dropped?: Record<string, number> }
export type NotDecided = { refused: "invalid-move"; detail: string };
export type Doing = Extract<RelatedCommand, { do: "accept" | "turn-down" | "bring-back" | "remove" | "undo" }>;
export const MOST_AT_ONCE = 50;
const no = (detail: string): NotDecided => ({ refused: "invalid-move", detail });
const plain = <T>(x: T): T => JSON.parse(JSON.stringify(x)) as T;
const nameOf = (by: string | undefined): string => (by ?? "somebody").replace(/^human@/, "");
export const standOf = (d: RelationDocData): RelationStand => ({ state: d.state ?? "dropped", lines: d.lines ?? [], wants: d.wants ?? [], down: d.down ?? [] });
/** What a person saw of it: a change is made only to this. */
export const digestOfRelation = (d: RelationDocData): string => digestOf(JSON.stringify([d.a, d.b, d.kind, d.reason, standOf(d)])).slice(0, 16);
/** How the relation reads from one of its pages. */
export const seenFrom = (d: RelationDocData, name: string): { phrase: NonNullable<RelationDocData["kind"]>; other: string } => (name === d.a ? { phrase: d.kind!, other: d.b! } : { phrase: otherWay(d.kind!), other: d.a! });

/** One relation as it shall be. `doc`: what it is about, for one that the store does not know yet. */
export interface Change { key: string; doc: RelationDocData; to: RelationStand }
const pathOf = (v: View, name: string): string => v.pages.get(name)!.path;
/** The files with these changes made. What cannot be done is left out whole, with its reason. */
async function planned(v: View, changes: readonly Change[]): Promise<{ files: Map<string, { name: string; was: string; text: string; ended?: string }>; ok: Change[]; left: Left[]; /** Every text that was worked out, also for what was left out. */ tried: Map<string, { was: string; text: string }> }> {
  const tried = new Map<string, { was: string; text: string }>(), files = new Map<string, { name: string; was: string; text: string; ended?: string }>(), ok: Change[] = [], left: Left[] = [];
  const now = async (name: string): Promise<{ name: string; was: string; text: string; ended?: string }> => { const path = pathOf(v, name), f = files.get(path); if (f) return { ...f }; const was = (await committedVaultFile(v.vault, path)) ?? ""; return { name, was, text: was }; };
  next: for (const c of changes) {
    const had = standOf(c.doc).lines, mine = new Map<string, { name: string; was: string; text: string; ended?: string }>();
    for (const name of [...new Set([...had, ...c.to.lines])]) {
      const add = c.to.lines.includes(name) && !had.includes(name), take = !c.to.lines.includes(name);
      if (!add && !take) continue;
      if (!v.pages.has(name)) { if (take) continue; left.push({ relation: c.key, why: `the page ${lastName(name)} is not there any more` }); continue next; }
      const file = await now(name), { phrase, other } = seenFrom(c.doc, name);
      if (add) {
        const link = linkTo(v, other), out = link === null ? null : readRelated(file.text).lines.some((l) => named(v, l.link) === other) ? file : withLine(file.text, { phrase, link, reason: c.doc.reason ?? "" });
        if (!out) { left.push({ relation: c.key, why: link === null ? `two pages are called ${lastName(other)}` : `${pathOf(v, name)} ends within a block of code, so no line can stand there` }); continue next; }
        file.text = out.text; if (out.ended !== undefined) file.ended = out.ended;
      } else file.text = withoutLines(file.text, (l) => named(v, l.link) === other || (named(v, l.link) === null && l.link === lastName(other)), file.ended ?? v.read.get(name)?.ended);
      mine.set(pathOf(v, name), file);
    }
    for (const [path, x] of mine) tried.set(path, x);
    for (const [path, x] of mine) { const disk = await readVaultFile(v.vault, path); if (disk !== x.was && disk !== x.text) { left.push({ relation: c.key, why: `${path} has changes that are not committed: commit or undo them first` }); continue next; } }
    for (const [path, x] of mine) files.set(path, x);
    ok.push(c);
  }
  return { files, ok, left, tried };
}

const docOf = (tx: Tx, key: string): Promise<RelationDocData> => tx.doc<RelationDocData>("kiln.relation", key, {});
/** Makes the changes, all in one commit. To be called in the vault's turn, on a view from within it. */
export async function change(p: Place, v: View, w: { decision: string; what: RelationWriting["what"]; by: string; person: boolean; summary: string; dropped?: Record<string, number> }, changes: readonly Change[]): Promise<Decided> {
  const { files, ok, left } = await planned(v, changes);
  if (ok.length === 0) return { status: "decided", decision: w.decision, done: [], left, commit: null };
  const at = Date.now(), kept = await p.f.commands.run(`related-intended:${w.decision}:${randomUUID()}`, "wiki.related-intend", { decision: w.decision }, async (tx) => {
    for (const c of ok) {
      const d = await docOf(tx, c.key);
      if (d.writing || (d.state !== undefined && digestOfRelation(plain(d)) !== digestOfRelation(c.doc))) throw new Refuse(refused("invalid-move", { detail: "somebody has just decided on one of these: look again" }));
      if (d.state === undefined || d.state === "dropped") { const { a, b, kind, reason, quotes, from, ...stand } = c.doc; Object.assign(d, { scope: p.scope, a, b, kind, reason, quotes: quotes ?? { a: "", b: "" }, ...(from ? { from } : {}), ...standOf(stand) }); }
      if (d.n === undefined) { const count = await tx.doc<{ relations?: number }>("kiln.related-look", `${p.scope}:now`, {}); d.n = count.relations = (count.relations ?? 0) + 1; }
      d.writing = { ...w, ...plain(c.to), at };
    }
    for (const x of files.values()) if (x.ended !== undefined) (await tx.doc<RelatedReadDocData>("kiln.related-read", pageKey(p.scope, x.name), {})).ended = x.ended;
    return null;
  });
  if (kept.status === "refused") return { status: "decided", decision: w.decision, done: [], left: [...left, ...ok.map((c) => ({ relation: c.key, why: kept.detail ?? kept.reason }))], commit: null };
  await p.at?.("related.intended");
  return finish(p, v, w.decision, ok, files, left);
}
/** The commit, if it is not there yet, and then the store. */
async function finish(p: Place, v: View, decision: string, changes: readonly Change[], files: Awaited<ReturnType<typeof planned>>["files"], left: Left[]): Promise<Decided> {
  const unit = `related-${decision}`, w = (await viewDocs(p, changes)).find((d) => d.writing)!.writing!, differs = [...files].filter(([, x]) => x.text !== x.was);
  let commit = await findCommitForUnit(v.vault, unit);
  if (!commit && differs.length > 0) {
    for (const [path, x] of differs) await writeVaultFile(v.vault, path, x.text);
    await p.at?.("related.written");
    commit = await commitRelations(v.vault, unit, differs.map(([path]) => path), w.person ? w.by : null, w.summary);
  }
  await p.at?.("related.committed");
  const bare = [...files.values()].filter((x) => !/^## +Related/im.test(x.text)).map((x) => x.name), at = Date.now();
  const r = await p.f.commands.run(`related-decided:${decision}`, "wiki.related-decide", { decision }, async (tx) => {
    const done: string[] = [];
    for (const c of changes) {
      const d = await docOf(tx, c.key), x = d.writing && plain(d.writing);
      if (!x || x.decision !== decision) continue;
      d.last = { decision, what: x.what, was: plain(standOf(d)) }; Object.assign(d, { state: x.state, lines: x.lines, wants: x.wants, down: x.down, by: x.by, at: x.at }); delete d.writing;
      if (x.what !== "found") await appendEvent(tx, { type: "wiki.related-decided", subject: `wiki-relation:${c.key.slice(0, 24)}`, at, actor: x.by, cause: `related-decided:${decision}`, data: { relation: c.key, scope: p.scope, what: x.what, by: x.by, commit } });
      done.push(c.key);
    }
    for (const name of bare) { const d = await tx.doc<RelatedReadDocData>("kiln.related-read", pageKey(p.scope, name), {}); delete d.ended; }
    return { done, commit, ...(w.dropped ? { dropped: w.dropped } : {}) } as never;
  });
  if (r.status === "refused") throw new Error(`the relations could not be recorded: ${r.detail ?? r.reason}`);
  await p.at?.("related.stored");
  const { done } = r.result as unknown as { done: string[] };
  for (const c of changes) if (kindOf(c.doc.kind!) === "contradicts" && done.includes(c.key)) await contradiction(p, v, c, w.by);
  return { status: "decided", decision, done, left, commit, ...(w.dropped ? { dropped: w.dropped } : {}) };
}
/** What became of a decision that was made already, or null. */
export async function decidedBefore(p: Place, decision: string): Promise<Decided | null> {
  const r = await p.f.commands.run(`related-decided:${decision}`, "wiki.related-decide", { decision }, async () => { throw new Refuse(refused("invalid-move", { detail: "not yet" })); });
  return r.status === "repeat" ? { status: "decided", decision, left: [], ...(r.result as unknown as { done: string[]; commit: string | null }) } : null;
}
/** Somebody has to settle a contradiction: it is a finding under Upkeep too, for as long as the relation stands. */
async function contradiction(p: Place, v: View, c: Change, by: string): Promise<void> {
  const id = `related-${c.key.slice(0, 24)}`, [first, second] = v.closed.has(c.doc.a!) || !v.closed.has(c.doc.b!) ? [c.doc.a!, c.doc.b!] : [c.doc.b!, c.doc.a!], title = (n: string): string => v.pages.get(n)?.title ?? n;
  if (c.to.lines.length > 0) await commitLintFinding(p.f.commands, id, v.pages.get(first)?.path ?? null, `contradiction: “${title(first)}” and “${title(second)}” cannot both be true. ${c.doc.reason ?? ""}`.trim(), by, { kind: "contradiction", scope: p.scope });
  else if (standOf(c.doc).lines.length > 0) await commitFindingResolved(p.f.commands, id, by);
}
const viewDocs = async (p: Place, changes: readonly Change[]): Promise<RelationDocData[]> => { const docs = (await viewOf(p.vaults, p.scope, p.storeDir)).docs; return changes.flatMap((c) => docs.get(c.key) ?? []); };

/** Brings to its end what a kill left half done, and follows what people did to the files: a page renamed or deleted, a line taken out, a quoted place that is gone. To be called in the vault's turn. */
export async function follow(p: Place): Promise<View> {
  let v = await viewOf(p.vaults, p.scope, p.storeDir);
  const half = Map.groupBy([...v.docs].filter(([, d]) => d.writing), ([, d]) => d.writing!.decision);
  for (const [decision, docs] of half) {
    const changes = docs.map(([key, doc]): Change => ({ key, doc, to: { state: doc.writing!.state, lines: doc.writing!.lines, wants: doc.writing!.wants, down: doc.writing!.down } })), made = await findCommitForUnit(v.vault, `related-${decision}`), plan = await planned(v, changes);
    if (made || plan.ok.length === changes.length) await finish(p, v, decision, changes, plan.files, []);
    else {
      for (const [path, x] of plan.tried) if (x.text !== x.was && (await readVaultFile(v.vault, path)) === x.text) await writeVaultFile(v.vault, path, x.was); // written by KILN and by nobody since
      await p.f.commands.run(`related-given-up:${decision}`, "wiki.related-give-up", { decision }, async (tx) => { for (const [key] of docs) { const d = await docOf(tx, key); delete d.writing; if (!d.lines?.length && !d.wants?.length && !d.down?.length) d.state = "dropped"; } return null; }); // a file has other changes in it by now: nothing of the decision was done
    }
  }
  if (half.size > 0) v = await viewOf(p.vaults, p.scope, p.storeDir);
  if ([...v.docs.values()].some((d) => alive(d) && (!v.pages.has(d.a!) || !v.pages.has(d.b!))) && (await renamed(p, v))) v = await viewOf(p.vaults, p.scope, p.storeDir);
  const gone: Change[] = [], removed = new Map<string, Change[]>(), quiet: Change[] = [], shut: Change[] = [];
  for (const [key, doc] of v.docs) {
    if (!alive(doc)) continue;
    const s = standOf(doc), there = (n: string): boolean => v.pages.has(n);
    if (!there(doc.a!) || !there(doc.b!)) { gone.push({ key, doc, to: { ...s, state: "dropped", lines: [], wants: [] } }); continue; }
    const lost: string[] = [];
    for (const n of s.lines) if (!hasLine(v, v.pages.get(n)!.text, seenFrom(doc, n).other) && !hasLine(v, (await committedVaultFile(v.vault, pathOf(v, n))) ?? "", seenFrom(doc, n).other)) lost.push(n);
    if (lost.length > 0) { const by = await lastHand(v, pathOf(v, lost[0])); removed.set(by, [...(removed.get(by) ?? []), { key, doc, to: { state: "turned-down", lines: [], wants: [], down: placesFor(v, doc.a!, doc.b!) } }]); continue; }
    const barred = barredIn(v, doc);
    if (barred.length > 0) { const lines = s.lines.filter((n) => !barred.includes(n)), wants = s.wants.filter((n) => placesFor(v, doc.a!, doc.b!).includes(n)); shut.push({ key, doc, to: { ...s, lines, wants, state: lines.length > 0 ? "set" : wants.length > 0 ? "open" : "dropped" } }); continue; }
    const wants = s.wants.filter((n) => placesFor(v, doc.a!, doc.b!).includes(n) && !hasLine(v, v.pages.get(n)!.text, seenFrom(doc, n).other)), stands = quotesStand(v, doc);
    if (s.wants.length > 0 && (!stands || wants.length < s.wants.length)) { const left = stands ? wants : []; quiet.push({ key, doc, to: { ...s, wants: left, state: s.lines.length > 0 ? "set" : left.length > 0 ? "open" : "dropped" } }); }
  }
  if (gone.length > 0) await change(p, v, { decision: randomUUID(), what: "found", by: "factory", person: false, summary: "related: lines that led to a page that is gone" }, gone);
  for (const [by, list] of removed) await change(p, v, { decision: randomUUID(), what: "removed", by, person: false, summary: "related: a line was taken out by hand, so the other page loses its own" }, list);
  if (shut.length > 0) await change(p, v, { decision: randomUUID(), what: "found", by: "factory", person: false, summary: "related: an open page does not name a restricted one" }, shut);
  if (quiet.length > 0) await change(p, v, { decision: randomUUID(), what: "found", by: "factory", person: false, summary: "" }, quiet);
  return gone.length + removed.size + shut.length + quiet.length > 0 ? viewOf(p.vaults, p.scope, p.storeDir) : v;
}
/** The open pages with a line that names a page which was restricted since (FR-019). */
const barredIn = (v: View, d: RelationDocData): string[] => (d.lines ?? []).filter((n) => !v.closed.has(n) && v.closed.has(seenFrom(d, n).other));
export const namesRestricted = (v: View): boolean => [...v.docs.values()].some((d) => barredIn(v, d).length > 0);
const alive = (d: RelationDocData): boolean => (d.lines?.length ?? 0) + (d.wants?.length ?? 0) > 0;
const hasLine = (v: View, text: string, other: string): boolean => readRelated(text).lines.some((l) => named(v, l.link) === other);
/** Both quoted places are where they were. One that a person wrote has none. */
export const quotesStand = (v: View, d: RelationDocData): boolean => ([[d.a!, d.quotes?.a], [d.b!, d.quotes?.b]] as const).every(([n, q]) => !q || (v.pages.has(n) && quoteIn(v.pages.get(n)!, q)));
async function lastHand(v: View, path: string): Promise<string> { const out = (await gitWith(v.vault, ["log", "-1", "--format=%ae", "--", path])).out.trim(); return /^[^\s@]+@[^\s@]+$/.test(out) ? out : "factory"; }

/** The relations of a page that was renamed follow its new name, in the store and in the lines of the other pages. */
async function renamed(p: Place, v: View): Promise<boolean> {
  const moved = await renamedPages(v.vault), now = (name: string): string => { const to = v.pages.has(name) || name.startsWith("workshop/") ? undefined : moved.get(lastName(name).toLowerCase())?.path.slice("pages/".length, -3); return to && v.pages.has(to) ? to : name; };
  const docs = [...v.docs].filter(([, d]) => now(d.a!) !== d.a || now(d.b!) !== d.b);
  if (docs.length === 0) return false;
  const files = new Map<string, string>(), names = new Map(docs.flatMap(([, d]) => [d.a!, d.b!].filter((n) => now(n) !== n).map((n) => [n, now(n)] as const)));
  for (const [name, e] of v.pages) {
    if (e.scope !== v.scope) continue;
    const mine = new Set(docs.filter(([, d]) => d.lines?.some((l) => now(l) === name)).flatMap(([, d]) => [d.a!, d.b!])), was = await committedVaultFile(v.vault, e.path);
    let text = was ?? ""; for (const [from, to] of names) if (mine.has(from)) for (const link of [from, lastName(from)]) text = relinked(text, link, linkTo(v, to) ?? to);
    if (was !== null && text !== was && (await readVaultFile(v.vault, e.path)) === was) files.set(e.path, text);
  }
  if (files.size > 0) { for (const [path, text] of files) await writeVaultFile(v.vault, path, text); await commitRelations(v.vault, `related-${randomUUID()}`, [...files.keys()], null, "related: follow a page that was renamed"); }
  await p.f.commands.run(`related-renamed:${randomUUID()}`, "wiki.related-rename", { pages: names.size }, async (tx) => {
    for (const [key, d] of docs) {
      const [a, b] = pairOf(now(d.a!), now(d.b!)), turned = a !== now(d.a!), old = await docOf(tx, key), other = await docOf(tx, relationKey(p.scope, a, b)), names = (l?: string[]): string[] => (l ?? []).map(now);
      if (other.state === undefined || other.state === "dropped") Object.assign(other, plain({ ...d, a, b, kind: turned ? otherWay(d.kind!) : d.kind, quotes: turned && d.quotes ? { a: d.quotes.b, b: d.quotes.a } : d.quotes, lines: names(d.lines), wants: names(d.wants), down: names(d.down) }));
      Object.assign(old, { state: "dropped", lines: [], wants: [], down: [] });
    }
    for (const [from, to] of names) { const was = await tx.doc<RelatedReadDocData>("kiln.related-read", pageKey(p.scope, from), {}), next = await tx.doc<RelatedReadDocData>("kiln.related-read", pageKey(p.scope, to), {}); if (was.ended !== undefined) { next.ended = was.ended; delete was.ended; } }
    return null;
  });
  return true;
}

/** What a found relation is before anybody decided: a suggestion for each place, or a line at once on the pages that were just added. */
export const asChange = (f: Found, from: string, atOnce: readonly string[] = []): Change => ({ key: f.key, doc: { a: f.a, b: f.b, kind: f.kind, reason: f.reason, quotes: f.quotes, from }, to: (() => { const lines = f.places.filter((x) => atOnce.includes(x)), wants = f.places.filter((x) => !atOnce.includes(x)); return { lines, wants, down: [], state: lines.length > 0 ? ("set" as const) : ("open" as const) }; })() });

/** A relation that stands only in a file, by a person's hand. */
function fromFile(v: View, key: string): RelationDocData | undefined {
  for (const [name, e] of v.pages) if (e.scope === v.scope) for (const l of readRelated(e.text).lines) {
    const other = named(v, l.link); if (!other || other === name || relationKey(v.scope, name, other) !== key) continue;
    const [a, b] = pairOf(name, other), lines = [name, ...(v.pages.get(other)!.scope === v.scope && hasLine(v, v.pages.get(other)!.text, name) ? [other] : [])];
    return { scope: v.scope, a, b, kind: a === name ? l.phrase : otherWay(l.phrase), reason: l.reason, quotes: { a: "", b: "" }, state: "set", lines, wants: [], down: [] };
  }
  return undefined;
}
const DONE: Record<RelationWriting["what"], string> = { found: "linked", accepted: "accepted", "turned-down": "turned", "brought-back": "brought", removed: "removed", undone: "undone" };
const firstWas = (d: RelationDocData): string => { const what = d.last?.what ?? "found", who = nameOf(d.by); return what === "turned-down" ? `${who} has turned this down already` : what === "found" ? "this does not wait for anybody any more" : `${who} has ${what === "brought-back" ? "brought this back" : `${DONE[what]} this`} already`; };

/** One decision of a person on one relation or on several that they saw together. The same key gives the same answer. */
export async function decideRelated(p: Place, key: string, by: string, what: Doing): Promise<Decided | NotDecided> {
  if (what.do !== "undo" && (what.relations.length === 0 || what.relations.length > MOST_AT_ONCE)) return no(`name between 1 and ${MOST_AT_ONCE} relations`);
  await ensureVault(p.vaults[p.scope]);
  return inTurn(p.vaults[p.scope], async () => {
    const v = await follow(p), decision = digestOf(`${p.scope}\n${key}`).slice(0, 24);
    const before = await decidedBefore(p, decision);
    if (before) return before;
    if (what.do === "undo") {
      const docs = [...v.docs].filter(([, d]) => d.last?.decision === what.decision && d.last.what !== "found" && d.last.what !== "undone");
      if (docs.length === 0) return no("this cannot be undone any more: somebody has decided on it since");
      const left = docs.filter(([, d]) => [...d.last!.was.lines, ...d.last!.was.wants].some((n) => !v.pages.has(n) || !placesFor(v, d.a!, d.b!).includes(n)));
      const r = await change(p, v, { decision, what: "undone", by, person: true, summary: `related: undo a decision, by ${by}` }, docs.filter((d) => !left.includes(d)).map(([k, doc]) => ({ key: k, doc, to: doc.last!.was })));
      return { ...r, left: [...r.left, ...left.map(([k]) => ({ relation: k, why: "one of its pages is not there any more, or takes no line" }))] };
    }
    const changes: Change[] = [], left: Left[] = [], seen = new Set<string>();
    for (const { key: k, digest } of what.relations) {
      if (seen.has(k)) continue; seen.add(k);
      const doc = v.docs.get(k) ?? (what.do === "remove" ? fromFile(v, k) : undefined), s = doc && standOf(doc), out = (why: string): void => { left.push({ relation: k, why }); };
      if (!doc || !s) { out("there is no such relation"); continue; }
      const places = v.pages.has(doc.a!) && v.pages.has(doc.b!) ? placesFor(v, doc.a!, doc.b!) : [];
      const free = what.do === "accept" || what.do === "turn-down" ? s.wants : what.do === "bring-back" ? s.down : s.lines;
      if (free.length === 0) { out(s.state === "dropped" ? "a place that it rests on is not there any more" : what.do === "remove" ? "it is on no page any more" : firstWas(doc)); continue; }
      if (digest !== undefined && digest !== digestOfRelation(doc)) { out("it has changed since you saw it: look again"); continue; }
      if (what.do !== "remove" && what.do !== "turn-down") { const may = free.filter((n) => places.includes(n)); if (may.length < free.length) { out("one of its pages is not there any more, or takes no line"); continue; } if (!quotesStand(v, doc)) { out("a place that it rests on is not there any more"); continue; } }
      const lines = what.do === "accept" ? [...s.lines, ...s.wants] : what.do === "remove" ? [] : s.lines, wants = what.do === "bring-back" ? s.down : [], down = what.do === "turn-down" ? [...s.down, ...s.wants] : what.do === "remove" ? places.filter((n) => takesLines(v, n)) : what.do === "bring-back" ? [] : s.down;
      changes.push({ key: k, doc, to: { lines, wants, down, state: lines.length > 0 ? "set" : wants.length > 0 ? "open" : "turned-down" } });
    }
    const done = ({ accept: "accepted", "turn-down": "turned-down", "bring-back": "brought-back", remove: "removed" } as const)[what.do];
    if (changes.length === 0) return { status: "decided", decision, done: [], left, commit: null };
    const r = await change(p, v, { decision, what: done, by, person: true, summary: `related: ${changes.length} ${changes.length === 1 ? "relation" : "relations"} ${what.do === "remove" ? "removed" : "accepted"}, by ${by}` }, changes);
    return { ...r, left: [...left, ...r.left] };
  });
}
