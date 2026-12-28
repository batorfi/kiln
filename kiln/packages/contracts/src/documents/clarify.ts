// r65 T002 to T005 (FR-011, FR-013, FR-015, research R1, R3, R11): what a clarification does to a document. A model names parts and gives their new words; KILN puts them in, so that no other part can change.
// Pure. Every change is looked at again after it was made: all other parts have to say letter by letter what they said.
import { objectIn } from "../object-in.ts";
import { checkDocument, type Fault, type ToCheck } from "./check.ts";
import { linesOf, PartError, partsOf, withWords, type Part } from "./parts.ts";

export const MOST_ASKED = 5;
export type NewKind = "FR" | "SC" | "edge";
/** What the model wants: another text for a part, or a new point. */
export interface Wanted { part?: string; after?: string; kind?: NewKind; text: string }
/** What was done. `before` null: the point is new. `lines` are the old ones as they stood, so that taking back gives them back exactly. */
export interface PartChange { key: string; title: string; before: string | null; after: string; lines: string[] }
export interface AskedQuestion { name: string; asks: string; why: string; options: string[]; suggested: number; because: string }
export interface Entry { asks: string; answer: string }

const one = (s: string): string => s.replace(/[\x00-\x1f\x7f\s]+/g, " ").trim(), called = (p: Part): string => p.id ?? (p.title || `part ${p.n}`);
const CLARIFICATIONS = "Clarifications", isClarifications = (s: string): boolean => /^clarifications$/i.test(s.trim());
/** A question in the form that stands in the document. An arrow in it would end it there. */
export const askedAs = (asks: string): string => one(asks).replace(/ *(?:→|->) */g, " - ");
const same = (a: string, b: string): boolean => askedAs(a).toLowerCase() === askedAs(b).toLowerCase();
/** What nobody changes through a clarification: questions, and what stands under Clarifications. */
export const outOfReach = (p: Part): boolean => p.kind === "question" || isClarifications(p.title) || p.under.some(isClarifications);

/** All parts but these are as they were. */
function kept(before: readonly Part[], now: readonly Part[], but: ReadonlySet<string>): boolean {
  const a = before.filter((p) => !but.has(p.key)), b = now.filter((p) => !but.has(p.key)); return a.length === b.length && a.every((p, i) => p.key === b[i]!.key && p.text === b[i]!.text && p.kind === b[i]!.kind);
}
const spliced = (lines: readonly string[], from: number, end: number, put: readonly string[]): string => [...lines.slice(0, from), ...put, ...lines.slice(end)].join("\n");

/** The question with its answer, under `## Clarifications` and the day. `day` as 2026-12-28. */
export function withEntry(text: string, e: Entry, day: string): string {
  const asks = askedAs(e.asks), answer = one(e.answer), parts = partsOf(text), lines = linesOf(text); if (asks === "" || answer === "") throw new PartError("the question or the answer is empty");
  if (parts.some((p) => p.kind === "question" && same(p.question!.asks, asks))) throw new PartError("this question stands in the document already");
  const line = `- Q: ${asks} → A: ${answer}`, session = `Session ${day}`, top = parts.find((p) => p.kind === "section" && p.level === 2 && isClarifications(p.title)); let out: string;
  /** The first line behind a section and all that is in it, without the empty ones at its end. */
  const endOf = (h: Part): number => { const next = parts.find((p) => p.n > h.n && p.kind === "section" && p.level > 0 && p.level <= h.level); let at = next ? next.from : lines.length; while (at > h.from + 1 && lines[at - 1]!.trim() === "") at--; return at; };
  if (top) {
    const day_ = parts.find((p) => p.n > top.n && p.level === 3 && p.title === session && p.under.some(isClarifications)), at = endOf(day_ ?? top); const last = parts.filter((p) => p.from < at).at(-1);
    out = spliced(lines, at, at, day_ ? [...(last?.kind === "question" ? [] : [""]), line] : ["", `### ${session}`, "", line]);
  } else {
    // in front of the stories, as Spec Kit wants it; else behind the first section
    const second = parts.filter((p) => p.kind === "section" && p.level === 2), before = second.find((p) => /^user scenarios/i.test(p.title)) ?? second[1], put = [`## ${CLARIFICATIONS}`, "", `### ${session}`, "", line];
    if (before) out = spliced(lines, before.from, before.from, [...put, ""]); else { let at = lines.length; while (at > 0 && lines[at - 1]!.trim() === "") at--; out = spliced(lines, at, at, ["", ...put]); }
  }
  const now = partsOf(out), mine = new Set(now.filter((p) => !parts.some((x) => x.key === p.key)).map((p) => p.key));
  if (!kept(parts, now, mine) || !now.some((p) => p.kind === "question" && p.question!.asks === asks && p.question!.answer === answer)) throw new PartError("this answer cannot be written under Clarifications");
  return out;
}
export const hasEntry = (text: string, e: Entry): boolean => partsOf(text).some((p) => p.kind === "question" && same(p.question!.asks, e.asks) && p.question!.answer === one(e.answer));
/** Without the entry, and without the headings that then have nothing under them. */
function withoutEntry(text: string, e: Entry): string {
  const parts = partsOf(text), p = parts.find((x) => x.kind === "question" && same(x.question!.asks, e.asks) && x.question!.answer === one(e.answer)); if (!p) throw new PartError("this answer no longer stands under Clarifications");
  const lines = linesOf(text), others = (h: Part): boolean => parts.some((x) => x !== p && x.n > h.n && x.under.length > h.under.length && x.under[h.under.length] === h.title && !(x.kind === "section" && x.level > 0 && x.text === "" && parts.every((y) => y === p || y === x || !y.under.includes(x.title)))) || h.text.trim() !== "";
  const heads = parts.filter((x) => x.kind === "section" && x.level > 0 && x.n < p.n && p.under[x.under.length] === x.title && (isClarifications(x.title) || (x.under.some(isClarifications) && x.title.startsWith("Session "))) && !others(x));
  let from = p.from, end = p.end; if (heads.length > 0) { from = heads[0]!.from; if (end < lines.length) while (end < lines.length && lines[end]!.trim() === "") end++; if (end >= lines.length) { while (from > 0 && lines[from - 1]!.trim() === "") from--; end = p.end; } else if (heads[0]!.level > 2) { while (from > 0 && lines[from - 1]!.trim() === "") from--; end = p.end; } }
  else if (lines[from - 1]?.trim() === "" && parts.find((x) => x.from === p.end) === undefined && parts[p.n - 2]?.kind !== "question") from--; // the empty line that came with it
  return spliced(lines, from, end, []);
}

