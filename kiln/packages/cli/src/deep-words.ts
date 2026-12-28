// r67 T031 (d11): a deep research as text for a terminal, and a plan as text that a person can change in an editor. Pure.
import type { DeepPlan, Section } from "#bench/deep/plan.ts";
import { cited, inOrder, kindOfPart, methodText, numbering, place, type Change, type PageFacts } from "#bench/deep/page.ts";
import type { Brief } from "#bench/deep/brief.ts";
import { DeepError } from "#bench/deep/brief.ts";
import type { Comment, Part, Version } from "#bench/deep/records.ts";

export const many = (n: number, one: string, more = `${one}s`): string => `${n} ${n === 1 ? one : more}`;
export const dollars = (usd: number): string => `$${usd.toFixed(2)}`;
/** 40 as "about 40 minutes", 130 as "about 2 hours". */
export const howLong = (minutes: number): string => (minutes < 90 ? `about ${many(Math.max(1, Math.round(minutes)), "minute")}` : `about ${many(Math.round(minutes / 60), "hour")}`);
const answersTo = (s: Section): string => (s.questions.length === 0 ? "none of the questions" : `${s.questions.length === 1 ? "question" : "questions"} ${s.questions.join(", ")}`);

export function planText(p: DeepPlan & { unserved: number[] }): string {
  const { limits: l, likely } = p, cost = p.locality === "local" ? "It costs nothing: the model runs on this machine." : `It costs ${likely.usd === undefined ? "" : `about ${dollars(likely.usd)}, and `}never more than ${dollars(l.usd)}.`;
  return [
    p.title, "", ...p.sections.flatMap((s, i) => [`${i + 1}. ${s.title}${s.by === "person" ? "  (yours)" : ""}`, ...(s.looksInto ? [`   ${s.looksInto}`] : []), `   ${answersTo(s)}; ${s.sources.join(", ")}`]), "",
    ...(p.unserved.length > 0 ? [`No section looks into ${p.unserved.length === 1 ? "question" : "questions"} ${p.unserved.join(", ")}.`] : []),
    `At most ${many(l.searches, "search", "searches")}${p.web.search ? ` at ${p.web.search.name}` : ""} and ${many(l.sources, "source")}. ${cost}${likely.minutes === undefined ? "" : ` It takes ${howLong(likely.minutes)}.`}`,
    `With ${p.model}${p.locality === "local" ? ", on this machine" : `, at ${p.at}`}.`, ...(p.without ? [p.without] : []),
    ...(p.leaves.length === 0 ? ["Nothing leaves this machine."] : ["This leaves your machine:", ...p.leaves.map((x) => `  ${x}`)]),
  ].join("\n");
}

