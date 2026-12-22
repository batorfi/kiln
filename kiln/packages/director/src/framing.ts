// `packages/director/src/framing.ts` (r29, research.md R1, spec FR-002..FR-006): drafting a framing document
// (a product brief, a constitution, a charter, a design system, a list of open technology choices) is a planner
// step on the SAME path `planner.ts` already built — an ordinary bare `kiln.unit` with role `"planner"`, never a
// new task kind. Its output is a `FramingOutput`, not a `Draft`: a `Draft` is row-attribution machinery
// (`roadmap-proposal`/`work-plan`/`split`) that has nothing to say about a first-time framing document.
// The result is checked by `framing-checks.ts` and handed back for a PERSON to edit and approve — nothing here
// ever commits an approval.
import type { Factory } from "#durable/factory.ts";
import { checkFramingOutput, type FramingFault, type FramingKind, type FramingOutput } from "./framing-checks.ts";

export class FramingDraftError extends Error {
  override name = "FramingDraftError";
  faults: FramingFault[];
  constructor(message: string, faults: FramingFault[] = []) {
    super(message);
    this.faults = faults;
  }
}

/** Schedules the planner unit for one framing kind. `inputs` are recorded references the unit is told about (`UnitSpec.inputs`) — never raw text. */
export async function scheduleFramingUnit(f: Factory, key: string, model: string, workspace: string, kind: FramingKind, inputs: string[] = []) {
  return f.tasks.create(key, "kiln.unit", { label: "planner", steps: 1, needsLane: true, model, workspace, role: "planner", inputs: [`framing:${kind}`, ...inputs] }, { kind: "factory" });
}

async function until(cond: () => Promise<boolean>, what: string, tries = 400): Promise<void> {
  for (let i = 0; i < tries; i++) {
    if (await cond()) return;
    await new Promise((r) => setTimeout(r, 25));
  }
  throw new FramingDraftError(`timed out waiting for ${what}`);
}

/** Schedules, waits (bounded), and checks. A unit that settles with no result, or one whose output is not a `FramingOutput` of the asked kind, or one that fails the deterministic checks, is a loud failure — never a silently accepted draft. */
export async function runFramingUnit(f: Factory, key: string, model: string, workspace: string, kind: FramingKind, inputs: string[] = []): Promise<FramingOutput> {
  const created = await scheduleFramingUnit(f, key, model, workspace, kind, inputs);
  if (created.status === "refused") throw new FramingDraftError(`could not schedule the planner unit: ${JSON.stringify(created)}`);
  const unitId = (created as { id: number }).id;
  let unit: Awaited<ReturnType<Factory["tasks"]["list"]>>[number] | undefined;
  await until(async () => {
    unit = (await f.tasks.list()).find((t) => t.id === unitId);
    return unit?.status === "terminal";
  }, `unit ${unitId} to settle`);
  if (!unit?.outcome || unit.outcome.status !== "completed") throw new FramingDraftError(`planner unit ${unitId} did not complete: ${JSON.stringify(unit?.outcome)}`);
  const out = unit.outcome.result as unknown as FramingOutput | undefined;
  if (!out || out.kind !== kind || typeof out.markdown !== "string" || !Array.isArray(out.citations)) {
    throw new FramingDraftError(`planner unit ${unitId} returned no ${kind} draft`);
  }
  const faults = checkFramingOutput(out);
  if (faults.length > 0) throw new FramingDraftError(`the drafted ${kind} fails its checks: ${faults.map((x) => x.detail).join("; ")}`, faults);
  return out;
}
