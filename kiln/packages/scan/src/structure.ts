// Pass 2 — Structure (r30, BROWN-11, spec.md FR-021): deterministic module/package map, entry points, a
// module-level dependency graph from relative/aliased imports, public interfaces, config/schema/migration
// files, and third-party dependencies with their licences. No model, no network.
import { readFile } from "node:fs/promises";
import { join, posix } from "node:path";
import type { WalkEntry } from "./walk.ts";

export interface ModuleStructure {
  name: string;
  files: string[];
  entryPoints: string[];
  dependsOn: string[];
}
export interface Interface {
  kind: "cli" | "api" | "export";
  name: string;
  location: string;
}
export interface ThirdPartyDependency {
  name: string;
  version: string;
  license: string | null;
}
export interface StructureResult {
  modules: ModuleStructure[];
  dependencyGraph: Record<string, string[]>;
  interfaces: Interface[];
  configFiles: string[];
  schemaFiles: string[];
  migrationFiles: string[];
  thirdPartyDependencies: ThirdPartyDependency[];
}

const CODE_EXT = new Set([".ts", ".tsx", ".js", ".jsx", ".mjs"]);
const ENTRY_NAMES = new Set(["index.ts", "index.js", "main.ts", "main.js", "cli.ts"]);
const IMPORT_RE = /(?:from|require\()\s*["']([^"']+)["']/g;

function topModuleOf(relPath: string): string {
  return relPath.split("/")[0];
}

/** Resolves one import specifier, found inside `fromModule`'s own file at `fromDir`, to the module it names —
 * a relative specifier resolves through the filesystem path; a `#alias/...` specifier (this project's own
 * import-map convention, `package.json`'s `imports` field) names its alias directly. `null` for a bare
 * third-party package specifier (reported separately, via `package.json`, not the import graph). */
function resolveImportToModule(specifier: string, fromDir: string): string | null {
  if (specifier.startsWith("#")) return specifier.slice(1).split("/")[0];
  if (specifier.startsWith(".")) {
    const resolved = posix.normalize(posix.join(fromDir, specifier));
    const top = resolved.split("/")[0];
    return top === "." || top === ".." ? null : top;
  }
  return null;
}

async function buildModules(repoPath: string, files: WalkEntry[]): Promise<{ modules: ModuleStructure[]; dependencyGraph: Record<string, string[]> }> {
  const topDirs = files.filter((f) => f.isDir && !f.relPath.includes("/") && !f.relPath.startsWith(".")).map((f) => f.relPath);
  const byModule = new Map<string, string[]>(topDirs.map((d) => [d, []]));
  for (const f of files) {
    if (f.isDir) continue;
    const top = topModuleOf(f.relPath);
    byModule.get(top)?.push(f.relPath);
  }
  const dependencyGraph: Record<string, string[]> = {};
  const modules: ModuleStructure[] = [];
  for (const mod of topDirs) {
    const modFiles = byModule.get(mod) ?? [];
    const entryPoints = modFiles.filter((p) => ENTRY_NAMES.has(p.split("/").pop() ?? ""));
    const deps = new Set<string>();
    for (const f of modFiles) {
      const ext = f.slice(f.lastIndexOf("."));
      if (!CODE_EXT.has(ext)) continue;
      const text = await readFile(join(repoPath, f), "utf8").catch(() => "");
      const fromDir = posix.dirname(f);
      for (const m of text.matchAll(IMPORT_RE)) {
        const target = resolveImportToModule(m[1], fromDir);
        if (target && target !== mod) deps.add(target);
      }
    }
    dependencyGraph[mod] = [...deps];
    modules.push({ name: mod, files: modFiles, entryPoints, dependsOn: [...deps] });
  }
  return { modules, dependencyGraph };
}

async function findInterfaces(repoPath: string): Promise<Interface[]> {
  const out: Interface[] = [];
  const pkgText = await readFile(join(repoPath, "package.json"), "utf8").catch(() => null);
  if (!pkgText) return out;
  try {
    const pkg = JSON.parse(pkgText) as { bin?: string | Record<string, string>; exports?: unknown };
    if (typeof pkg.bin === "string") out.push({ kind: "cli", name: "bin", location: "package.json" });
    else if (pkg.bin) for (const name of Object.keys(pkg.bin)) out.push({ kind: "cli", name, location: "package.json" });
    if (pkg.exports && typeof pkg.exports === "object") {
      for (const key of Object.keys(pkg.exports as Record<string, unknown>)) out.push({ kind: "api", name: key, location: "package.json" });
    }
  } catch {
    // not valid JSON — no interfaces reported rather than guessed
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

async function findThirdPartyDependencies(repoPath: string): Promise<ThirdPartyDependency[]> {
  const pkgText = await readFile(join(repoPath, "package.json"), "utf8").catch(() => null);
  if (!pkgText) return [];
  let pkg: { dependencies?: Record<string, string>; devDependencies?: Record<string, string> };
  try {
    pkg = JSON.parse(pkgText);
  } catch {
    return [];
  }
  const all = { ...pkg.dependencies, ...pkg.devDependencies };
  const out: ThirdPartyDependency[] = [];
  for (const [name, version] of Object.entries(all)) {
    const depPkgText = await readFile(join(repoPath, "node_modules", name, "package.json"), "utf8").catch(() => null);
    let license: string | null = null;
    if (depPkgText) {
      try {
        license = (JSON.parse(depPkgText) as { license?: string }).license ?? null;
      } catch {
        license = null;
      }
    }
    out.push({ name, version, license });
  }
  return out;
}

export async function runStructure(repoPath: string, files: WalkEntry[]): Promise<StructureResult> {
  const [{ modules, dependencyGraph }, interfaces, aux, thirdPartyDependencies] = await Promise.all([
    buildModules(repoPath, files),
    findInterfaces(repoPath),
    Promise.resolve(classifyAuxiliaryFiles(files)),
    findThirdPartyDependencies(repoPath),
  ]);
  return { modules, dependencyGraph, interfaces, ...aux, thirdPartyDependencies };
}
