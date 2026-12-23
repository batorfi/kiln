// r43 T025 (FR-016): which tests belong to which module, and how that was told. Having tests does not mean being well tested, and nothing here says so.
import { folderOf, nameOf } from "./lang/reader.ts";
import { codeLanguageOf } from "./languages.ts";
import { moduleId, moduleRoot, type ModuleStructure } from "./structure.ts";

export type MatchedBy = "folder" | "import" | "name";
export interface TestCoverage {
  module: string;
  testFileCount: number;
  testFiles: string[];
  /** r43: how many of them were matched in which way. */
  matchedBy?: Partial<Record<MatchedBy, number>>;
  /** r43: the module holds tests and nothing else, so it needs none itself. */
  onlyTests?: boolean;
}
/** What `structure` saw a test file use. */
export interface TestUse { file: string; modules: string[] }

export function isTestFile(path: string): boolean {
  const name = nameOf(path);
  if (codeLanguageOf(path) === null || /^(__init__|conftest)\.py$/.test(name)) return false;
  return /\.(test|spec)\.[cm]?[jt]sx?$/.test(name) || /^test_.*\.py$|_test\.(py|go|rs)$/.test(name) || /Tests?\.cs$/.test(name) || /(^|\/)(tests?|__tests__|spec)\//i.test(path) || /(^|\/)[^/]*\.Tests?\//.test(path);
}
/** `test_price.py`, `price.test.ts`, `PriceTests.cs` → `price`. */
const subject = (path: string): string => nameOf(path).replace(/(\.(test|spec))?\.\w+$/, "").replace(/^test_|_test$|Tests?$/g, "").toLowerCase();

export function matchTests(modules: ModuleStructure[], uses: TestUse[] = []): TestCoverage[] {
  const tests = [...new Set(modules.flatMap((m) => m.files.filter(isTestFile)))];
  const found = new Map<string, Map<string, MatchedBy>>(modules.map((m) => [moduleId(m), new Map()]));
  const only = new Set(modules.filter((m) => { const code = m.files.filter((f) => codeLanguageOf(f) !== null && nameOf(f) !== "__init__.py" && nameOf(f) !== "conftest.py"); return code.length > 0 && code.every(isTestFile); }).map(moduleId));
  const usedBy = new Map(uses.map((u) => [u.file, u.modules]));
  const byName = new Map<string, Set<string>>();
  for (const m of modules) if (!only.has(moduleId(m))) for (const f of m.files) if (codeLanguageOf(f) !== null && !isTestFile(f)) { const k = subject(f); byName.set(k, (byName.get(k) ?? new Set()).add(moduleId(m))); }
  const roots = [...modules].sort((a, b) => moduleRoot(b).length - moduleRoot(a).length);
  for (const t of tests) {
    const home = roots.find((m) => moduleRoot(m) === "" || t.startsWith(`${moduleRoot(m)}/`));
    if (home && !only.has(moduleId(home))) found.get(moduleId(home))!.set(t, "folder");
    else {
      // `tests/orders/…` for the module `orders`.
      const folders = folderOf(t).split("/");
      const mirrored = modules.filter((m) => !only.has(moduleId(m)) && moduleRoot(m) !== "" && folders.includes(nameOf(moduleRoot(m))));
      if (mirrored.length === 1) { found.get(moduleId(mirrored[0]))!.set(t, "folder"); continue; }
    }
    if (home && !only.has(moduleId(home))) continue;
    const used = (usedBy.get(t) ?? []).filter((id) => found.has(id) && !only.has(id));
    for (const id of used) found.get(id)!.set(t, "import");
    const named = byName.get(subject(t));
    if (used.length === 0 && named?.size === 1) found.get([...named][0])!.set(t, "name");
  }
  return modules.map((m) => {
    const id = moduleId(m), mine = found.get(id)!, matchedBy: Partial<Record<MatchedBy, number>> = {};
    for (const by of mine.values()) matchedBy[by] = (matchedBy[by] ?? 0) + 1;
    return { module: id, testFileCount: mine.size, testFiles: [...mine.keys()], matchedBy, ...(only.has(id) ? { onlyTests: true } : {}) };
  });
}
