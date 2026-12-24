// r43 T038 (FR-020, FR-024, FR-041, FR-042, research.md R8, R12): what a question about a space may read: the code at one commit, its history, and the space's own pages. Nothing else can be named. Every text passes the secret filter before a
// model gets it, and is saved as it was given, with a number: that number is all a claim can point to. KILN looks for the first places itself, by the question's words, because a small model has little room to search in.
import { existsSync } from "node:fs";
import { readdir } from "node:fs/promises";
import { join, relative, sep } from "node:path";
import type { SourceReader } from "#durable/types.ts";
import { pages } from "#bench/sources.ts";
import type { BenchStore, SourceRow } from "#bench/store.ts";
import { readVaultFile } from "#knowledge/vault.ts";
import { restrictedIn, type Restricted } from "#record/config/restricted.ts";
import { readCorrections, withoutCorrections, type Correction } from "#scan/corrections.ts";
import { git, GitFailure } from "#scan/git.ts";
import { readRawScanFact } from "#scan/pages.ts";
import { withholdSecrets } from "#scan/secrets.ts";
import { withSource } from "#scan/source.ts";
import type { Entry } from "#scan/entries.ts";
import type { DefinitionFact, ImportFact, StructureResult } from "#scan/structure.ts";
import { isTestFile } from "#scan/tests.ts";

const FILE_MAX = 1024 * 1024, LIST_MAX = 100, HITS_MAX = 20, PART = 4000;
class NotThere extends Error { override name = "SourceError"; }

/** Where code and what is known about it are: an explore space, or a factory with the repository it works in (r60, R8). It is only read. */
export interface CodePlace { code: string; exclude: string[]; knowledge: string }
/** One commit of such a place, ready to be read. */
export interface Material {
  commit: string;
  files: ReadonlySet<string>;
  /** Of a file: as it is in the commit. For checking, never for showing. */
  exact(path: string): Promise<string | null>;
  /** With secrets withheld. The lines are the same. */
  text(path: string): Promise<string | null>;
  /** Null: this commit has not been scanned. */
  structure: StructureResult | null;
  definitions: DefinitionFact[];
  imports: ImportFact[];
  /** Another fact of the scan of this commit, by its name. */
  fact<T>(slug: string): Promise<T | null>;
  /** Null: the scan of this commit was made before KILN looked for them. */
  entries: Entry[] | null;
  /** Name to path in the knowledge base. */
  pages(): Promise<Map<string, string>>;
  page(name: string): Promise<string | null>;
  corrections(): Promise<Correction[]>;
  log(words: string[]): Promise<{ commit: string; day: string; subject: string }[]>;
  commitText(id: string): Promise<string | null>;
  grep(words: string[]): Promise<{ file: string; line: number }[]>;
}