// ── a plan in an editor ──
const HOW = "# Change the plan, save it and close it. A section begins with ##. To take one out, take its lines out. Lines that begin with one # are not read.";
export const planToEdit = (title: string, sections: readonly Section[]): string => `${HOW}\nTitle: ${title}\n\n${sections.map((s) => `## ${s.title}\n${s.looksInto}\nQuestions: ${s.questions.join(", ")}\nSources: ${s.sources.join(", ")}\n`).join("\n")}`;
export function planEdited(text: string): { title?: string; sections: { title: string; looksInto: string; questions: number[]; sources: string[] }[] } {
  const lines = text.replace(/\r\n/g, "\n").split("\n").filter((l) => !/^#(?!#)/.test(l)), sections: ReturnType<typeof planEdited>["sections"] = []; let title: string | undefined;
  for (const l of lines) {
    const head = /^##\s+(.*)$/.exec(l), field = /^(Title|Questions|Sources):\s*(.*)$/i.exec(l), last = sections.at(-1);
    if (head) sections.push({ title: head[1]!.trim(), looksInto: "", questions: [], sources: [] });
    else if (!last) { if (field?.[1]!.toLowerCase() === "title") title = field[2]!.trim(); else if (l.trim() !== "") throw new DeepError(`"${l.trim().slice(0, 60)}" stands before the first section: a section begins with ##`); }
    else if (field?.[1]!.toLowerCase() === "questions") { const said = field[2]!.split(/[,\s]+/).filter(Boolean), odd = said.find((n) => !/^\d+$/.test(n)); if (odd) throw new DeepError(`"${odd.slice(0, 40)}" is not the number of a question`); last.questions = said.map(Number); }
    else if (field?.[1]!.toLowerCase() === "sources") { const said = field[2]!.toLowerCase().split(/[,\s]+/).filter(Boolean), odd = said.find((k) => k !== "industrial" && k !== "academic"); if (odd) throw new DeepError(`a source is industrial or academic, and not "${odd.slice(0, 40)}"`); last.sources = said; }
    else last.looksInto = `${last.looksInto} ${l.trim()}`.trim();
  }
  return { ...(title ? { title } : {}), sections };
}

// ── the page ──
export const HEADS: Record<string, string> = { summary: "Summary", insights: "Key insights", answers: "Answers", chapter: "Chapters", meaning: "What it means for this factory", disagree: "Where sources disagree", "not-found": "What was not found" };
/** Each part under its name, which a comment or a change needs. `part`: only that one, or all of a kind. */
export function pageText(v: Version, f: PageFacts, factory: string | null, comments: readonly Comment[], part?: string): string {
  const all = inOrder(v.parts), { of, sources } = numbering(all, f.findings), some = part ? all.filter((p) => p.id === part || kindOfPart(p.id) === part || p.id.startsWith(`${part}/`)) : all;
  if (some.length === 0) throw new DeepError(`version ${v.n} has no part "${(part ?? "").slice(0, 40)}"`);
  const out: string[] = part ? [] : [f.title]; let kind = "";
  for (const p of some) {
    const k = kindOfPart(p.id);
    if (k !== kind) { kind = k; out.push(`── ${k === "meaning" && factory ? `What it means for ${factory}` : (HEADS[k] ?? k)} ──`); }
    if (k === "answers") out.push(f.brief.questions[place(p.id)[2] - 1] ?? "Another question");
    out.push(partText(p, of)); for (const c of comments.filter((c) => c.part === p.id)) out.push(`    You (${c.n}): ${c.text}${c.answer ? `\n    KILN: ${c.answer}` : ""}`);
  }
  if (!part) out.push("── How it was researched ──", methodText(f, sources), "── Sources ──", sources.map((n, i) => { const m = f.metas.get(n)!; return `[${i + 1}] ${m.title}. ${[m.by, m.date, m.kind].filter(Boolean).join(", ")}${m.abstractOnly ? ", abstract only" : ""}${m.address ? `\n    ${m.address}` : ""}`; }).join("\n") || "None.");
  return out.join("\n\n");
}
function partText(p: Part, of: ReadonlyMap<number, number>): string {
  const r = p.rests;
  return [`${p.id}${p.by === "person" ? "  (your words)" : p.conclusion ? "  (a conclusion)" : ""}`, ...(p.title ? [p.title] : []), ...(r?.against ? ["It speaks against something that was decided."] : []), cited(p.text, of), ...(p.sure ? [`${p.sure}${p.why ? `: ${cited(p.why, of)}` : ""}`] : []), ...(r ? [`Rests on ${r.title}, version ${r.version}: "${r.words}"`] : [])].join("\n");
}
export function changesText(c: { from: number; to: number; changes: Change[] } | null): string {
  if (!c) return "There is no earlier version.";
  if (c.changes.length === 0) return `Version ${c.to} is the same as version ${c.from}.`;
  const said = (sign: string, p: Part | null): string[] => (p ? `${p.title ? `${p.title}\n` : ""}${p.text}`.split("\n").map((l) => `${sign} ${l}`) : []);
  return [`Version ${c.to} against version ${c.from}`, ...c.changes.map((x) => [x.id, ...said("-", x.before), ...said("+", x.after)].join("\n")), "All other parts are the same."].join("\n\n");
}
export const briefText = (b: Brief): string => [
  `About: ${b.scope || "—"}`, ...b.questions.map((q, i) => `Question ${i + 1}: ${q}`), `Length: ${b.length}`, `For: ${b.audience || "—"}`, `Sources: ${b.sources.join(" and ") || "—"}`,
  ...(b.concept ? [`Begins with the concept ${b.concept.title}, version ${b.concept.version}`] : []), ...(b.addresses.length > 0 ? [`Begins with: ${b.addresses.join(", ")}`] : []), ...(b.notes.length > 0 ? [`Your notes: ${b.notes.join(", ")}`] : []),
  b.factory ? `For the factory ${b.factory}. It reads: ${b.pages.filter((p) => p.read).map((p) => `${p.title} ${p.version}`).join(", ") || "none of its pages"}` : "For no factory",
].join("\n");
