// r59 (FR-001, FR-006, concept-engineering.md §5): what each part of a concept set answers, under which headings. A concept doc leaves out what it has nothing to say about; the vision, brief and PRD
// need all of theirs. The brief's are r29's seven (a test keeps the two lists the same).
import type { Part } from "#durable/concept/documents.ts";

export interface Outline { title: string; answers: string; sections: string[]; required: string[] }
const needs = (title: string, answers: string, sections: string[]): Outline => ({ title, answers, sections, required: sections });
const may = (title: string, answers: string, sections: string[]): Outline => ({ title, answers, sections, required: [] });
/** On one page with the brief, these of the vision's are answered by the brief's own: the same thing is not asked for twice. The brief's heading stays, since the roadmap and the drafts read it. */
const ANSWERED_BY: Record<string, string> = { "Why it exists": "Problem", "Who it is for": "Users", "What it is not": "Non-goals" };
/** The headings of a page that holds these parts. */
export const sectionsOf = (parts: Part[], which: "sections" | "required" = "sections"): { part: Part; name: string; /** What it may stand under now. */ alias?: string }[] => {
  const shared = parts.includes("vision") && parts.includes("brief");
  return parts.flatMap((part) => OUTLINE[part][which].filter((name) => !(shared && part === "vision" && name in ANSWERED_BY)).map((name) => {
    const alias = shared && part === "brief" ? Object.keys(ANSWERED_BY).find((k) => ANSWERED_BY[k] === name) : undefined;
    return { part, name, ...(alias ? { alias } : {}) };
  }));
};
export const OUTLINE: Record<Part, Outline> = {
  vision: needs("Vision", "why the product exists, for whom, what we believe, and what it is not", ["Why it exists", "Who it is for", "What we believe", "What it is not"]),
  brief: needs("Product brief", "the problem, the users, what should come of it, and its limits", ["Problem", "Users", "Outcomes", "Non-goals", "Constraints", "Quality attributes", "Success measures"]),
  prd: needs("Product requirements", "what the product must do", ["Goals", "Requirements"]),
  doc: may("", "one capability or area: the idea, how it behaves and how it connects", ["Why it is needed", "Principles", "How it works", "How it connects", "What it is not"]),
  map: may("System map", "the building blocks, what each is responsible for and how they relate", ["Building blocks", "How they relate"]),
  vocabulary: may("Vocabulary", "the product's terms, one meaning each", ["Terms"]),
  decisions: may("Open decisions", "what is settled, by whom and when; what is open and what it blocks", ["Settled", "Open"]),
};