export async function materialOf(s: CodePlace, commit: string): Promise<Material> {
  const files = new Set(await withSource(s.code, { commit, exclude: s.exclude, uncommitted: { changed: 0, untracked: 0 } }, async (x) => x.files.map((f) => f.relPath)));
  const fact = async <T>(slug: string): Promise<T | null> => { const t = await readRawScanFact(s.knowledge, commit, slug); return t === undefined ? null : (JSON.parse(t) as T); };
  const [structure, definitions, imports, entries] = await Promise.all([fact<StructureResult>("structure"), fact<DefinitionFact[]>("definitions"), fact<ImportFact[]>("imports"), fact<Entry[]>("entries")]);
  const read = new Map<string, Promise<string | null>>();
  const exact = (path: string): Promise<string | null> => {
    if (!files.has(path)) return Promise.resolve(null); // a set of exact names: "..", links and absolute paths are never in it
    let t = read.get(path);
    if (!t) read.set(path, (t = git(s.code, ["show", "--no-textconv", `${commit}:${path}`]).then((x) => (x.length > FILE_MAX || x.includes("\0") ? null : x))));
    return t;
  };
  const folder = join(s.knowledge, "pages");
  /** r56 (R1): the explorer reads code first, and may run elsewhere: a restricted page is never among its material. */
  let closed: Promise<Restricted> | undefined, looked = 0;
  const pagesOf = async (): Promise<Map<string, string>> => {
    const found = existsSync(folder) ? await readdir(folder, { withFileTypes: true, recursive: true }) : [];
    if (Date.now() - looked > 2000) [closed, looked] = [restrictedIn(s.knowledge), Date.now()]; // one question asks for many pages
    const { paths } = await closed!;
    return new Map(found.filter((e) => e.isFile() && e.name.endsWith(".md")).map((e) => [e.name.slice(0, -3), `pages/${relative(folder, join(e.parentPath, e.name)).split(sep).join("/")}`] as const).filter(([, p]) => !paths.has(p)));
  };
  const none = (e: unknown): string => { if (e instanceof GitFailure && e.reason.startsWith("Command failed")) return ""; throw e; }; // git says nothing and ends with 1: no line has the word
  return {
    commit, files, exact, fact, structure, definitions: definitions ?? [], imports: imports ?? [], entries,
    text: async (path) => { const t = await exact(path); return t === null ? null : withholdSecrets(t, path).text; },
    pages: pagesOf,
    page: async (name) => {
      const path = (await pagesOf()).get(name), text = path === undefined ? undefined : await readVaultFile(s.knowledge, path);
      if (path === undefined || text === undefined) return null;
      const wrong = await readCorrections(s.knowledge, path);
      let body = withoutCorrections(text, wrong).replace(/^---\r?\n[\s\S]*?\r?\n---\r?\n+/, "");
      for (const c of wrong) body = body.replaceAll(c.replaces, "(a person corrected this statement)"); // what a person took back is not material any more
      return withholdSecrets(body).text;
    },
    corrections: () => readCorrections(s.knowledge),
    log: async (words) => {
      const out = await git(s.code, ["log", "-i", "-F", ...words.map((w) => `--grep=${w}`), "-n", "300", "--date=short", "--format=%H%x00%ad%x00%s", commit]);
      return out.split("\n").filter(Boolean).map((l) => { const [id, day, subject] = l.split("\0"); return { commit: id, day, subject: withholdSecrets(subject).text }; });
    },
    commitText: async (id) => {
      if (!/^[0-9a-f]{7,64}$/.test(id)) return null;
      const known = await git(s.code, ["merge-base", "--is-ancestor", id, commit]).then(() => true, () => false);
      if (!known) return null;
      const [head, changed] = await Promise.all([git(s.code, ["show", "-s", "--date=short", "--format=Commit %H, %ad%n%n%B", id]), git(s.code, ["show", "--format=", "--name-status", "-z", "--no-renames", id])]);
      const names = changed.split("\0"), list: string[] = [];
      for (let i = 0; i + 1 < names.length; i += 2) list.push(`${{ A: "added", D: "removed" }[names[i]] ?? "changed"} ${names[i + 1]}`);
      // Who wrote it is left out: an answer is about code, not about people.
      const told = head.split("\n").filter((l) => !/^\s*[\w-]+-by:/i.test(l)).join("\n").trim(), left = (l: string): boolean => s.exclude.every((x) => !l.split(" ").slice(1).join(" ").startsWith(x));
      return withholdSecrets(`${told}\n\nFiles:\n${list.filter(left).slice(0, 100).join("\n")}`).text;
    },
    grep: async (words) => {
      const out = await git(s.code, ["grep", "-I", "-n", "-i", "-F", "-z", ...words.flatMap((w) => ["-e", w]), commit]).catch(none), hits: { file: string; line: number }[] = [];
      for (const m of out.matchAll(/^([^\0\n]+)\0(\d+)[\0:]/gm)) { const file = m[1].slice(commit.length + 1); if (files.has(file)) hits.push({ file, line: Number(m[2]) }); }
      return hits;
    },
  };
}

// ── the numbered texts ───────────────────────────────────────────────────────────────────────────────────────

export interface Keeping { store: BenchStore; sessionId: string }
interface Text { type: "code" | "page" | "commit" | "correction"; name: string; text: string; first: number; commit?: string; about?: string }
/** Saves the text as it is given, and returns what the model sees. */
export function give(k: Keeping, t: Text): string {
  const last = t.first + t.text.replace(/\n$/, "").split("\n").length - 1, ref = `${t.name}, lines ${t.first}-${last}`;
  const row = k.store.addSource({ sessionId: k.sessionId, type: t.type, ref, ...(t.commit ? { commit: t.commit } : {}), text: t.text });
  const n = k.store.sources(k.sessionId).findIndex((s) => s.id === row.id) + 1;
  return `[S${n}] ${ref}${t.about ? ` (${t.about})` : ""}\n<material>\n${t.text.replaceAll("</material", "<\\/material")}\n</material>`;
}
/** What a saved text is: its name without the kind, and the line it begins at. */
export function whatIs(row: SourceRow): { name: string; first: number } {
  const m = /^\w+:([\s\S]*), lines (\d+)-\d+$/.exec(row.ref)!;
  return { name: m[1], first: Number(m[2]) };
}
const correctionText = (c: Correction): Text => ({ type: "correction", name: `correction:${c.id}`, text: withholdSecrets(c.text).text, first: 1, about: `a correction by ${c.by}, which counts for more than the code or a page; in place of "${withholdSecrets(c.replaces).text}"` });

