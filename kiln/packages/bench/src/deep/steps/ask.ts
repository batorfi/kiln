// r67 (FR-004): what KILN asks before it plans: at most five questions about the scope, each with a reason and a suggestion.
import { pagesRead } from "../brief.ts";
import { briefText, pagesText, rows, str, type DeepStep } from "../session.ts";

export const MOST_ASKED = 5;
export const ask: DeepStep = {
  waitedFor: true,
  async stage(c) {
    const left = MOST_ASKED - c.records.questions(c.id).length;
    if (left <= 0 || c.records.note(c.id, c.step, "asked")) return null;
    return {
      name: "ask",
      brief: [briefText(c), await pagesText(c, pagesRead(c.brief).map((p) => p.id), { open: true }), `Ask at most ${left} question${left === 1 ? "" : "s"} whose answer would change what is searched for or what the page says. Do not ask what the brief, the settled answers or the pages already say. If the brief is clear, the list is empty.`,
        'Answer: {"questions": [{"question": "one question", "why": "what depends on it, in one sentence", "suggestion": "the answer that you would give"}]}'].filter(Boolean).join("\n\n"),
      take(a, last) {
        if (!Array.isArray(a.questions)) return 'there is no list "questions"';
        const asked = rows(a.questions).map((q) => ({ question: str(q.question, 500), why: str(q.why, 500), suggestion: str(q.suggestion, 500) })).filter((q) => q.question && q.suggestion);
        if (asked.length < a.questions.length && !last) return "each question needs `question`, `why` and `suggestion`";
        c.records.ask(c.id, asked.slice(0, left)); c.records.put(c.id, c.step, "asked", true);
      },
      giveUp() { c.records.put(c.id, c.step, "asked", true); }, // the plan does not need it
    };
  },
};
