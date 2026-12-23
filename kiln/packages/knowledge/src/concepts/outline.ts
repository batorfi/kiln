// r59 (FR-001, FR-006, concept-engineering.md §5): what each part of a concept set answers, under which headings. A concept doc leaves out what it has nothing to say about; the vision, brief and PRD
// need all of theirs. The brief's are r29's seven (a test keeps the two lists the same).
import type { Part } from "#durable/concept/documents.ts";

export interface Outline { title: string; answers: string; sections: string[]; required: string[] }
const needs = (title: string, answers: string, sections: string[]): Outline => ({ title, answers, sections, required: sections });
const may = (title: string, answers: string, sections: string[]): Outline => ({ title, answers, sections, required: [] });
export const OUTLINE: Record<Part, Outline> = {
  vision: needs("Vision", "why the product exists, for whom, what we believe, and what it is not", ["Why it exists", "Who it is for", "What we believe", "What it is not"]),
  brief: needs("Product brief", "the problem, the users, what should come of it, and its limits", ["Problem", "Users", "Outcomes", "Non-goals", "Constraints", "Quality attributes", "Success measures"]),
  prd: needs("Product requirements", "what the product must do", ["Goals", "Requirements"]),
  doc: may("", "one capability or area: the idea, how it behaves and how it connects", ["Why it is needed", "Principles", "How it works", "How it connects", "What it is not"]),
  map: may("System map", "the building blocks, what each is responsible for and how they relate", ["Building blocks", "How they relate"]),
  vocabulary: may("Vocabulary", "the product's terms, one meaning each", ["Terms"]),
  decisions: may("Open decisions", "what is settled, by whom and when; what is open and what it blocks", ["Settled", "Open"]),
};
