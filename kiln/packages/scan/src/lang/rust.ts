// r43 T014: Rust.
import { blockEnd, callsIn, withoutDeclarations, closing, emptyFacts, Blanker, folderOf, joined, lineFinder, nameOf, normal, under, type CodeIndex, type Definition, type FileFacts, type LanguageReader, type Resolution, type Resolver } from "./reader.ts";
import type { Package } from "./manifests.ts";

const NOT_A_CALL = new Set("if while for match loop return fn in as let mut move ref where impl dyn unsafe async await else pub use mod struct enum trait type Some None Ok Err".split(" "));

export function blankRust(text: string): string {
  const b = new Blanker(text);
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (c === "/" && text[i + 1] === "/") { const end = text.indexOf("\n", i); b.blank(i, end < 0 ? text.length : end); if (end < 0) break; i = end; }
    else if (c === "/" && text[i + 1] === "*") {
      let depth = 1, j = i + 2;
      for (; j < text.length && depth > 0; j++) { if (text.startsWith("/*", j)) { depth++; j++; } else if (text.startsWith("*/", j)) { depth--; j++; } }
      b.blank(i, j);
      i = j - 1;
    } else if (c === "r" && !/\w/.test(text[i - 1]?.replace("b", "") ?? "") && /^r#*"/.test(text.slice(i, i + 40))) {
      const hashes = /^r(#*)"/.exec(text.slice(i, i + 40))![1], from = i + hashes.length + 2, end = text.indexOf(`"${hashes}`, from);
      b.blank(from, end < 0 ? text.length : end);
      i = end < 0 ? text.length : end + hashes.length;
    } else if (c === '"') { const end = closing(text, i + 1, '"', { lines: true }); b.blank(i + 1, end); i = end; }
    else if (c === "'") { const m = /^'(?:\\(?:u\{[^}]*\}|x..|.)|[^\\'\n])'/u.exec(text.slice(i, i + 16)); if (m) { b.blank(i + 1, i + m[0].length - 1); i += m[0].length - 1; } } // else a lifetime
  }
  return b.done();
}

/** `a::{b, c::{self, d as e}}` → `a::b`, `a::c`, `a::c::d`. */
function expand(tree: string, at: number): { name: string; at: number }[] {
  const out: { name: string; at: number }[] = [];
  const walk = (from: number, to: number, prefix: string): void => {
    let start = from, depth = 0;
    const one = (a: number, z: number): void => {
      const lead = tree.slice(a, z).length - tree.slice(a, z).trimStart().length, part = tree.slice(a, z).trim();
      if (part === "") return;
      const open = part.indexOf("{");
      if (open >= 0) { walk(a + lead + open + 1, a + lead + part.lastIndexOf("}"), prefix + part.slice(0, open).replace(/\s/g, "")); return; }
      const name = (prefix + part.split(/\s+as\s+/)[0].replace(/\s/g, "")).replace(/^::/, "");
      out.push({ name: name.replace(/::(self|\*)$/, ""), at: at + a + lead });
    };
    for (let i = from; i < to; i++) { const c = tree[i]; if (c === "{") depth++; else if (c === "}") depth--; else if (c === "," && depth === 0) { one(start, i); start = i + 1; } }
    one(start, to);
  };
  walk(0, tree.length, "");
  return out;
}