// ── the first places ─────────────────────────────────────────────────────────────────────────────────────────

const SMALL = new Set("a about after all also an and any are as at be been before but by can code could did do does every file files find for from get gets give go goes had happen happens has have how if in into is it its kiln made make many may me most much my need no not of on one only or other our out over project repository run set should show so some such tell than that the their them then there these they this those through to too up us use used uses using very was way we were what when where whether which while who whose why will with work works would you your".split(" "));
/** The question's words that say something, each cut to its stem, so that "discounts" finds "discount". */
export function wordsOf(question: string): string[] {
  const all = question.split(/[^\p{L}\p{N}_]+/u).flatMap((w) => [w, ...w.split(/_|(?<=[a-z0-9])(?=[A-Z])/)]).map((w) => w.toLowerCase()).filter((w) => w.length > 2 && !SMALL.has(w));
  return [...new Set(all.map((w) => (w.includes("_") || w.length < 5 ? w : w.replace(/(?:ings?|ed|es|s)$/, "")).slice(0, 40)).filter((w) => w.length > 2 && !SMALL.has(w)))].slice(0, 12);
}
const has = (text: string, words: string[]): string[] => { const low = text.toLowerCase(); return words.filter((w) => low.includes(w)); };

/** Corrections that share a word with the question. They are given first, and shown with the answer whatever the model makes of them. */
export const correctionsFor = (all: Correction[], question: string): Correction[] => {
  const words = wordsOf(question);
  return all.map((c) => ({ c, n: has(`${c.text} ${c.replaces}`, words).length })).filter((x) => x.n >= Math.min(2, words.length) && x.n > 0).sort((x, y) => y.n - x.n).slice(0, 5).map((x) => x.c);
};

/** The best places for the question, in at most `chars` characters, as the model gets them. */
export async function firstPlaces(m: Material, k: Keeping, question: string, chars: number): Promise<string[]> {
  const words = wordsOf(question), out: string[] = [];
  if (words.length === 0) return out;
  let left = chars;
  const add = (t: Text): boolean => { if (t.text.length > left) return false; left -= t.text.length + 80; out.push(give(k, t)); return true; };
  for (const c of correctionsFor(await m.corrections(), question)) add(correctionText(c));

  const byWord = await Promise.all(words.map(async (w) => ({ w, hits: await m.grep([w]) })));
  const weight = new Map(byWord.map(({ w, hits }) => [w, Math.log(1 + m.files.size / (1 + new Set(hits.map((h) => h.file)).size))]));
  const sum = (ws: Iterable<string>): number => [...ws].reduce((n, w) => n + (weight.get(w) ?? 0), 0);

  // Pages: what a person kept counts for more than what the scan wrote.
  const named = [...(await m.pages())], texts = await Promise.all(named.map(async ([name, path]) => ({ name, path, text: (await m.page(name)) ?? "" })));
  const best = texts.map((p) => ({ ...p, score: sum(has(`${p.name}\n${p.text}`, words)) * (p.path.startsWith("pages/answers/") ? 1.5 : /\/(Scan report|Hot spots|Architecture map|Dependencies|profile)/.test(p.path) || p.text.includes("No model has described this module") ? 0.3 : 1) + sum(has(p.name, words)) })).filter((p) => p.score > 0).sort((a, b) => b.score - a.score).slice(0, 2);
  for (const p of best.filter((x) => x.score >= sum(words) / 3)) {
    const [w] = windowsOf(p.text.split("\n"), words, sum, [], 14);
    if (w) add({ type: "page", name: `factory:${p.name}`, text: w.text.slice(0, Math.floor(chars / 6)), first: w.first, about: "a page about this code" });
  }

  const inFile = new Map<string, Set<string>>();
  for (const { w, hits } of byWord) for (const h of hits) inFile.set(h.file, (inFile.get(h.file) ?? new Set()).add(w));
  const defs = Map.groupBy(m.definitions, (d) => d.file);
  // Coarse first, by the words anywhere in a file; then the files are read, and what counts is how much of the question stands together in one place. A long file has every word somewhere.
  const kindOf = (file: string): number => (isTestFile(file) ? 0.5 : /\.(json|lock|csv|svg|html|css)$/i.test(file) ? 0.4 : /\.(txt|rst|md)$/i.test(file) ? 0.7 : 1), byName = (file: string): number => sum(has(file.split("/").at(-1)!, words)) * 0.6 + sum(has(file, words)) * 0.2;
  const coarse = [...inFile].map(([file, ws]) => ({ file, score: (sum(ws) + sum(new Set((defs.get(file) ?? []).flatMap((d) => has(d.name, words)))) * 0.5 + byName(file)) * kindOf(file) })).sort((a, b) => b.score - a.score || (a.file < b.file ? -1 : 1)).slice(0, 40);
  const windows = (await Promise.all(coarse.map(async ({ file }) => {
    const text = await m.text(file);
    return text === null ? [] : windowsOf(text.split("\n"), words, sum, defs.get(file) ?? [], 30).map((w, i) => ({ ...w, file, score: (w.score + byName(file)) * kindOf(file) * (i === 0 ? 1 : 0.8) }));
  }))).flat().sort((a, b) => b.score - a.score || (a.file < b.file ? -1 : 1));
  let places = 0;
  for (const w of windows) {
    if (places === 8 || left < 300) break;
    const most = chars / 4, cut = w.text.length <= most ? w.text : w.text.slice(0, w.text.lastIndexOf("\n", most));
    if (cut !== "" && add({ type: "code", name: `code:${w.file}`, text: cut, first: w.first, commit: m.commit })) places++;
  }
  if (/\b(why|since|histor|introduc|used to|no longer|last changed)/i.test(question)) {
    const found = (await m.log(words)).map((c) => ({ ...c, n: has(c.subject, words).length, score: sum(has(c.subject, words)) })).filter((c) => c.n >= Math.min(2, words.length)).sort((a, b) => b.score - a.score).slice(0, 2);
    for (const c of found) { const t = await m.commitText(c.commit); if (t !== null) add({ type: "commit", name: `commit:${c.commit}`, text: t.slice(0, 900), first: 1, commit: c.commit }); }
  }
  return out;
}

