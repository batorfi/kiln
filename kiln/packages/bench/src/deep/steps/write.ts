// r67 (R4, FR-011, FR-016a to FR-018): one chapter from the findings of its section; a second reading of each chapter; and what stands around them. KILN checks, and only what a finding carries stays.
import type { Part, Finding } from "../records.ts";
import { chaptersNow, kindOfPart, place, type Mark } from "../page.ts";
import { factFaults, isConclusion, locate, bracketed, oneForm, paragraphsOf, plain, refsOf, sentences, styleFaults, withoutRefs, type Ground } from "../prose.ts";
import { briefText, material, rows, str, type DeepStep, type StepContext } from "../session.ts";
import { sourceOf } from "./section.ts";

export const counted = (c: Pick<StepContext, "records" | "id">, section?: number): Finding[] => c.records.findings(c.id).filter((f) => !f.dropped && (section === undefined || f.section === section));
export function groundsOf(c: StepContext, findings: readonly Finding[] = counted(c)): Map<number, Ground> {
  const texts = new Map<number, string>(), of = (n: number): string => { if (!texts.has(n)) texts.set(n, sourceOf(c, n).text); return texts.get(n)!; };
  return new Map(findings.map((f) => [f.n, { text: f.text, quote: f.quote, source: of(f.source) }]));
}
export const findingsText = (all: readonly Finding[]): string => all.map((f) => `F${f.n} (source ${f.source}): ${f.text}\n  words: "${f.quote}"`).join("\n");
export const partOf = (id: string, text: string, more: Partial<Part> = {}): Part => ({ id, text, findings: refsOf(text), by: "kiln", ...(isConclusion(text) && refsOf(text).length === 0 ? { conclusion: true as const } : {}), ...more });
export const chapterText = (parts: readonly Part[]): string => parts.map((p) => (place(p.id)[2] === 0 ? `\n${p.id}: ${p.text}` : `[${p.id}] ${p.text}`)).join("\n");

export const write: DeepStep = {
  stage(c) {
    const s = c.plan().sections[c.n - 1]!, found = counted(c, c.n);
    if (c.records.note(c.id, c.step, "chapter")) return null;
    const keep = (parts: Part[], terms: string[]): void => { c.records.keep(c.id, c.step, "chapter", parts); c.records.keep(c.id, c.step, "terms", terms); };
    if (found.length === 0) { keep([], []); return null; }
    const grounds = groundsOf(c, found), terms = c.records.steps(c.id).filter((x) => x.name.startsWith("write/") && x.name !== c.step).flatMap((x) => c.records.note<string[]>(c.id, x.name, "terms") ?? []);
    /** Nothing that was found is lost: without a chapter its findings stand there. */
    const plainly = (): void => keep([partOf(`chapter-${c.n}/title`, s.title), partOf(`chapter-${c.n}/1`, found.map((f) => `- ${f.text} [F${f.n}]`).join("\n"), { kind: "list", weak: "KILN could not write this chapter as prose: these are its findings" })], []);
    return {
      name: "write", longest: 12_000,
      brief: `${briefText(c)}\n\nAll chapters:\n${c.plan().sections.map((x, i) => `${i + 1}. ${x.title}`).join("\n")}\n\nWrite chapter ${c.n}, "${s.title}". ${s.looksInto}\n${terms.length > 0 ? `Explained in earlier chapters: ${terms.join(", ")}.\n` : ""}\n${material(`the findings of this chapter`, findingsText(found))}\n\nAnswer: {"title": "…", "paragraphs": [{"text": "sentences with the findings they rest on, as [F4]", "kind": "prose"}], "terms": ["terms that this chapter explains"]}. \`kind\` is prose, list, table or code. In a list each line begins with "- "; a table is in Markdown.`,
      take(a, last) {
        const all = paragraphsOf(a.paragraphs), bad = all.map((p) => factFaults(p.text, grounds)), style = styleFaults(all, terms);
        if (all.length === 0) { if (!last) return "it has no paragraphs"; plainly(); return; }
        const said = [...bad.flatMap((b, i) => b.map((x) => `paragraph ${i + 1}: ${x}`)), ...style];
        if (said.length > 0 && !last) return said.slice(0, 8).join("; ");
        const kept = all.filter((_p, i) => bad[i]!.length === 0);
        if (kept.length === 0) { plainly(); return; }
        const weak = styleFaults(kept, terms);
        keep([partOf(`chapter-${c.n}/title`, str(a.title, 160) || s.title), ...kept.map((p, i) => partOf(`chapter-${c.n}/${i + 1}`, p.text, { ...(p.kind === "prose" ? {} : { kind: p.kind }), ...(i === 0 && weak.length > 0 ? { weak: weak.join("; ") } : {}) }))], (Array.isArray(a.terms) ? a.terms : []).map((t) => str(t, 60)).filter(Boolean).slice(0, 20));
      },
      giveUp: plainly,
    };
  },
};

