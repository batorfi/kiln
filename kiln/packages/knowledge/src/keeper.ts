// `packages/knowledge/src/keeper.ts` (r23, research.md R2/R3/R4): scheduling a keeper/wiki-lint unit, parsing
// its plain-final-message structured output (the SAME unsafe-cast pattern `director/src/planner.ts`'s
// `draftFromUnitOutput` already uses for `PlannerOutput` — no new tool, no `submit-verdict` reuse), and the
// finalize step that turns a settled unit's output into exactly one vault commit.
import type { Factory } from "#durable/factory.ts";
import type { TaskCreateOutcome } from "#durable/types.ts";
import { isConceptPath } from "#record/config/concept-paths.ts";
import { commitUnitWork } from "./vault.ts";

export type KeeperOperation = "ingest" | "query" | "lint";

export interface IngestOutput {
  operation: "ingest";
  pagesWritten: string[];
  summary: string;
  contradictions?: string[];
  /** r24 (research.md R12, `keeper.md` version 5): present only for a digest ingest (a source under
   * `raw/record/`) — which of `pagesWritten` is which page type. Read defensively like every other
   * model-shaped field here; absent for an ordinary, non-digest ingest. */
  pageTypes?: Record<string, "story" | "overview" | "explainer" | "howto">;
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

/** `unit.outcome.result` for a real-role unit is ALWAYS `{label, results: string[]}` — confirmed directly in
 * `workers/src/conversation.ts`'s own `runTurn` (every `"done"` branch wraps the model's final plain-text
 * turn as the LAST entry of `results`, after any echoed tool-call results). Found running T040: casting
 * `unit.outcome.result` straight to `IngestOutput`/`QueryOutput`/`LintOutput` (research.md R3's own
 * documented pattern, mirroring `director/src/planner.ts`'s `runPlannerUnit`) therefore read `undefined` for
 * every field — never caught before because every existing test fakes `WorkersApi.runTurn` to return the
 * typed shape directly, bypassing this wrapping entirely, and a live round trip's resulting draft/page was
 * never checked closely enough to notice. `director/src/planner.ts` likely carries the SAME gap; fixing it
 * there is out of this row's own scope (r18's code, a different row) — noted, not touched. */
/** A real `gemma4:12b` run (T040's crash-resume re-verification) wrapped its otherwise well-formed final
 * JSON in a markdown code fence (` ```json\n...\n``` `) — a common chat-model habit this role's prompt never
 * forbids. Stripped before parsing; a message with no fence is returned unchanged. */
function stripCodeFence(text: string): string {
  const m = /^```(?:json)?\s*\n([\s\S]*?)\n?```$/.exec(text.trim());
  return m ? m[1] : text;
}

function finalAnswer<T>(result: unknown): T {
  const results = (result as { results?: unknown[] } | undefined)?.results;
  const last = Array.isArray(results) ? results[results.length - 1] : undefined;
  if (typeof last !== "string") throw new Error(`the keeper's own final message was missing or not a string: ${JSON.stringify(result)}`);
  try {
    return JSON.parse(stripCodeFence(last)) as T;
  } catch {
    throw new Error(`the keeper's own final message was not valid JSON: ${last}`);
  }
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
 * too short, timing out a unit that went on to settle correctly ~28s later. A SECOND real run (a much
 * larger local model, bound to the "strongest" tier after swapping it in) settled at ~167s — past this
 * function's own first fix (150s) — and the unit itself completed successfully; only the CLI call's own
 * wait gave up too early, leaving a real ingest's work scheduled-but-never-finalized. 24000 tries (600s) is
 * a generous upper bound for whatever local model ends up bound to "strongest" — a real genuine hang still
 * surfaces, just later; this is never a silent shortening of the check itself. */
export async function awaitKeeperOutput<T>(f: Factory, created: TaskCreateOutcome): Promise<T> {
  if (created.status === "refused") throw new Error(`could not schedule the keeper unit: ${JSON.stringify(created)}`);
  const unitId = (created as { id: number }).id;
  let unit: Awaited<ReturnType<Factory["tasks"]["list"]>>[number] | undefined;
  await until(async () => {
    unit = (await f.tasks.list()).find((t) => t.id === unitId);
    return unit?.status === "terminal";
  }, `keeper unit ${unitId} to settle`, 24000);
  if (!unit?.outcome || unit.outcome.status !== "completed") throw new Error(`keeper unit ${unitId} did not complete: ${JSON.stringify(unit?.outcome)}`);
  return finalAnswer<T>(unit.outcome.result);
}

/** research.md R4: the ONE deterministic step after a keeper unit settles — commits exactly the paths named,
 * keyed by the unit's own id, idempotent across a crash-and-resume. Returns `null` when there was nothing to
 * commit (e.g. a query that was not filed back). r59 (R6, R20): a concept page is never part of a keeper's
 * commit, whatever the unit named; `restore` puts back what the keeper's index says of the concept set. */
export async function finalizeKeeperWork(vaultPath: string, unitId: string, paths: string[], summary: string, restore?: () => Promise<void>): Promise<string | null> {
  await restore?.();
  return commitUnitWork(vaultPath, unitId, paths.filter((p) => !isConceptPath(p)), summary);
}