/** The next free number of a kind, written as wide as its neighbours. */
function nextId(kind: "FR" | "SC", parts: readonly Part[], used: Iterable<string>): string {
  const ids = [...parts.flatMap((p) => (p.id ? [p.id] : [])), ...used].flatMap((id) => { const m = new RegExp(`^${kind}-(\\d+)`).exec(id); return m ? [m[1]!] : []; }), n = Math.max(0, ...ids.map(Number)) + 1; return `${kind}-${String(n).padStart(Math.max(...ids.map((x) => x.length), 0) || 3, "0")}`;
}
/** One change. It throws a PartError in words, for the model and for a person. `used`: numbers that a part had in an earlier round. */
export function withWanted(text: string, w: Wanted, used: Iterable<string> = []): { text: string; change: PartChange } {
  const parts = partsOf(text), lines = linesOf(text), words = linesOf(w.text).join("\n").trim(); if (words === "") throw new PartError("a change has no words");
  if (w.part !== undefined) {
    const p = parts.find((x) => x.key === w.part); if (!p) throw new PartError(`there is no part “${one(w.part).slice(0, 80)}”`); if (outOfReach(p)) throw new PartError(`${called(p)} belongs to the questions and cannot be changed`); if (p.text === words) throw new PartError(`${called(p)} says this already`);
    return { text: withWords(text, p.key, words), change: { key: p.key, title: called(p), before: p.text, after: words, lines: lines.slice(p.from, p.end) } };
  }
  if (w.kind === "edge") {
    const p = parts.find((x) => x.kind === "section" && x.level > 0 && /^edge cases/i.test(x.title)); if (!p) throw new PartError("there is no section for edge cases");
    if (/\n\s*\n/.test(words)) throw new PartError("an edge case is one point"); const after = `${p.text.trimEnd()}${p.text.trim() === "" ? "" : "\n"}- ${words.replace(/^[-*] +/, "").split("\n").map((l, i) => (i === 0 ? l : `  ${l.trim()}`)).join("\n")}`;
    return { text: withWords(text, p.key, after), change: { key: p.key, title: called(p), before: p.text, after, lines: lines.slice(p.from, p.end) } };
  }
  if (w.kind !== "FR" && w.kind !== "SC") throw new PartError("a change names a part, or the kind of a new point: FR, SC or edge");
  const group = parts.filter((p) => p.kind === "item" && p.id!.startsWith(`${w.kind}-`)), at = group.find((p) => p.key === w.after) ?? group.at(-1); if (!at) throw new PartError(`there is no ${w.kind} yet that a new one could follow`);
  const id = nextId(w.kind, parts, used), mark = lines[at.from]!.slice(0, lines[at.from]!.indexOf(at.id!) + at.id!.length + (/^(?:\*\*)?:?(?:\*\*)?/.exec(lines[at.from]!.slice(lines[at.from]!.indexOf(at.id!) + at.id!.length))![0].length)).replace(at.id!, id), said = words.replace(/^[-*] +/, "").replace(/^(?:\*\*)?[A-Z]{2,4}-\d+(?:\*\*)?:?(?:\*\*)? */, ""), [head, ...rest] = said.split("\n");
  const out = spliced(lines, at.end, at.end, [`${mark} ${head}`, ...rest.map((l) => (l.trim() === "" ? "" : `  ${l}`))]), now = partsOf(out);
  if (!kept(parts, now, new Set([id])) || now.find((p) => p.key === id)?.text !== said) throw new PartError("these words would make a heading or a second point of their own; give each point by itself");
  return { text: out, change: { key: id, title: id, before: null, after: said, lines: [] } };
}