/** The two parts of a text that have most of the words together: a whole definition where there is one, else the lines around. */
function windowsOf(lines: string[], words: string[], sum: (w: Iterable<string>) => number, defs: { name: string; line: number; endLine: number }[], most: number): { text: string; first: number; score: number }[] {
  const found = lines.map((l) => has(l, words)), at = found.flatMap((f, i) => (f.length > 0 ? [i] : []));
  if (at.length === 0) return [];
  const spans = [
    ...defs.filter((d) => d.endLine - d.line < most * 2).map((d) => ({ from: Math.max(0, d.line - 1 - (/^\s*(\/\/|#|\*|\/\*)/.test(lines[d.line - 2] ?? "") ? 3 : 0)), to: Math.min(d.endLine, d.line - 1 + most), bonus: sum(has(d.name, words)) * 0.5 + 0.1 })),
    ...at.slice(0, 400).map((i) => ({ from: Math.max(0, i - 4), to: Math.min(lines.length, i + Math.floor(most / 2)), bonus: 0 })),
  ].map((s) => ({ ...s, score: sum(new Set(found.slice(s.from, s.to).flat())) + s.bonus + Math.max(0, ...found.slice(s.from, s.to).map((f) => sum(f))) * 0.5 })).sort((a, b) => b.score - a.score || (a.to - a.from) - (b.to - b.from) || a.from - b.from); // words in one line say more than words far apart
  const [first] = spans, second = spans.find((s) => s.from >= first.to || s.to <= first.from);
  return [first, ...(second && second.score >= first.score * 0.7 ? [second] : [])].map((s) => ({ text: lines.slice(s.from, s.to).join("\n"), first: s.from + 1, score: s.score }));
}

// ── what the model can ask for ───────────────────────────────────────────────────────────────────────────────

/** `asked`: what this session has called for, and how often. `over`: it has read as much as a question may take. */
export function readerOf(m: Material, k: Keeping, o: { asked?: Map<string, number>; over?: boolean } = {}): SourceReader {
  const names = async (scope: unknown): Promise<string[]> => {
    if (scope === "code") return [...m.files].map((f) => `code:${f}`);
    if (scope === "factory") return [...(await m.pages()).keys()].sort().map((n) => `factory:${n}`);
    if (scope === "history") return (await m.log([])).map((c) => `commit:${c.commit.slice(0, 12)} ${c.day} ${c.subject}`);
    throw new NotThere(`there is no scope "${String(scope)}" here: use code, history or factory`);
  };
  const run = async (tool: string, a: Record<string, unknown>): Promise<string> => {
    if (tool === "list-sources") {
      const prefix = typeof a.prefix === "string" ? a.prefix : "", found = (await names(a.scope)).filter((n) => n.startsWith(prefix) || n.slice(n.indexOf(":") + 1).startsWith(prefix));
      if (found.length === 0) return `nothing here${prefix ? " begins with that" : ""}`;
      return found.slice(0, LIST_MAX).join("\n") + (found.length > LIST_MAX ? `\n… and ${found.length - LIST_MAX} more: use a prefix or search-sources` : "");
    }
    if (tool === "search-sources") {
      const words = [...new Set(String(a.query ?? "").toLowerCase().split(/\s+/).filter(Boolean))].slice(0, 10);
      if (words.length === 0) throw new NotThere("say what to search for");
      const hits: { n: number; line: string }[] = [];
      if (a.scope === "history") for (const c of await m.log(words)) hits.push({ n: has(c.subject, words).length, line: `commit:${c.commit.slice(0, 12)} ${c.day} ${c.subject}` });
      else if (a.scope === "code") {
        const count = new Map<string, { file: string; line: number; n: number }>();
        for (const w of words) for (const h of await m.grep([w])) { const key = `${h.line} ${h.file}`, old = count.get(key); if (old) old.n++; else count.set(key, { ...h, n: 1 }); }
        for (const h of [...count.values()].sort((x, y) => y.n - x.n || Number(isTestFile(x.file)) - Number(isTestFile(y.file))).slice(0, HITS_MAX * 2)) {
          const l = (await m.text(h.file))?.split("\n")[h.line - 1]; // as it may be shown: the line that was searched can hold a secret
          if (l !== undefined && has(l, words).length > 0) hits.push({ n: h.n, line: `code:${h.file} line ${h.line}: ${l.trim().slice(0, 160)}` });
        }
      } else for (const ref of await names(a.scope)) for (const [i, l] of ((await m.page(ref.slice(8))) ?? "").split("\n").entries()) { const n = has(l, words).length; if (n > 0) hits.push({ n, line: `${ref} line ${i + 1}: ${l.trim().slice(0, 160)}` }); }
      if (hits.length === 0) return "no line contains any of these words";
      hits.sort((x, y) => y.n - x.n);
      return `${hits.slice(0, HITS_MAX).map((h) => h.line).join("\n")}${hits.length > HITS_MAX ? "\n… and more lines" : ""}\n(read-source a name before you cite it)`;
    }
    if (tool !== "read-source") throw new NotThere("there is no such tool");
    const ref = String(a.ref ?? "").trim(), i = ref.indexOf(":"), kind = ref.slice(0, i), name = ref.slice(i + 1).split(kind === "commit" ? " " : "\0")[0];
    const text = kind === "code" ? await m.text(name) : kind === "factory" ? await m.page(name) : kind === "commit" ? await m.commitText(name) : null;
    if (text === null) throw new NotThere(kind === "code" && m.files.has(name) ? `${ref} is not text, or too large` : `there is no ${ref}: use a name from list-sources or search-sources`);
    const parts = pages(text, PART), page = a.page === undefined ? 1 : Number(a.page);
    if (!Number.isInteger(page) || page < 1 || page > parts.length) throw new NotThere(`${ref} has ${parts.length} page${parts.length === 1 ? "" : "s"}`);
    const p = parts[page - 1];
    return give(k, { type: kind === "code" ? "code" : kind === "factory" ? "page" : "commit", name: `${kind}:${name}`, text: p.text, first: p.first, ...(kind === "code" ? { commit: m.commit } : {}), ...(parts.length > 1 ? { about: `page ${page} of ${parts.length}` } : {}) });
  };
  return {
    async call(tool, args, signal) {
      if (o.over) return { content: "You have read as much as one question may take. Answer now, with the JSON object only, from what you have read.", isError: true };
      const same = `${tool} ${JSON.stringify(Object.entries(args).sort())}`, times = (o.asked?.get(same) ?? 0) + 1;
      o.asked?.set(same, times);
      if (times > 2) return { content: `You have asked for exactly this ${times - 1} times, and it does not change. Read something else, such as its next page, or answer with what you have.`, isError: true };
      try {
        return { content: await run(tool, args), isError: false };
      } catch (e) {
        if (signal.aborted) throw e;
        const why = e instanceof NotThere ? e.message : "it could not be read";
        k.store.addRefusal(k.sessionId, `${tool} ${String(args.ref ?? args.query ?? args.scope ?? "")}`.trim(), why);
        return { content: `${tool}: ${why}`, isError: true };
      }
    },
  };
}
