// Pass 2 — Structure (r30, BROWN-11, spec.md FR-021): the modules, what uses what, entry points, public interfaces, config/schema/migration
// files, and third-party packages with their licences. No model, no network.
// r43 T017 (FR-011, FR-013, research.md R3): six languages, modules by declared package or by folder, a file and a line for every dependency, and a list of what could not be told.
import { findEntries, type Entry } from "./entries.ts";
import { READERS, readerFor } from "./lang/index.ts";
import { readManifests, type Ecosystem, type Manifests, type Package } from "./lang/manifests.ts";
import { folderOf, joined, nameOf, normal, under, type CodeIndex, type Definition, type FileFacts } from "./lang/reader.ts";
import { looksGenerated, looksVendored } from "./kilnignore.ts";
import { codeLanguageOf } from "./languages.ts";
import { onDisk, type Reader } from "./source.ts";
import { isKnownSystem, servicesIn, type ExternalUse, type Service } from "./systems.ts";
import { isTestFile, type TestUse } from "./tests.ts";
import type { WalkEntry } from "./walk.ts";

export interface Dependency {
  /** The `id` of the module that is used. */
  module: string;
  evidence: { file: string; line: number };
  /** Only test files use it: it says nothing about how the program itself is built. */
  testsOnly?: true;
}
/** Fields marked r43 are absent in facts of earlier scans. Read them with `moduleId`, `moduleRoot` and `dependencyIds`. */
export interface ModuleStructure {
  /** r43: unique, and safe as a page name. */
  id?: string;
  name: string;
  /** r43: the folder it is, "" for the whole repository. */
  root?: string;
  /** r43: the manifest that declares it, or "folder". */
  declaredBy?: string;
  /** r43: the language most of its files are in. */
  language?: string | null;
  files: string[];
  entryPoints: string[];
  dependsOn: (string | Dependency)[];
}
export const moduleId = (m: Pick<ModuleStructure, "id" | "name">): string => m.id ?? m.name;
export const moduleRoot = (m: Pick<ModuleStructure, "root" | "name">): string => m.root ?? m.name;
export const dependencyIds = (m: Pick<ModuleStructure, "dependsOn">): string[] => m.dependsOn.map((d) => (typeof d === "string" ? d : d.module));

export interface Interface {
  kind: "cli" | "api" | "export";
  name: string;
  location: string;
}
export interface ThirdPartyDependency {
  name: string;
  version: string;
  license: string | null;
  ecosystem?: Ecosystem;
  file?: string;
  line?: number;
}
export interface Unresolved {
  file: string;
  line: number;
  name: string;
  why: string;
}
export interface StructureResult {
  modules: ModuleStructure[];
  dependencyGraph: Record<string, string[]>;
  interfaces: Interface[];
  configFiles: string[];
  schemaFiles: string[];
  migrationFiles: string[];
  thirdPartyDependencies: ThirdPartyDependency[];
  /** r43: names of something in this repository that lead nowhere, or to several places. */
  unresolved?: Unresolved[];
  /** r43: files with code that no reader read, counted by language. */
  notParsed?: Record<string, number>;
  /** r43: files that a reader should have read, manifests included, with the reason. */
  unreadable?: { file: string; why: string }[];
  /** r43: folders with prepared data for tests, and copies of other people's code. Their files are no part of the map. */
  leftOut?: { path: string; why: string }[];
  /** r43: the first place where a module imports the client of a data store or an outside system. */
  externalUses?: ExternalUse[];
  /** r43: what compose files start beside the code. */
  services?: Service[];
  /** r43: the modules that each test file imports. */
  testUses?: TestUse[];
}
export type DefinitionFact = Definition & { file: string; module: string };
/** r43 T039: where one import leads inside this repository. With it, a call can be followed to its definition without a model. */
export interface ImportFact { file: string; line: number; name: string; names?: string[]; files: string[]; folders: string[] }

/** Longer files, and files with longer lines, were made by a program. Reading them as code would say nothing about this repository. */
export const MAX_CODE = 2 * 1024 * 1024;
const MAX_LINE = 20_000;
/** A package with more than half of the code, and more files than this, is shown by its folders. */
const MOST_FROM = 50;
const TEST_DATA = /^(fixtures?|__fixtures__|testdata|test-data|__snapshots__|__mocks__)$/i;
const CONTAINERS = new Set(["src", "lib", "app", "packages", "source"]);
const GO_CONTAINERS = new Set(["cmd", "internal", "pkg"]);
/** Settings that happen to be written as code. Alone, they do not make a folder a module. */
const SETTINGS = /(^|\/)(setup|conftest|noxfile|tasks)\.py$|\.config\.[cm]?[jt]s$|(^|\/)\.[^/]+$|(^|\/)build\.rs$/;
const LANGUAGES: Record<Ecosystem, string[]> = { javascript: ["TypeScript", "JavaScript", "Vue", "Svelte"], python: ["Python"], rust: ["Rust"], csharp: ["C#"], go: ["Go"] };

