// r43 T039 (FR-021, research.md R9): the four kinds of fact that KILN can look up without a model: *A imports B*, *A calls B*, *X is defined at*, *X has the value*. A model only names one. Whether it holds is read from the scan's index and
// the code itself, and the sentence is KILN's own. When more than one thing could be meant, nothing is said: *measured* must never be a guess.
import { readerFor } from "#scan/lang/index.ts";
import { WITHHELD } from "#scan/secrets.ts";
import { dependencyIds, moduleId, moduleRoot, type DefinitionFact, type ImportFact } from "#scan/structure.ts";
import type { Material } from "./sources.ts";

export interface Place { file: string; from: number; to: number }
export interface Known { text: string; places: Place[] }

const TYPES = new Set(["class", "struct", "interface", "trait", "enum", "record", "type"]);
const folderOf = (p: string): string => (p.includes("/") ? p.slice(0, p.lastIndexOf("/")) : "");
const segments = (name: string): string[] => name.split(/\.|::/).filter((x) => x !== "");
const word = (w: string): RegExp => new RegExp(`(?<![\\w$])${w.replace(/[$]/g, "\\$&")}(?![\\w$])`);
const cleaned = (v: unknown): string => (typeof v === "string" ? v.replace(/[`"'\s]+$|^[`"'\s]+/g, "").replace(/\(\)$/, "") : "");
const line = (file: string, n: number): Place => ({ file, from: n, to: n });

/** The one file that is meant, by its path or the end of it. */
function fileNamed(m: Material, name: string): string | null {
  if (m.files.has(name)) return name;
  if (!/[./]/.test(name)) return null;
  const all = [...m.files].filter((f) => f.endsWith(`/${name}`));
  return all.length === 1 ? all[0] : null;
}

async function imports(m: Material, a: string, b: string): Promise<Known | null> {
  const modules = m.structure?.modules ?? [], module = (n: string) => modules.find((x) => moduleId(x) === n) ?? modules.find((x) => moduleRoot(x) !== "" && moduleRoot(x) === n.replace(/\/$/, ""));
  const from = module(a), to = module(b);
  if (from && to) {
    const d = from.dependsOn.find((x) => typeof x !== "string" && x.module === moduleId(to));
    return d === undefined || typeof d === "string" || !dependencyIds(from).includes(moduleId(to)) ? null : { text: `The module ${moduleId(from)} uses the module ${moduleId(to)}${d.testsOnly ? ", only in its tests" : ""}.`, places: [line(d.evidence.file, d.evidence.line)] };
  }
  const file = fileNamed(m, a), target = fileNamed(m, b);
  if (file === null || (target === null && !to)) return null;
  const root = to && moduleRoot(to), inside = (p: string): boolean => root !== undefined && (root === "" || p === root || p.startsWith(`${root}/`));
  const link = m.imports.find((i) => i.file === file && (target !== null ? i.files.includes(target) : [...i.files, ...i.folders].some(inside)));
  return link ? { text: `${file} imports ${target ?? `from the module ${moduleId(to!)}`}.`, places: [line(file, link.line)] } : null;
}

/** The import statement that ends at this line, or begins there. */
function statement(lines: string[], n: number): string {
  let from = n - 1;
  while (from > 0 && n - from < 40 && !/^\s*(import|export|from|use|pub use|using|const|let|var)\b/.test(lines[from])) from--;
  let to = n;
  while (to < lines.length && to - n < 40 && /[({,]\s*$/.test(lines[to - 1])) to++;
  return lines.slice(from, to).join("\n");
}

/** Definitions that `name`, as written in `file`, can mean through what the file imports. */
async function through(m: Material, file: string, name: string, wanted: (d: DefinitionFact) => boolean, whole = false, depth = 0): Promise<DefinitionFact[]> {
  const lines = ((await m.exact(file)) ?? "").split(/\r?\n/), found = new Set<DefinitionFact>();
  const binds = (i: ImportFact): boolean => {
    if (i.names) return i.names.includes(name) || i.names.includes("*");
    const s = statement(lines, i.line);
    if (new RegExp(`\\bas\\s+${name.replace(/[$]/g, "\\$&")}\\b`).test(s)) return whole && !s.includes("{"); // another name: for a whole file that is fine, for one thing in it the name is not the one that is defined
    return word(name).test(s) || segments(i.name.replace(/.*\//, "")).at(-1) === name || (depth > 0 && /\*/.test(s)) || /\.cs$/.test(file);
  };
  for (const i of m.imports.filter((x) => x.file === file && binds(x))) {
    const here = m.definitions.filter((d) => wanted(d) && (i.files.includes(d.file) || i.folders.some((f) => folderOf(d.file) === f)));
    for (const d of here) found.add(d);
    if (here.length === 0 && depth < 3) for (const f of i.files) if (f !== file) for (const d of await through(m, f, name, wanted, whole, depth + 1)) found.add(d); // a file that only passes things on
  }
  return [...found];
}

/** The one definition that a call leads to, or null. */
export async function definitionOf(m: Material, file: string, call: string): Promise<DefinitionFact | null> {
  const parts = segments(call), name = parts.at(-1)!, receiver = parts.slice(0, -1);
  const only = (all: DefinitionFact[]): DefinitionFact | null => (all.length === 1 ? all[0] : null);
  const near = (d: DefinitionFact): boolean => d.file === file || (/\.(go|cs)$/.test(file) && folderOf(d.file) === folderOf(file)); // the files of one Go package or one C# folder see each other
  if (receiver.length === 0) {
    const plain = (d: DefinitionFact): boolean => d.name === name && d.kind !== "method", own = m.definitions.filter((d) => plain(d) && near(d));
    return own.length > 0 ? only(own) : only(await through(m, file, name, plain));
  }
  if (receiver.length > 1) return null;
  const [r] = receiver;
  if (["this", "self", "Self"].includes(r)) return only(m.definitions.filter((d) => d.name === name && d.kind === "method" && d.file === file));
  const isType = (d: DefinitionFact): boolean => d.name === r && TYPES.has(d.kind), types = m.definitions.filter((d) => isType(d) && near(d));
  const type = only(types.length > 0 ? types : await through(m, file, r, isType));
  if (type) {
    const all = m.definitions.filter((d) => d.name === name && d.file === type.file), within = all.filter((d) => d.line >= type.line && d.endLine <= type.endLine);
    return only(within.length > 0 ? within : /\.rs$/.test(type.file) ? all : []);
  }
  if (types.length > 0) return null;
  return only(await through(m, file, r, (d) => d.name === name && d.kind !== "method", true)); // `prices.of()`: a whole file or package
}

async function calls(m: Material, a: string, b: string, near: string | undefined): Promise<Known | null> {
  const target = segments(b).at(-1);
  if (!target) return null;
  const file = fileNamed(m, a), callers = file !== null ? [{ file, from: 1, to: Infinity, who: file }] : m.definitions.filter((d) => d.name === segments(a).at(-1) && !TYPES.has(d.kind) && d.kind !== "constant").map((d) => ({ file: d.file, from: d.line, to: d.endLine, who: `${d.name}, in ${d.file},` }));
  if (callers.length > 20) return null;
  const found: { file: string; known: Known }[] = [];
  for (const c of callers) {
    const text = await m.exact(c.file), reader = readerFor(c.file);
    if (text === null || !reader) continue;
    for (const call of reader.read(c.file, text).calls.filter((x) => x.line >= c.from && x.line <= c.to && segments(x.name).at(-1) === target)) {
      const d = await definitionOf(m, c.file, call.name);
      if (!d) continue;
      found.push({ file: c.file, known: { text: `${c.who} calls ${d.name}, defined at ${d.file}:${d.line}.`, places: [line(c.file, call.line)] } });
      break;
    }
  }
  return (found.length === 1 ? found[0] : found.filter((f) => f.file === near).length === 1 ? found.find((f) => f.file === near) : undefined)?.known ?? null;
}

function defined(m: Material, name: string): Known | null {
  const all = m.definitions.filter((d) => d.name === segments(name).at(-1));
  if (all.length === 0 || all.length > 5) return null;
  const places = all.map((d) => line(d.file, d.line));
  return { text: all.length === 1 ? `${all[0].name} is defined at ${all[0].file}:${all[0].line}, as a ${all[0].kind}.` : `${all[0].name} is defined in ${all.length} places: ${all.map((d) => `${d.file}:${d.line}`).join(", ")}.`, places };
}

async function value(m: Material, name: string, said: string): Promise<Known | null> {
  const all = m.definitions.filter((d) => d.name === segments(name).at(-1) && d.kind === "constant");
  if (all.length !== 1 || said === "") return null;
  const [d] = all, text = ((await m.text(d.file)) ?? "").split(/\r?\n/)[d.line - 1] ?? "", at = word(d.name).exec(text);
  const m2 = at ? /^[^=]*?(?::=|=(?![=>]))\s*(.*)$/.exec(text.slice(at.index + d.name.length)) : null;
  if (!m2 || m2[1].includes(WITHHELD)) return null;
  const literal = /^("(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|`[^`$]*`|[-+]?[\w.]+)\s*(?:as const\s*)?[;,]?\s*(?:(?:\/\/|#|\/\*).*)?$/.exec(m2[1])?.[1]; // a plain value; what has to be worked out is not one
  if (literal === undefined || cleaned(literal).replaceAll("_", "") !== said.replaceAll("_", "")) return null;
  return { text: `${d.name} has the value ${literal}.`, places: [line(d.file, d.line)] };
}

/** KILN's own sentence for a fact that holds, or null. `near`: the file of the text that the model named with it. */
export async function lookUp(m: Material, fact: unknown, near?: string): Promise<Known | null> {
  const f = (typeof fact === "object" && fact !== null ? fact : {}) as Record<string, unknown>, a = cleaned(f.from), b = cleaned(f.to), name = cleaned(f.name) || a;
  if (f.kind === "imports") return a && b ? imports(m, a, b) : null;
  if (f.kind === "calls") return a && b ? calls(m, a, b, near) : null;
  if (f.kind === "defined") return name ? defined(m, name) : null;
  if (f.kind === "value") return name ? value(m, name, cleaned(typeof f.value === "number" || typeof f.value === "boolean" ? String(f.value) : f.value)) : null;
  return null;
}
