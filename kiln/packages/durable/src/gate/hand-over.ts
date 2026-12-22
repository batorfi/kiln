// `kiln/packages/durable/src/gate/hand-over.ts` (r39, PPL-1/HITL-4, data-model.md §3, research.md R5): the
// IN-workshop hand-over of a gate's own waiting decision — routing only, never a grant. PPL-1's own roster
// (`record/src/config/roster.ts`) already authorizes any listed Decider to decide any gate once more than one
// exists; this module's only job is to record, locally, who handed the wait to whom, so the NEXT brief can
// name "waiting on: Anna" instead of a generic "waiting on: a Decider." The cross-workshop case (a signed
// `requests/` grant) is `#team/requests.ts`'s own `kind: "hand-over"`, reached through `move.ts`'s own roster
// check (research.md R4), never through this file.
import { readWorkshopConfig } from "#record/config/read.ts";
import { roleFor, rosterEntries } from "#record/config/roster.ts";
import { Refuse, runCommand } from "../commands.ts";
import { appendEvent } from "../record/append.ts";
import type { Services } from "../services.ts";
import { refused, type GateId, type Key, type Refusal } from "../types.ts";
import { gateExists, type GateDocData } from "./documents.ts";

export interface HandOverDocData {
  from?: string;
  to?: string;
  handedAt?: number;
}

export type HandOverOutcome = { status: "applied" | "repeat"; to: string } | Refusal;

/** Refuses when the gate does not exist, or when `to` does not hold the Decider role on this workshop's own
 * roster (the SAME check `move.ts`'s own `submitMove` makes before settling any move at all) — a no-op (never
 * refused) when `workshop.yaml` does not exist yet, the identical "absent degrades to never acting" discipline
 * every other roster-gated check in this row follows. Idempotent: handing over to the SAME `to` twice is a
 * repeat, never a second event. */
export async function handOver(s: Services, gateId: GateId, key: Key, from: string, to: string): Promise<HandOverOutcome> {
  const workshop = readWorkshopConfig(s.configDir);
  if (workshop && !roleFor(rosterEntries(workshop), to, "Decider")) {
    return refused("not-authorized", { detail: `"${to}" does not hold the Decider role on this workshop's own roster — hand-over needs a listed Decider` });
  }
  const out = await runCommand<{ to: string }>(s, key, "gate.hand-over", { gateId, from, to }, async (tx) => {
    const g = await tx.doc<GateDocData>("kiln.gate", gateId, {});
    if (!gateExists(g)) throw new Refuse(refused("unknown-gate"));
    const doc = await tx.doc<HandOverDocData>("kiln.hand-over", gateId, {});
    const handedAt = s.now();
    doc.from = from;
    doc.to = to;
    doc.handedAt = handedAt;
    await appendEvent(tx, { type: "gate.hand-over", subject: gateId, at: handedAt, actor: from, cause: key, data: { gateId, from, to } });
    return { to };
  }, from);
  if (out.status === "refused") return out;
  return { status: out.status, to: out.result.to };
}
