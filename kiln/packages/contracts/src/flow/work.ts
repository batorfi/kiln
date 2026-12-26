// r63 T006 (FR-004): who works at which gate, in which order, on which document. It comes from the flow and the configuration, never from a file that a person writes for one feature.
// Pure, like the rest of the flow's data. `specs/048-the-factory-flow/contracts/steps-and-commands.md` has the same table in words.
import type { GateKey } from "../moves.ts";
import type { FlowDefinition } from "./types.ts";

/** One command of Spec Kit. */
export type SpecCommand = "specify" | "plan" | "tasks";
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
  command?: SpecCommand;
}
const step = (place: GateStep["place"], role: string, does: string, documents: string[] = [], command?: SpecCommand): GateStep => ({ place, role, does, documents, ...(command ? { command } : {}) });

const WORK: Partial<Record<GateKey, readonly GateStep[]>> = {
  "1-concept": [step("before", "feature-researcher", "gathers what is known", ["known.md"]), step("author", "concept-writer", "writes the concept", ["concept.md"])],
  "2-architecture": [step("author", "architecture-designer", "designs the structure", ["design.md"]), step("judge", "architecture-critic", "looks for weak points in the structure")],
  "2a-experience": [{ ...step("author", "ux-designer", "draws the screens", ["experience.md"]), drawings: "mockups" }, step("judge", "design-critic", "looks for weak points in the screens")],
  "3-spec": [step("author", "spec-writer", "writes the requirements", ["spec.md"], "specify")],
  "4-plan": [step("author", "plan-writer", "plans the work", ["plan.md"], "plan"), step("author", "plan-writer", "divides the work into tasks", ["tasks.md"], "tasks")],
  "5-checkpoint": [],
  "6-review": [step("judge", "code-reviewer", "reviews the code")],
  "6a-ui-review": [step("judge", "ui-reviewer", "compares the screens with their design")],
  "7-verification": [step("judge", "verifier", "checks each requirement")],
  "8-docs": [step("author", "techwriter", "brings the documents up to date", ["documentation.md"])], // r63 T048: the keeper is no step here. It gets every decided gate by itself, and writes into the knowledge base; as a step it wrote its pages into the project, and any other file too
  "9-pr": [step("author", "pr-writer", "writes the text of the pull request", ["pr.md"])],
};
/** The steps before a gate opens. Null: the flow has a gate that KILN does not know the work of, as in a flow of the person's own. */
export function stepsAt(flow: FlowDefinition, gate: GateKey): readonly GateStep[] | null {
  const known = WORK[gate], g = flow.gates.find((x) => x.key === gate);
  if (!g) return null;
  // a flow may name another judge or author for a gate: then its word counts
  const named = (s: GateStep): GateStep => (s.place === "judge" && g.judge && g.judge !== s.role ? { ...s, role: g.judge } : s);
  return known ? known.map(named) : null;
}
export const BUILDER = "worker";
/** Every role that a feature needs, once each, in the order in which it is first needed. */
export function rolesNeeded(flow: FlowDefinition, dropped: ReadonlySet<string> = new Set()): string[] {
  const out: string[] = [];
  for (const g of flow.gates) if (!dropped.has(g.key)) for (const r of [...(g.key === "6-review" ? [BUILDER] : []), ...(stepsAt(flow, g.key) ?? []).map((s) => s.role)]) if (!out.includes(r)) out.push(r);
  return out;
}
