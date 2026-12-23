// r43 T012: TypeScript and JavaScript.
import { blockEnd, callsIn, withoutDeclarations, closing, emptyFacts, Blanker, folderOf, joined, lineFinder, nameOf, normal, under, type CodeIndex, type Definition, type FileFacts, type Import, type LanguageReader, type Resolution, type Resolver } from "./reader.ts";
import { looseJson, type Package } from "./manifests.ts";

const EXT = [".ts", ".tsx", ".mts", ".cts", ".js", ".jsx", ".mjs", ".cjs"];
const BUILT_IN = new Set("assert async_hooks buffer child_process cluster console constants crypto dgram diagnostics_channel dns domain events fs http http2 https inspector module net os path perf_hooks process punycode querystring readline repl stream string_decoder sys timers tls trace_events tty url util v8 vm wasi worker_threads zlib".split(" "));
const NOT_A_CALL = new Set("if for while switch catch function return typeof await import require super new in of do else with yield void delete throw case async constructor".split(" "));

/** Comments, texts and patterns as spaces; the quotes stay, and so does the code inside `${…}`. */
export function blankScript(text: string): string {
  const b = new Blanker(text);
  const templates: number[] = []; // for each open `${`, the braces open inside it
  let last = "", word = "";
  const template = (from: number): number => {
    let start = from;
    for (let i = from; i < text.length; i++) {
      if (text[i] === "\\") i++;
      else if (text[i] === "`") { b.blank(start, i); return i; }
      else if (text[i] === "$" && text[i + 1] === "{") { b.blank(start, i); templates.push(0); return i + 1; }
    }
    b.blank(start, text.length);
    return text.length;
  };
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (c === "/" && text[i + 1] === "/") { const end = text.indexOf("\n", i); b.blank(i, end < 0 ? text.length : end); if (end < 0) break; i = end - 1; continue; }
    if (c === "/" && text[i + 1] === "*") { const end = text.indexOf("*/", i + 2); b.blank(i, end < 0 ? text.length : end + 2); if (end < 0) break; i = end + 1; continue; }
    if (c === '"' || c === "'") { const end = closing(text, i + 1, c); b.blank(i + 1, end); i = end; last = c; word = ""; continue; }
    if (c === "`") { i = template(i + 1); last = "`"; word = ""; continue; }
    if (c === "/" && (last === "" || "(,=:[!&|?{;+-*%~^".includes(last) || (last === ">" && text[i - 1] === " " && /=>\s*$/.test(text.slice(Math.max(0, i - 4), i))) || /^(return|typeof|case|in|of|do|else|void|delete|throw|await|yield)$/.test(word))) {
      let end = i + 1, set = false;
      for (; end < text.length && text[end] !== "\n"; end++) { if (text[end] === "\\") end++; else if (text[end] === "[") set = true; else if (text[end] === "]") set = false; else if (text[end] === "/" && !set) break; }
      if (text[end] === "/") { b.blank(i + 1, end); i = end; last = "/"; word = ""; continue; }
    }
    if (templates.length > 0) {
      if (c === "{") templates[templates.length - 1]++;
      else if (c === "}" && templates[templates.length - 1]-- === 0) { templates.pop(); i = template(i + 1); last = "`"; word = ""; continue; }
    }
    if (/[\w$]/.test(c)) word = /[\w$]/.test(text[i - 1] ?? "") ? word + c : c;
    if (!/\s/.test(c)) { last = c; if (!/[\w$]/.test(c)) word = ""; }
  }
  return b.done();
}

