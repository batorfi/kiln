// `packages/knowledge/src/keeper.ts` (r23, research.md R2/R3/R4): scheduling a keeper/wiki-lint unit, parsing
// its plain-final-message structured output (the SAME unsafe-cast pattern `director/src/planner.ts`'s
// `draftFromUnitOutput` already uses for `PlannerOutput` — no new tool, no `submit-verdict` reuse), and the
// finalize step that turns a settled unit's output into exactly one vault commit.
import type { Factory } from "#durable/factory.ts";
import type { TaskCreateOutcome } from "#durable/types.ts";
import { commitUnitWork } from "./vault.ts";

export type KeeperOperation = "ingest" | "query" | "lint";

export interface IngestOutput {
  operation: "ingest";
  pagesWritten: string[];
  summary: string;
  contradictions?: string[];
}
export interface QueryOutput {
  operation: "query";
  answer: string;
  citedPages: string[];
  filedAsPage?: string;
}
export interface LintOutput {
  findings: { page?: string; text: string }[];
}

/** research.md R2: an ordinary `kiln.unit` task, `kind: "factory"` (not feature-scoped) — the EXACT shape
 * `director/src/planner.ts`'s `schedulePlannerUnit` already schedules for `role: "planner"`, reused here for
 * `role: "keeper"` (ingest/query) or `role: "wiki-lint"` (lint). `inputs` (found running T040's own manual
 * quickstart against a real local model): with NOTHING operation-specific in the first turn beyond the role
 * file's own static system prompt, the model had no way to know which file under `raw/` was just added, or
 * what question it was actually being asked — it asked back for the source instead of reading it. `inputs`
 * (`conversation.ts`'s own `buildMessages`) renders as plain "- <line>" bullets under "Complete this step." —
 * free text, not only file paths, carries the SAME question/source hint a person would otherwise have to
 * paste in by hand. */
export async function scheduleKeeperUnit(f: Factory, key: string, operation: KeeperOperation, model: string, workspace: string, role: "keeper" | "wiki-lint", inputs: string[] = []): Promise<TaskCreateOutcome> {
  return f.tasks.create(key, "kiln.unit", { label: `wiki-${operation}`, steps: 1, needsLane: true, model, workspace, role, inputs }, { kind: "factory" });
}

async function until(cond: () => Promise<boolean>, what: string, tries = 400): Promise<void> {
  for (let i = 0; i < tries; i++) {
    if (await cond()) return;
    await new Promise((r) => setTimeout(r, 25));
  }
  throw new Error(`timed out waiting for ${what}`);
}

/** Waits for the scheduled unit to settle, then returns its plain final message, unsafely cast to `T` —
 * research.md R3's own documented limitation, identical to `director/src/planner.ts`'s `runPlannerUnit`.
 * Unlike a planner's own single-shot text turn, a keeper's ingest/query conversation is a real multi-turn
 * tool-calling loop (read-file, write-file) against a real model — found running T040's own manual
 * quickstart against a real local Ollama model: the SAME 400-try/25ms (10s) default `planner.ts` uses was
 * too short, timing out a unit that went on to settle correctly ~28s later. 6000 tries (150s) is a generous
 * upper bound for a local, small model's own multi-turn loop, never a silent shortening of this. */
export async function awaitKeeperOutput<T>(f: Factory, created: TaskCreateOutcome): Promise<T> {
  if (created.status === "refused") throw new Error(`could not schedule the keeper unit: ${JSON.stringify(created)}`);
  const unitId = (created as { id: number }).id;
  let unit: Awaited<ReturnType<Factory["tasks"]["list"]>>[number] | undefined;
  await until(async () => {
    unit = (await f.tasks.list()).find((t) => t.id === unitId);
    return unit?.status === "terminal";
  }, `keeper unit ${unitId} to settle`, 6000);
  if (!unit?.outcome || unit.outcome.status !== "completed") throw new Error(`keeper unit ${unitId} did not complete: ${JSON.stringify(unit?.outcome)}`);
  return unit.outcome.result as unknown as T;
}

/** research.md R4: the ONE deterministic step after a keeper unit settles — commits exactly the paths named,
 * keyed by the unit's own id, idempotent across a crash-and-resume. Returns `null` when there was nothing to
 * commit (e.g. a query that was not filed back). */
export async function finalizeKeeperWork(vaultPath: string, unitId: string, paths: string[], summary: string): Promise<string | null> {
  return commitUnitWork(vaultPath, unitId, paths, summary);
}
