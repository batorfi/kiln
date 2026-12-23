// r43 T009 (research.md R3, contracts/explore.md): what every language reader does. A reader is a small lexer, not a parser: it blanks out comments and texts, then finds imports, declarations and calls.
// Nothing here runs the code, guesses, or throws because of a file's content.
import type { Package } from "./manifests.ts";

export interface Import {
  /** As written, made into one dotted, slashed or `::` name. */
  name: string;
  line: number;
  /** `from a import x, y`: the names taken. */
  names?: string[];
  /** The name is put together at run time, so nobody can say what it is. */
  computed?: boolean;
}
export interface Definition {
  name: string;
  kind: "function" | "method" | "class" | "interface" | "type" | "enum" | "struct" | "trait" | "record" | "constant" | "macro";
  line: number;
  endLine: number;
}
export interface Call {
  /** With what stands before it: `reserve.take`. */
  name: string;
  line: number;
}
export interface FileFacts {
  imports: Import[];
  definitions: Definition[];
  calls: Call[];
  /** C# namespaces, a Go package, Rust modules: names this file declares for others. */
  declares: string[];
}
export type Resolution =
  | { file: string }
  | { folder: string }
  | { external: string }
  /** Something inside the same file or project that names no other part. */
  | { local: true }
  | { unresolved: string };

export interface CodeIndex {
  files: ReadonlySet<string>;
  /** Every folder with a file in it, "" included. */
  folders: ReadonlySet<string>;
  packages: readonly Package[];
  facts: ReadonlyMap<string, FileFacts>;
  text(path: string): Promise<string | null>;
}
export type Resolver = (imp: Import, from: string) => Resolution[];
export interface LanguageReader {
  languages: string[];
  extensions: string[];
  /** The same text, with comments and the insides of texts as spaces. */
  blank(text: string): string;
  read(path: string, text: string): FileFacts;
  /** Made once for a repository, when every file has been read. */
  resolver(index: CodeIndex): Promise<Resolver>;
  isEntry(path: string, facts: FileFacts): boolean;
}

// ── text ─────────────────────────────────────────────────────────────────────────────────────────────────────

export const folderOf = (path: string): string => { const i = path.lastIndexOf("/"); return i < 0 ? "" : path.slice(0, i); };
export const nameOf = (path: string): string => path.slice(path.lastIndexOf("/") + 1);
export const under = (root: string, path: string): boolean => root === "" || path === root || path.startsWith(`${root}/`);
export const joined = (...parts: string[]): string => parts.filter((p) => p !== "").join("/");
/** `a/./b/../c` → `a/c`; null when it leads out of the repository. */
export function normal(path: string): string | null {
  const out: string[] = [];
  for (const p of path.split("/")) {
    if (p === "" || p === ".") continue;
    if (p !== "..") out.push(p);
    else if (out.pop() === undefined) return null;
  }
  return out.join("/");
}

/** The line of a position, counted from 1. */
export function lineFinder(text: string): (at: number) => number {
  const starts = [0];
  for (let i = text.indexOf("\n"); i >= 0; i = text.indexOf("\n", i + 1)) starts.push(i + 1);
  return (at) => {
    let lo = 0, hi = starts.length - 1;
    while (lo < hi) { const mid = (lo + hi + 1) >> 1; if (starts[mid] <= at) lo = mid; else hi = mid - 1; }
    return lo + 1;
  };
}

/** Builds a text of the same length and lines, in which chosen stretches are spaces. */
export class Blanker {
  private readonly out: string[] = [];
  private at = 0;
  private readonly text: string;
  constructor(text: string) { this.text = text; }
  /** Blanks from `from` up to `to`. Calls come in order. */
  blank(from: number, to: number): void {
    if (to <= from) return;
    this.out.push(this.text.slice(this.at, from), this.text.slice(from, to).replace(/[^\n\r]/g, " "));
    this.at = to;
  }
  done(): string { return this.out.join("") + this.text.slice(this.at); }
}
/** Where a text in quotes ends: the position of its closing quote, or of the line's end when it has none. */
export function closing(text: string, from: number, quote: string, o: { escapes?: boolean; lines?: boolean } = {}): number {
  for (let i = from; i < text.length; i++) {
    if (o.escapes !== false && text[i] === "\\") { i++; continue; }
    if (text.startsWith(quote, i)) return i;
    if (!o.lines && text[i] === "\n") return i;
  }
  return text.length;
}

/** Where the block that begins at or after `at` ends, in blanked code. A `;` before any `{` ends the declaration. */
export function blockEnd(code: string, at: number, o: { until?: RegExp } = {}): number {
  let depth = 0, round = 0;
  for (let i = at; i < code.length; i++) {
    const c = code[i];
    // Braces among parameters belong to their types, and brackets inside a block to the block.
    if (depth === 0 && (c === "(" || c === "[")) round++;
    else if (depth === 0 && (c === ")" || c === "]")) round--;
    else if (round > 0) continue;
    else if (c === "{") depth++;
    else if (c === "}") { if (--depth <= 0 && !/^[ \t]*\{/.test(code.slice(i + 1, i + 40))) return i; } // `(): { a: string } {`
    else if (depth === 0 && round <= 0 && (c === ";" || (c === "\n" && o.until?.test(code.slice(at, i))))) return i;
  }
  return code.length - 1;
}

/** `name(` in blanked code. Looks back from each bracket over a limited stretch, so that no text, however strange, takes long. */
export function callsIn(code: string, lineOf: (at: number) => number, not: ReadonlySet<string>, macros = false): Call[] {
  const out: Call[] = [];
  const FAR = 200;
  for (let at = code.indexOf("("); at >= 0; at = code.indexOf("(", at + 1)) {
    const least = Math.max(0, at - FAR);
    let i = at - 1;
    while (i > least && /\s/.test(code[i])) i--;
    if (macros && code[i] === "!") i--;
    else if (code[i] === ">" && code[i - 1] !== "=" && code[i - 1] !== "-") { // `name<Type>(`
      let depth = 1;
      for (i--; i > least && depth > 0; i--) { if (code[i] === ">") depth++; else if (code[i] === "<") depth--; else if (!/[\w\s,.[\]?:]/.test(code[i])) break; }
      if (depth > 0) continue;
    }
    const end = i + 1;
    while (i >= least && /[\w$.?:]/.test(code[i])) i--;
    const name = /^[^A-Za-z_$]*([\s\S]*)$/.exec(code.slice(i + 1, end).replace(/\?\./g, ".").split(/[?]|(?<!:):(?!:)/).at(-1)!)![1];
    if (name !== "" && /[\w$]$/.test(name) && !not.has(name)) out.push({ name, line: lineOf(end - 1) });
  }
  return out;
}
/** `function a(` declares `a`; it does not call it. */
export function withoutDeclarations(calls: Call[], definitions: Definition[]): Call[] {
  const left = new Map<string, number>();
  for (const d of definitions) { const k = `${d.line} ${d.name}`; left.set(k, (left.get(k) ?? 0) + 1); }
  return calls.filter((c) => { const k = `${c.line} ${c.name}`, n = left.get(k) ?? 0; if (n > 0) left.set(k, n - 1); return n === 0; });
}
export const emptyFacts = (): FileFacts => ({ imports: [], definitions: [], calls: [], declares: [] });