interface Found { name: string; root: string; declaredBy: string; pkg?: Package }

export function outOfMap(path: string): { path: string; why: string } | null {
  const parts = path.split("/");
  for (let i = 0; i < parts.length - 1; i++) {
    if (TEST_DATA.test(parts[i])) return { path: parts.slice(0, i + 1).join("/"), why: "data for tests" };
    if (looksVendored(parts[i]) || parts[i] === "site-packages" || parts[i] === ".venv") return { path: parts.slice(0, i + 1).join("/"), why: "other people's code" };
  }
  return null;
}

/** FR-013. A package that the repository declares is a module. Where a language has one package only, or a package holds others or most of the code, "the package" says too little: its parts
 * are then the folders directly under its source root. */
function findModules(code: string[], packages: Package[], empty: ReadonlySet<string>): Found[] {
  const claimed = new Map<string, Package>(); // code file → its package
  const real: Package[] = [];
  const own = (p: Package): number => code.filter((f) => !claimed.has(f) && under(p.root, f) && LANGUAGES[p.ecosystem].includes(codeLanguageOf(f)!)).length;
  // The innermost first. Of two in one folder, the one with more files: a `package.json` with a few tools beside a Python service.
  for (const root of [...new Set(packages.map((p) => p.root))].sort((a, b) => b.split("/").length - a.split("/").length || b.length - a.length)) {
    const best = packages.filter((p) => p.root === root).map((p) => ({ p, n: own(p) })).sort((a, b) => b.n - a.n)[0];
    if (best.n === 0) continue; // it declares no code of its own
    real.push(best.p);
    for (const f of code) if (!claimed.has(f) && under(root, f)) claimed.set(f, best.p);
  }
  const out: Found[] = [];
  for (const p of real) {
    const mine = code.filter((f) => claimed.get(f) === p);
    const single = real.filter((q) => q.ecosystem === p.ecosystem).length === 1, holder = real.some((q) => q !== p && under(p.root, q.root));
    const whole: Found = { name: p.name, root: p.root, declaredBy: p.manifest, pkg: p };
    const most = mine.length > MOST_FROM && mine.length > code.length / 2;
    const parts = single || holder || most ? byFolder(mine, p.root, p.ecosystem, p.name, empty) : [];
    out.push(...(parts.length > 1 || (parts.length === 1 && holder) ? parts : [whole]));
  }
  const rest = code.filter((f) => !claimed.has(f));
  const parts = byFolder(rest, "", rest.some((f) => f.endsWith(".go")) ? "go" : null, null, empty);
  // Beside declared packages, loose files at the top are settings and small scripts, not a module.
  out.push(...(out.length > 0 ? parts.filter((m) => m.root !== "") : parts));
  return out;
}

function byFolder(files: string[], root: string, ecosystem: Ecosystem | null, name: string | null, empty: ReadonlySet<string>): Found[] {
  const inside = (folder: string): string[] => files.filter((f) => under(folder, f));
  const direct = (folder: string): boolean => files.some((f) => folderOf(f) === folder && !SETTINGS.test(f) && !empty.has(f));
  const children = (folder: string): string[] => [...new Set(inside(folder).filter((f) => folderOf(f) !== folder).map((f) => joined(folder, f.slice(folder === "" ? 0 : folder.length + 1).split("/")[0])))].filter((c) => !nameOf(c).startsWith("."));
  const out: Found[] = [];
  const add = (folder: string): void => { out.push({ name: folder === "" ? (name ?? "repository") : nameOf(folder), root: folder, declaredBy: "folder" }); };
  const named = (name ?? "").replaceAll("-", "_");
  let at = root;
  if (ecosystem !== "go") for (;;) {
    const kids = children(at);
    const next = direct(at) ? undefined : (kids.find((k) => CONTAINERS.has(nameOf(k)) && inside(k).length > 1 || (named !== "" && nameOf(k) === named)) ?? (kids.length === 1 && name !== null ? kids[0] : undefined));
    // Without a package, only a folder that says of itself that it holds the source is opened.
    if (next === undefined) break;
    for (const k of kids) if (k !== next) add(k);
    at = next;
  }
  if (direct(at)) add(at);
  for (const k of children(at)) {
    if (ecosystem !== "go" || !GO_CONTAINERS.has(nameOf(k))) { add(k); continue; }
    if (direct(k)) add(k);
    for (const kk of children(k)) add(kk);
  }
  return out;
}

