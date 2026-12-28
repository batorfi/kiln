// r67 (FR-006, FR-007): the sections that the agent proposes. The limits and what leaves the machine are KILN's own words.
import { LENGTHS, pagesRead } from "../brief.ts";
import { addPlan, readPlan, sectionsOf, unserved, webOf } from "../plan.ts";
import { briefText, DeepStop, material, pagesText, planDeps, str, type DeepStep } from "../session.ts";

export const plan: DeepStep = {
  waitedFor: true,
  async stage(c) {
    if (c.research.state !== "planning" || (c.records.plan(c.id)?.n ?? 0) >= c.n) return null;
    const deps = planDeps(c.d), { web, without } = webOf(deps, c.brief), most = LENGTHS[c.brief.length].sections;
    if (!web.allowed && c.brief.notes.length === 0) throw new DeepStop(deps.web.allow ? "search" : "policy", `there is nothing to research with: ${without}. Name addresses or notes in the brief`);
    const earlier = c.records.plan(c.id), wish = c.records.note<string>(c.id, c.step, "wish");
    return {
      name: "plan",
      brief: [briefText(c), await pagesText(c, pagesRead(c.brief).map((p) => p.id), { open: true }),
        ...(earlier && wish ? [material("the plan so far", readPlan(earlier).sections.map((s, i) => `${i + 1}. ${s.title}: ${s.looksInto}`).join("\n")), material("what the person wants to be different", wish)] : []),
        `Propose at most ${most} sections. Together they answer every question of the brief, and each can be researched by itself.${c.brief.factory ? " KILN adds what the research means for the factory itself: no section is about that, and none names the factory." : ""}`,
        `Answer: {"title": "a title for the page, at most eight words", "sections": [{"title": "…", "looksInto": "what exactly, in one or two sentences", "questions": [1], "sources": [${c.brief.sources.map((s) => `"${s}"`).join(", ")}]}]}`].filter(Boolean).join("\n\n"),
      take(a, last) {
        const sections = sectionsOf(a.sections, c.brief, "kiln"), title = str(a.title, 160);
        if (!sections) return 'there is no list "sections" with titles';
        if (!last && sections.length > most) return `there are ${sections.length} sections, and at most ${most} are possible`;
        const open = unserved(c.brief, sections);
        if (!last && open.length > 0) return `no section answers question ${open.join(" and ")}`;
        if (!last && title === "") return "the page has no title";
        addPlan(deps, c.id, title, sections.slice(0, most), wish);
        c.records.move(c.id, "plan");
      },
    };
  },
};
