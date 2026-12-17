// r53 (data-model.md §2, research.md R1): the Feed's own sorting step — an ordinary `kiln.unit`, `role:
// "feed-sorter"`, scheduled and awaited the EXACT same way `packages/knowledge/src/keeper.ts`'s
// `scheduleKeeperUnit`/`awaitKeeperOutput` already do (duplicated here, not imported — `keeper.ts`'s own
// `role` parameter type is a literal union that does not include `"feed-sorter"`, and this row's own output
// shape is its own, not `IngestOutput`/`QueryOutput`/`LintOutput`). No new scheduler-priority mechanism: an
// ordinary `needsLane: true` unit, matching the real (not aspirational) precedent research.md R1 resolved.
import type { Factory } from "#durable/factory.ts";
import type { TaskCreateOutcome } from "#durable/types.ts";
import { CURRENT_FLOW, flowOf } from "#contracts/flow/index.ts";
import type { FeedDestination, FeedProposalDestination } from "./store.ts";

export interface FeedSorterOutput {
  gist: string;
  findings: string[];
  destinations: { destination: string; target: string | null; wording: string }[];
}

const CLOSED_LIST: readonly FeedDestination[] = ["roadmap-input", "gate-evidence", "knowledge-page", "step-question", "suggestion", "not-now"];

function stripCodeFence(text: string): string {
  const m = /^```(?:json)?\s*\n([\s\S]*?)\n?```$/.exec(text.trim());
  return m ? m[1] : text;
}

function finalAnswer<T>(result: unknown): T {
  const results = (result as { results?: unknown[] } | undefined)?.results;
  const last = Array.isArray(results) ? results[results.length - 1] : undefined;
  if (typeof last !== "string") throw new Error(`the feed-sorter's own final message was missing or not a string: ${JSON.stringify(result)}`);
  try {
    return JSON.parse(stripCodeFence(last)) as T;
  } catch {
    throw new Error(`the feed-sorter's own final message was not valid JSON: ${last}`);
  }
}

async function until(cond: () => Promise<boolean>, what: string, tries = 24000): Promise<void> {
  for (let i = 0; i < tries; i++) {
    if (await cond()) return;
    await new Promise((r) => setTimeout(r, 25));
  }
  throw new Error(`timed out waiting for ${what}`);
}

export async function scheduleFeedSortUnit(f: Factory, key: string, model: string, workspace: string, inputs: string[]): Promise<TaskCreateOutcome> {
  return f.tasks.create(key, "kiln.unit", { label: "feed-sort", steps: 1, needsLane: true, model, workspace, role: "feed-sorter", inputs }, { kind: "factory" });
}

/** research.md R1's own 600s generous-timeout precedent (`awaitKeeperOutput`), unchanged. */
export async function awaitFeedSortOutput(f: Factory, created: TaskCreateOutcome): Promise<FeedSorterOutput> {
  if (created.status === "refused") throw new Error(`could not schedule the feed-sorter unit: ${JSON.stringify(created)}`);
  const unitId = (created as { id: number }).id;
  let unit: Awaited<ReturnType<Factory["tasks"]["list"]>>[number] | undefined;
  await until(async () => {
    unit = (await f.tasks.list()).find((t) => t.id === unitId);
    return unit?.status === "terminal";
  }, `feed-sorter unit ${unitId} to settle`);
  if (!unit?.outcome || unit.outcome.status !== "completed") throw new Error(`feed-sorter unit ${unitId} did not complete: ${JSON.stringify(unit?.outcome)}`);
  return finalAnswer<FeedSorterOutput>(unit.outcome.result);
}

/** FR-012/FR-014: every proposed destination must be in the closed list, and (for `gate-evidence` /
 * `step-question`, the two that name a target) that target must actually exist and still be open/real —
 * checked here, against the SAME factory the unit ran in, before the draft is ever written or shown. Returns
 * `null` (never partial) the moment ANY destination fails — "a half-trustworthy draft is not shown in part"
 * (data-model.md §2). */
export async function validateSorterOutput(f: Factory, output: FeedSorterOutput): Promise<{ ok: true; destinations: FeedProposalDestination[] } | { ok: false; reason: string }> {
  if (typeof output.gist !== "string" || output.gist.trim() === "") return { ok: false, reason: "no gist" };
  if (!Array.isArray(output.destinations)) return { ok: false, reason: "destinations was not a list" };
  const seen = new Set<string>();
  const destinations: FeedProposalDestination[] = [];
  for (const d of output.destinations) {
    if (!CLOSED_LIST.includes(d.destination as FeedDestination)) return { ok: false, reason: `"${d.destination}" is outside the closed list` };
    if (seen.has(d.destination)) return { ok: false, reason: `"${d.destination}" was proposed more than once` };
    seen.add(d.destination);
    if (d.destination === "gate-evidence") {
      if (!d.target) return { ok: false, reason: "gate-evidence needs a gate id" };
      const state = await f.gates.state(d.target);
      if (state.state !== "waiting") return { ok: false, reason: `gate "${d.target}" is not open` };
    }
    if (d.destination === "step-question") {
      if (!d.target || !flowOf(CURRENT_FLOW).gates.some((g) => g.key === d.target)) return { ok: false, reason: `"${d.target}" is not a real step` };
    }
    destinations.push({ destination: d.destination as FeedDestination, target: d.target ?? null, wording: d.wording });
  }
  return { ok: true, destinations };
}
