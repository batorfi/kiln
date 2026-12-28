// r67 (R5, FR-016, FR-017): the page as parts with fixed names, put together from what the steps kept, and written as a file. What it means for a factory is a page of its own, which the first never names.
import { inert } from "../citations.ts";
import type { Brief } from "./brief.ts";
import { readPlan } from "./plan.ts";
import { locate, refsOf } from "./prose.ts";
import type { DeepRecords, Finding, Part } from "./records.ts";
import type { SourceMeta } from "./sources.ts";

const ORDER = ["summary", "insights", "answers", "chapter", "meaning", "disagree", "not-found"];
/** `chapter-3/4` is `["chapter", 3, 4]`; the title of a chapter comes before its paragraphs. */
export function place(id: string): [string, number, number] {
  const m = /^([a-z-]+?)(?:-(\d+))?(?:\/(\d+|title))?$/.exec(id);
  return m ? [m[1]!, Number(m[2] ?? 0), m[3] === "title" ? 0 : Number(m[3] ?? 0)] : ["", 0, 0];
}
export const inOrder = (parts: readonly Part[]): Part[] => parts.toSorted((a, b) => { const [x, y] = [place(a.id), place(b.id)]; return ORDER.indexOf(x[0]) - ORDER.indexOf(y[0]) || x[1] - y[1] || x[2] - y[2]; });
export const kindOfPart = (id: string): string => place(id)[0];
const some = <T>(records: DeepRecords, id: string, step: string, name: string): T | undefined => records.note<T>(id, step, name);

/** The chapters as they stand: of the last version, and those that were written since. */
export function chaptersNow(records: DeepRecords, id: string): Part[] {
  const plan = records.approved(id), had = (records.version(id)?.parts ?? []).filter((p) => kindOfPart(p.id) === "chapter"), n = plan ? readPlan(plan).sections.length : 0;
  const fresh = Array.from({ length: n }, (_x, i) => i + 1).filter((i) => !had.some((p) => p.id.startsWith(`chapter-${i}/`))).flatMap((i) => some<Part[]>(records, id, "read-again", `chapter/${i}`) ?? some<Part[]>(records, id, `write/${i}`, "chapter") ?? []);
  return inOrder([...had, ...fresh]);
}
/** All parts: those of the last version, and in their place what a step has written since. What a person wrote stays theirs. */
export function assemble(records: DeepRecords, id: string): Part[] {
  const had = records.version(id)?.parts ?? [], parts = new Map(had.map((p) => [p.id, p]));
  const fresh = (["around", "meaning"] as const).filter((s) => records.step(id, s)?.state === "done" && !records.note(id, s, "used")), marks = fresh.flatMap((s) => some<Mark[]>(records, id, s, "marks") ?? []), theirs = (kind: string): boolean => fresh.includes(kind === "meaning" ? "meaning" : "around") && kind !== "chapter";
  for (const p of had) if (p.by !== "person" && theirs(kindOfPart(p.id))) parts.delete(p.id);
  for (const p of [...fresh.flatMap((s) => some<Part[]>(records, id, s, "parts") ?? []), ...chaptersNow(records, id)]) if (parts.get(p.id)?.by !== "person") parts.set(p.id, p);
  return inOrder([...parts.values()].map((p) => {
    if (kindOfPart(p.id) !== "chapter") return p;
    const { passages: old, ...rest } = p, all = [...(old ?? []).filter((m) => !theirs(kindOfPart(m.for))), ...marks.filter((m) => m.part === p.id).map((m) => ({ words: m.words, for: m.for }))].filter((m) => locate(p.text, m.words) && parts.has(m.for));
    return all.length > 0 ? { ...rest, passages: all } : rest;
  }));
}
/** Keeps them as a version. A step that is done again after this replaces only its own parts. */
export function keepVersion(records: DeepRecords, id: string): void {
  records.addVersion(id, assemble(records, id), "kiln");
  for (const s of ["around", "meaning"]) if (records.step(id, s)?.state === "done") records.put(id, s, "used", true);
}
export interface Mark { part: string; words: string; for: string }

