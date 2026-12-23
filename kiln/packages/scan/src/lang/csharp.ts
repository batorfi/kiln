// r43 T016: C#. A `using` names a namespace, not a file, so it leads to the one part that declares it. Declared by several parts, it is not resolved: nobody can say from the name alone.
import { blockEnd, callsIn, withoutDeclarations, closing, emptyFacts, Blanker, lineFinder, nameOf, type CodeIndex, type Definition, type FileFacts, type LanguageReader, type Resolver } from "./reader.ts";

const NOT_A_CALL = new Set("if for foreach while switch catch return using lock new typeof nameof sizeof default when where await base this else do in is as out ref var throw fixed checked unchecked get set init add remove".split(" "));

export function blankCSharp(text: string): string {
  const b = new Blanker(text);
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (c === "/" && text[i + 1] === "/") { const end = text.indexOf("\n", i); b.blank(i, end < 0 ? text.length : end); if (end < 0) break; i = end; }
    else if (c === "/" && text[i + 1] === "*") { const end = text.indexOf("*/", i + 2); b.blank(i, end < 0 ? text.length : end + 2); if (end < 0) break; i = end + 1; }
    else if (c === "#" && /(^|\n)[ \t]*$/.test(text.slice(Math.max(0, i - 80), i))) { const end = text.indexOf("\n", i); b.blank(i, end < 0 ? text.length : end); if (end < 0) break; i = end; }
    else if (c === '"') {
      const raw = /^"{3,}/.exec(text.slice(i, i + 20))?.[0];
      if (raw) { const end = text.indexOf(raw, i + raw.length); b.blank(i + raw.length, end < 0 ? text.length : end); i = end < 0 ? text.length : end + raw.length - 1; continue; }
      if (/@\$?$|\$@$/.test(text.slice(Math.max(0, i - 2), i))) { let end = i + 1; while (end < text.length && (text[end] !== '"' || text[end + 1] === '"')) end += text[end] === '"' ? 2 : 1; b.blank(i + 1, end); i = end; continue; }
      const end = closing(text, i + 1, '"');
      b.blank(i + 1, end);
      i = end;
    } else if (c === "'") { const m = /^'(?:\\[^'\n]{1,9}|\\'|[^\\'\n])'/.exec(text.slice(i, i + 14)); if (m) { b.blank(i + 1, i + m[0].length - 1); i += m[0].length - 1; } }
  }
  return b.done();
}

