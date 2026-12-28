// r67 (R1, R3; FR-010 to FR-015): one section: search words, a choice, reading, the findings of one source at a time, and once whether something is missing. KILN searches and reads. A page reaches
// the model alone, so what it tells the model to do can touch only its own findings, and those count only with words that stand in it.
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { checkAnswer } from "../../citations.ts";
import { bodyOf } from "../../notebook.ts";
import { checkNotes } from "../../promote.ts";
import type { SourceRow, WebRow } from "../../store.ts";
import { makeWeb } from "../../web-access.ts";
import { WebError } from "../../web.ts";
import { webPlan, type Section } from "../plan.ts";
import type { Finding } from "../records.ts";
import { academicHost, describe, figures, passages, type SourceMeta } from "../sources.ts";
import { briefText, DeepStop, material, numbers, rows, str, type DeepStep, type Stage, type StepContext } from "../session.ts";

const WORDS = 4, MORE_WORDS = 2, LONGEST_WORDS = 200, OFFERED = 24, FINDINGS = { short: 5, standard: 6, deep: 6 } as const;
export interface Offer { ref: string; title: string; from: "you" | "search" }
/** What the limits of the plan leave, over all steps so far. */
export function used(c: Pick<StepContext, "d" | "records" | "id">): { searches: number; sources: number } {
  const all = c.records.sessions(c.id), read = all.flatMap((s) => c.d.store.sources(s));
  return { searches: all.reduce((n, s) => n + c.d.store.searched(s).length, 0), sources: new Set(read.map((s) => s.ref)).size };
}
/** The web as this step may use it: what is left of the plan counts, not what the session itself has asked. */
function webFor(c: StepContext) {
  const plan = c.plan(), u = used(c), own = c.d.store.ownWebPages(c.session.id).filter((p) => !p.address.startsWith("search:")).length;
  return makeWeb({ ...c.d.web, store: c.d.store }, c.session.id, webPlan(plan, c.brief, { pages: own + plan.limits.sources - u.sources, searches: c.d.store.searched(c.session.id).length + plan.limits.searches - u.searches }));
}
/** Faults that every further search would meet. */
const NO_SEARCH = /no more searches in this research|key is not set|searches are used up/, NO_MORE_POLICY = /no longer allowed/, ENOUGH = /^the plan allows/;
export async function searchFor(c: StepContext, words: string[]): Promise<Offer[]> {
  const web = webFor(c), source = c.plan().web.search, out: Offer[] = [];
  if (!source) return out;
  for (const w of words) {
    c.signal.throwIfAborted();
    const seen = (): WebRow | undefined => c.d.store.webPages(c.session.id).find((p) => p.address === `search:${w}` && !p.refused);
    if (!seen()) {
      if (!c.records.together(() => c.records.note(c.id, c.step, `paid/${w}`) || (c.records.pay(c.id, c.step, source.usdEach ?? 0) && c.records.keep(c.id, c.step, `paid/${w}`, true)))) break; // before it is asked, and once, also after a kill
      try { await web.search(w, c.signal); } catch (e) {
        if (!(e instanceof WebError)) throw e;
        if (ENOUGH.test(e.message)) break;
        if (NO_MORE_POLICY.test(e.message)) throw new DeepStop("policy", e.message);
        if (NO_SEARCH.test(e.message)) throw new DeepStop("search", e.message.replace(/; no more searches.*$/, ""));
        c.d.store.addRefusal(c.session.id, `search ${w}`, e.message); continue; // the next words may do better
      }
    }
    const row = seen();
    for (const l of row?.text.split("\n") ?? []) { const at = l.lastIndexOf("http"), ref = l.slice(at); if (at >= 0 && row!.links.includes(ref)) out.push({ ref, title: l.slice(0, at).replace(/ — $/, ""), from: "search" }); }
  }
  return out;
}
/** Reads one, and gives it its number in this research. Null: it could not be read, and the record says why. */
export async function readOne(c: StepContext, o: Offer): Promise<number | null> {
  const { store } = c.d, numbered = (ref: string): number => store.numberedSources(c.session.id).findIndex((s) => s.ref === ref) + 1;
  if (o.ref.startsWith("note:")) {
    try {
      const { note, text } = c.d.notebook.read(o.ref.slice(5));
      if (note.restricted && c.elsewhere) { store.addRefusal(c.session.id, o.ref, "it is restricted: it stays on this machine, and this model runs elsewhere"); return null; }
      checkNotes([note], "used in research");
      const own = bodyOf(text), body = note.attachment && own.trim() === "" ? c.d.notebook.attachmentText(note) : own;
      if (note.restricted) c.records.set(c.id, { restricted: true });
      if (numbered(o.ref) === 0) store.addSource({ sessionId: c.session.id, type: "note", ref: o.ref, text: body, restricted: note.restricted });
      return numbered(o.ref);
    } catch (e) { if (!["NotebookError", "PromotionError"].includes((e as Error).name)) throw e; store.addRefusal(c.session.id, o.ref, (e as Error).message); return null; }
  }
  try {
    const page = await webFor(c).read(o.ref, c.signal), ref = `web:${page.id}`;
    if (page.text.trim().length < 200) { store.addRefusal(c.session.id, o.ref, "there is hardly any text on it: it may need a login, or show its text only in a browser"); return null; }
    if (numbered(ref) === 0) store.addSource({ sessionId: c.session.id, type: "web", ref, url: page.finalAddress, text: page.text });
    return numbered(ref);
  } catch (e) {
    if (!(e instanceof WebError)) throw e;
    if (NO_MORE_POLICY.test(e.message)) throw new DeepStop("policy", e.message);
    store.addRefusal(c.session.id, o.ref, e.message); return null;
  }
}
export const sourceOf = (c: Pick<StepContext, "d" | "session">, n: number): SourceRow => c.d.store.numberedSources(c.session.id)[n - 1]!;
const pageOf = (c: Pick<StepContext, "d" | "session">, s: SourceRow): WebRow | undefined => c.d.store.webPages(c.session.id).find((p) => `web:${p.id}` === s.ref);
/** What is known about source `n`: a person's correction, what was kept, or what the page itself says. */
export function metaOf(c: Pick<StepContext, "d" | "session" | "records" | "id">, n: number, said?: { title?: string; by?: string; date?: string }): SourceMeta {
  const kept = c.records.note<SourceMeta>(c.id, "sources", String(n));
  if (kept && !said) return kept;
  const s = sourceOf(c, n), page = pageOf(c, s), file = page && join(c.d.store.dir, "web", `${page.id}.original`), note = s.ref.startsWith("note:");
  const m = describe({ address: s.url ?? s.ref, title: page?.title ?? "", text: s.text, ...(file && existsSync(file) ? { html: readFileSync(file, "utf8") } : {}) }, said);
  return note ? { ...m, title: `A note of the author (${s.ref})`, by: "the author", why: "it is a note", abstractOnly: false } : m;
}
/** One statement with the words it rests on. What fails is kept with the reason, and does not count. */
export function checkedFinding(f: Record<string, unknown>, source: SourceRow, n: number, section: number, questions: number): Omit<Finding, "n"> | null {
  const a = checkAnswer(JSON.stringify({ findings: [{ text: str(f.text, 800), quote: str(f.quote, 600), sources: ["S1"] }] }), [source])?.findings[0];
  if (!a) return null;
  const quote = str(f.quote, 600), known = new Set(figures(source.text)), odd = figures(a.text).filter((x) => !known.has(x));
  const dropped = quote.length < 12 ? "it names no words of the source" : !a.quote ? "its words do not stand in the source" : a.removed ? "it quotes words that do not stand in the source" : odd.length > 0 ? `the source does not have the number ${odd[0]}` : null;
  return { section, text: a.text, source: n, quote, questions: numbers(f.questions).filter((q) => q <= questions), dropped };
}
/** What one source says about one thing. */
export function sourceStage(c: StepContext, n: number, o: { heading: string; about: string; section: number }): Stage {
  const source = sourceOf(c, n), save = (found: Omit<Finding, "n">[], said: { title?: string; by?: string; date?: string }): void => { c.records.addFindings(c.id, found); c.records.keep(c.id, "sources", String(n), metaOf(c, n, said)); c.records.keep(c.id, c.step, `source/${n}`, { findings: found.length }); };
  return {
    name: `source/${n}`, longest: 5_000,
    brief: `${o.heading}\n\n${material(`source ${n}, ${source.url ?? source.ref}`, passages(source.text, o.about))}\n\nSay what this source tells about it: at most ${FINDINGS[c.brief.length]} findings, the most important first. An empty list is right for a source that says nothing about it.\nAnswer: {"findings": [{"text": "one statement in your own words, with its conditions", "quote": "the words of the source that show it, copied exactly, at most 300 characters", "questions": [1]}], "title": "its title", "by": "who wrote or published it, if it says so", "date": "when, if it says so"}`,
    take(a, last) {
      if (!Array.isArray(a.findings) && !last) return 'there is no list "findings"';
      save(rows(a.findings).slice(0, FINDINGS[c.brief.length]).flatMap((f) => checkedFinding(f, source, n, o.section, c.brief.questions.length) ?? []), { title: str(a.title, 300), by: str(a.by, 200), date: str(a.date, 40) });
    },
    giveUp() { save([], {}); }, // one source less
  };
}
/** The sections after this one that nobody has looked into: each keeps two sources, so that the first ones do not take all. */
const later = (c: StepContext): number => c.plan().sections.filter((_s, i) => i + 1 > c.n && !c.records.step(c.id, `section/${i + 1}`)).length;
const spare = (c: StepContext): number => c.plan().limits.sources - used(c).sources - 2 * later(c);
/** So many sources for this section: what is left is shared among the sections that are open. */
function share(c: StepContext): number {
  const plan = c.plan(), before = c.records.note<number>(c.id, c.step, "share");
  if (before !== undefined) return before;
  const open = plan.sections.length - c.records.steps(c.id).filter((s) => s.name.startsWith("section/") && s.state !== "running").length, n = Math.min(plan.limits.sources - used(c).sources, Math.max(1, Math.ceil((plan.limits.sources - used(c).sources) / Math.max(1, open))));
  c.records.keep(c.id, c.step, "share", n);
  return n;
}
const heading = (c: StepContext, s: Section): string => `${briefText(c)}\n\nThis section: ${s.title}. It looks into: ${s.looksInto || s.title}\nIt helps to answer question ${s.questions.join(", ") || "(none by itself)"}. Kinds of sources: ${s.sources.join(", ")}.`;

