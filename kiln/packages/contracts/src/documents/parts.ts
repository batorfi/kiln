// r63 T014 (FR-012, research R5): a document read in parts, so that a person can comment on one and KILN can find it again in the next round. Read by line, without a Markdown library, and nothing is written into the file for it.
// Pure. The text was written by a model: every expression here takes time in step with the length of a line, and nothing is guessed. What fits no form belongs to the section it stands in.

export type PartKind = "section" | "item" | "task" | "question";
export interface Part {
  /** Its number in this version of the document, from 1. The terminal calls it by this. */
  n: number;
  /** What finds it again: its own number (`FR-012`), or its headings. Once in a document. */
  key: string;
  kind: PartKind;
  /** `FR-012`, `T007`. Null: it has none. */
  id: string | null;
  title: string;
  /** Its words, without the mark in front and without the parts below it. */
  text: string;
  /** The headings above it, outermost first. Of `level` 0 is text without a heading of its own: before the first one, or after a list. */
  under: string[];
  level: number;
  /** Its lines, from 0; `end` is the first that is no longer its own. */
  from: number; end: number;
  done?: boolean;
  question?: { asks: string; /** The first is the writer's suggestion. */ options: string[]; answer: string | null };
}

const HEADING = /^(#{1,6})[ \t]+(.*)$/, FENCE = /^ {0,3}(`{3,}|~{3,})/;
const TASK = /^[-*] \[([ xX])\] +(?:\*\*)?(T\d{1,5})(?:\*\*)?:?(?: +|$)(.*)$/, ITEM = /^[-*] +(?:\*\*)?([A-Z][A-Z0-9]{0,9}-\d{1,5}[a-z]?)(?:\*\*)?:?(?:\*\*)?(?: +|$)(.*)$/, QUESTION = /^(?:[-*] +)?(?:\*\*)?Q:(?:\*\*)? *(.*)$/;
const ARROW = / *(?:→|->) */;
/** The lines of a text, whatever its ends of line are. */
export const linesOf = (text: string): string[] => text.replace(/\r\n?/g, "\n").split("\n");
const slug = (s: string): string => s.normalize("NFKD").toLowerCase().replace(/[^\p{L}\p{N}]+/gu, "-").replace(/^-|-$/g, "").slice(0, 80);
/** A heading without its closing marks and without what the template says of it: `*(mandatory)*`. */
const plain = (s: string): string => s.trim().replace(/ #+$/, "").replace(/ *\*\([^()]{0,80}\)\*$/, "").trim();

/** `Q: How often? → suggested: 3 times | 5 times`, and once it is answered `Q: How often? → A: 3 times`. */
function questionIn(words: string): Part["question"] {
  const at = ARROW.exec(words); if (!at) return { asks: words.trim(), options: [], answer: null };
  const asks = words.slice(0, at.index).trim(), rest = words.slice(at.index + at[0].length).trim(), a = /^(?:\*\*)?A:(?:\*\*)? *(.*)$/s.exec(rest);
  if (a) return { asks, options: [], answer: a[1]!.trim() };
  return { asks, options: rest.replace(/^(?:\*\*)?suggested:(?:\*\*)? */i, "").split(" | ").map((x) => x.trim()).filter(Boolean).slice(0, 6), answer: null };
}

export function partsOf(text: string): Part[] {
  const lines = linesOf(text), out: Part[] = [], trail: { level: number; title: string }[] = [], own = new Map<Part, string[]>();
  let section: Part | null = null, item: Part | null = null, fence: string | null = null, note = false;
  const add = (p: Omit<Part, "n" | "key" | "text" | "end">, first?: string): Part => { const made: Part = { ...p, n: 0, key: "", text: "", end: p.from + 1 }; out.push(made); own.set(made, first === undefined ? [] : [first]); return made; };
  const under = (): string[] => trail.map((t) => t.title), point = (p: Parameters<typeof add>[0], first: string): void => { item = add(p, first); section = null; };
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i]!, into = (): void => { const p = item ?? section; if (p) own.get(p)!.push(item ? line.replace(/^ {1,4}/, "") : line); else if (line.trim()) section = add({ kind: "section", id: null, title: trail.at(-1)?.title ?? "", under: under().slice(0, -1), level: 0, from: i }, line); }; // what stands before the first heading, or after a list
    // in code and in the template's own notes nothing is a part
    if (fence !== null) { into(); if (line.trim().startsWith(fence) && /^[`~ \t]+$/.test(line)) fence = null; continue; }
    if (note) { into(); if (line.includes("-->")) note = false; continue; }
    const f = FENCE.exec(line); if (f) { fence = f[1]!; into(); continue; }
    if (/^\s*<!--/.test(line)) { if (!line.includes("-->")) note = true; into(); continue; }
    const h = HEADING.exec(line);
    if (h) { const level = h[1]!.length, title = plain(h[2]!); while (trail.length > 0 && trail.at(-1)!.level >= level) trail.pop(); item = null; section = add({ kind: "section", id: null, title, under: under(), level, from: i }); trail.push({ level, title }); continue; }
    const t = TASK.exec(line), m = t ? null : ITEM.exec(line), q = t || m ? null : QUESTION.exec(line), at = { under: under(), level: (trail.at(-1)?.level ?? 0) + 1, from: i };
    if (t) { point({ ...at, kind: "task", id: t[2]!, title: t[2]!, done: t[1] !== " " }, t[3]!); continue; }
    if (m) { point({ ...at, kind: "item", id: m[1]!, title: m[1]! }, m[2]!); continue; }
    if (q) { point({ ...at, kind: "question", id: null, title: "" }, q[1]!); continue; }
    // an item goes on in lines that are set in, and over an empty line only if the next one is
    if (item && line.trim() !== "" && !/^(?: {2,}|\t)/.test(line)) { if (lines[i - 1]!.trim() === "" || /^(?:[-*+] |\d+[.)] |[|>]|(?:-{3,}|\*{3,}) *$)/.test(line)) item = null; }
    into();
  }
  const used = new Map<string, number>();
  out.forEach((p, i) => {
    const mine = own.get(p)!; let last = mine.length; while (last > 0 && mine[last - 1]!.trim() === "") last--;
    p.n = i + 1; p.text = mine.slice(0, last).join("\n").replace(/^\n+/, ""); p.end = p.from + last + (p.kind === "section" && p.level > 0 ? 1 : 0);
    if (p.kind === "question") { p.question = questionIn(p.text); p.title = p.question!.asks; }
    const name = p.id ?? (p.kind === "question" ? `Q:${slug(p.question!.asks)}` : [...p.under, p.title].map(slug).join("/")), n = (used.get(name) ?? 0) + 1; used.set(name, n); p.key = n === 1 ? name : `${name}#${n}`;
  });
  return out;
}
/** Questions that nobody has answered. */
export const openQuestions = (parts: readonly Part[]): Part[] => parts.filter((p) => p.kind === "question" && !p.question!.answer);

export class PartError extends Error { override name = "PartError"; }
/** The text with other words in one part, and all other lines as they were. Words that would make another part are refused: a comment on the wrong one would follow. */
export function withWords(text: string, key: string, words: string): string {
  const parts = partsOf(text), p = parts.find((x) => x.key === key), lines = linesOf(text), said = linesOf(words).join("\n").trim();
  if (!p) throw new PartError("this part is no longer in the document"); if (p.kind === "question") throw new PartError("a question is answered, and not changed"); if (said === "") throw new PartError("the part would be empty");
  let put: string[];
  if (p.id !== null) { const first = lines[p.from]!, [head, ...rest] = said.split("\n"), kept = (p.kind === "task" ? TASK : ITEM).exec(first)!, before = first.slice(0, first.length - kept.at(-1)!.length); put = [`${before.trimEnd()} ${head}`, ...rest.map((l) => (l.trim() === "" ? "" : `  ${l}`))]; }
  else put = p.level === 0 ? said.split("\n") : [lines[p.from]!, "", ...said.split("\n")];
  const out = [...lines.slice(0, p.from), ...put, ...lines.slice(p.end)].join("\n"), now = partsOf(out);
  if (now.length !== parts.length || now.some((x, i) => x.key !== parts[i]!.key || (x.key !== key && x.text !== parts[i]!.text)) || now[p.n - 1]!.text !== said) throw new PartError("these words would make a heading or a numbered point of their own; add that with a comment");
  return out;
}
/** The answer of a person, written into the document by KILN. */
export function withAnswer(text: string, key: string, answer: string): string {
  const p = partsOf(text).find((x) => x.key === key), lines = linesOf(text), said = answer.replace(/\s+/g, " ").trim();
  if (p?.kind !== "question") throw new PartError("this question is no longer in the document"); if (said === "") throw new PartError("the answer is empty");
  return [...lines.slice(0, p.from), `- Q: ${p.question!.asks.replace(/\s+/g, " ")} → A: ${said}`, ...lines.slice(p.end)].join("\n");
}