function read(_path: string, source: string): FileFacts {
  const text = source.replace(/^#![^\n]*/, (l) => " ".repeat(l.length));
  const code = blankScript(text), lineOf = lineFinder(text), facts = emptyFacts();
  const imports: (Import & { at: number })[] = [];
  for (const m of code.matchAll(/(?<![.\w$])(?:from\s*|import\s*\(\s*|import\s*|require\s*\(\s*)(["'`])([^"'`]*)\1/g)) {
    if (m[2].trim() !== "") continue; // a `${…}` inside: below
    const end = m.index + m[0].length - 1, name = text.slice(end - m[2].length, end);
    if (name !== "") imports.push({ name, line: lineOf(end), at: m.index });
  }
  for (const m of code.matchAll(/(?<![.\w$])(?:import|require)\s*\(\s*(?:[A-Za-z_$(]|`[^`]*\S)/g)) if (!/^(?:import|require)\s*\(\s*`\s*`/.test(m[0]) && !/\b(?:function|async)\s*$/.test(code.slice(Math.max(0, m.index - 12), m.index))) imports.push({ name: "(built at run time)", line: lineOf(m.index), computed: true, at: m.index });
  facts.imports = imports.sort((a, b) => a.at - b.at).map(({ at: _at, ...i }) => i);

  const define = (name: string, kind: Definition["kind"], at: number, end: number): void => { facts.definitions.push({ name, kind, line: lineOf(at), endLine: lineOf(end) }); };
  const startOf = (m: RegExpMatchArray): number => m.index! + m[0].length - m[0].trimStart().length;
  const LINE_END = /[^\s,=(&|?:+<]\s*$/; // without semicolons, a statement ends with its line, unless the line asks for more
  for (const m of code.matchAll(/(?<![.\w$])(?:export\s+)?(?:default\s+)?(?:declare\s+)?(?:async\s+)?function\s*\*?\s*([\w$]+)/g)) define(m[1], "function", startOf(m), blockEnd(code, m.index + m[0].length));
  for (const m of code.matchAll(/(?<![.\w$])(?:export\s+)?(?:default\s+)?(?:declare\s+)?(?:abstract\s+)?(class|interface|enum|const enum)\s+([\w$]+)/g)) if (m[2] !== "extends") define(m[2], m[1] === "const enum" ? "enum" : (m[1] as "class"), startOf(m), blockEnd(code, m.index + m[0].length));
  for (const m of code.matchAll(/^[ \t]*(?:export\s+)?(?:declare\s+)?type\s+([\w$]+)\s*(?:<[^=]*>)?\s*=/gm)) define(m[1], "type", startOf(m), blockEnd(code, m.index + m[0].length, { until: LINE_END }));
  for (const m of code.matchAll(/^([ \t]*)(?:export\s+)?(?:const|let|var)\s+([\w$]+)\s*(?::[^=\n]+(?:=>[^=\n]+)?)?=\s*(?=(\S?[^\n]*))/gm)) {
    const fn = /^(?:async\s+)?(?:function\b|\([^]*?\)\s*(?::[^=]+)?=>|[\w$]+\s*=>|<[^>]*>\s*\()/.test(code.slice(m.index + m[0].length, m.index + m[0].length + 600));
    if (fn || m[1] === "") define(m[2], fn ? "function" : "constant", startOf(m), blockEnd(code, m.index + m[0].length, { until: LINE_END }));
  }
  for (const m of code.matchAll(/^[ \t]*(?:module\.)?exports\.([\w$]+)\s*=\s*(?:async\s+)?(?:function\b|\([^)]*\)\s*=>|[\w$]+\s*=>)/gm)) define(m[1], "function", startOf(m), blockEnd(code, m.index + m[0].length, { until: LINE_END }));
  for (const m of code.matchAll(/^[ \t]+(?:(?:public|private|protected|static|async|get|set|override|abstract)\s+)*(?:\*\s*)?(#?[\w$]+)\s*(?:<[^>()]*>)?\((?:[^(){};]|\([^()]*\)|\{[^{}]*\})*\)\s*(?::\s*[^{;=]+)?\{/gm)) if (!NOT_A_CALL.has(m[1]) || m[1] === "constructor") define(m[1], "method", startOf(m), blockEnd(code, m.index + m[0].length - 1));
  facts.calls = withoutDeclarations(callsIn(code, lineOf, NOT_A_CALL), facts.definitions);
  return facts;
}

/** `{"./a/*": "./src/*.ts"}`: the targets of a name, the most exact entry first. */
function mapped(map: unknown, name: string): string[] | null {
  if (typeof map !== "object" || map === null) return null;
  const targets = (v: unknown, star: string): string[] => (typeof v === "string" ? [v.replaceAll("*", star)] : Array.isArray(v) ? v.flatMap((x) => targets(x, star)) : v && typeof v === "object" ? Object.values(v).flatMap((x) => targets(x, star)) : []);
  if (Object.hasOwn(map, name)) return targets((map as Record<string, unknown>)[name], "");
  for (const key of Object.keys(map).filter((k) => k.includes("*")).sort((a, b) => b.indexOf("*") - a.indexOf("*"))) {
    const [before, after] = key.split("*");
    if (name.startsWith(before) && name.endsWith(after) && name.length >= before.length + after.length) return targets((map as Record<string, unknown>)[key], name.slice(before.length, name.length - after.length));
  }
  return null;
}

interface Paths { root: string; base: string | null; paths: Record<string, unknown> | null; pathsFrom: string }
async function configs(index: CodeIndex): Promise<Paths[]> {
  const load = async (file: string, depth: number): Promise<Omit<Paths, "root"> | null> => {
    const text = depth > 8 ? null : await index.text(file);
    if (text === null) return null;
    let data: { extends?: unknown; compilerOptions?: { baseUrl?: unknown; paths?: unknown } };
    try { data = looseJson(text) as typeof data; } catch { return null; }
    let found: Omit<Paths, "root"> = { base: null, paths: null, pathsFrom: folderOf(file) };
    for (const e of [data.extends].flat()) if (typeof e === "string" && e.startsWith(".")) {
      const at = normal(joined(folderOf(file), e));
      for (const f of at === null ? [] : [at, `${at}.json`]) if (index.files.has(f)) { found = (await load(f, depth + 1)) ?? found; break; }
    }
    const o = data.compilerOptions ?? {};
    if (typeof o.baseUrl === "string") found.base = normal(joined(folderOf(file), o.baseUrl));
    if (o.paths && typeof o.paths === "object") found = { ...found, paths: o.paths as Record<string, unknown>, pathsFrom: folderOf(file) };
    return found;
  };
  const out: Paths[] = [];
  for (const file of index.files) if (/^[tj]sconfig(\.\w+)?\.json$/.test(nameOf(file))) { const c = await load(file, 0); if (c && (c.paths || c.base !== null)) out.push({ root: folderOf(file), ...c }); }
  return out.sort((a, b) => b.root.length - a.root.length);
}

async function resolver(index: CodeIndex): Promise<Resolver> {
  const packages = index.packages.filter((p) => p.ecosystem === "javascript").sort((a, b) => b.root.length - a.root.length);
  const byName = new Map(packages.map((p) => [p.name, p]));
  const paths = await configs(index);
  const find = (path: string | null): string | null => {
    if (path === null) return null;
    if (path !== "" && index.files.has(path)) return path;
    const source = path.replace(/\.(m|c)?jsx?$/, (_, k = "") => `.${k}ts`);
    for (const p of [source, `${source}x`]) if (source !== path && index.files.has(p)) return p;
    for (const e of [...EXT, ".d.ts", ".json", ".vue", ".svelte"]) if (index.files.has(path + e)) return path + e;
    for (const e of EXT) { const p = joined(path, `index${e}`); if (index.files.has(p)) return p; }
    return null;
  };
  const inPackage = (p: Package, rest: string): Resolution => {
    const targets = mapped(p.data.exports, rest === "" ? "." : `./${rest}`) ?? (rest === "" ? [p.data.exports, p.data.source, p.data.module, p.data.main].filter((t): t is string => typeof t === "string") : [rest, `src/${rest}`]);
    for (const t of [...targets, ...(rest === "" ? ["src/index", "index"] : [])]) { const f = find(normal(joined(p.root, t))); if (f) return { file: f }; }
    return { folder: p.root }; // built output, not in the repository: the package is known all the same
  };
  return (imp, from) => {
    if (imp.computed) return [{ unresolved: "the name is built at run time" }];
    const name = imp.name.replace(/[?#](?!.*\/).*$/, (q, at) => (at === 0 ? q : "")), here = folderOf(from);
    if (/^\.{1,2}(\/|$)/.test(name)) { const f = find(normal(joined(here, name))); return [f ? { file: f } : { unresolved: "there is no such file in this commit" }]; }
    if (/^node:/.test(name) || (BUILT_IN.has(name.split("/")[0]) && !byName.has(name))) return [{ external: name }];
    const own = packages.find((p) => under(p.root, from));
    if (name.startsWith("#")) {
      for (const p of packages.filter((q) => under(q.root, from))) for (const t of mapped(p.data.imports, name) ?? []) { if (!t.startsWith(".")) return [{ external: t }]; const f = find(normal(joined(p.root, t))); if (f) return [{ file: f }]; }
      return [{ unresolved: "no package.json above it maps this name to a file" }];
    }
    for (const c of paths) {
      if (!under(c.root, from)) continue;
      const targets = mapped(c.paths, name);
      for (const t of targets ?? []) { const f = find(normal(joined(c.base ?? c.pathsFrom, t))); if (f) return [{ file: f }]; }
      const based = c.base === null ? null : find(normal(joined(c.base, name)));
      if (based) return [{ file: based }];
      if (targets && targets.length > 0 && !Object.hasOwn(c.paths ?? {}, "*")) return [{ unresolved: "tsconfig maps this name to a file that is not in this commit" }];
      break;
    }
    const id = name.startsWith("@") ? name.split("/").slice(0, 2).join("/") : name.split("/")[0];
    const p = byName.get(id);
    if (p) return [p === own ? { local: true } : inPackage(p, name.slice(id.length + 1))];
    if (/^(@|~)\/|^\/|^~/.test(name)) return [{ unresolved: "a short name that no tsconfig explains" }];
    return [{ external: id }];
  };
}

export const javascript: LanguageReader = {
  languages: ["TypeScript", "JavaScript"], extensions: EXT, blank: (t) => blankScript(t), read, resolver,
  isEntry: (path) => /^(index|main|cli)\.([mc]?[jt]s|[jt]sx)$/.test(nameOf(path)),
};