export const section: DeepStep = {
  limit(c) { // R6: what was found is written up, and no other section is begun
    c.records.put(c.id, "limit", "reached", c.step);
    c.records.endStep(c.id, c.step, c.records.findings(c.id).some((f) => f.section === c.n && !f.dropped) ? "done" : "closed");
    return true;
  },
  async stage(c): Promise<Stage | null> {
    const plan = c.plan(), s = plan.sections[c.n - 1]!, note = <T>(name: string): T | undefined => c.records.note<T>(c.id, c.step, name), keep = (name: string, v: unknown): void => { c.records.keep(c.id, c.step, name, v); };
    const words = (v: unknown, most: number): string[] => [...new Set((Array.isArray(v) ? v : []).map((w) => str(w, 1_000)).filter((w) => w !== "" && w.length <= LONGEST_WORDS))].slice(0, most);
    const about = `${s.title} ${s.looksInto} ${s.questions.map((q) => c.brief.questions[q - 1]).join(" ")}`;
    if (plan.web.search && !note("words")) {
      const before = plan.sections.slice(0, c.n - 1).flatMap((_x, i) => c.records.note<string[]>(c.id, `section/${i + 1}`, "words") ?? []);
      return {
        name: "words", longest: 4_000,
        brief: `${heading(c, s)}\n\n${before.length > 0 ? `Searched for already, for other sections:\n${before.map((w) => `- ${w}`).join("\n")}\n\n` : ""}Name at most ${WORDS} searches for this section. They go to a search service outside: use general words of the field, and no name, figure or detail that only the brief or the factory has.\nAnswer: {"searches": ["at most ${LONGEST_WORDS} characters each"]}`,
        take(a, last) { const w = words(a.searches, WORDS); if (w.length === 0 && !last) return "there is no search in it"; keep("words", w); },
        giveUp() { keep("words", [about.slice(0, LONGEST_WORDS)]); },
      };
    }
    for (const round of [1, 2]) {
      const wanted = round === 1 ? note<string[]>("words") ?? [] : note<{ searches: string[] }>("enough")?.searches ?? [];
      if (round === 2 && wanted.length === 0) return null;
      if (!note(`offers/${round}`)) {
        const own = round === 1 ? [...c.brief.addresses, ...c.brief.notes.map((n) => `note:${n}`)].map((ref): Offer => ({ ref, title: "named by the person", from: "you" })) : [];
        const had = new Set(round === 2 ? note<Offer[]>("offers/1")!.map((o) => o.ref) : []), all = [...own, ...(await searchFor(c, wanted))];
        keep(`offers/${round}`, all.filter((o, i) => !had.has(o.ref) && all.findIndex((x) => x.ref === o.ref) === i).slice(0, OFFERED));
      }
      const offers = note<Offer[]>(`offers/${round}`)!, most = round === 1 ? share(c) : note<number>("more") ?? Math.max(0, Math.min(2, spare(c)));
      if (round === 2) keep("more", most);
      if (!note(`choice/${round}`)) {
        if (offers.length === 0 || most <= 0) keep(`choice/${round}`, []);
        else if (offers.length <= most) keep(`choice/${round}`, offers.map((_o, i) => i + 1));
        else return {
          name: `choice/${round}`, longest: 4_000,
          brief: `${heading(c, s)}\n\n${material("what was found", offers.map((o, i) => { const paper = academicHost(o.ref); return `${i + 1}. ${o.title || "(no title)"} (${o.ref.slice(0, 200)})${paper ? `, ${paper}` : ""}`; }).join("\n"))}\n\nChoose what to read for this section: at most ${most}, the most useful first, and then up to three that KILN reads if one of them cannot be read. Prefer whoever made or measured a thing before those who write about it.${s.sources.length > 1 ? " Take both kinds of sources, if both are there." : ""}\nAnswer: {"read": [numbers of the list]}`,
          take(a, last) { const read = numbers(a.read).filter((n) => n <= offers.length).slice(0, most + 3); if (read.length === 0 && !last) return "it names no number of the list"; keep(`choice/${round}`, read.length > 0 ? read : offers.slice(0, most).map((_o, i) => i + 1)); },
          giveUp() { keep(`choice/${round}`, offers.slice(0, most).map((_o, i) => i + 1)); },
        };
      }
      if (!note(`read/${round}`)) {
        const got: number[] = [];
        for (const i of note<number[]>(`choice/${round}`)!) {
          if (got.length >= most) break;
          c.signal.throwIfAborted();
          const n = await readOne(c, offers[i - 1]!);
          if (n && !got.includes(n)) got.push(n);
        }
        keep(`read/${round}`, got);
      }
      for (const n of note<number[]>(`read/${round}`)!) {
        if (note(`source/${n}`)) continue;
        return sourceStage(c, n, { heading: heading(c, s), about, section: c.n });
      }
      if (round === 1 && !note("enough")) {
        const found = c.records.findings(c.id).filter((f) => f.section === c.n && !f.dropped), left = Math.min(MORE_WORDS, plan.limits.searches - used(c).searches), shut = found.some((f) => sourceOf(c, f.source).restricted), more = plan.web.search && !shut && left > 0 && spare(c) > 0; // FR-029: words that follow from something restricted are not searched for
        if (found.length === 0 && !more) { keep("enough", { missing: "", searches: [], disagree: [] }); return null; }
        return {
          name: "enough", longest: 4_000,
          brief: `${heading(c, s)}\n\n${material("the findings so far", found.map((f) => `F${f.n} (source ${f.source}): ${f.text}`).join("\n") || "none")}\n\nIs something still missing that this section needs? ${more ? `Name at most ${left} other searches, or none.` : "No more searches are possible: only name it."} And where do two sources disagree?\nAnswer: {"missing": "what is still open, or an empty text", "searches": [], "disagree": [{"text": "on what they disagree, and why if it can be seen", "findings": [4, 9]}]}`,
          take(a) {
            const known = new Map(found.map((f) => [f.n, f.source]));
            keep("enough", { missing: str(a.missing, 600), searches: more ? words(a.searches, left) : [], disagree: rows(a.disagree).map((x) => ({ text: str(x.text, 600), findings: numbers(x.findings).filter((n) => known.has(n)) })).filter((x) => x.text && new Set(x.findings.map((n) => known.get(n))).size > 1) });
          },
          giveUp() { keep("enough", { missing: "", searches: [], disagree: [] }); },
        };
      }
    }
    return null;
  },
};
