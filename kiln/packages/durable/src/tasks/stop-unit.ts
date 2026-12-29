// r69 (specs/054-a-live-view-into-each-step, FR-013, FR-014, research R6): a person stops a step. It is a note in the store that the step itself obeys: so it holds over a crash, the lane is given back, and the task above it stands still with the ways on that every stop has.
// A judge can be stopped too. It decides nothing then, and begins anew. Stopping never decides a gate.
import { isActor } from "#contracts/events/grammar.ts";
import { appendEvent } from "../record/append.ts";
import { correlationOfTask } from "../record/runs.ts";
import type { Services } from "../services.ts";
import { refused, type Refusal, type TaskId } from "../types.ts";

/** `kiln.unit-stop`, by step. */
export interface UnitStopDocData { by?: string; at?: number }
export type StopUnitOutcome = { status: "accepted" } | Refusal;
/** What a person sees as the reason. */
export const stoppedBy = (by: string): string => `${by.replace(/^human@/, "")} stopped it`;

/** What works in this process just now, by the step it belongs to: a step, or a command that KILN runs for it after it. */
interface AtWork { end: AbortController; command: boolean; by?: string }
const atWork = new WeakMap<Services, Map<TaskId, AtWork>>();
const of = (s: Services): Map<TaskId, AtWork> => { let m = atWork.get(s); if (!m) atWork.set(s, (m = new Map())); return m; };
/** `run`: the signal of the task, which ends when the factory closes. `signal` ends then too, or when a person stops it. `by` tells the two apart. */
export function stoppable(s: Services, unit: TaskId, run: AbortSignal, command = false): { signal: AbortSignal; by(): string | null; done(): void } {
  const w: AtWork = { end: new AbortController(), command }, m = of(s); m.set(unit, w);
  return { signal: AbortSignal.any([run, w.end.signal]), by: () => (run.aborted ? null : w.by ?? null), done: () => { if (m.get(unit) === w) m.delete(unit); } };
}
export const stopAsked = async (s: Services, unit: TaskId): Promise<string | null> => (await s.store.snapshot<UnitStopDocData>("kiln.unit-stop", String(unit)))?.by ?? null;

export async function stopUnit(s: Services, unit: TaskId, by: string): Promise<StopUnitOutcome> {
  if (!isActor(by) || !/^human@/.test(by)) return refused("not-authorized", { detail: "only a person stops a step" });
  const t = (await s.store.tasks({ kind: "kiln.unit" })).find((x) => x.id === unit), now = of(s).get(unit), command = now?.command === true;
  if (!command && (!t || t.status === "terminal" || !(t.input as { role?: string } | null)?.role)) return refused("invalid-move", { detail: `step ${unit} does not work now, so there is nothing to stop` });
  let over = false;
  await s.store.commit(async (tx) => {
    over = false; if (!command && (await tx.task(unit))?.status === "terminal") { over = true; return; }
    const correlation = await correlationOfTask(tx, unit), d = command ? {} : await tx.doc<UnitStopDocData>("kiln.unit-stop", String(unit), {}); if (d.by) return; // the first one counts
    Object.assign(d, { by, at: s.now() }); await appendEvent(tx, { type: "unit.stop-asked", subject: `unit:${unit}`, at: s.now(), actor: by, cause: `unit:${unit}`, correlation, data: { unit: Number(unit), by } });
  });
  if (over) return refused("invalid-move", { detail: `step ${unit} ended a moment ago, so there is nothing to stop` });
  const w = of(s).get(unit); if (w && w.command === command && !w.by) { w.by = by; w.end.abort(); }
  return { status: "accepted" };
}
