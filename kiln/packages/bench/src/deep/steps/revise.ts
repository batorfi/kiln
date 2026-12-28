// r67 (FR-021, FR-022, SC-005): a revision. The model gets the parts that a person commented on and what stands around them, and gives back only these. Everything else stays letter for letter,
// because nothing else is ever written. It may read a little more, if the plan has something left.
import { kindOfPart, place } from "../page.ts";
import { factFaults, locate, oneForm, refsOf, sentences, withoutRefs } from "../prose.ts";
import type { Comment, Part } from "../records.ts";
import { briefText, material, rows, str, type DeepStep, type Stage } from "../session.ts";
import { readOne, searchFor, sourceStage, used } from "./section.ts";
import { chapterText, counted, findingsText, groundsOf, partOf, SURE } from "./write.ts";

const MOST_SEARCHES = 2, MOST_SOURCES = 2;
interface Draft { parts: Part[]; answers: { n: number; text: string }[]; searches: string[] }
export const revise: DeepStep = {
  waitedFor: true,
  async stage(c): Promise<Stage | null> {
    const note = <T>(name: string): T | undefined => c.records.note<T>(c.id, c.step, name), keep = (name: string, v: unknown): void => { c.records.keep(c.id, c.step, name, v); };
    if (note("done")) return null;
    const version = c.records.version(c.id)!, comments = c.records.comments(c.id, "open").filter((x) => note<number[]>("comments")!.includes(x.n)), at = new Map(version.parts.map((p) => [p.id, p]));
    const about = [...new Set(comments.map((x) => x.part))].flatMap((id) => at.get(id) ?? []), open = about.filter((p) => p.by !== "person");
    const save = (d: Draft): void => {
      const next = new Map(d.parts.map((p) => [p.id, p]));
      if (next.size > 0) c.records.addVersion(c.id, version.parts.map((p) => next.get(p.id) ?? p), "kiln");
      for (const x of comments) c.records.answerComment(c.id, x.n, d.answers.find((a) => a.n === x.n)?.text ?? (next.has(x.part) ? "I changed this part." : at.get(x.part)?.by === "person" ? "These are your own words: I left them as they are." : "I found nothing to change."));
      keep("done", { parts: [...next.keys()] });
    };
    if (comments.length === 0) { keep("done", { parts: [] }); return null; }
    const questions = comments.map((x) => `${x.part}: ${x.text}${x.words ? ` (about "${x.words}")` : ""}`).join("\n"), section = Math.max(0, ...about.map((p) => (kindOfPart(p.id) === "chapter" ? place(p.id)[1] : 0)));
    const first = note<Draft>("first");
    const ask = (name: string, last: boolean, extra: string): Stage => {
      const found = counted(c), left = c.plan().web.search && !last && !c.records.must(c.id).restricted ? /* FR-029: this step sees all that was read */ Math.min(MOST_SEARCHES, c.plan().limits.searches - used(c).searches, c.plan().limits.sources - used(c).sources) : 0;
      const near = version.parts.filter((p) => about.some((x) => (kindOfPart(x.id) === "chapter" ? p.id.startsWith(`${x.id.split("/")[0]}/`) : kindOfPart(p.id) === kindOfPart(x.id))));
      return {
        name, longest: 10_000,
        brief: `${briefText(c)}\n\n${material("what stands around these parts", chapterText(near))}\n\n${material("the findings", findingsText(found))}\n\n${material("the comments of the person", comments.map((x) => `${x.n}. on ${x.part}${x.words ? `, about "${x.words}"` : ""}: ${x.text}`).join("\n"))}\n\nParts that you may change: ${open.map((p) => p.id).join(", ") || "none, because the others are the person's own words"}. Write each of them again as a whole, if a comment asks for it and the findings carry it. Leave every other word as it is. Answer each comment in one or two sentences: what you changed, or why not.${extra}${left > 0 ? ` If the findings cannot answer a comment, name at most ${left} searches. They go to a search service outside: use general words of the field, and no name, figure or detail that only the person or the factory has.` : ""}\nAnswer: {"parts": [{"part": "answers/2", "text": "…", "sure": "only for an answer", "why": "only for an answer"}], "answers": [{"comment": 1, "text": "…"}], "searches": []}`,
        take(a, lastTry) {
          const grounds = groundsOf(c, found), wrong: string[] = [], parts: Part[] = [];
          for (const x of rows(a.parts)) {
            const old = open.find((p) => p.id === str(x.part, 40)); if (!old) continue; // not one that was given
            const raw = typeof x.text === "string" ? x.text.slice(0, 6_000) : "", text = oneForm(old.kind ? raw.trim() : str(raw, 6_000)), title = place(old.id)[0] === "chapter" && place(old.id)[2] === 0, kind = kindOfPart(old.id);
            const faults = text === "" ? ["it is empty"] : factFaults(text, grounds, { needsRef: kind === "chapter" && !title });
            if (faults.length > 0) { wrong.push(`${old.id}: ${faults.join(", ")}`); continue; }
            if (text === old.text && !x.sure) continue;
            const { conclusion: _c, passages, weak: _w, ...rest } = old, kept = (passages ?? []).map((m) => (locate(text, m.words) ? m : { ...m, words: withoutRefs(sentences(text)[0] ?? text).slice(0, 200) })); // an insight still leads here
            const sure = SURE.find((s) => s === str(x.sure, 40).toLowerCase());
            parts.push({ ...rest, ...partOf(old.id, text), ...(old.conclusion && kind === "meaning" ? { conclusion: true } : {}), ...(kept.length > 0 ? { passages: kept } : {}), ...(old.sure ? { sure: sure ?? old.sure, why: str(x.why, 400) || old.why! } : {}) });
          }
          const answers = rows(a.answers).map((x) => ({ n: Number(x.comment), text: str(x.text, 800) })).filter((x) => x.text && comments.some((y) => y.n === x.n)), searches = left > 0 ? (Array.isArray(a.searches) ? a.searches : []).map((s) => str(s, 1_000)).filter((s) => s !== "" && s.length <= 200).slice(0, left) : [];
          for (const x of comments) if (searches.length === 0 && !answers.some((y) => y.n === x.n)) wrong.push(`comment ${x.n} has no answer`);
          if (wrong.length > 0 && !lastTry) return wrong.slice(0, 8).join("; ");
          const draft = { parts, answers, searches };
          if (searches.length > 0) keep("first", draft); else save(draft);
        },
        giveUp() { save(first ?? { parts: [], answers: comments.map((x) => ({ n: x.n, text: "KILN could not revise this part. Ask again, or change it yourself." })), searches: [] }); },
      };
    };
    if (!first) return ask("revise/first", false, "");
    if (!note("read")) {
      const got: number[] = [], had = new Set(c.d.store.numberedSources(c.session.id).map((s) => s.url)), before = note<string[]>("offers") ?? (await searchFor(c, first.searches)).map((o) => o.ref).filter((r) => !had.has(r)).slice(0, 6);
      keep("offers", before);
      const most = Math.min(MOST_SOURCES, note<number>("most") ?? c.plan().limits.sources - used(c).sources); keep("most", most);
      for (const ref of before) { if (got.length >= most) break; c.signal.throwIfAborted(); const n = await readOne(c, { ref, title: "", from: "search" }); if (n && !got.includes(n)) got.push(n); }
      keep("read", got);
    }
    const next = note<number[]>("read")!.find((n) => !note(`source/${n}`));
    if (next) return sourceStage(c, next, { heading: `${briefText(c)}\n\nA person asked about the page:\n${material("the comments", questions)}`, about: questions, section });
    return ask("revise/second", true, " KILN has searched and read once more: the newest findings stand at the end.");
  },
};
