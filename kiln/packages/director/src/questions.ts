// `packages/director/src/questions.ts` (r18 T012 scaffold, completed at T038 — US5, FR-040-043,
// contracts/director-question.md): the fixed, named set of record-answered question templates. Every answer is
// a pure function over a record snapshot, read the same offline way `record-commands.ts` already reads it
// (research.md's closing note) — no model call, no event committed, ever (FR-043).
export const QUESTION_TEMPLATES = ["state", "order", "history", "cause"] as const;
export type QuestionTemplate = (typeof QUESTION_TEMPLATES)[number];

export class UnsupportedTemplateError extends Error {
  override name = "UnsupportedTemplateError";
}

export interface Answer {
  answer: string;
  sources: string[];
}

export function isSupportedTemplate(name: string): name is QuestionTemplate {
  return (QUESTION_TEMPLATES as readonly string[]).includes(name);
}