function read(_path: string, source: string): FileFacts {
  const text = source.replace(/^\uFEFF/, " ");
  const code = blankCSharp(text), lineOf = lineFinder(text), facts = emptyFacts();
  for (const m of code.matchAll(/^[ \t]*(?:global\s+)?using\s+(?:static\s+)?(?:(?:unsafe\s+)?\w+\s*=\s*)?((?:global::)?[A-Za-z_@][\w.@]*)\s*(<[^;]*>)?\s*;/gm)) facts.imports.push({ name: m[1].replace("global::", "").replaceAll("@", ""), line: lineOf(m.index + m[0].length - m[0].trimStart().length) });
  const spaces: { name: string; from: number; to: number }[] = [];
  for (const m of code.matchAll(/^[ \t]*namespace\s+([\w.@]+)\s*([;{])/gm)) {
    const to = m[2] === ";" ? code.length : blockEnd(code, m.index), outer = spaces.filter((s) => m.index > s.from && m.index < s.to).at(-1);
    const name = outer ? `${outer.name}.${m[1]}` : m[1];
    spaces.push({ name, from: m.index, to });
    if (!facts.declares.includes(name)) facts.declares.push(name);
  }
  const define = (name: string, kind: Definition["kind"], at: number, end: number): void => { facts.definitions.push({ name, kind, line: lineOf(at), endLine: lineOf(end) }); };
  const WORD = "(?:(?:public|private|protected|internal|static|sealed|abstract|partial|readonly|ref|unsafe|file|new|virtual|override|async|extern|const|required|volatile)\\s+)";
  const ATTR = "(?:\\[[^\\]\\n]*\\]\\s*)*";
  for (const m of code.matchAll(new RegExp(`^[ \\t]*${ATTR}(${WORD}*(class|struct|interface|enum|record(?:\\s+(?:class|struct))?)\\s+(\\w+))`, "gm"))) define(m[3], m[2].startsWith("record") ? "record" : (m[2] as "class"), m.index + m[0].length - m[1].length, blockEnd(code, m.index + m[0].length));
  for (const m of code.matchAll(new RegExp(`^[ \\t]*${ATTR}(${WORD}*const\\s+[\\w.?<>\\[\\]]+\\s+(\\w+)\\s*=)`, "gm"))) define(m[2], "constant", m.index + m[0].length - m[1].length, blockEnd(code, m.index + m[0].length));
  for (const m of code.matchAll(new RegExp(`^[ \\t]*${ATTR}(${WORD}*(?:(?:[\\w.]+(?:<[^;(){}=]*>)?|\\([^;(){}=]*\\))[?\\[\\],]*\\s+)?(\\w+)\\s*(?:<[\\w\\s,]*>)?\\((?:[^(){};]|\\([^()]*\\))*\\)\\s*(?:where\\s[^{;=]+|:\\s*(?:base|this)\\s*\\([^{};]*\\)\\s*)?)(?=\\{|=>|;)`, "gm"))) {
    const words = m[1].trim().split(/\s+/);
    if (NOT_A_CALL.has(m[2]) || NOT_A_CALL.has(words[0]) && words[0] !== "new") continue;
    const after = code[m.index + m[0].length];
    if (after === ";" && !new RegExp(`^${WORD}*(abstract|extern|partial)`).test(m[1])) continue; // a call, or a method of an interface, which has nothing in it
    if (!/^(public|private|protected|internal|static|override|virtual|async|abstract|extern|partial|unsafe|sealed|new)$/.test(words[0]) && words[0].startsWith(m[2])) continue; // `Do(x) {` : no type before it
    define(m[2], "method", m.index + m[0].length - m[1].length, blockEnd(code, m.index + m[0].length));
  }
  facts.calls = withoutDeclarations(callsIn(code, lineOf, NOT_A_CALL), facts.definitions);
  return facts;
}

async function resolver(index: CodeIndex): Promise<Resolver> {
  const declared = new Map<string, string[]>();
  const parents = new Set<string>();
  for (const [file, f] of index.facts) if (file.endsWith(".cs")) for (const n of f.declares) {
    declared.set(n, [...(declared.get(n) ?? []), file]);
    for (let i = n.lastIndexOf("."); i > 0; i = n.lastIndexOf(".", i - 1)) parents.add(n.slice(0, i));
  }
  const firsts = new Set([...declared.keys()].map((n) => n.split(".")[0]));
  return (imp) => {
    // `using static A.B.Type` and `using X = A.B.Type` name a type: its namespace is what stands before it.
    for (let n = imp.name, whole = true; n !== ""; n = n.includes(".") ? n.slice(0, n.lastIndexOf(".")) : "", whole = false) {
      const files = declared.get(n);
      if (!files) { if (whole && parents.has(n)) return [{ local: true }]; continue; }
      const type = whole ? "" : imp.name.slice(n.length + 1).split(".")[0];
      if (type === "") return files.map((file) => ({ file }));
      const holding = files.filter((f) => index.facts.get(f)!.definitions.some((d) => d.name === type));
      return holding.length > 0 ? holding.map((file) => ({ file })) : [{ unresolved: `${type} is not in the namespace ${n}` }];
    }
    return [firsts.has(imp.name.split(".")[0]) && !/^(System|Microsoft)(\.|$)/.test(imp.name) ? { unresolved: "no file in this commit declares this namespace" } : { external: imp.name }];
  };
}

export const csharp: LanguageReader = {
  languages: ["C#"], extensions: [".cs"], blank: (t) => blankCSharp(t), read, resolver,
  isEntry: (path, facts) => nameOf(path) === "Program.cs" || facts.definitions.some((d) => d.name === "Main" && d.kind === "method"),
};