/** A sentence of a part with the references and the full stop that belong to it. */
function whole(text: string, sentence: string): { from: number; to: number } | null {
  const at = locate(text, sentence);
  return at && { from: at.from, to: at.to + (/^(?:\[F\d+\]|\s(?=\[F\d+\])|[.!?])+/.exec(text.slice(at.to))?.[0].length ?? 0) };
}
interface NotCarried { part: string; sentence: string; why: string }
/** R4: of each chapter, the sentences that their findings do not carry. They are written again once, or taken out. */
export const readAgain: DeepStep = {
  stage(c) {
    const note = <T>(name: string): T | undefined => c.records.note<T>(c.id, c.step, name), keep = (name: string, v: unknown): void => { c.records.keep(c.id, c.step, name, v); };
    const chapters = c.plan().sections.map((_s, i) => i + 1).filter((n) => (c.records.note<Part[]>(c.id, `write/${n}`, "chapter") ?? []).length > 0 && !(c.records.version(c.id)?.parts ?? []).some((p) => p.id.startsWith(`chapter-${n}/`)));
    for (const n of chapters) {
      if (note(`chapter/${n}`)) continue;
      const parts = c.records.note<Part[]>(c.id, `write/${n}`, "chapter")!, found = counted(c, n), odd = note<NotCarried[]>(`odd/${n}`);
      if (!odd) return {
        name: `read-again/${n}`, longest: 6_000,
        brief: `${material("a chapter", chapterText(parts))}\n\n${material("its findings", findingsText(found))}\n\nName each sentence that says more than the findings it names: a cause, a number, a comparison, a certainty or a scope that they do not have. A sentence that only connects others, or that begins as a conclusion, is right as it is.\nAnswer: {"notCarried": [{"part": "chapter-${n}/2", "sentence": "the sentence, copied exactly", "why": "what the findings do not say"}]}`,
        take(a) { keep(`odd/${n}`, rows(a.notCarried).map((x) => ({ part: str(x.part, 40), sentence: oneForm(str(x.sentence, 2_000)), why: str(x.why, 400) })).flatMap((x) => { const p = parts.find((y) => y.id === x.part && y.kind !== "code" && place(y.id)[2] > 0), at = p && whole(p.text, x.sentence); return at ? [{ ...x, sentence: p.text.slice(at.from, at.to) }] : []; })); },
        giveUp() { keep(`odd/${n}`, []); },
      };
      if (odd.length === 0) { keep(`chapter/${n}`, parts); continue; }
      const grounds = groundsOf(c, found), mend = (instead: ReadonlyMap<number, string>): void => {
        const next = parts.flatMap((p) => {
          let text = p.text;
          odd.forEach((o, i) => {
            if (o.part !== p.id) return;
            const at = whole(text, o.sentence); if (!at) return;
            text = `${text.slice(0, at.from)}${instead.get(i) ?? ""}${text.slice(at.to)}`.replace(/ {2,}/g, " ").trim();
          });
          return text === "" || (text !== p.text && refsOf(text).length === 0 && !isConclusion(text)) ? [] : [text === p.text ? p : { ...partOf(p.id, text), ...(p.kind ? { kind: p.kind } : {}), ...(p.weak ? { weak: p.weak } : {}) }];
        });
        keep(`chapter/${n}`, next.length > 1 ? next : []); // a title alone is no chapter
      };
      return {
        name: `mend/${n}`, longest: 6_000,
        brief: `${material("the findings", findingsText(found))}\n\n${material("sentences that say more than these", odd.map((o, i) => `${i + 1}. ${o.sentence}\n   ${o.why}`).join("\n"))}\n\nWrite each sentence again so that it says only what the findings carry, with the findings it names. An empty text takes it out.\nAnswer: {"sentences": [{"n": 1, "text": "…"}]}`,
        take(a) { mend(new Map(rows(a.sentences).map((x): [number, string] => [Number(x.n) - 1, oneForm(str(x.text, 2_000))]).filter(([, t]) => t !== "" && factFaults(t, grounds).length === 0))); },
        giveUp() { mend(new Map()); },
      };
    }
    return null;
  },
};

