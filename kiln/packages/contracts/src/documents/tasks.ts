// r63 T031 (FR-030, research R7): the approved `tasks.md` as KILN carries it out: one step for each task, in the order in which they stand there.
// Pure. A model wrote the text. A path from it says where a step may write, so only a plain path inside the project counts.
import { partsOf } from "./parts.ts";

export interface BuildTask {
  id: string;
  /** One line, for a page and for the title of a commit. */
  title: string;
  /** All that the task says. */
  says: string;
  /** Files and folders (`src/pay/**`) that it names, from the top of the project. */
  files: string[];
  requirements: string[];
  /** A test that fails until the next task that is none. */
  test: boolean;
}
/** So many tests may wait for the task that makes them pass. */
export const MOST_HELD = 3;
const MARK = /\[test\]/i, LABEL = /\[(?:P|test|US\d{1,3})\]/gi, BARE = /^(?:Makefile|Dockerfile|Rakefile|Gemfile|Procfile|Justfile)$/, IS_TEST = /(?:^|\/)(?:tests?|__tests__|specs?|e2e)\/|(?:\.|_|-)(?:test|spec)s?\.[a-z0-9]{1,6}$|(?:^|\/)test_[^/]+\.py$|Tests?\.(?:cs|java|kt)$/;
/** A path that a word of a task stands for, or null. */
export function pathIn(word: string): string | null {
  if (word.length < 2 || word.length > 300) return null;
  let w = word.replace(/^["'(<[]+/, "").replace(/[)"'>,;:\]]+$/, ""); const code = w.startsWith("`"); w = w.replaceAll("`", "").replace(/[.,;:]+$/, "").replace(/^\.\//, "").replace(/:\d+(?:-\d+)?$/, "");
  if (w === "" || w.startsWith("/") || w.startsWith("~") || /[^\w./@*+()[\]$ -]/.test(w) || w.includes("//") || /^[a-z]+:/i.test(w)) return null;
  const parts = w.split("/"), last = parts.at(-1)!; if (parts.some((p) => p === ".." || p === "." || p.toLowerCase() === ".git" || p === "node_modules") || /^\*+$/.test(parts[0]!)) return null; // all of the project is no place
  if (last === "") return parts.length > 1 ? `${w}**` : null;
  if (parts.length > 1) return code || /\.[A-Za-z0-9]{1,10}$|\*/.test(last) || BARE.test(last) ? w : null; // "and/or" is no path
  return BARE.test(w) ? (code ? w : null) : /^\.?[\w-]+(?:\.[\w-]+)*\.[A-Za-z][A-Za-z0-9]{0,9}$/.test(w) && !/^(?:e\.g|i\.e)$/i.test(w) ? w : null;
}
const filesIn = (text: string): string[] => [...new Set(text.split(/\s+/).flatMap((w) => { const p = pathIn(w); return p === null ? [] : [p]; }))].slice(0, 60);
/** r63 T048: models wrap their lines, so the first sentence can go on in the next ones. */
function beginOf(says: string): string { const lines = says.split("\n"); let t = lines[0] ?? ""; for (let i = 1; i < Math.min(lines.length, 8) && t.length < 1200 && !/[.;:)]\s*$/.test(t); i++) { const next = lines[i]!.trim(); if (next === "" || /^(?:[-*+] |\d+[.)] |```|\w+:)/.test(next)) break; t += ` ${next}`; } return t; }
/** "FR-003 to FR-006" names all between them, written as in the specification. */
function requirementsIn(text: string): string[] {
  const out = new Set<string>(); for (const m of text.matchAll(/\b(FR|SC|NFR)-(\d{1,5})(?:\s{0,3}(?:to|through|–|-|\.\.\.?)\s{0,3}\1-(\d{1,5}))?\b/g)) { out.add(`${m[1]}-${m[2]}`); if (m[3] !== undefined) for (let n = Number(m[2]) + 1; n <= Math.min(Number(m[3]), Number(m[2]) + 200); n++) out.add(`${m[1]}-${String(n).padStart(m[2]!.length, "0")}`); } return [...out];
}
function titleOf(says: string): string {
  let t = beginOf(says).replace(LABEL, " ").replace(/\((?:[^()]*\b(?:FR|SC|NFR)-\d[^()]*)\)/g, " ").replace(/\*\*|`/g, "").replace(/\s+/g, " ").trim();
  const end = /[.;:](?= [A-Z])/.exec(t); if (end && end.index >= 12) t = t.slice(0, end.index);
  t = t.replace(/[\s.;:,]+$/, ""); return t.length > 100 ? `${t.slice(0, 99).replace(/\s+\S*$/, "")}…` : t;
}
export function buildTasks(text: string): BuildTask[] {
  return partsOf(text).filter((p) => p.kind === "task").map((p) => {
    const files = filesIn(p.text), requirements = requirementsIn(p.text);
    return { id: p.id!, title: titleOf(p.text) || p.id!, says: p.text.trim(), files, requirements, test: MARK.test(p.text) || (files.length > 0 && files.every((f) => IS_TEST.test(f))) };
  });
}
/** May this task wait with its failing test? Only if a task comes that can make it pass, and not too many wait already. */
export const mayWait = (all: readonly BuildTask[], i: number, held: number): boolean => all[i]!.test && held < MOST_HELD && all.slice(i + 1).some((t) => !t.test);
/** What is wrong with the order, by the number of the task. Only what is marked as a test counts: another test may pass at once. */
export function orderFaults(tasks: readonly BuildTask[]): { id: string; says: string }[] {
  const out: { id: string; says: string }[] = []; let row = 0;
  tasks.forEach((t, i) => { if (!MARK.test(t.says)) { if (!t.test) row = 0; return; } row++; if (row === MOST_HELD + 1) out.push({ id: t.id, says: `${t.id} is the fourth failing test in a row; at most ${MOST_HELD} can wait for the task that makes them pass` }); if (!tasks.slice(i + 1).some((x) => !x.test)) out.push({ id: t.id, says: `no task after ${t.id} makes its test pass` }); });
  return out;
}
