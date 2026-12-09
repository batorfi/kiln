// `packages/director/src/planner.ts` (r18 T018, FR-003/004, FR-010-012, FR-031, research R6,
// contracts/director-draft.md): a planner step, from scheduling to a checked draft.
import type { Factory } from "#durable/factory.ts";
import type { TaskCreateOutcome } from "#durable/types.ts";
import { checkDraft, type CommittedStateSnapshot } from "./checks.ts";
import { commitDraftChecked, commitDraftCreated } from "./store.ts";
import { newDraft, type Draft, type DraftAppliedChange, type DraftChoice, type DraftKind, type DraftProposal, type DraftReferences } from "#contracts/director/draft.ts";

/** A planner unit's structured output (its conversation's final tool result — `TurnResult`'s `done.result`,
 * same shape every other real-role unit already produces, r16): exactly one draft kind (FR-004). */
export interface PlannerOutput {
  kind: DraftKind;
  choices: DraftChoice[];
  proposals?: DraftProposal[];
  references?: DraftReferences;
  appliedChanges?: DraftAppliedChange[];
}

/** r22 (US2, contracts/shaping-session.md "The planner asks"): a roadmap-proposal planner step's OTHER
 * possible output — a question, not a draft (`"kind" in result` is how `director/src/roadmap/session.ts`
 * tells the two apart, same shape-sniffing research.md R10 documents as this pipeline's own pre-existing,
 * inherited limitation). */
export interface PlannerQuestion {
  text: string;
  citesBriefEntries: string[];
}

/**
 * Schedules a planner step as an ordinary, bare `kiln.unit` task (FR-003's own words) — role `"planner"`,
 * reusing `durable/src/tasks/unit.ts`'s existing mechanism verbatim: no new task kind, no new scheduling path.
 * Deliberately NEVER sets `roleVersion` on the spec (FR-031, research R6) — the only thing that ever resolves
 * it onto `unit.started` is `workers/src/config-roster.ts`'s existing live resolution, at the moment the
 * unit's own "work" phase actually starts, never a value guessed here at schedule time.
 */
export async function schedulePlannerUnit(f: Factory, key: string, model: string, workspace: string): Promise<TaskCreateOutcome> {
  return f.tasks.create(key, "kiln.unit", { label: "planner", steps: 1, needsLane: true, model, workspace, role: "planner" }, { kind: "factory" });
}

/**
 * contracts/director-draft.md Steps 1-2, run back to back: a planner unit's (already-settled) output becomes
 * exactly one stored, announced draft (FR-004), then the deterministic check runs against `snapshot` and its
 * own outcome is recorded on the same draft (FR-010-012) — before any person is given the chance to see it.
 * Pure with respect to `snapshot`: the caller takes it once, before calling this — `checkDraft` itself never
 * reads anything (research R5).
 */
export async function draftFromUnitOutput(f: Factory, unit: string, tier: string, output: PlannerOutput, snapshot: CommittedStateSnapshot): Promise<Draft> {
  const draft = newDraft({ kind: output.kind, unit, tier, choices: output.choices, proposals: output.proposals, references: output.references, appliedChanges: output.appliedChanges });
  await commitDraftCreated(f.commands, draft);
  const result = checkDraft(draft, snapshot);
  await commitDraftChecked(f.commands, draft, result);
  return { ...draft, checked: result };
}

async function until(cond: () => Promise<boolean>, what: string, tries = 400): Promise<void> {
  for (let i = 0; i < tries; i++) {
    if (await cond()) return;
    await new Promise((r) => setTimeout(r, 25));
  }
  throw new Error(`timed out waiting for ${what}`);
}

/**
 * The full path, end to end: schedule a real planner unit, wait for it to settle (bounded — the same poll
 * shape `durable`'s own unit tests already use), then build and check the draft from its result. A unit that
 * settles with no result, or more than one draft's worth, fails as a malformed draft — matching "a unit
 * producing zero or more than one [draft] fails the unit itself" (plan.md's own Summary).
 */
export async function runPlannerUnit(f: Factory, key: string, model: string, workspace: string, tier: string, snapshot: CommittedStateSnapshot): Promise<Draft> {
  const created = await schedulePlannerUnit(f, key, model, workspace);
  if (created.status === "refused") throw new Error(`could not schedule the planner unit: ${JSON.stringify(created)}`);
  const unitId = (created as { id: number }).id;
  let unit: Awaited<ReturnType<Factory["tasks"]["list"]>>[number] | undefined;
  await until(async () => {
    unit = (await f.tasks.list()).find((t) => t.id === unitId);
    return unit?.status === "terminal";
  }, `unit ${unitId} to settle`);
  if (!unit?.outcome || unit.outcome.status !== "completed") throw new Error(`planner unit ${unitId} did not complete: ${JSON.stringify(unit?.outcome)}`);
  const output = unit.outcome.result as unknown as PlannerOutput;
  return draftFromUnitOutput(f, String(unitId), tier, output, snapshot);
}
