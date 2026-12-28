// r66 T021 (FR-013, research R7): what one of two features changed or took away and the other one newly uses. It is found by reading, as the map of a project is; nothing is run. A place to look at, and not a fault.
import { codeLanguageOf } from "./languages.ts";
import { readerFor, READERS } from "./lang/index.ts";
import { readManifests } from "./lang/manifests.ts";
import { folderOf, nameOf, type CodeIndex, type FileFacts } from "./lang/reader.ts";
import { MAX_CODE } from "./structure.ts";

/** One feature: the files it changed, as they were and as they are. Null: the file is not there. */
export interface Touched { files: string[]; before(path: string): Promise<string | null>; after(path: string): Promise<string | null> }
export interface Touch { name: string; /** Which of the two changed it: 0 or 1. The other one uses it. */ by: 0 | 1; at: { file: string; line: number }; gone: boolean; used: { file: string; line: number } }
export const MOST_PLACES = 10;
/** More files than this are not read for their imports. */
const MOST_FILES = 20_000;
const lastOf = (name: string): string => name.split(/\.|::/).filter(Boolean).at(-1) ?? name;
const factsOf = (path: string, text: string | null): FileFacts | null => { const r = readerFor(path); if (!r || text === null || text.length > MAX_CODE || text.includes("\0")) return null; try { return r.read(path, text); } catch { return null; } };

interface Changed { name: string; file: string; line: number; gone: boolean }
async function changedIn(t: Touched): Promise<Changed[]> {
  const out: Changed[] = [];
  for (const file of t.files) {
    const was = await t.before(file), is = await t.after(file), old = factsOf(file, was), now = factsOf(file, is) ?? { definitions: [] }; if (!old) continue;
    const body = (text: string, d: { line: number; endLine: number }): string => text.split("\n").slice(d.line - 1, d.endLine).map((l) => l.trim()).filter(Boolean).join("\n");
    for (const d of old.definitions) {
      const same = now.definitions.filter((x) => x.name === d.name); if (same.some((x) => body(is!, x) === body(was!, d))) continue;
      // what holds others, as a class does, counts only where nothing in it is named itself: its method is the place to look at
      if (same.length > 0 && old.definitions.some((x) => x !== d && x.line > d.line && x.endLine <= d.endLine && !now.definitions.some((y) => y.name === x.name && body(is!, y) === body(was!, x)))) continue;
      if (!out.some((x) => x.file === file && x.name === d.name)) out.push({ name: d.name, file, line: same[0]?.line ?? d.line, gone: same.length === 0 });
    }
  }
  return out;
}
interface Used { name: string; file: string; line: number }
/** Names that a file calls or takes in now, and did not before. */
async function newIn(t: Touched, names: ReadonlySet<string>): Promise<Used[]> {
  const out: Used[] = [], of = (f: FileFacts | null): Used[] => !f ? [] : [...f.calls.map((c) => ({ name: lastOf(c.name), file: "", line: c.line })), ...f.imports.flatMap((i) => (i.names ?? []).map((n) => ({ name: n, file: "", line: i.line })))];
  for (const file of t.files) {
    const now = of(factsOf(file, await t.after(file))).filter((u) => names.has(u.name)); if (now.length === 0) continue; const was = new Set(of(factsOf(file, await t.before(file))).map((u) => u.name));
    for (const u of now) if (!was.has(u.name) && !out.some((x) => x.file === file && x.name === u.name)) out.push({ ...u, file });
  }
  return out;
}

/** `both`: the project as it is with both, for the way from a use to where the thing stands. `said`: what a failing command said; a place that it names comes first. */
export async function touches(two: [Touched, Touched], both: { files: string[]; text(path: string): Promise<string | null> }, said = ""): Promise<Touch[]> {
  const pairs: { c: Changed; u: Used; by: 0 | 1 }[] = [];
  for (const by of [0, 1] as const) { const changed = await changedIn(two[by]), used = changed.length === 0 ? [] : await newIn(two[1 - by]!, new Set(changed.map((c) => c.name))); for (const u of used) for (const c of changed) if (c.name === u.name) pairs.push({ c, u, by }); }
  if (pairs.length === 0) return [];

  // a file that one of them took away is where it was: whoever uses it still names it
  const gone = new Map<string, string>(); for (const t of two) for (const f of t.files) if ((await t.after(f)) === null) { const text = await t.before(f); if (text !== null) gone.set(f, text); }
  const files = new Set([...both.files, ...gone.keys()]), text = async (p: string): Promise<string | null> => (files.has(p) ? gone.get(p) ?? both.text(p) : null), kinds = new Set(pairs.map((p) => readerFor(p.u.file)));
  const code = [...files].filter((p) => codeLanguageOf(p) !== null && kinds.has(readerFor(p))), folders = new Set<string>([""]); for (const p of files) for (let f = folderOf(p); f !== "" && !folders.has(f); f = folderOf(f)) folders.add(f);
  const facts = new Map<string, FileFacts>(); if (code.length <= MOST_FILES) for (const p of code) { const f = factsOf(p, await text(p)); if (f) facts.set(p, f); }
  const index: CodeIndex = { files, folders, packages: (await readManifests([...files], text)).packages, facts, text }, ways = new Map(await Promise.all(READERS.filter((r) => kinds.has(r)).map(async (r) => [r, await r.resolver(index)] as const)));
  const reaches = (from: string, to: string, through = 0): boolean => {
    if (from === to) return true; const r = readerFor(from), f = facts.get(from), way = r && ways.get(r); if (!f || !way || readerFor(to) !== r) return false;
    // files of one Go package, or of one C# namespace, use each other without a word
    if (r.languages[0] === "Go" && folderOf(from) === folderOf(to)) return true; if (r.languages[0] === "C#" && f.declares.some((d) => facts.get(to)?.declares.includes(d))) return true;
    return f.imports.some((i) => way(i, from).some((x) => ("file" in x ? x.file === to || (through < 3 && /^(?:index|mod|lib|__init__)\./.test(nameOf(x.file)) && x.file !== from && reaches(x.file, to, through + 1)) : "folder" in x && x.folder === folderOf(to))));
  };
  const names = (f: string): boolean => said.includes(nameOf(f)), rank = (p: { c: Changed; u: Used }): number => (names(p.u.file) ? 0 : 2) + (names(p.c.file) || said.includes(p.c.name) ? 0 : 1);
  return pairs.filter((p) => reaches(p.u.file, p.c.file)).map((p, n) => ({ p, n })).sort((a, b) => rank(a.p) - rank(b.p) || a.n - b.n).slice(0, MOST_PLACES).map(({ p }) => ({ name: p.c.name, by: p.by, at: { file: p.c.file, line: p.c.line }, gone: p.c.gone, used: { file: p.u.file, line: p.u.line } }));
}