export const SURE = ["quite sure", "less sure", "unsure"];
const MOST_INSIGHTS = 7, LEAST_INSIGHTS = 3;
/** The summary, the insights and the answers; and, in KILN's own words, where sources disagree and what was not found. */
export const around: DeepStep = {
  stage(c) {
    if (c.records.note(c.id, c.step, "parts")) return null;
    const found = counted(c), grounds = groundsOf(c, found), chapters = chaptersNow(c.records, c.id), prose = chapters.filter((p) => place(p.id)[2] > 0 && !p.kind), sections = c.plan().sections, { questions } = c.brief;
    const has = new Set(found.map((f) => f.n)), notes = sections.map((s, i) => ({ s, i: i + 1, enough: c.records.note<{ missing: string; disagree: { text: string; findings: number[] }[] }>(c.id, `section/${i + 1}`, "enough"), step: c.records.step(c.id, `section/${i + 1}`)?.state }));
    const disagree = notes.flatMap((x) => x.enough?.disagree ?? []).map((d, i) => partOf(`disagree/${i + 1}`, ((t) => `${t} ${d.findings.filter((n) => !refsOf(t).includes(n)).map((n) => `[F${n}]`).join("")}`.trimEnd() + ".")(bracketed(d.text, has).replace(/[.\s]+$/, ""))));
    const without = notes.flatMap((x) => (x.step !== "done" ? [`"${x.s.title}" was not researched.`] : !found.some((f) => f.section === x.i) ? [`Nothing that could be checked was found for "${x.s.title}".`] : []));
    /** What the sections lacked when they were looked at. More was searched for after that, so the one who has read the chapters says what is still open. */
    const lacked = notes.flatMap((x) => (x.step === "done" && x.enough?.missing && found.some((f) => f.section === x.i) ? [bracketed(x.enough.missing, has)] : []));
    const save = (parts: Part[], marks: Mark[], open: string[] = [], still: string[] = lacked): void => { c.records.keep(c.id, c.step, "marks", marks); c.records.keep(c.id, c.step, "parts", [...parts, ...disagree, ...[...without, ...still, ...open].map((t, i) => partOf(`not-found/${i + 1}`, t))]); };
    const none = (i: number): Part => partOf(`answers/${i + 1}`, "This research does not answer it.", { sure: "unsure", why: "no finding bears on it" });
    if (found.length === 0) { save([partOf("summary", "Nothing was found that KILN could check."), ...questions.map((_q, i) => none(i))], []); return null; }
    const ok = (t: string, o?: { needsRef?: boolean }): string[] => factFaults(t, grounds, o);
    return {
      name: "around", longest: 10_000,
      brief: `${briefText(c)}\n\n${material("the chapters", chapterText(chapters))}\n\n${material("the findings", findingsText(found))}\n\n${lacked.length > 0 ? `${material("what was open before the last search", lacked.map((t, i) => `${i + 1}. ${withoutRefs(t)}`).join("\n"))}\n\n` : ""}Write what stands before the chapters.\n- summary: three to five sentences that a reader who stops there can work with.\n- insights: three to seven, each one or two sentences: what the reader should do or think differently. Each names the part and the passage it rests on, copied exactly from one paragraph, at most 200 characters.\n- answers: one for each question, with the findings as [F4]. \`sure\` is "quite sure", "less sure" or "unsure", and \`why\` says it: how many sources of which kind, measured or reported. If nothing answers a question, say so.${lacked.length > 0 ? "\n- open: one for each point that was open before the last search: what of it the chapters still do not tell, in one to three sentences for the reader. Leave the text empty only if the chapters now tell all of it." : ""}\nAnswer: {"summary": "…", "insights": [{"text": "…", "part": "chapter-2/1", "passage": "…"}], "answers": [{"question": 1, "text": "…", "sure": "quite sure", "why": "…"}]${lacked.length > 0 ? ', "open": [{"point": 1, "text": "…"}]' : ""}}`,
      take(a, last) {
        const still = lacked.flatMap((was, i) => { const x = rows(a.open).find((y) => Number(y.point) === i + 1); if (typeof x?.text !== "string") return [was]; const t = bracketed(str(x.text, 700), has); return t === "" ? [] : ok(t, { needsRef: false }).length > 0 ? [was] : [t]; });
        const wrong: string[] = [], summary = oneForm(str(a.summary, 3_000));
        const insights = rows(a.insights).map((x) => ({ text: oneForm(str(x.text, 600)), part: str(x.part, 40), words: str(x.passage, 400) })).filter((x, i) => {
          const p = prose.find((y) => y.id === x.part && locate(y.text, x.words)) ?? prose.find((y) => locate(y.text, x.words)); if (p) x.part = p.id;
          const faults = [...(!p || plain(x.words).length < 10 ? ["its passage does not stand in a paragraph"] : []), ...ok(x.text, { needsRef: false })];
          if (faults.length > 0) wrong.push(`insight ${i + 1}: ${faults.join(", ")}`); return x.text !== "" && faults.length === 0;
        }).slice(0, MOST_INSIGHTS);
        if (insights.length < Math.min(LEAST_INSIGHTS, prose.length)) wrong.push(`there are ${insights.length} insights that can be used, and three to seven are needed`);
        const answers = questions.map((q, i) => {
          const x = rows(a.answers).find((y) => Number(y.question) === i + 1), text = oneForm(str(x?.text, 2_000)), sure = SURE.find((s) => s === str(x?.sure, 40).toLowerCase()) ?? "", nothing = refsOf(text).length === 0 && sure === "unsure", faults = !text ? ["there is no answer"] : ok(text, { needsRef: !nothing });
          if (!sure) faults.push("`sure` is one of the three"); if (!str(x?.why)) faults.push("it does not say why");
          if (faults.length > 0) wrong.push(`question ${i + 1}: ${faults.join(", ")}`);
          return !text || ok(text, { needsRef: !nothing }).length > 0 ? null : partOf(`answers/${i + 1}`, text, { sure: sure || "unsure", why: str(x?.why, 400) || "the model did not say" });
        });
        const bad = summary ? ok(summary, { needsRef: false }) : ["it is empty"]; if (bad.length > 0) wrong.push(`summary: ${bad.join(", ")}`);
        if (wrong.length > 0 && !last) return wrong.slice(0, 8).join("; ");
        const carried = sentences(summary).filter((s) => ok(s, { needsRef: false }).length === 0).join(" ");
        save([partOf("summary", carried || "The chapters say what was found."), ...insights.map((x, i) => partOf(`insights/${i + 1}`, x.text)), ...answers.map((p, i) => p ?? none(i))], insights.map((x, i) => ({ part: x.part, words: x.words, for: `insights/${i + 1}` })), answers.flatMap((p, i) => (p && (p.sure !== "unsure" || p.findings.length > 0) ? [] : [`An answer to: ${questions[i]}`])), still);
      },
      giveUp() { save([partOf("summary", "KILN could not write a summary: the chapters say what was found."), ...questions.map((_q, i) => none(i))], []); },
    };
  },
};
export const isProse = (p: Part): boolean => kindOfPart(p.id) === "chapter" && place(p.id)[2] > 0 && !p.kind;
