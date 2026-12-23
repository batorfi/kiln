// r43 T015: Go. An import path names its folder exactly.
import { blockEnd, callsIn, withoutDeclarations, closing, emptyFacts, Blanker, joined, lineFinder, under, type CodeIndex, type Definition, type FileFacts, type LanguageReader, type Resolver } from "./reader.ts";

const NOT_A_CALL = new Set("if for switch select return func go defer range case var const type import package map chan struct interface else".split(" "));

export function blankGo(text: string): string {
  const b = new Blanker(text);
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (c === "/" && text[i + 1] === "/") { const end = text.indexOf("\n", i); b.blank(i, end < 0 ? text.length : end); if (end < 0) break; i = end; }
    else if (c === "/" && text[i + 1] === "*") { const end = text.indexOf("*/", i + 2); b.blank(i, end < 0 ? text.length : end + 2); if (end < 0) break; i = end + 1; }
    else if (c === '"' || c === "'" || c === "`") { const end = closing(text, i + 1, c, { escapes: c !== "`", lines: c === "`" }); b.blank(i + 1, end); i = end; }
  }
  return b.done();
}

function read(_path: string, text: string): FileFacts {
  const code = blankGo(text), lineOf = lineFinder(text), facts = emptyFacts();
  const pkg = /^[ \t]*package[ \t]+(\w+)/m.exec(code);
  if (pkg) facts.declares.push(pkg[1]);
  const spec = /(["`])([ ]*)\1/g;
  for (const m of code.matchAll(/^[ \t]*import\b\s*(\(([^)]*)\)|[^\n;]*)/gm)) {
    const from = m.index + m[0].length - m[1].length;
    for (const s of m[1].matchAll(spec)) facts.imports.push({ name: text.slice(from + s.index + 1, from + s.index + 1 + s[2].length), line: lineOf(from + s.index) });
  }
  const define = (name: string, kind: Definition["kind"], at: number, end: number): void => { if (name !== "_") facts.definitions.push({ name, kind, line: lineOf(at), endLine: lineOf(end) }); };
  /** To the `}` that begins a line: a Go function's own. One on a single line ends there. */
  const functionEnd = (at: number): number => { const nl = code.indexOf("\n", at), line = code.slice(at, nl < 0 ? undefined : nl); if (/\}\s*$/.test(line) || !line.includes("{")) return nl < 0 ? code.length - 1 : nl - 1; const m = /\n\}/.exec(code.slice(at)); return m ? at + m.index + 1 : blockEnd(code, at); };
  for (const m of code.matchAll(/^func\s+(\([^)]*\)\s*)?(\w+)/gm)) define(m[2], m[1] ? "method" : "function", m.index, functionEnd(m.index));
  const typeKind = (rest: string): Definition["kind"] => (/^(?:\[[^\]]*\]\s*)?struct\b/.test(rest) ? "struct" : /^(?:\[[^\]]*\]\s*)?interface\b/.test(rest) ? "interface" : "type");
  const END = /\S\s*$/;
  for (const m of code.matchAll(/^type\s+(\w+)\s*([^\n]*)/gm)) define(m[1], typeKind(m[2]), m.index, blockEnd(code, m.index, { until: END }));
  for (const m of code.matchAll(/^(?:const|var)\s+(\w+)/gm)) define(m[1], "constant", m.index, blockEnd(code, m.index, { until: END }));
  for (const m of code.matchAll(/^(type|const|var)\s*\(([\s\S]*?)^\)/gm)) {
    const from = m.index + m[0].indexOf("(") + 1;
    for (const s of m[2].matchAll(/^\t(\w+)\b[ \t]*([^\n]*)/gm)) define(s[1], m[1] === "type" ? typeKind(s[2]) : "constant", from + s.index, blockEnd(code, from + s.index, { until: END }));
  }
  facts.calls = withoutDeclarations(callsIn(code, lineOf, NOT_A_CALL), facts.definitions);
  return facts;
}

async function resolver(index: CodeIndex): Promise<Resolver> {
  const modules = index.packages.filter((p) => p.ecosystem === "go");
  const goFolders = new Set([...index.files].filter((f) => f.endsWith(".go")).map((f) => (f.includes("/") ? f.slice(0, f.lastIndexOf("/")) : "")));
  const within = (path: string, prefix: string): boolean => path === prefix || path.startsWith(`${prefix}/`);
  return (imp, from) => {
    const own = modules.filter((m) => under(m.root, from)).sort((a, b) => b.root.length - a.root.length)[0];
    const replaced = Object.entries((own?.data.replace ?? {}) as Record<string, string>).map(([name, root]) => ({ name, root }));
    const known = [...replaced, ...modules].filter((m) => within(imp.name, m.name)).sort((a, b) => b.name.length - a.name.length)[0];
    if (!known) return [{ external: imp.name }];
    const folder = joined(known.root, imp.name.slice(known.name.length + 1));
    return [goFolders.has(folder) ? { folder } : { unresolved: "there is no Go file in that folder in this commit" }];
  };
}

export const go: LanguageReader = {
  languages: ["Go"], extensions: [".go"], blank: (t) => blankGo(t), read, resolver,
  isEntry: (_path, facts) => facts.declares[0] === "main" && facts.definitions.some((d) => d.name === "main" && d.kind === "function"),
};
