// r59 T017 (FR-010–FR-012, FR-015, research.md R3, R4): the working draft — a markdown file only its owner can read, open in any editor — and what KILN knows about it. The file is the person's: it is
// read again before anything is done with it, and a text KILN has not read is never written over.
import { chmodSync, existsSync, lstatSync, mkdirSync, readdirSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { basename, dirname, join } from "node:path";
import { partOf, type Part } from "#durable/concept/documents.ts";
import { changeBlock, parseBlocks, pictureText, sameWords, writeIds, type Block } from "#knowledge/concepts/blocks.ts";
import { OUTLINE } from "#knowledge/concepts/outline.ts";
import { joinDraft, type ConceptPage } from "#knowledge/concepts/page.ts";
import { sha256, type BenchStore, type ConceptDraft, type ConceptSuggestion } from "../store.ts";
import { reconcile, type Idea, type Shown } from "./ideas.ts";

export class DraftError extends Error { override name = "DraftError"; }
export interface Author { store: BenchStore; /** The person's name, as their ideas are marked with it. */ owner: string }
/** r60: what a draft's page says of itself beside its text. */
export interface About { /** An as-is draft: the commit that was read. */ commit?: string; /** The as-is page it means to change. */ departsFrom?: string; /** About how the product feels to use. */ experience?: true }
export interface OpenDraft { about: About; draft: ConceptDraft; text: string; ideas: Idea[]; suggestions: ConceptSuggestion[] }

export const draftPath = (store: BenchStore, d: Pick<ConceptDraft, "path">): string => join(store.dir, d.path);
const ideaDigest = (i: Pick<Idea, "text">): string => sha256(sameWords(i.text));
/** What a suggestion was made for: these ideas, in these words. */
export const basisOf = (ideas: Idea[], ids: string[]): Record<string, string> => Object.fromEntries(ideas.filter((i) => ids.includes(i.id) && !i.removed).map((i) => [i.id, ideaDigest(i)]));
export const stillFits = (s: Pick<ConceptSuggestion, "basis">, ideas: Idea[]): boolean => Object.entries(s.basis).every(([id, digest]) => ideas.some((i) => i.id === id && !i.removed && ideaDigest(i) === digest));

function put(path: string, text: string): void {
  writeFileSync(path, text, { mode: 0o600 });
  chmodSync(path, 0o600);
}
/** `<file>.<digest of the text it replaces>.next`: written before the store hears of the change, moved into place after. */
const waiting = (path: string): { file: string; replaces: string }[] => readdirSync(dirname(path)).flatMap((n) => { const m = n.startsWith(`${basename(path)}.`) ? /\.([0-9a-f]{64})\.next$/.exec(n) : null; return m ? [{ file: join(dirname(path), n), replaces: m[1] }] : []; });

const ABOUT = (id: string): string => `concept-about:${id}`;
export const aboutDraft = (store: BenchStore, id: string): About => JSON.parse(store.setting(ABOUT(id)) ?? "{}") as About;
export const setAbout = (store: BenchStore, id: string, about: About): void => store.setSetting(ABOUT(id), JSON.stringify({ ...aboutDraft(store, id), ...about }));

/** The draft as it is now: the person's edits since the last time are taken in, and suggestions made for words that have changed are marked outdated. */
export function readDraft(a: Author, id: string): OpenDraft {
  let draft = a.store.conceptDraft(id);
  if (!draft) throw new DraftError(`there is no draft ${id}`);
  const path = draftPath(a.store, draft);
  if (!existsSync(path) || !lstatSync(path).isFile()) throw new DraftError(`the draft's file is gone: ${path}. Put it back, or give the draft up with: kiln concept drop ${draft.name} --draft`);
  for (const w of waiting(path)) { // a change that was cut off: finish it if the store knows it and nobody has written since
    if (sha256(readFileSync(w.file, "utf8")) === draft.digest && sha256(readFileSync(path, "utf8")) === w.replaces) renameSync(w.file, path);
    else rmSync(w.file);
  }
  const text = readFileSync(path, "utf8");
  let ideas = a.store.ideas(id);
  if (sha256(text) !== draft.digest) {
    const shown: Shown[] = a.store.conceptSuggestions(id).flatMap((s) => [{ text: s.text, citations: s.citations, assumption: s.assumption, yours: s.yours, ...(s.code ? { code: s.code } : {}) }, ...s.paragraphs.map((p) => ({ text: p.text, citations: [], assumption: false }))]).filter((s) => s.text !== "");
    const r = reconcile(text, ideas, draft.lastIdea, a.owner, shown);
    change(a, draft, text, r.markdown, r.ideas, r.lastIdea);
    ideas = r.ideas;
    draft = a.store.conceptDraft(id)!;
  }
  const outdated = a.store.conceptSuggestions(id, "open").filter((s) => !stillFits(s, ideas)).map((s) => s.n);
  if (outdated.length > 0) a.store.setConceptSuggestions(id, outdated, "outdated");
  return { about: aboutDraft(a.store, id), draft, text: readFileSync(path, "utf8"), ideas, suggestions: a.store.conceptSuggestions(id, "open") };
}

/** Changes the file and what is known about it, together. `read` is the text this change was made from: if the file says something else by now, nothing is changed. */
export function change(a: Author, draft: ConceptDraft, read: string, next: string, ideas: Idea[], lastIdea: number, answered: { n: number; state: ConceptSuggestion["state"] }[] = []): void {
  const path = draftPath(a.store, draft);
  const before = sha256(read);
  const unchanged = (): void => { if (sha256(readFileSync(path, "utf8")) !== before) throw new DraftError(`${path} was changed in another program just now: nothing was done. Try again`); };
  unchanged();
  if (next === read) { a.store.saveIdeas(draft.id, before, lastIdea, ideas, answered); return; }
  const file = `${path}.${before}.next`;
  put(file, next);
  a.store.saveIdeas(draft.id, sha256(next), lastIdea, ideas, answered);
  unchanged();
  renameSync(file, path);
}

const titled = (name: string): string => name.charAt(0).toUpperCase() + name.slice(1).replaceAll("-", " ");
export interface Beginning {
  /** The version in force, to work on the next one. */
  page?: ConceptPage;
  /** The person's own words: a private note. */
  text?: string;
  /** The note was not written by them: what it holds is marked as brought in from there. */
  importedFrom?: string;
  /** r60. */
  about?: About;
  /** A vision whose page is to hold the brief too. */
  also?: Part[];
}
/** Begins a draft, or finds the one that is open: there is one at a time for each concept. */
export function startDraft(a: Author, factoryId: string, name: string, from: Beginning = {}): { draft: OpenDraft; resumed: boolean } {
  const open = a.store.openConcept(factoryId, name);
  if (open && from.also && from.also.length > open.also.length) a.store.setConceptAlso(open.id, from.also);
  if (open && existsSync(draftPath(a.store, open))) return { draft: readDraft(a, open.id), resumed: true };
  mkdirSync(join(a.store.dir, "concepts"), { recursive: true, mode: 0o700 });
  const part = partOf(name);
  const made = open ?? a.store.addConceptDraft({ factoryId, part, name, baseVersion: from.page?.version ?? 0, lastIdea: from.page?.lastIdea ?? 0, also: from.also ?? [], path: (id) => `concepts/${name}-${id}.md` });
  const own = from.text?.trim();
  const text = from.page ? joinDraft(from.page) : own && /^#\s/m.test(own) ? `${own}\n` : `# ${OUTLINE[part].title || titled(name)}\n${own ? `\n${own}\n` : ""}`;
  const path = draftPath(a.store, made);
  if (from.page) {
    const words = new Map(parseBlocks(text).blocks.map((b) => [b.id, b]));
    a.store.saveIdeas(made.id, sha256(text), from.page.lastIdea, from.page.ideas.flatMap((i) => { const b = words.get(i.id); return b ? [{ ...i, text: b.text, section: b.section, removed: false }] : []; }));
  }
  const { page } = from, about: About = { ...(page?.commit ? { commit: page.commit } : {}), ...(page?.departsFrom ? { departsFrom: page.departsFrom } : {}), ...(page?.experience ? { experience: page.experience } : {}), ...from.about };
  if (Object.keys(about).length > 0) setAbout(a.store, made.id, about);
  put(path, text);
  const read = readDraft(a, made.id);
  if (!from.importedFrom) return { draft: read, resumed: false };
  a.store.saveIdeas(made.id, read.draft.digest, read.draft.lastIdea, read.ideas.map((i) => ({ ...i, origins: [{ kind: "imported", by: a.owner, file: from.importedFrom }], wording: { by: from.importedFrom!, acceptedBy: a.owner } })));
  return { draft: readDraft(a, made.id), resumed: false };
}
/** Two people, or two drafts, worked on one concept. Its author has seen how this one differs from the version now in force and goes on from there. Numbers given out here since are given out again,
 * after those of that version: a link to an idea never comes to mean another. */
export function continueFrom(a: Author, id: string, inForce: { version: number; lastIdea: number }, madeFrom: { lastIdea: number }): void {
  const o = readDraft(a, id);
  let last = Math.max(inForce.lastIdea, madeFrom.lastIdea);
  const renamed = new Map(o.ideas.filter((i) => Number(i.id.slice(1)) > madeFrom.lastIdea).map((i) => [i.id, `i${++last}`]));
  const ids = new Map<Block, string | null>(parseBlocks(o.text).blocks.flatMap((b) => (b.id && renamed.has(b.id) ? [[b, renamed.get(b.id)!] as [Block, string]] : [])));
  a.store.setConceptSuggestions(id, o.suggestions.filter((s) => Object.keys(s.basis).some((i) => renamed.has(i))).map((s) => s.n), "outdated");
  change(a, o.draft, o.text, writeIds(o.text, ids), o.ideas.map((i) => ({ ...i, id: renamed.get(i.id) ?? i.id })), last);
  a.store.setConceptBase(id, inForce.version);
}
export function giveUp(a: Author, id: string): void { a.store.setConceptState(id, "dropped"); }
/** r60 (FR-052): the whole text, from the person who read `read`. A draft that says something else by now is left as it is: null. */
export function rewriteDraft(a: Author, id: string, read: string, text: string): OpenDraft | null {
  const o = readDraft(a, id);
  if (o.text !== read) return null;
  const next = `${text.replace(/\r\n/g, "\n").trimEnd()}\n`, r = reconcile(next, o.ideas, o.draft.lastIdea, a.owner);
  change(a, o.draft, o.text, r.markdown, r.ideas, r.lastIdea);
  return readDraft(a, id);
}
/** r60 (FR-041): a picture edited as text: its source, its sentence, or both. */
export function rewritePicture(a: Author, id: string, ideaId: string, source: string, sentence: string): OpenDraft {
  const o = readDraft(a, id), old = parseBlocks(o.text).blocks.find((b) => b.id === ideaId)?.picture;
  if (!old) throw new DraftError(`there is no picture ${ideaId} in this draft`);
  if (/^\s*(?:```|~~~)/m.test(source)) throw new DraftError("a line of the source cannot begin with ```: it would end the picture");
  const r = reconcile(changeBlock(o.text, ideaId, pictureText(old.fence, source.replace(/\r\n/g, "\n"), sentence)), o.ideas, o.draft.lastIdea, a.owner);
  change(a, o.draft, o.text, r.markdown, r.ideas, r.lastIdea);
  return readDraft(a, id);
}
/** r60 (FR-023, R9): a person says what is right in place of one sentence. The sentence it replaces stays with theirs, so the same one is not offered again. */
export function correctIdea(a: Author, id: string, ideaId: string, text: string): OpenDraft {
  const o = readDraft(a, id);
  if (!o.ideas.some((i) => i.id === ideaId && !i.removed)) throw new DraftError(`there is no idea ${ideaId} in this draft`);
  const words = text.replace(/\s+/g, " ").trim();
  if (words === "") throw new DraftError("say what is right");
  const r = reconcile(changeBlock(o.text, ideaId, words), o.ideas, o.draft.lastIdea, a.owner);
  change(a, o.draft, o.text, r.markdown, r.ideas, r.lastIdea);
  return readDraft(a, id);
}
