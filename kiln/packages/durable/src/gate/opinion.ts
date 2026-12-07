// packages/durable/src/gate/opinion.ts (r20 US6, BRIEF-6, contracts/more-evidence.md "No recommendation,
// ever"): KILN's own opinion about a gate — ONLY when a person explicitly asks, a SEPARATE call from
// `assembleBrief()`'s own output (never merged into `evidence`, never a field `assembleBrief()` can ever
// return — proved by the SAME recursive key scan `full-brief.test.ts` already runs against every brief).
// Reuses the planner role's existing, already-built mechanism for free-text, non-move-recommending prose
// (`director/src/planner.ts`'s own PlannerOutput/`kiln.unit role:"planner"` pairing) — but schedules that
// unit directly, here, rather than importing `director` (durable cannot: checks/boundaries.json). Never
// persisted: an opinion is not a fact of the record (it recommends nothing, data-model.md names no document
// for it), so this is a plain read-and-wait, not a command through the exactly-once ledger — asking twice
// simply asks twice, same as reading a brief twice.
import type { Services } from "../services.ts";
import { refused, type GateId, type JSON, type Key, type Refusal, type TaskId } from "../types.ts";
import { gateExists, type GateDocData } from "./documents.ts";

export interface PlannerOpinion {
  kind: "planner-opinion";
  text: string;
  askedAt: number;
}

const WAIT_MS = 180_000; // the SAME bound gate/evidence.ts uses — a real conversation's own generous timeout, duplicated (durable cannot import workers' TIER_TIMEOUTS).

async function awaitResult(s: Services, unit: TaskId, waitMs: number): Promise<string[] | null> {
  const deadline = Date.now() + waitMs;
  for (;;) {
    const t = (await s.store.tasks({ kind: "kiln.unit" })).find((x) => x.id === unit);
    if (t?.status === "terminal") return t.outcome?.status === "completed" ? ((t.outcome.result as { results?: string[] } | null)?.results ?? []) : null;
    if (Date.now() > deadline) return null;
    await new Promise((r) => setTimeout(r, 25));
  }
}

/**
 * Schedules a `kiln.unit` of the planner role, waits (bounded) for it, and returns its text — labelled
 * `"planner-opinion"` so a caller renders it under its own heading, never blended into the gate's own
 * evidence (contracts/more-evidence.md). `key` names this ask for the lane/log only — not an idempotency
 * key: nothing here is re-committed on a repeat.
 */
export async function askOpinion(s: Services, gateId: GateId, key: Key, model: string, workspace: string): Promise<{ status: "asked"; opinion: PlannerOpinion } | Refusal> {
  const g = await s.store.snapshot<GateDocData>("kiln.gate", gateId);
  if (!gateExists(g)) return refused("unknown-gate");
  const askedAt = s.now();
  const unit = await s.store.commit((tx) =>
    tx.createTask("kiln.unit", { label: `KILN's opinion: ${key}`, steps: 1, needsLane: true, model, workspace, role: "planner", inputs: [] } as unknown as JSON, { kind: "factory" }),
  );
  const results = await awaitResult(s, unit, WAIT_MS);
  const text = results === null ? "KILN did not finish forming an opinion in time" : results.join("\n");
  return { status: "asked", opinion: { kind: "planner-opinion", text, askedAt } };
}