/** One answer taken back: its parts say again what they said, and its entry is gone. Where a part says something else by now, nothing is changed and the parts are named. */
export function takenBack(text: string, a: Entry & { changes: readonly PartChange[] }): { text: string } | { inTheWay: string[] } {
  const now = new Map(partsOf(text).map((p) => [p.key, p])), other = a.changes.filter((c) => now.get(c.key)?.text !== c.after); if (other.length > 0 || !hasEntry(text, a)) return { inTheWay: other.length > 0 ? other.map((c) => c.title) : [CLARIFICATIONS] };
  let out = text; for (const c of [...a.changes].reverse()) { const parts = partsOf(out), p = parts.find((x) => x.key === c.key)!, next = spliced(linesOf(out), p.from, p.end, c.lines), after = partsOf(next); if (!kept(parts, after, new Set([c.key])) || (after.find((x) => x.key === c.key)?.text ?? null) !== c.before) return { inTheWay: [c.title] }; out = next; }
  return { text: withoutEntry(out, a) };
}

/** Faults that the document did not have before. What was wrong already is not the fault of this change. */
export function newFaults(before: string, now: string, about: Omit<ToCheck, "text">): Fault[] {
  const had = new Map<string, number>(); for (const f of checkDocument({ ...about, text: before }).faults) had.set(f.kind, (had.get(f.kind) ?? 0) + 1);
  return checkDocument({ ...about, text: now }).faults.filter((f) => { const n = had.get(f.kind) ?? 0; had.set(f.kind, n - 1); return n <= 0; });
}

export interface Reply { changes: Wanted[]; questions: AskedQuestion[]; /** In words, for the model: what is wrong with its answer. Empty: it can be used. */ wrong: string[] }
const words = (v: unknown, most: number): string => (typeof v === "string" ? one(v).slice(0, most) : "");
/** What the model answered. `asked`: questions that were asked before, which count for nothing. */
export function readReply(text: string, o: { most: number; asked: readonly string[]; first: boolean }): Reply {
  const got = objectIn(text), wrong: string[] = []; if (!got) return { changes: [], questions: [], wrong: ["the answer has no JSON object that can be read"] };
  if (!Array.isArray(got.questions)) wrong.push("`questions` is missing; give an empty list if nothing important is unclear");
  if (!o.first && !Array.isArray(got.changes)) wrong.push("`changes` is missing; give an empty list if the answer changes no part");
  const all = Array.isArray(got.questions) ? got.questions.slice(0, 20) : [], questions: AskedQuestion[] = [], bad: string[] = [];
  for (const [i, x] of all.entries()) {
    const q = (typeof x === "object" && x !== null ? x : {}) as Record<string, unknown>, options = (Array.isArray(q.options) ? q.options : []).map((v) => words(v, 200)).filter(Boolean).slice(0, 4), n = typeof q.suggested === "number" && Number.isInteger(q.suggested) ? q.suggested : -1, made = { name: words(q.name, 60), asks: askedAs(words(q.asks, 400)), why: words(q.why, 500), options, suggested: n, because: words(q.because, 400) };
    const lacks = [...(made.name ? [] : ["name"]), ...(made.asks ? [] : ["asks"]), ...(made.why ? [] : ["why"]), ...(n >= 0 && n < options.length ? [] : ["suggested, as the place of one of its options from 0"]), ...(made.because ? [] : ["because"])];
    if (lacks.length > 0) bad.push(`question ${i + 1} has no ${lacks.join(", no ")}`); else if (!o.asked.some((a) => same(a, made.asks)) && !questions.some((a) => same(a.asks, made.asks))) questions.push(made);
  }
  if (bad.length > 0 && questions.length === 0) wrong.push(...bad.slice(0, 5)); // some that can be used are enough
  const changes: Wanted[] = []; if (!o.first && Array.isArray(got.changes)) { if (got.changes.length > 12) wrong.push("one answer changes at most 12 parts"); for (const [i, x] of got.changes.slice(0, 12).entries()) {
    const c = (typeof x === "object" && x !== null ? x : {}) as Record<string, unknown>, text_ = typeof c.text === "string" ? c.text.replace(/[\x00-\x08\x0b-\x1f\x7f]/g, "").trim() : ""; if (text_ === "" || text_.length > 20_000) { wrong.push(`change ${i + 1} has no text`); continue; }
    if (typeof c.part === "string" && c.part) changes.push({ part: c.part, text: text_ }); else if (c.kind === "FR" || c.kind === "SC" || c.kind === "edge") changes.push({ kind: c.kind, ...(typeof c.after === "string" ? { after: c.after } : {}), text: text_ }); else wrong.push(`change ${i + 1} names no part, and no kind of a new point (FR, SC, edge)`);
  } }
  return { changes, questions: questions.slice(0, Math.max(0, o.most)), wrong };
}
