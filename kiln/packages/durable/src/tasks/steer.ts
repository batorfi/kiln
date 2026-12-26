// Steering a running work step, never a judge (r21, HITL-1, data-model.md §3, contracts/steering.md).
import { isJudge } from "#contracts/roles.ts";
import { flowOf } from "#contracts/flow/index.ts";
import { readFlowFiles } from "#record/config/flow-files.ts";
import { pairOf } from "../record/refs.ts";
import { appendEvent } from "../record/append.ts";
import { correlationOfTask } from "../record/runs.ts";
import type { Services } from "../services.ts";
import { refused, type Refusal, type SteerDocData, type TaskId } from "../types.ts";

export type SteerOutcome = { status: "accepted" } | Refusal;

/** r26: a judge role named by ANY configured flow, not just the builtin v2 roster — a custom flow's own
 * added gate can name its own judge (`readFlowFiles` already unions it into that flow's own `roster.judges`,
 * record/config/flow-files.ts:133). This steering check has no cheap way to know WHICH flow the unit's own
 * walk is using (its `kiln.unit` input carries no feature/flow back-reference), so it errs toward refusing
 * steering too often rather than too rarely (constitution I: a judge is never steered) by checking the UNION
 * across every flow this workshop has configured. Absent configDir or a malformed tree: the builtin roster only. */
function allJudges(configDir: string | undefined): readonly string[] {
  if (configDir === undefined) return [];
  try {
    return [...new Set([...readFlowFiles(configDir, flowOf("v2")).values()].flatMap((f) => f.flow.roster.judges))];
  } catch {
    return [];
  }
}

/** FR-009/010/011/012: refuses a judge role, or a unit that is no longer running, by name, before any write. */
export async function steer(s: Services, unitId: TaskId, text: string, by: string): Promise<SteerOutcome> {
  const t = (await s.store.tasks({ kind: "kiln.unit" })).find((x) => x.id === unitId);
  if (!t || t.status !== "running") return refused("invalid-move", { detail: `unit ${unitId} is not currently running` });
  const role = (t.input as { role?: string } | null)?.role;
  if (role && isJudge(role, flowOf("v2").roster, allJudges(s.configDir))) return refused("invalid-move", { detail: `"${role}" is a judge role — it cannot be steered (constitution I)` });
  await s.store.commit(async (tx) => {
    const correlation = await correlationOfTask(tx, unitId); // r36: read before the first write; a word to a step belongs to its feature
    const doc = await tx.doc<SteerDocData>("kiln.steer", String(unitId), { entries: [], delivered: 0 });
    const at = s.now();
    const index = doc.entries.length;
    doc.entries.push({ text, by, at });
    await appendEvent(tx, { type: "unit.steered", subject: `unit:${unitId}`, at, actor: by, cause: `unit:${unitId}`, correlation, data: { unit: unitId, by, ...pairOf("text", { kind: "steer", unit: unitId, index }, text) } });
  });
  return { status: "accepted" };
}

/** `unit.ts`'s own `TurnInput.steerNext` implementation (research.md R4): pops the oldest undelivered entry,
 * advancing `delivered` — never re-delivered, never reordered. `undefined` when nothing is queued. A cheap
 * read-only peek first means the common case (nobody ever steered this unit) costs no commit at all, on a
 * call made every single turn. */
export async function popSteer(s: Services, unitId: TaskId): Promise<string | undefined> {
  const peek = await s.store.snapshot<SteerDocData>("kiln.steer", String(unitId));
  if (!peek || peek.delivered >= peek.entries.length) return undefined;
  let text: string | undefined;
  await s.store.commit(async (tx) => {
    const doc = await tx.doc<SteerDocData>("kiln.steer", String(unitId), { entries: [], delivered: 0 });
    if (doc.delivered >= doc.entries.length) return;
    text = doc.entries[doc.delivered]!.text;
    doc.delivered += 1;
  });
  return text;
}
