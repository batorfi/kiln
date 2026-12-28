// r63 T015 (FR-011, research R6): what is wrong with a document can often be said without a model. The writer gets this list and tries again, before a person reads anything.
// Pure. Only what is certain is a fault: a person must never lose a round because KILN had a taste of its own.
import { linesOf, partsOf, type Part } from "./parts.ts";
import { buildTasks, orderFaults, wordsOf } from "./tasks.ts";

export type FaultKind = "missing" | "empty" | "too-long" | "template" | "section" | "number" | "unclear" | "question" | "task" | "drawing";
export interface Fault { kind: FaultKind; file: string; /** From 1. Null: about the whole document. */ line: number | null; /** For the writer and for a person. */ says: string }
export interface Checked { faults: Fault[]; /** What was looked at and found right, for the brief. */ fine: string[] }
export interface ToCheck {
  /** Its own name, as `spec.md`. */
  file: string;
  /** Null: the writer did not write it. */
  text: string | null;
  /** The template it was made from, as the project has it. */
  template?: string | null;
  /** For `tasks.md`: the approved specification. */
  spec?: string | null;
  /** It is written for the next writer, who asks the person. A question here would have to be answered twice. */
  asksNobody?: boolean;
  /** A document of the project, older than the feature: it keeps its own form, and only an empty one is a fault. */
  ofProject?: boolean;
  mostWords?: number;
  /** For `tasks.md`: the most words of one task, without its files and the numbers it serves. Its first line then has a most, too. */
  mostTaskWords?: number;
}
export const MOST_TITLE = 80;
export const MOST_QUESTIONS = 3;
const MOST_LETTERS = 400_000, MOST_NAMED = 12;
/** Without Spec Kit's template these are the headings that the agent files ask for. A word of each has to be in a heading. */
const NEEDED: Record<string, [string, RegExp][]> = {
  "concept.md": [["the problem", /problem/i], ["the premises", /premise|assumption/i], ["what is in scope and what is not", /scope/i]],
  "design.md": [["the parts", /part|component|structure/i], ["the alternatives", /alternative|option/i], ["the risks", /risk/i]],
  "experience.md": [["the screens", /screen|page/i], ["the states", /state/i]],
};
const PLACEHOLDER = /\[(?:[A-Z][A-Z0-9 _/&#,.-]{2,60}|###-[^\]\n]{1,40}|Brief Title|Title|(?:Describe|Explain|Add|Entity|Measurable metric|specific|key|initial|action|expected|boundary|error|data|behavior|Assumption|Dependency|Metric|User satisfaction|Business|System|e\.g\.)\b[^\]\n]{0,200})\](?![(\[:])|\$ARGUMENTS\b/;
const UNCLEAR = /\[?NEEDS[ -]CLARIFICATION/i, plainHeading = (s: string): string => s.replace(/\*\([^)]*\)\*/g, "").replace(/[^\p{L}\p{N} ]+/gu, " ").replace(/\s+/g, " ").trim().toLowerCase();
/** The lines that are words of the document: not code, and not the notes of a template. */
function* spoken(text: string): Generator<[number, string]> {
  let fence: string | null = null, note = false, i = 0;
  for (const line of linesOf(text)) {
    i++; if (fence !== null) { if (line.trim().startsWith(fence)) fence = null; continue; }
    if (note) { if (line.includes("-->")) note = false; continue; }
    const f = /^ {0,3}(`{3,}|~{3,})/.exec(line); if (f) { fence = f[1]!; continue; }
    if (/^\s*<!--/.test(line)) { if (!line.includes("-->")) note = true; continue; }
    yield [i, line.replace(/`[^`]*`/g, "")];
  }
}
/** The headings that the template marks as needed. */
export const neededBy = (template: string): string[] => [...spoken(template)].flatMap(([, l]) => { const m = /^#{1,3} (.*?) *\*\(mandatory\)\*/.exec(l); return m ? [m[1]!.trim()] : []; });
const some = (all: string[]): string => `${all.slice(0, MOST_NAMED).join(", ")}${all.length > MOST_NAMED ? ` and ${all.length - MOST_NAMED} more` : ""}`;
const requirements = (parts: readonly Part[]): Part[] => parts.filter((p) => p.kind === "item" && /^FR-/.test(p.id!));
/** `FR-003`, `FR-3` and `FR-0003` are one number. Ranges as "FR-003 to FR-006" name all between them. */
const one = (id: string): string => id.replace(/-0+(?=\d)/, "-");
export function numbersIn(text: string, letters: string): Set<string> {
  const out = new Set<string>(); for (const m of text.matchAll(new RegExp(`\\b${letters}-(\\d{1,5})(?:\\s{0,3}(?:to|through|–|-|\\.\\.\\.?)\\s{0,3}${letters}-(\\d{1,5}))?`, "g"))) { const a = Number(m[1]), b = m[2] === undefined ? a : Number(m[2]); for (let n = a; n <= Math.max(a, Math.min(b, a + 200)); n++) out.add(`${letters}-${n}`); } return out;
}

/** A diagram is no text to read, so its lines do not count. One that is never closed counts. */
function withoutDiagrams(text: string): string {
  const out: string[] = []; let held: string[] | null = null;
  for (const l of text.split("\n")) { if (held) { held.push(l); if (/^\s*```\s*$/.test(l)) held = null; } else if (/^\s*```mermaid\s*$/.test(l)) held = [l]; else out.push(l); }
  return [...out, ...(held ?? [])].join("\n");
}
export function checkDocument(d: ToCheck): Checked {
  const faults: Fault[] = [], fine: string[] = [], fault = (kind: FaultKind, line: number | null, says: string): void => { faults.push({ kind, file: d.file, line, says }); };
  if (d.text === null) { fault("missing", null, `${d.file} was not written`); return { faults, fine }; }
  if (!d.ofProject && d.text.length > MOST_LETTERS) { fault("too-long", null, `${d.file} has ${d.text.length} letters; more than ${MOST_LETTERS} cannot be read at a gate`); return { faults, fine }; }
  if (d.ofProject) { if (d.text.trim() === "") fault("empty", null, `${d.file} is empty`); return { faults, fine }; }
  const parts = partsOf(d.text), words = [...spoken(d.text)];
  if (!parts.some((p) => p.text.trim() !== "")) { fault("empty", null, `${d.file} is empty`); return { faults, fine }; }

  if (d.mostWords !== undefined) { const n = withoutDiagrams(d.text).split(/\s+/).filter(Boolean).length; if (n > d.mostWords) fault("too-long", null, `${d.file} has ${n} words; write at most ${d.mostWords}, and leave out what other documents say already`); }
  const left: number[] = [], unclear: number[] = [], own = new Set(d.template ? [...spoken(d.template)].map(([, l]) => l.trim()).filter((l) => /\[[^\]]{3,}\]/.test(l)) : []);
  for (const [n, l] of words) if (UNCLEAR.test(l)) unclear.push(n); else if (PLACEHOLDER.test(l) || own.has(l.trim())) left.push(n);
  for (const n of left.slice(0, MOST_NAMED)) fault("template", n, `line ${n} still has words of the template: ${linesOf(d.text)[n - 1]!.trim().slice(0, 100)}`);
  const headings = parts.filter((p) => p.kind === "section" && p.level > 0), said = headings.map((h) => plainHeading(h.title)), full = (i: number): boolean => { const h = headings[i]!; return h.text.trim() !== "" || parts.some((p) => p.n > h.n && p.level > h.level && p.text.trim() !== "" && !headings.some((o) => o.n > h.n && o.n <= p.n && o.level <= h.level)); };
  const needed: [string, (t: string) => boolean][] = d.template ? neededBy(d.template).map((h) => [`the section “${h}”`, (t) => t === plainHeading(h)]) : (NEEDED[d.file] ?? []).map(([w, r]) => [w, (t) => r.test(t)]);
  let lacking = 0; for (const [what, is] of needed) { const at = said.flatMap((t, i) => (is(t) ? [i] : [])); if (at.length === 0) { fault("section", null, `${what} is missing`); lacking++; } else if (!at.some(full)) { fault("section", headings[at[0]!]!.from + 1, `${what} is empty`); lacking++; } }
  if (needed.length > 0 && lacking === 0 && left.length === 0) fine.push(d.template ? "all needed sections are there, and nothing is left of the template" : "all needed parts are there");

  const at = new Map<string, Part[]>(); for (const p of parts) if (p.id) at.set(one(p.id), [...(at.get(one(p.id)) ?? []), p]);
  const twice = [...at].filter(([, all]) => all.length > 1); for (const [id, all] of twice.slice(0, MOST_NAMED)) fault("number", all[1]!.from + 1, `the number ${all[0]!.id ?? id} stands ${all.length} times: in the lines ${some(all.map((p) => String(p.from + 1)))}`);
  for (const p of parts) if (p.id && p.text.trim() === "") fault("empty", p.from + 1, `${p.id} says nothing`);
  const fr = requirements(parts); if (d.file === "spec.md") { if (fr.length === 0) fault("number", null, "no requirement has a number, as FR-001"); else if (twice.length === 0) fine.push(`${fr.length} requirement${fr.length === 1 ? "" : "s"}, each with a number of its own`); }

  if (d.asksNobody) for (const p of parts.filter((x) => x.kind === "question").slice(0, MOST_NAMED)) fault("question", null, `${d.file} asks a person: ${p.title.slice(0, 100)} Only the next writer asks. Say it as something that nobody has written down, without "Q:"`);
  const asked = parts.filter((p) => p.kind === "question"), open = asked.filter((p) => !p.question!.answer);
  if (open.length > MOST_QUESTIONS) fault("question", open[MOST_QUESTIONS]!.from + 1, `${open.length} questions are open; ask at most ${MOST_QUESTIONS}, and settle the others with an assumption that you name`);
  for (const q of open) if (q.question!.asks === "") fault("question", q.from + 1, "a question has no words"); else if (q.question!.options.length === 0) fault("question", q.from + 1, `the question “${q.question!.asks.slice(0, 80)}” has no suggested answer`);
  if (unclear.length > asked.length) fault("unclear", unclear[0]!, `${unclear.length} place${unclear.length === 1 ? " is" : "s are"} marked as unclear (line${unclear.length === 1 ? "" : "s"} ${some(unclear.map(String))}), and ${asked.length === 0 ? "no question is asked" : `only ${asked.length} question${asked.length === 1 ? " is" : "s are"} asked`}`);

  if (d.file === "tasks.md") {
    const tasks = parts.filter((p) => p.kind === "task"); if (tasks.length === 0) fault("task", null, "there is no task in the form “- [ ] T001 …”");
    const built = buildTasks(d.text), without = tasks.filter((_, i) => built[i]!.files.length === 0); for (const t of without.slice(0, MOST_NAMED)) fault("task", t.from + 1, `${t.id} names no file`);
    if (d.mostTaskWords !== undefined) { const long = built.flatMap((b, i): [number, string][] => { const n = wordsOf(b); return [...(n > d.mostTaskWords! ? [[i, `${b.id} has ${n} words without its files and numbers; write at most ${d.mostTaskWords}: what must be true afterwards, and not the code`] as [number, string]] : []), ...(b.title.length > MOST_TITLE ? [[i, `the first line of ${b.id} is longer than ${MOST_TITLE} letters; say in it only what changes`] as [number, string]] : [])]; }); for (const [i, says] of long.slice(0, MOST_NAMED)) fault("too-long", tasks[i]!.from + 1, says); }
    for (const f of orderFaults(built).slice(0, MOST_NAMED)) fault("task", tasks.find((t) => t.id === f.id)!.from + 1, f.says);
    if (d.spec) { const wants = [...new Set(requirements(partsOf(d.spec)).map((p) => one(p.id!)))], has = numbersIn(tasks.map((t) => t.text).join("\n"), "FR"), none = wants.filter((w) => !has.has(w)), strange = [...has].filter((h) => !wants.includes(h));
      if (none.length > 0) fault("task", null, `no task names ${none.length === 1 ? "the requirement" : "the requirements"} ${some(none)}`); if (strange.length > 0) fault("task", null, `the specification has no ${some(strange)}`); if (none.length === 0 && wants.length > 0) fine.push(`each of the ${wants.length} requirements has a task`); }
    if (tasks.length > 0 && without.length === 0) fine.push(`${tasks.length} task${tasks.length === 1 ? "" : "s"}, each with its files`);
  }
  return { faults, fine };
}
/** What the writer is told, with the form it has to keep. */
export const faultsSaid = (faults: readonly Fault[]): string => faults.map((f, i) => `${i + 1}. ${f.file}${f.line === null ? "" : `, line ${f.line}`}: ${f.says}`).join("\n");