function read(_path: string, text: string): FileFacts {
  const code = blankRust(text), lineOf = lineFinder(text), facts = emptyFacts();
  const found: { name: string; at: number }[] = [];
  const inUse: [number, number][] = [];
  for (const m of code.matchAll(/(?<![\w#])(use|extern\s+crate)\s+([^;]+);/g)) {
    const from = m.index + m[0].indexOf(m[2], m[1].length);
    inUse.push([m.index, m.index + m[0].length]);
    found.push(...(m[1] === "use" ? expand(m[2], from) : [{ name: m[2].split(/\s+as\s+/)[0].trim(), at: from }]));
  }
  for (const m of code.matchAll(/(?<![\w:$'])((?:r#)?[a-z_]\w*(?:::[A-Za-z_]\w*)+)/g)) if (!inUse.some(([a, z]) => m.index >= a && m.index < z)) found.push({ name: m[1], at: m.index });
  facts.imports = found.sort((a, b) => a.at - b.at).map(({ name, at }) => ({ name: name.replaceAll("r#", ""), line: lineOf(at) }));
  for (const m of code.matchAll(/(?<!\w)mod\s+(\w+)\s*([;{])/g)) facts.declares.push(`${m[2] === ";" ? "file" : "inline"} ${m[1]}`);
  const KIND: Record<string, Definition["kind"]> = { fn: "function", struct: "struct", enum: "enum", trait: "trait", type: "type", const: "constant", static: "constant", union: "struct", "macro_rules!": "macro" };
  const blocks: [number, number][] = [];
  for (const m of code.matchAll(/^[ \t]*(?:unsafe\s+)?(?:impl|(?:pub(?:\([^)]*\))?\s+)?(?:unsafe\s+)?trait)\b/gm)) { const end = blockEnd(code, m.index); blocks.push([m.index, end]); }
  for (const m of code.matchAll(/^[ \t]*((?:pub(?:\([^)]*\))?\s+)?(?:(?:default|async|unsafe|const|extern(?:\s+" *")?)\s+)*(fn|struct|enum|trait|type|const|static|union|macro_rules!)\s+(?:mut\s+)?(\w+))/gm)) {
    if (m[3] === "_" || (m[2] === "const" && m[3] === "fn")) continue;
    const at = m.index + m[0].length - m[1].length, inside = blocks.some(([a, z]) => at > a && at < z);
    facts.definitions.push({ name: m[3], kind: m[2] === "fn" && inside ? "method" : KIND[m[2]], line: lineOf(at), endLine: lineOf(blockEnd(code, m.index + m[0].length)) });
  }
  facts.calls = withoutDeclarations(callsIn(code, lineOf, NOT_A_CALL, true), facts.definitions);
  return facts;
}

async function resolver(index: CodeIndex): Promise<Resolver> {
  const crates = index.packages.filter((p) => p.ecosystem === "rust").sort((a, b) => b.root.length - a.root.length);
  const ident = (name: string): string => name.replaceAll("-", "_");
  const libOf = (p: Package): { name: string; file: string | null } => {
    const lib = p.data.lib as { name?: string; path?: string } | undefined, path = normal(joined(p.root, lib?.path ?? "src/lib.rs"));
    return { name: ident(lib?.name ?? p.name), file: path !== null && index.files.has(path) ? path : null };
  };
  /** The file a crate begins with, seen from one of its files: `src/lib.rs`, `src/main.rs`, or the file itself for a test or an example. */
  const rootFileOf = (p: Package, from: string): string => {
    const rest = p.root === "" ? from : from.slice(p.root.length + 1);
    const main = joined(p.root, "src/main.rs"), lib = libOf(p).file;
    if (from === main || from === lib) return from;
    const own = /^(src\/bin|tests|examples|benches)\/([^/]+)/.exec(rest);
    if (own) { const folder = joined(p.root, own[0]); return own[2].endsWith(".rs") ? from : index.files.has(`${folder}/main.rs`) ? `${folder}/main.rs` : from; }
    return lib ?? (index.files.has(main) ? main : from);
  };
  /** The folder in which a file's own modules are. */
  const childFolder = (file: string, root: string): string => (file === root || nameOf(file) === "mod.rs" ? folderOf(file) : file.slice(0, -3));
  /** Follows `a::b::C` through files, from a file. Ends at the last one that is a file. */
  const follow = (file: string, root: string, path: string[]): { file: string; rest: string[] } => {
    let at = file, i = 0;
    for (; i < path.length; i++) {
      const base = joined(childFolder(at, root), path[i]), next = [`${base}.rs`, `${base}/mod.rs`].find((f) => index.files.has(f));
      if (!next || !index.facts.get(at)?.declares.includes(`file ${path[i]}`)) break;
      at = next;
    }
    return { file: at, rest: path.slice(i) };
  };
  const words = new Map<string, Set<string>>();
  for (const f of index.files) if (f.endsWith(".rs")) words.set(f, new Set((blankRust((await index.text(f)) ?? "")).match(/\w+/g) ?? []));
  /** A name that a file neither defines, nor takes from elsewhere, nor makes with a macro, is not there. */
  const holds = (file: string, name: string): boolean => name === "" || (words.get(file)?.has(name) ?? true) || (index.facts.get(file)?.imports.length ?? 0) > 0 && /::\*/.test(starred.get(file) ?? "");
  const starred = new Map<string, string>();
  for (const f of index.files) if (f.endsWith(".rs")) starred.set(f, ((await index.text(f)) ?? "").match(/::\*/g)?.join("") ?? "");

  return (imp, from) => {
    const crate = crates.find((p) => under(p.root, from)), parts = imp.name.split("::").filter((p) => p !== "");
    if (!crate || parts.length === 0) return [{ external: parts[0] ?? imp.name }];
    const root = rootFileOf(crate, from);
    const end = (start: string, rootFile: string, path: string[]): Resolution[] => {
      const { file, rest } = follow(start, rootFile, path);
      return [rest.length > 0 && !holds(file, rest[0]) ? { unresolved: `${rest[0]} is not in ${file}` } : file === from ? { local: true } : { file }];
    };
    let [first, ...rest] = parts;
    if (first === "crate" || first === "$crate") return end(root, root, rest);
    if (first === "self") return end(from, root, rest);
    if (first === "super") {
      let at = from;
      for (; first === "super"; [first, ...rest] = rest) {
        const folder = nameOf(at) === "mod.rs" ? folderOf(folderOf(at)) : folderOf(at);
        const up = folder === folderOf(root) ? root : [`${folder}.rs`, `${folder}/mod.rs`].find((f) => index.files.has(f));
        // An inline module, such as `mod tests { use super::*; }`, has the file itself above it.
        if (index.facts.get(at)?.declares.some((d) => d.startsWith("inline "))) return [{ local: true }];
        if (!up) return [{ unresolved: "there is no module above it" }];
        at = up;
        if (rest.length === 0) return [at === from ? { local: true } : { file: at }];
      }
      return end(at, root, [first, ...rest]);
    }
    if (index.facts.get(from)?.declares.includes(`file ${first}`)) return end(from, root, parts);
    if (index.facts.get(from)?.declares.includes(`inline ${first}`)) return [{ local: true }];
    const used = crate.uses.find((u) => ident(u.as ?? "") === first), other = used ? crates.find((p) => p.root === used.path) : undefined;
    if (other) { const lib = libOf(other).file; return lib ? end(lib, lib, rest) : [{ folder: other.root }]; }
    const own = libOf(crate);
    if (first === own.name && own.file) return own.file === root && from === root ? [{ local: true }] : end(own.file, own.file, rest);
    return [{ external: first }];
  };
}

export const rust: LanguageReader = {
  languages: ["Rust"], extensions: [".rs"], blank: (t) => blankRust(t), read, resolver,
  isEntry: (path) => /(^|\/)src\/(main|lib)\.rs$/.test(path) || /(^|\/)src\/bin\/([^/]+|[^/]+\/main)\.rs$/.test(path),
};