/** Sources in the order in which the page cites them: finding to number, and number to source. */
export function numbering(parts: readonly Part[], findings: readonly Finding[]): { of: Map<number, number>; sources: number[] } {
  const source = new Map(findings.map((f) => [f.n, f.source])), sources: number[] = [], of = new Map<number, number>();
  for (const p of inOrder(parts)) if (kindOfPart(p.id) !== "meaning") for (const n of refsOf(p.text)) { const s = source.get(n); if (s === undefined) continue; if (!sources.includes(s)) sources.push(s); of.set(n, sources.indexOf(s) + 1); }
  return { of, sources };
}
/** `[F4][F9]` as `[1][3]`; two findings of one source are one number. */
export const cited = (text: string, of: ReadonlyMap<number, number>): string => text.replace(/(\s*)((?:\[F\d+\])+)/g, (_m, gap: string, refs: string) => { const ns = [...new Set((refs.match(/\d+/g) ?? []).flatMap((n) => of.get(Number(n)) ?? []))]; return ns.length > 0 ? gap + ns.map((n) => `[${n}]`).join("") : ""; });
const anchor = (id: string): string => id.replaceAll("/", "-");
/** Text that somebody or a model wrote, for a file that others open: no heading, link to a page or image can come out of it. */
const safe = (s: string): string => inert(s).replace(/\[\[/g, "\\[\\[").replace(/\]\(/g, "]\\(").replace(/^(\s*)([#>]|---)/gm, "$1\\$2").replace(/==/g, "\\=\\=").replace(/ \^(?=[\w-]+$)/gm, " \\^");
export interface Run { text: string; /** The insight or point that rests on it. */ for?: string; /** Others that rest on words among them. */ also?: string[] }
/** A paragraph with its marked words apart. Two marks that overlap are one. */
export function runsOf(p: Part, of: ReadonlyMap<number, number>, meaning: boolean, as: (s: string) => string = (s) => s): Run[] {
  const spans = (p.passages ?? []).filter((m) => meaning || !m.for.startsWith("meaning")).flatMap((m) => { const s = locate(p.text, m.words); return s ? [{ ...s, for: m.for }] : []; }).toSorted((a, b) => a.from - b.from);
  const out: Run[] = [], put = (text: string, to?: string): void => { if (text !== "") out.push({ text: cited(as(text), of), ...(to ? { for: to } : {}) }); }; let at = 0;
  for (const s of spans) { if (s.from < at) { const last = out.findLast((r) => r.for)!; if (last.for !== s.for) last.also = [...(last.also ?? []), s.for]; continue; } put(p.text.slice(at, s.from)); put(p.text.slice(s.from, s.to), s.for); at = s.to; }
  put(p.text.slice(at)); return out;
}
const highlighted = (p: Part, of: ReadonlyMap<number, number>, meaning: boolean): string => runsOf(p, of, meaning, safe).map((r) => (r.for ? `==${r.text}==` : r.text)).join("");
const body = (p: Part, of: ReadonlyMap<number, number>): string => {
  if (p.kind === "code") { const text = p.text.replace(/^```.*$/gm, "").trim(), fence = "`".repeat(Math.max(3, ...(text.match(/`+/g) ?? []).map((m) => m.length + 1))); return `${fence}text\n${text}\n${fence}`; } // longer than any in it, so that it cannot end early
  if (p.kind === "list" || p.kind === "table") return cited(safe(p.text), of);
  return `${highlighted(p, of, false)}${(p.passages ?? []).some((m) => !m.for.startsWith("meaning")) ? ` ^${anchor(p.id)}` : ""}`;
};
export interface Method { on: string; searches: number; dropped: number; notRead: { what: string; why: string }[]; wanted: Brief["sources"]; model: string; /** Sections that were not researched. */ open: string[] }
export interface PageFacts { title: string; brief: Pick<Brief, "questions" | "audience">; findings: readonly Finding[]; metas: ReadonlyMap<number, SourceMeta & { address: string | null; readAt: number }>; method: Method }
const day = (ms: number): string => new Date(ms).toISOString().slice(0, 10);
const many = (n: number, one: string, more = `${one}s`): string => `${n} ${n === 1 ? one : more}`;
/** How it was researched, in KILN's own words. */
export function methodText(f: PageFacts, sources: readonly number[]): string {
  const m = f.method, kinds = sources.map((s) => f.metas.get(s)?.kind), academic = kinds.filter((k) => k === "academic").length, only = sources.filter((s) => f.metas.get(s)?.abstractOnly).length;
  return [
    `KILN researched this on ${m.on} with ${m.model}: ${many(m.searches, "search", "searches")} and ${many(sources.length, "source")}, ${kinds.length - academic} industrial and ${academic} academic.`,
    ...(m.wanted.includes("academic") && academic * 4 < sources.length ? ["Academic sources were asked for, and few were found."] : []),
    ...(only > 0 ? [`Of ${many(only, "academic source")} only the abstract was open.`] : []), ...(m.notRead.length > 0 ? [`${many(m.notRead.length, "page")} could not be read.`] : []),
    ...(m.dropped > 0 ? [`${many(m.dropped, "statement")} did not count, because the words behind ${m.dropped === 1 ? "it" : "them"} did not stand in the source.`] : []),
    ...(m.open.length > 0 ? [`Not researched, because the limit was reached: ${m.open.join("; ")}.`] : []),
  ].join(" ");
}
/** The page of the workshop, without its front matter. It says nothing about a factory. */
export function renderPage(parts: readonly Part[], f: PageFacts): string {
  const all = inOrder(parts).filter((p) => kindOfPart(p.id) !== "meaning"), of = numbering(all, f.findings), out: string[] = [`# ${safe(f.title)}`], kind = (k: string): Part[] => all.filter((p) => kindOfPart(p.id) === k), text = (p: Part): string => body(p, of.of);
  const add = (heading: string, lines: string[]): void => { if (lines.length > 0) out.push(`## ${heading}`, ...lines); };
  add("Summary", kind("summary").map(text));
  add("Key insights", kind("insights").length === 0 ? [] : [kind("insights").map((p) => { const to = all.find((x) => x.passages?.some((m) => m.for === p.id)); return `- ${text(p)}${to ? ` ([the passage](#^${anchor(to.id)}))` : ""}`; }).join("\n")]);
  add("Answers", kind("answers").flatMap((p) => { const q = f.brief.questions[place(p.id)[2] - 1]; return [`### ${safe(q ?? "Another question")}`, text(p), ...(p.sure ? [`*${safe(p.sure)}${p.why ? `: ${cited(safe(p.why), of.of)}` : ""}*`] : [])]; }));
  let chapter = 0;
  for (const p of kind("chapter")) { const [, n, k] = place(p.id); if (k === 0) { chapter = n; out.push(`## ${safe(p.text)}`); } else { if (n !== chapter) { chapter = n; out.push(`## Part ${n}`); } out.push(text(p)); } }
  add("Where sources disagree", kind("disagree").map(text));
  add("What was not found", kind("not-found").length === 0 ? [] : [kind("not-found").map((p) => `- ${text(p)}`).join("\n")]);
  add("How it was researched", [safe(methodText(f, of.sources))]);
  add("Sources", [of.sources.map((s, i) => { const m = f.metas.get(s)!; return `${i + 1}. ${m.address ? `[${safe(m.title).replace(/[[\]]/g, "\\$&")}](<${m.address.replace(/[<>\s]/g, encodeURIComponent)}>)` : safe(m.title)}. ${[m.by, m.date].filter(Boolean).map(safe).join(", ")}${m.by || m.date ? "; " : ""}${m.kind}${m.abstractOnly ? ", abstract only" : ""}, read ${day(m.readAt)}`; }).join("\n") || "None."]);
  return `${out.join("\n\n")}\n`;
}
/** What it means for the factory: a page of the factory's own base. */
export function renderMeaning(parts: readonly Part[], f: PageFacts, o: { factory: string; page: string }): string | null {
  const points = inOrder(parts).filter((p) => kindOfPart(p.id) === "meaning");
  if (points.length === 0) return null;
  const of = numbering(parts, f.findings).of, marks = parts.flatMap((p) => (p.passages ?? []).filter((m) => m.for.startsWith("meaning")).map((m) => ({ ...m, part: p.id })));
  return `${[`# ${safe(f.title)}: what it means for ${safe(o.factory)}`, `KILN's conclusions from the research page \`${o.page}\` of the workshop. The numbers are those of its sources.`,
    ...points.flatMap((p) => { const r = p.rests, mark = marks.find((m) => m.for === p.id); return [`## ${safe(p.title ?? "A point")}`, ...(r?.against ? ["**It speaks against something that was decided.**"] : []), cited(safe(p.text), of), ...(mark ? [`> ${cited(safe(mark.words), of)}`] : []), ...(r ? [`Rests on ${r.page}, version ${r.version}: "${safe(r.words)}"`] : [])]; })].join("\n\n")}\n`;
}
export interface Change { id: string; before: Part | null; after: Part | null }
/** What a person reads as different, part by part. */
export const changes = (a: readonly Part[], b: readonly Part[]): Change[] => {
  const [x, y] = [new Map(a.map((p) => [p.id, p])), new Map(b.map((p) => [p.id, p]))], says = (p?: Part): string => JSON.stringify(p && [p.text, p.kind, p.sure, p.why, p.title, p.rests]);
  return inOrder([...b, ...a.filter((p) => !y.has(p.id))]).filter((p) => says(x.get(p.id)) !== says(y.get(p.id))).map((p) => ({ id: p.id, before: x.get(p.id) ?? null, after: y.get(p.id) ?? null }));
};
