// Unit events (research R11): `unit.queued` in the commit that creates the unit, `unit.started` in the commit that records its first step, `unit.settled` in the terminal commit,
// `unit.aborted` when it is aborted. NOTE (library): `tx.task()` cannot read after the first table write of a transaction (`createTask` is one), so a creator passes its run EXPLICITLY. `unit.failed` is written by the walk that waited for the unit, in the commit that ends the walk: the library writes a failed unit's own end, outside any commit of ours.
import type { Services } from "../services.ts";
import type { Tx } from "../store.ts";
import type { TaskId } from "../types.ts";
import { appendEvent } from "./append.ts";
import { correlationOfTask, ownerString } from "./runs.ts";

export type UnitEventType = "unit.queued" | "unit.started" | "unit.settled" | "unit.failed" | "unit.aborted";

export async function appendUnitEvent(
  tx: Tx, s: Services, type: UnitEventType,
  u: { unit: TaskId; label: string; owner: TaskId | null; actor: string; cause: string; correlation?: string | null; roleVersion?: number | null; /** `unit.failed` only: the error, cut to 300 characters. */ reason?: string; /** `unit.settled` only (r36): what the step says of itself. */ ended?: { role?: string; model?: string; verdict?: "approve" | "objection"; findings?: number } },
): Promise<void> {
  // r17 T051 (research R13): `roleVersion` is `unit.started`'s OWN schema-v2 field (int-or-null, required) —
  // the other three emitted unit event types (`unit.queued`/`unit.settled`/`unit.aborted`) still validate
  // against the plain, unversioned `unit` schema, which is CLOSED (`additionalProperties: false`); adding the
  // key there would fail validation, not merely be ignored, so it is included for `unit.started` only.
  const data = { unit: u.unit, label: u.label, owner: ownerString(u.owner), ...(type === "unit.started" ? { roleVersion: u.roleVersion ?? null } : {}), ...(type === "unit.failed" && u.reason ? { reason: u.reason.slice(0, 300) } : {}), ...(type === "unit.settled" ? u.ended : {}) };
  await appendEvent(tx, {
    type, subject: `unit:${u.unit}`, at: s.now(), actor: u.actor, cause: u.cause,
    correlation: u.correlation !== undefined ? u.correlation : await correlationOfTask(tx, u.owner), data,
  });
}
