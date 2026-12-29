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

/** r69: whether a step of this role judges, in any flow of this workshop. */
export const judgeRole = (s: Services, role: string): boolean => isJudge(role, flowOf("v2").roster, allJudges(s.configDir));

/** FR-009/010/011/012: refuses a judge role, or a unit that is no longer running, by name, before any write. */
export async function steer(s: Services, unitId: TaskId, text: string, by: string): Promise<SteerOutcome> {
  const t = (await s.store.tasks({ kind: "kiln.unit" })).find((x) => x.id === unitId);
  if (!t || t.status !== "running") return refused("invalid-move", { detail: `unit ${unitId} is not currently running` });
  const role = (t.input as { role?: string } | null)?.role;
  if (role && judgeRole(s, role)) return refused("invalid-move", { detail: `"${role}" is a judge role — it cannot be steered (constitution I)` });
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

/** The oldest word that this step has not read, noted in one commit with when it was read and before which reply. `undefined` when nothing is queued. A cheap
 * read-only peek first means the common case (nobody ever steered this unit) costs no commit at all, on a
 * call made every single turn. */
export async function popSteer(s: Services, unitId: TaskId, reply: number): Promise<{ text: string; entry: number } | undefined> {
  const peek = await s.store.snapshot<SteerDocData>("kiln.steer", String(unitId));
  if (!peek || peek.delivered >= peek.entries.length) return undefined;
  let word: { text: string; entry: number } | undefined;
  await s.store.commit(async (tx) => {
    word = undefined; const correlation = await correlationOfTask(tx, unitId), doc = await tx.doc<SteerDocData>("kiln.steer", String(unitId), { entries: [], delivered: 0 });
    if (doc.delivered >= doc.entries.length) return;
    const entry = doc.delivered, e = doc.entries[entry]!, at = s.now(); word = { text: e.text, entry }; e.readAt = at; e.reply = reply; doc.delivered += 1;
    await appendEvent(tx, { type: "unit.word-read", subject: `unit:${unitId}`, at, actor: `task:${unitId}`, cause: `unit:${unitId}`, correlation, data: { unit: Number(unitId), word: entry, reply } });
  });
  return word;
}
/** r69 (R8): what the step has read so far, each before which reply. */
export async function wordsRead(s: Services, unitId: TaskId): Promise<{ text: string; reply: number }[]> {
  return ((await s.store.snapshot<SteerDocData>("kiln.steer", String(unitId)))?.entries ?? []).flatMap((e) => (e.reply === undefined ? [] : [{ text: e.text, reply: e.reply }]));
}
