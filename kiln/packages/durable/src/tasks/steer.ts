// Steering a running work step, never a judge (r21, HITL-1, data-model.md §3, contracts/steering.md).
import { isJudge } from "#contracts/roles.ts";
import { flowOf } from "#contracts/flow/index.ts";
import { pairOf } from "../record/refs.ts";
import { appendEvent } from "../record/append.ts";
import type { Services } from "../services.ts";
import { refused, type Refusal, type SteerDocData, type TaskId } from "../types.ts";

export type SteerOutcome = { status: "accepted" } | Refusal;

/** FR-009/010/011/012: refuses a judge role, or a unit that is no longer running, by name, before any write. */
export async function steer(s: Services, unitId: TaskId, text: string, by: string): Promise<SteerOutcome> {
  const t = (await s.store.tasks({ kind: "kiln.unit" })).find((x) => x.id === unitId);
  if (!t || t.status !== "running") return refused("invalid-move", { detail: `unit ${unitId} is not currently running` });
  const role = (t.input as { role?: string } | null)?.role;
  if (role && isJudge(role, flowOf("v2").roster)) return refused("invalid-move", { detail: `"${role}" is a judge role — it cannot be steered (constitution I)` });
  await s.store.commit(async (tx) => {
    const doc = await tx.doc<SteerDocData>("kiln.steer", String(unitId), { entries: [], delivered: 0 });
    const at = s.now();
    const index = doc.entries.length;
    doc.entries.push({ text, by, at });
    await appendEvent(tx, { type: "unit.steered", subject: `unit:${unitId}`, at, actor: by, cause: `unit:${unitId}`, data: { unit: unitId, by, ...pairOf("text", { kind: "steer", unit: unitId, index }, text) } });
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