/** Ids that are safe as page names, and differ also where capitals do not count. */
function withIds(found: Found[]): (Found & { id: string })[] {
  const safe = (s: string): string => s.replace(/[^\w.-]+/g, "-").replace(/^[-.]+|[-.]+$/g, "") || "module";
  const short = (m: Found): string => { const parts = m.name.split("/"); return parts.length > 1 && /^v\d+$/.test(parts.at(-1)!) ? parts.at(-2)! : parts.at(-1)!; };
  const sorted = [...found].sort((a, b) => (a.root < b.root ? -1 : a.root > b.root ? 1 : 0));
  const count = new Map<string, number>();
  for (const m of sorted) { const k = safe(short(m)).toLowerCase(); count.set(k, (count.get(k) ?? 0) + 1); }
  const taken = new Set<string>();
  return sorted.map((m) => {
    const base = safe(short(m)), first = count.get(base.toLowerCase()) === 1 ? base : safe(m.root === "" ? base : m.root);
    let id = first;
    for (let n = 2; taken.has(id.toLowerCase()); n++) id = `${first}-${n}`;
    taken.add(id.toLowerCase());
    return { ...m, id };
  });
}

function findInterfaces(packages: Package[]): Interface[] {
  const out: Interface[] = [];
  const keys = (v: unknown): string[] => (v && typeof v === "object" && !Array.isArray(v) ? Object.keys(v) : []);
  for (const p of packages) {
    const full = (key: string): string => (p.root === "" ? key : key === "." ? p.name : `${p.name}/${key.replace(/^\.\//, "")}`);
    if (p.ecosystem === "javascript") {
      if (typeof p.data.bin === "string") out.push({ kind: "cli", name: p.root === "" ? "bin" : p.name, location: p.manifest });
      for (const name of keys(p.data.bin)) out.push({ kind: "cli", name, location: p.manifest });
      for (const key of keys(p.data.exports)) if (key.startsWith(".")) out.push({ kind: "api", name: full(key), location: p.manifest });
    } else if (p.ecosystem === "python") {
      const poetry = (p.data.tool as { poetry?: { scripts?: unknown } } | undefined)?.poetry;
      for (const name of [...keys((p.data.project as { scripts?: unknown } | undefined)?.scripts), ...keys(poetry?.scripts)]) out.push({ kind: "cli", name, location: p.manifest });
    } else if (p.ecosystem === "rust") for (const b of Array.isArray(p.data.bin) ? (p.data.bin as { name?: string }[]) : []) if (b.name) out.push({ kind: "cli", name: b.name, location: p.manifest });
  }
  return out;
}

