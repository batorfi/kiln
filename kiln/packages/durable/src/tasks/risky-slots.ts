// A risky tool call waits for a person, and remembers (r21, HITL-2, data-model.md §4, contracts/risky-action-approval.md).
// The SAME register-wait-deliver idiom gate/slots.ts's own `Slots` already uses for a gate's decision step —
// memory by design (nothing durable needs to know a slot is registered; everything that matters is judged
// against the STORED `kiln.risky-decision` document, never this map).
import { appendEvent } from "../record/append.ts";
import { correlationOfTask } from "../record/runs.ts";
import type { Services } from "../services.ts";
import { refused, type Refusal, type RiskyDecisionDocData, type TaskId } from "../types.ts";

export interface RiskySlot {
  registered: boolean;
  deliver?: () => void;
}
export class RiskySlots {
  private readonly m = new Map<string, RiskySlot>();
  private key(unit: TaskId, callId: string): string {
    return `${unit}:${callId}`;
  }
  get(unit: TaskId, callId: string): RiskySlot | undefined {
    return this.m.get(this.key(unit, callId));
  }
  set(unit: TaskId, callId: string, slot: RiskySlot): void {
    this.m.set(this.key(unit, callId), slot);
  }
  /** Remove it only if it is still THIS slot (a re-run may already have registered a newer one). */
  delete(unit: TaskId, callId: string, slot: RiskySlot): void {
    if (this.m.get(this.key(unit, callId)) === slot) this.m.delete(this.key(unit, callId));
  }
}

export type DecideRiskyOutcome = { status: "accepted" } | Refusal;

/** `unit.ts`'s own `TurnInput.decisionFor` implementation (research.md R5): a plain durable read, `undefined`
 * when nothing has been decided yet — the pause-or-proceed signal `workers` cannot compute itself. */
export async function decisionForCall(s: Services, unit: TaskId, callId: string): Promise<"allow" | "refuse" | undefined> {
  const doc = await s.store.snapshot<RiskyDecisionDocData>("kiln.risky-decision", `${unit}:${callId}`);
  return doc?.decision;
}

/** Registers a slot and blocks (in-memory, like `gate/slots.ts`'s own decision step) until `decideRisky`
 * delivers, or the factory closes. Always cleans the slot up, even on an abort. */
export async function waitForDecision(s: Services, unit: TaskId, callId: string, signal: AbortSignal): Promise<void> {
  const slot: RiskySlot = { registered: true };
  s.riskySlots.set(unit, callId, slot);
  try {
    await new Promise<void>((resolve) => {
      if (signal.aborted) return resolve();
      signal.addEventListener("abort", () => resolve(), { once: true });
      slot.deliver = () => resolve();
    });
  } finally {
    s.riskySlots.delete(unit, callId, slot);
  }
}

/**
 * FR-012-017: refused by name when no call is actually waiting at this exact `(unit, callId)` pair. Writes
 * the decision durably BEFORE waking the unit — so a kill right after this commit still has the decision
 * recorded, even if the unit never actually resumes until a restart re-registers its slot and reads it fresh.
 */
export async function decideRisky(s: Services, unitId: TaskId, callId: string, tool: string, decision: "allow" | "refuse", decidedBy: string): Promise<DecideRiskyOutcome> {
  const slot = s.riskySlots.get(unitId, callId);
  if (!slot || !slot.registered) return refused("invalid-move", { detail: `no risky call "${callId}" of unit ${unitId} is waiting for a decision` });
  const at = s.now();
  await s.store.commit(async (tx) => {
    const correlation = await correlationOfTask(tx, unitId); // r36: read before the first write; without it the answer stood in a run of its own, and not in its feature's
    const doc = await tx.doc<RiskyDecisionDocData>("kiln.risky-decision", `${unitId}:${callId}`, {});
    doc.tool = tool;
    doc.decidedBy = decidedBy;
    doc.decision = decision;
    doc.decidedAt = at;
    await appendEvent(tx, { type: "tool-approval.decided", subject: `unit:${unitId}`, at, actor: decidedBy, cause: `unit:${unitId}:${callId}`, correlation, data: { unit: unitId, tool, callId, decision, decidedBy } });
  });
  slot.deliver?.();
  return { status: "accepted" };
}
