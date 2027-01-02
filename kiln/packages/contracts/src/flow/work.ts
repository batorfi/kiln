// r63 T006 (FR-004): who works at which gate, in which order, on which document. It comes from the flow and the configuration, never from a file that a person writes for one feature.
// Pure, like the rest of the flow's data. `specs/048-the-factory-flow/contracts/steps-and-commands.md` has the same table in words.
import type { GateKey } from "../moves.ts";
import type { FlowDefinition } from "./types.ts";

/** One command of Spec Kit. `clarify` (r65) belongs to no step: a person asks for it, and a feature begins without it. */
export type SpecCommand = "specify" | "plan" | "tasks" | "clarify";
export interface GateStep {
  /** The place of the step in the gate, as `unitRoles` names it, and what is done before the author. */
  place: "before" | "author" | "judge";
  role: string;
  /** What it is for, as a page says it: "KILN works: writes the requirements". */
  does: string;
  /** The documents it writes, in the feature's folder. */
  documents: string[];
  /** A folder beside them for pages that a person looks at. Each file in it is one drawing. */
  drawings?: string;
  /** It may also change the Markdown documents that the project has already. The gate shows each one that it changed. */
  project?: true;
  /** The most words of its document, until the person asks for more. */
  mostWords?: number;
  /** The most words of one task in its list, until the person asks for more. */
  mostTaskWords?: number;
  /** It is told where the rules of the project stand: the constitution, the experience charter and the design system. */
  rules?: true;
  /** It is given the pages of the knowledge base that have most to do with the feature. */
  knows?: true;
  /** Its questions stand in the document of the step before, so that nobody is asked twice. */
  asksBefore?: string;
  /** Of a judge of the code: it is shown what the feature changed in tests that were there before. */
  oldTests?: true;
  /** Of a judge: the most words of the note with its verdict. It is told so; a verdict is not asked for again because of a long note. */
  mostNote?: number;
  command?: SpecCommand;
}
const step = (place: GateStep["place"], role: string, does: string, documents: string[] = [], command?: SpecCommand): GateStep => ({ place, role, does, documents, ...(command ? { command } : {}) });

const WORK: Partial<Record<GateKey, readonly GateStep[]>> = {
  "1-concept": [{ ...step("before", "feature-researcher", "gathers what is known", ["known.md"]), mostWords: 400, knows: true }, { ...step("author", "concept-writer", "writes the concept", ["concept.md"]), mostWords: 600 }],
  "2-architecture": [{ ...step("author", "architecture-designer", "designs the structure", ["design.md"]), mostWords: 700, rules: true }, { ...step("judge", "architecture-critic", "looks for weak points in the structure"), mostNote: 80 }],
  "2a-experience": [{ ...step("author", "ux-designer", "draws the screens", ["experience.md"]), drawings: "mockups", mostWords: 800, rules: true }, { ...step("judge", "design-critic", "looks for weak points in the screens"), mostNote: 80 }],
  "3-spec": [{ ...step("author", "spec-writer", "writes the requirements", ["spec.md"], "specify"), mostWords: 1000, rules: true }],
  "4-plan": [{ ...step("author", "plan-writer", "plans the work", ["plan.md"], "plan"), mostWords: 600 }, { ...step("author", "plan-writer", "divides the work into tasks", ["tasks.md"], "tasks"), mostTaskWords: 120, asksBefore: "plan.md" }],
  "5-checkpoint": [],
  "6-review": [{ ...step("judge", "code-reviewer", "reviews the code"), oldTests: true, mostNote: 80 }],
  "6a-ui-review": [{ ...step("judge", "ui-reviewer", "compares the screens with their design"), mostNote: 80 }],
  "7-verification": [{ ...step("judge", "verifier", "checks each requirement"), oldTests: true, mostNote: 80 }],
  "8-docs": [{ ...step("author", "techwriter", "brings the documents up to date", ["documentation.md"]), project: true, mostWords: 300 }], // r63 T048: the keeper is no step here. It gets every decided gate by itself, and writes into the knowledge base; as a step it wrote its pages into the project, and any other file too
  "9-pr": [{ ...step("author", "pr-writer", "writes the text of the pull request", ["pr.md"]), mostWords: 250 }],
};
/** The steps before a gate opens. Null: the flow has a gate that KILN does not know the work of, as in a flow of the person's own. */
export function stepsAt(flow: FlowDefinition, gate: GateKey): readonly GateStep[] | null {
  const known = WORK[gate], g = flow.gates.find((x) => x.key === gate);
  if (!g) return null;
  // a flow may name another judge or author for a gate: then its word counts
  const named = (s: GateStep): GateStep => (s.place === "judge" && g.judge && g.judge !== s.role ? { ...s, role: g.judge } : s);
  return known ? known.map(named) : null;
}
/** What the gates after this one write, as files and folders of the feature. After a rejection they still lie there, and belong to none of the gates before. */
export const laterThan = (flow: FlowDefinition, gate: GateKey): string[] => { const own = new Set((stepsAt(flow, gate) ?? []).flatMap((s) => s.documents)); return [...new Set(flow.gates.slice(flow.gates.findIndex((g) => g.key === gate) + 1).flatMap((g) => (stepsAt(flow, g.key) ?? []).flatMap((s) => [...s.documents, ...(s.drawings ? [s.drawings] : [])])))].filter((d) => !own.has(d)); };
export const BUILDER = "worker";
/** r65: looks for what is unclear in a specification, when a person asks for it. No step of the flow has it. */
export const CLARIFIER = "spec-clarifier";
/** The name of a role in a sentence: "code reviewer", "UI reviewer". */
export const roleSaid = (role: string): string => role.replace(/-/g, " ").replace(/^ui\b/, "UI");
/** Every role that a feature needs, once each, in the order in which it is first needed. */
export function rolesNeeded(flow: FlowDefinition, dropped: ReadonlySet<string> = new Set()): string[] {
  const out: string[] = [];
  for (const g of flow.gates) if (!dropped.has(g.key)) for (const r of [...(g.key === "6-review" ? [BUILDER] : []), ...(stepsAt(flow, g.key) ?? []).map((s) => s.role)]) if (!out.includes(r)) out.push(r);
  return out;
}