function classifyAuxiliaryFiles(files: WalkEntry[]): { configFiles: string[]; schemaFiles: string[]; migrationFiles: string[] } {
  const configFiles: string[] = [];
  const schemaFiles: string[] = [];
  const migrationFiles: string[] = [];
  for (const f of files) {
    if (f.isDir) continue;
    const base = f.relPath.split("/").pop() ?? "";
    if (/\.config\.(js|ts|json|mjs|cjs|yaml|yml)$/i.test(base) || /^(tsconfig|\.eslintrc|\.prettierrc)/i.test(base)) configFiles.push(f.relPath);
    if (/schema/i.test(base)) schemaFiles.push(f.relPath);
    if (/(^|\/)migrations\//i.test(f.relPath)) migrationFiles.push(f.relPath);
  }
  return { configFiles, schemaFiles, migrationFiles };
}


async function withLicences(source: Reader, manifests: Manifests): Promise<ThirdPartyDependency[]> {
  const disk = onDisk(source.root), out: ThirdPartyDependency[] = [];
  for (const { name, version, file, line, ecosystem } of manifests.thirdParty) {
    let license: string | null = null;
    // The one thing read from the folder: a licence stands in the installed package, which nobody commits. It says something of the package, not of this repository's code.
    if (ecosystem === "javascript" && /^(@[\w.-]+\/)?[\w.-]+$/.test(name) && !name.includes("..")) {
      const text = (await disk.text(joined(folderOf(file), `node_modules/${name}/package.json`))) ?? (await disk.text(`node_modules/${name}/package.json`));
      try { const l = text ? (JSON.parse(text) as { license?: unknown }).license : null; license = typeof l === "string" ? l : null; } catch { /* not readable: not known */ }
    }
    out.push({ name, version, license, ecosystem, file, line });
  }
  return out;
}

/** Files that a manifest names as the place where the package begins. */
function namedEntries(p: Package, files: ReadonlySet<string>): string[] {
  if (p.ecosystem !== "javascript") return [];
  const bin = p.data.bin, named = [p.data.main, p.data.module, ...(typeof bin === "string" ? [bin] : Object.values((bin ?? {}) as Record<string, unknown>))];
  return named.filter((n): n is string => typeof n === "string").map((n) => normal(joined(p.root, n))).filter((n): n is string => n !== null && files.has(n));
}

export interface Structure {
  structure: StructureResult;
  definitions: DefinitionFact[];
  imports: ImportFact[];
  /** Where something enters the program. */
  entries: Entry[];
}
export async function readStructure(source: Reader, entries: WalkEntry[]): Promise<Structure> {
  const all = entries.filter((e) => !e.isDir).map((e) => e.relPath);
  const leftOut = new Map<string, string>();
  const paths = all.filter((p) => { const o = outOfMap(p); if (o) leftOut.set(o.path, o.why); return o === null; });
  const manifests = await readManifests(paths, (p) => source.text(p));
  const unreadable = [...manifests.problems];
  const notParsed: Record<string, number> = {};
  const skip = (language: string): void => { notParsed[language] = (notParsed[language] ?? 0) + 1; };

  const facts = new Map<string, FileFacts>();
  const code: string[] = [];
  const empty = new Set<string>(); // an empty `__init__.py` does not make a folder a module
  for (const path of paths) {
    const language = codeLanguageOf(path);
    if (language === null) continue;
    const reader = readerFor(path), bytes = await source.bytes(path);
    if (bytes === null) continue;
    const text = bytes.toString("utf8");
    if (text.trim() === "") empty.add(path);
    if (looksGenerated(text.slice(0, 500))) { code.push(path); continue; } // in the map as a file; nobody wrote what it imports
    code.push(path);
    if (!reader) { skip(language); continue; }
    try {
      if (bytes.length > MAX_CODE) throw new Error("it is larger than 2 MB");
      if (bytes.length > MAX_LINE && text.split("\n").some((l) => l.length > MAX_LINE)) throw new Error("it has lines of more than 20,000 characters, so a program made it");
      if (text.includes("\0")) throw new Error("it is not text in UTF-8");
      facts.set(path, reader.read(path, text));
    } catch (e) {
      skip(language);
      unreadable.push({ file: path, why: (e as Error).message });
    }
  }

  const found = withIds(findModules(code, manifests.packages, empty));
  if (found.length === 0) found.push(...withIds([...new Set(paths.filter((p) => p.includes("/") && !p.startsWith(".")).map((p) => p.split("/")[0]))].map((f) => ({ name: f, root: f, declaredBy: "folder" }))));
  const byDepth = [...found].sort((a, b) => b.root.length - a.root.length);
  const owner = (path: string): (typeof found)[number] | undefined => byDepth.find((m) => under(m.root, path));
  const files = new Map(found.map((m) => [m.id, [] as string[]]));
  for (const p of paths) { const m = owner(p); if (m) files.get(m.id)!.push(p); }

  const known = new Set(paths), folders = new Set<string>([""]);
  for (const p of paths) for (let f = folderOf(p); f !== "" && !folders.has(f); f = folderOf(f)) folders.add(f);
  const index: CodeIndex = { files: known, folders, packages: manifests.packages, facts, text: async (p) => (known.has(p) ? source.text(p) : null) };
  const uses = new Map<string, Map<string, Dependency>>(found.map((m) => [m.id, new Map()]));
  const use = (from: string, to: string, file: string, line: number): void => { const u = uses.get(from)!; if (from === to) return; const old = u.get(to), testsOnly = isTestFile(file); if (!old || (old.testsOnly && !testsOnly)) u.set(to, { module: to, evidence: { file, line }, ...(testsOnly ? { testsOnly: true as const } : {}) }); };
  // What a manifest says comes first: a person wrote it down as a dependency.
  const declared = new Map<string, Set<string>>();
  for (const m of found) for (const u of m.pkg?.uses ?? []) { const to = found.find((o) => o.pkg && o.root === u.path); if (to) { use(m.id, to.id, m.declaredBy, u.line); declared.set(m.id, (declared.get(m.id) ?? new Set()).add(to.id)); } }
  const reachable = (from: string): Set<string> => { const seen = new Set([from]); for (const id of seen) for (const d of declared.get(id) ?? []) seen.add(d); return seen; };

  const imports: ImportFact[] = [], unresolved: Unresolved[] = [], externalUses: ExternalUse[] = [], testUses: TestUse[] = [];
  for (const reader of READERS) {
    const mine = [...facts].filter(([p]) => readerFor(p) === reader);
    if (mine.length === 0) continue;
    const resolve = await reader.resolver(index);
    for (const [file, f] of mine) {
      const from = owner(file);
      const said = new Set<string>(), tested = new Set<string>();
      const unknown = (line: number, name: string, why: string): void => { const k = `${line} ${name}`; if (!said.has(k)) { said.add(k); unresolved.push({ file, line, name, why }); } };
      for (const imp of f.imports) {
        const results = resolve(imp, file);
        const toFiles = [...new Set(results.flatMap((r) => ("file" in r ? [r.file] : [])))], toFolders = [...new Set(results.flatMap((r) => ("folder" in r ? [r.folder] : [])))];
        if (toFiles.length + toFolders.length > 0) imports.push({ file, line: imp.line, name: imp.name, ...(imp.names ? { names: imp.names } : {}), files: toFiles, folders: toFolders });
        const targets = (r: (typeof results)[number]): string | undefined => ("file" in r ? owner(r.file)?.id : "folder" in r ? owner(r.folder)?.id : undefined);
        for (const r of results) {
          if ("unresolved" in r) unknown(imp.line, imp.name, r.unresolved);
          else if ("external" in r && from && !isTestFile(file)) for (const name of new Set([r.external, imp.name])) if (isKnownSystem(name) && !externalUses.some((u) => u.module === from.id && u.name === name)) externalUses.push({ module: from.id, name, file, line: imp.line });
        }
        let to = [...new Set(results.map(targets).filter((t) => t !== undefined))];
        if (reader.languages[0] === "C#" && to.length > 1) {
          // A project cannot use what it does not refer to, directly or through another one.
          const near = from?.pkg ? to.filter((t) => reachable(from.id).has(t)) : to;
          to = near.length > 0 ? near : to;
          if (to.length > 1) { unknown(imp.line, imp.name, `declared by several parts: ${to.sort().join(", ")}`); continue; }
        }
        if (from) for (const t of to) use(from.id, t, file, imp.line);
        for (const t of to) tested.add(t);
      }
      if (isTestFile(file)) testUses.push({ file, modules: [...tested] });
    }
  }
  unresolved.sort((a, b) => (a.file < b.file ? -1 : a.file > b.file ? 1 : a.line - b.line));

  const services: Service[] = [];
  for (const p of paths) if (/^(docker-)?compose[\w.-]*\.ya?ml$/.test(nameOf(p))) services.push(...servicesIn(p, (await source.text(p)) ?? ""));

  const named = new Set(manifests.packages.flatMap((p) => namedEntries(p, known)));
  const modules: ModuleStructure[] = found.map((m) => {
    const mine = files.get(m.id)!, byLanguage = new Map<string, number>();
    for (const f of mine) { const l = codeLanguageOf(f); if (l) byLanguage.set(l, (byLanguage.get(l) ?? 0) + 1); }
    return {
      id: m.id, name: m.name, root: m.root, declaredBy: m.declaredBy, language: [...byLanguage].sort((a, b) => b[1] - a[1])[0]?.[0] ?? null, files: mine,
      entryPoints: mine.filter((f) => named.has(f) || (facts.has(f) && readerFor(f)!.isEntry(f, facts.get(f)!))), dependsOn: [...uses.get(m.id)!.values()],
    };
  });
  return {
    structure: {
      modules, dependencyGraph: Object.fromEntries(modules.map((m) => [m.id!, dependencyIds(m)])), interfaces: findInterfaces(manifests.packages), ...classifyAuxiliaryFiles(entries),
      thirdPartyDependencies: await withLicences(source, manifests), unresolved, notParsed, unreadable, leftOut: [...leftOut].map(([path, why]) => ({ path, why })), externalUses, services, testUses,
    },
    definitions: [...facts].flatMap(([file, f]) => f.definitions.map((d) => ({ ...d, file, module: owner(file)?.id ?? "" }))),
    imports,
    entries: await findEntries({ files: known, facts, packages: manifests.packages, text: index.text }),
  };
}
export const runStructure = async (source: Reader, entries: WalkEntry[]): Promise<StructureResult> => (await readStructure(source, entries)).structure;
