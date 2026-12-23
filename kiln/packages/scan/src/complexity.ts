// r43 T024 (FR-015, research.md R4): how deeply the lines of a file are nested, added up over its lines of code. It works for any text language, and a person can recount it.
// Limits, stated on the page: unusual formatting misleads it, and a renamed file starts a new count of changes.
import { readerFor } from "./lang/index.ts";
import { looksGenerated, looksVendored } from "./kilnignore.ts";
import { codeLanguageOf } from "./languages.ts";
import type { Source } from "./source.ts";
import { MAX_CODE, outOfMap } from "./structure.ts";

export interface Complexity {
  value: number;
  /** Lines of code: without comments and blank lines. */
  lines: number;
}
export type ComplexityFact = Record<string, Complexity>;

/** Lines that are only a comment, for languages without a reader of their own. */
const withoutComments = (text: string): string => text.replace(/\/\*[\s\S]*?\*\//g, (c) => c.replace(/[^\n]/g, " ")).replace(/^[ \t]*(\/\/|#(?!include|define|if|end|else)|--).*$/gm, "");

export function complexityOf(path: string, text: string): Complexity {
  const reader = readerFor(path), code = reader ? reader.blank(text) : withoutComments(text);
  const indents: number[] = [];
  for (const l of code.split("\n")) {
    if (/^[\s"'`]*$/.test(l)) continue; // nothing, or the quotes of a long text
    let n = 0;
    for (const c of l) { if (c === "\t") n += 4; else if (c === " ") n++; else break; }
    indents.push(n);
  }
  // One level is the most frequent step inwards from one line of code to the next.
  const steps = new Map<number, number>();
  for (let i = 1; i < indents.length; i++) { const d = indents[i] - indents[i - 1]; if (d > 0) steps.set(d, (steps.get(d) ?? 0) + 1); }
  const step = [...steps].sort((a, b) => b[1] - a[1] || a[0] - b[0])[0]?.[0] ?? 4;
  return { value: indents.reduce((sum, n) => sum + Math.floor(n / step), 0), lines: indents.length };
}

/** Every file with code that belongs to the repository itself: nothing generated, copied from others, or prepared for tests. */
export async function runComplexity(source: Source): Promise<ComplexityFact> {
  const out: ComplexityFact = {};
  for (const f of source.files) {
    if (codeLanguageOf(f.relPath) === null || looksVendored(f.relPath) || outOfMap(f.relPath) || f.size > MAX_CODE) continue;
    const text = await source.text(f.relPath);
    if (text === null || text.includes("\0") || looksGenerated(text.slice(0, 500))) continue;
    out[f.relPath] = complexityOf(f.relPath, text);
  }
  return out;
}
