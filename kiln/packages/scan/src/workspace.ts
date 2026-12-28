// Stages a per-module workspace for pass 5's own understanding unit (r30, research.md R3, data-model.md §10):
// only the module's own files, its dependency-graph neighbors' entry points, and any already-written module
// page for those neighbors — nothing else, each staged under its own real repository-relative path, so the
// role's "read only what is there, never guess at a path that is not" rule (kiln.config/agents/
// codebase-understanding.md) has something concrete to mean. Content is read AT THE SCANNED COMMIT (`source.ts`,
// never the working tree) so a module's own staged files match exactly what its page will cite.
import { mkdir, mkdtemp, readFile, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { readVaultFile } from "#knowledge/vault.ts";
import { restrictedIn } from "#record/config/restricted.ts";
import { withoutSources, type FileLines, type Lines } from "./described.ts";
import { withholdSecrets } from "./secrets.ts";
import type { Source } from "./source.ts";
import { dependencyIds, moduleId, type ImportFact, type ModuleStructure, type StructureResult } from "./structure.ts";
import { firstParagraph } from "./synthesis.ts";

async function stageFile(workspace: string, source: Source, relPath: string): Promise<void> {
  const content = await source.text(relPath);
  if (content === null) return;
  const dest = join(workspace, relPath);
  await mkdir(dirname(dest), { recursive: true });
  await writeFile(dest, withholdSecrets(content, relPath).text, "utf8"); // r43 T005: the model never sees a secret's value
}

/** The module's own files, its dependency-graph neighbors' entry points (or first file, when a neighbor names
 * none), and each neighbor's already-written knowledge page (when one exists — e.g. a neighbor module
 * processed earlier in this same scan run), staged under `.knowledge/<module>.md` since it is not itself a
 * repository path. Returns the fresh, empty-otherwise temp directory's own path. */
export async function stageModuleWorkspace(source: Source, vaultPath: string, module: ModuleStructure, structure: StructureResult): Promise<string> {
  const workspace = await mkdtemp(join(tmpdir(), "kiln-scan-understanding-"));
  for (const relPath of module.files) await stageFile(workspace, source, relPath);
  for (const depName of dependencyIds(module)) {
    const dep = structure.modules.find((m) => moduleId(m) === depName);
    if (!dep) continue;
    const entries = dep.entryPoints.length ? dep.entryPoints : dep.files.slice(0, 1);
    for (const relPath of entries) await stageFile(workspace, source, relPath);
    const depPage = await readVaultFile(vaultPath, `pages/codebase/modules/${depName}.md`);
    if (depPage !== undefined && !(await restrictedIn(vaultPath)).paths.has(`pages/codebase/modules/${depName}.md`)) { // r56 (R1): from here on nobody can tell where it came from
      const dest = join(workspace, ".knowledge", `${depName}.md`);
      await mkdir(dirname(dest), { recursive: true });
      await writeFile(dest, depPage, "utf8");
    }
  }
  return workspace;
}

/** Characters of code in one request. Ollama cuts longer texts without a word, and gives 8192 tokens or less unless it is told otherwise. */
const MOST = 18_000, FILES = 10, NAMED = 40, TEST = /(^|\/)(tests?|__tests__|spec)\/|[._-](test|spec)\.[a-z]+$|_test\.go$/i;
export interface Shown { /** What the model gets, or null when no file can be read as text. */ text: string | null; /** Said under its page. */ note: string; /** The modules that it uses, each with what was written about it, as far as that is known. */ uses: string[]; /** How far each file was shown. */ lines: Lines }
/** What the page of a module that this one uses begins with. Null when no model has described that one. The page may be of an earlier scan. */
async function openingOf(workspace: string, name: string): Promise<string | null> {
  const page = await readFile(join(workspace, ".knowledge", `${name}.md`), "utf8").catch(() => null); if (page === null || /^label: measured$/m.test(page.split("\n## ")[0]!)) return null;
  const p = firstParagraph(page.split("\n## Read from the code")[0]!), text = p && withoutSources(p.text); return text ? (text.length > 240 ? `${text.slice(0, 240).replace(/\s\S*$/, "")} …` : text) : null;
}
/** How many files of the module, tests left out, use each of its files. */
export function usedWithin(module: ModuleStructure, imports: readonly ImportFact[]): Map<string, number> {
  const own = new Set(module.files), by = new Map<string, Set<string>>();
  for (const i of imports) if (own.has(i.file) && !TEST.test(i.file)) for (const f of i.files) if (own.has(f) && f !== i.file) by.set(f, (by.get(f) ?? new Set()).add(i.file));
  return new Map([...by].map(([f, users]) => [f, users.size]));
}
/** r43 T055: the module's code as a model gets it, its lines numbered. Small files whole, the others from their beginning, each with the same share. Tests are only named, unless there is nothing else.
 * At most ten files: where the module begins, then those that most of its files use. With thirty, a model saw little more than the first lines of each, and wrote a page about those.
 * A small model that had to open files by itself guessed their names, or never came to an end. */
export async function shownTo(workspace: string, module: ModuleStructure, used: ReadonlyMap<string, number> = new Map()): Promise<Shown> {
  const texts = (await Promise.all(module.files.map(async (file) => ({ file, text: await readFile(join(workspace, file), "utf8").catch(() => "") })))).filter((f) => f.text.trim() !== "");
  const code = texts.filter((f) => !TEST.test(f.file)), chosen = (code.length > 0 ? code : texts).map((f) => ({ file: f.file, lines: f.text.trimEnd().split("\n").map((l, i) => `${i + 1} ${l.length > 300 ? `${l.slice(0, 300)} [cut]` : l}`) }));
  if (chosen.length === 0) return { text: null, note: "", uses: [], lines: new Map() };
  const uses = (await Promise.all(dependencyIds(module).map(async (name) => { const about = await openingOf(workspace, name); return about ? `- ${name}: ${about}` : null; }))).filter((u): u is string => u !== null).slice(0, 8);
  const lines: Lines = new Map([...module.files.map((f): [string, FileLines] => [f, { shown: 0, total: 0 }]), ...texts.map((f): [string, FileLines] => { const all = f.text.trimEnd().split("\n"); return [f.file, { shown: 0, total: all.length, empty: new Set(all.flatMap((l, i) => (l.trim() === "" ? [i + 1] : []))) }]; })]);
  chosen.sort((a, b) => Number(module.entryPoints.includes(b.file)) - Number(module.entryPoints.includes(a.file)) || (used.get(b.file) ?? 0) - (used.get(a.file) ?? 0));
  const some = chosen.slice(0, FILES), size = (f: { lines: string[] }): number => f.lines.reduce((n, l) => n + l.length + 1, 0);
  let left = MOST - uses.reduce((n, u) => n + u.length + 1, 0), share = 0;
  [...some].sort((a, b) => size(a) - size(b)).forEach((f, i) => { share = Math.floor(left / (some.length - i)); left -= Math.min(size(f), share); });
  let parts = 0;
  const pieces = some.map((f) => {
    let used = 0, n = 0;
    while (n < f.lines.length && (n === 0 || used + f.lines[n]!.length + 1 <= share)) used += f.lines[n++]!.length + 1;
    if (n < f.lines.length) parts++;
    lines.get(f.file)!.shown = n;
    return `=== ${f.file}${n < f.lines.length ? ` (lines 1 to ${n} of ${f.lines.length})` : ""}\n${f.lines.slice(0, n).join("\n")}`;
  });
  const seen = new Set(some.map((f) => f.file)), rest = module.files.filter((f) => !seen.has(f));
  return {
    uses, lines,
    text: [...pieces, ...(rest.length > 0 ? [`=== Not shown, by name only\n${rest.slice(0, NAMED).join("\n")}${rest.length > NAMED ? `\nand ${rest.length - NAMED} more` : ""}`] : [])].join("\n\n"),
    note: `*A model wrote this description. It saw ${some.length} of the module's ${module.files.length} files${parts > 0 ? `, ${parts} of them only in part` : ""}.`,
  };
}
/** The page in a model's reply: from its first heading on. Null when it has none. */
export function pageIn(reply: unknown): string | null {
  if (typeof reply !== "string") return null;
  const text = reply.replace(/^\s*```(?:markdown|md)?[ \t]*\n([\s\S]*?)\n```\s*$/, "$1"), from = text.search(/^#{1,3} \S/m);
  return from < 0 || text.slice(from).trim().split("\n").length < 3 ? null : `${text.slice(from).trim()}\n`;
}
export function questionsIn(page: string): string[] {
  const section = /^#{1,4} Open questions[^\n]*\n([\s\S]*?)(?=^#{1,4} |$(?![\s\S]))/im.exec(page)?.[1] ?? "";
  return [...section.matchAll(/^\s*(?:[-*]|\d+\.)\s+(.+)$/gm)].map((m) => m[1]!.trim());
}
/** The last file that `write-file` wrote, other than over the module's own code. */
export function lastWritten(workspace: string, module: ModuleStructure, results: readonly unknown[]): string | undefined {
  const own = new Set(module.files.map((f) => join(workspace, f)));
  return results.filter((r): r is string => typeof r === "string" && r.startsWith("write-file: wrote ")).map((r) => r.slice("write-file: wrote ".length)).filter((f) => !own.has(f)).at(-1);
}
