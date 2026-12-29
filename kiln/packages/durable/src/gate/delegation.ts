// The unattended tail (r21, GATE-4, data-model.md §1, contracts/delegation.md). Arming/disarming are ordinary
// idempotent commands (commands.ts's own ledger); the auto-crossing check itself is called synchronously from
// `walk.ts`'s `open()` phase, between the gate opening and the walk's own "decide" checkpoint — so a delegated
// approve is submitted through the EXACT SAME `submitMove` a person's own move already uses (research.md R2),
// never a second settlement path.
import { openAt, type ObjectionsDocData } from "../walk/objections.ts";
import type { Delegable, FlowDefinition } from "#contracts/flow/types.ts";
import type { GateKey } from "#contracts/moves.ts";
import { readWorkshopConfig } from "#record/config/read.ts";
import { roleFor, rosterEntries } from "#record/config/roster.ts";
import { Refuse, runCommand } from "../commands.ts";
import { appendEvent } from "../record/append.ts";
import type { Services } from "../services.ts";
import { refused, type GateId, type Key, type Refusal } from "../types.ts";
import type { GateDocData, MoveDocData } from "./documents.ts";
import { submitMove } from "./move.ts";
import { stateVersion } from "../walk/full-brief.ts";

/** r39 (PPL-1, FR-010-015, research.md R4): the SAME `move.ts`-own check, against the Decider role — a no-op
 * when `workshop.yaml` does not exist (every test fixture today, every factory predating r28/r39). */
function authorizedDecider(s: Services, by: string): Refusal | null {
  const workshop = readWorkshopConfig(s.configDir);
  if (workshop && !roleFor(rosterEntries(workshop), by, "Decider")) return refused("not-authorized", { detail: `"${by}" does not hold the Decider role on this workshop's own roster` });
  return null;
}

export interface DelegationDocData {
  armedBy?: string;
  armedAt?: number;
  mergeIncluded?: boolean;
  endedAt?: number;
  endedReason?: "objection" | "disarmed";
  endedBy?: string;
  /** The last gate that KILN could not approve under it, and why. */
  held?: { gateId: string; why: string };
}
export type ArmOutcome = { status: "applied" | "repeat"; armedBy: string; armedAt: number } | Refusal;
export type DisarmOutcome = { status: "applied" | "repeat" } | Refusal;

/** Pure, by `delegable`'s own value (data-model.md §1, FR-003) — never re-derived or duplicated elsewhere. */
export function coversGate(delegable: Delegable | undefined, mergeIncluded: boolean): boolean {
  if (delegable === "default") return true;
  if (delegable === "explicit") return mergeIncluded === true;
  return false; // "never" or undeclared
}

/**
 * Arms the tail (FR-001/002): refused unless `by` is the SAME actor who just committed the approve move at
 * this feature's own Specification gate (`specGateId`), and no delegation already exists for this feature.
 */
export async function armDelegation(s: Services, feature: string, specGateId: GateId, key: Key, by: string, mergeIncluded: boolean): Promise<ArmOutcome> {
  const authError = authorizedDecider(s, by);
  if (authError) return authError;
  const out = await runCommand<{ armedBy: string; armedAt: number }>(s, key, "delegation.arm", { feature, specGateId, mergeIncluded }, async (tx) => {
    const g = await tx.doc<GateDocData>("kiln.gate", specGateId, {});
    if (g.gateKey !== "3-spec") throw new Refuse(refused("invalid-move", { detail: `"${specGateId}" is not a Specification gate — the tail may be armed only there (GATE-4)` }));
    const move = (await tx.doc<MoveDocData>("kiln.move", specGateId, { record: null })).record;
    if (!move || move.move.kind !== "approve" || move.move.decidedBy !== by) {
      throw new Refuse(refused("invalid-move", { detail: `"${by}" has not committed an approve move at "${specGateId}" — the tail may be armed only by the person who just approved the Specification gate` }));
    }
    const existing = await tx.doc<DelegationDocData>("kiln.delegation", feature, {});
    if (existing.armedAt !== undefined) throw new Refuse(refused("invalid-move", { detail: `the feature "${feature}" already has a delegation (armed once per feature)` }));
    const armedAt = s.now();
    existing.armedBy = by;
    existing.armedAt = armedAt;
    existing.mergeIncluded = mergeIncluded;
    await appendEvent(tx, { type: "delegation.armed", subject: feature, at: armedAt, actor: by, cause: key, data: { of: specGateId, by, at: new Date(armedAt).toISOString() } });
    return { armedBy: by, armedAt };
  }, by);
  if (out.status === "refused") return out;
  return { status: out.status, ...out.result };
}

/** Disarms an active delegation (FR-003, Clarifications): refused unless one is armed and not yet ended. */
export async function disarmDelegation(s: Services, feature: string, key: Key, by: string): Promise<DisarmOutcome> {
  const authError = authorizedDecider(s, by);
  if (authError) return authError;
  const out = await runCommand<Record<string, never>>(s, key, "delegation.disarm", { feature }, async (tx) => {
    const doc = await tx.doc<DelegationDocData>("kiln.delegation", feature, {});
    if (doc.armedAt === undefined) throw new Refuse(refused("invalid-move", { detail: `the feature "${feature}" has no delegation to disarm` }));
    if (doc.endedAt !== undefined) throw new Refuse(refused("invalid-move", { detail: `the feature "${feature}"'s delegation already ended (${doc.endedReason})` }));
    const endedAt = s.now();
    doc.endedAt = endedAt;
    doc.endedReason = "disarmed";
    doc.endedBy = by;
    await appendEvent(tx, { type: "delegation.ended", subject: feature, at: endedAt, actor: by, cause: key, data: { reason: "disarmed", by } });
    return {};
  }, by);
  if (out.status === "refused") return out;
  return { status: out.status };
}

/** KILN did not approve this gate under the hand-over, and the record says why. Nothing without an active delegation that covers the gate. */
export async function heldBack(s: Services, feature: string, gateId: GateId, gateKey: GateKey, why: string, flow: FlowDefinition): Promise<void> {
  await s.store.commit(async (tx) => {
    const d = await tx.doc<DelegationDocData>("kiln.delegation", feature, {}), def = flow.gates.find((g) => g.key === gateKey);
    if (!d.armedAt || d.endedAt !== undefined || !def || !coversGate(def.delegable, d.mergeIncluded === true)) return;
    d.held = { gateId, why: why.slice(0, 300) };
    await appendEvent(tx, { type: "delegation.held-back", subject: feature, at: s.now(), actor: "factory", cause: gateId, data: { gate: gateKey, why: why.slice(0, 300) } });
  });
}

const POLL_MS = 20;
const POLL_DEADLINE_MS = 3000; // mirrors gate/open.ts's own `registered()` wait — the decision step may not have registered yet (open() calls openGate with awaitRegistered:false)

/**
 * Called from `walk.ts`'s `open()`, synchronously, right after the gate just opened (contracts/delegation.md).
 * A no-op when there is no active delegation, or this gate isn't in its scope. On a judge's objection, ends
 * the delegation in the SAME call. On clean, submits the auto-approve through the real move intake, retrying
 * briefly on `not-ready` (the decision step registering) — never a second settlement path, never inferred.
 */
export async function tryAutoApprove(s: Services, feature: string, gateId: GateId, gateKey: GateKey, briefRef: string, lastVerdict: { verdict: "approve" | "objection"; note?: string } | undefined, flow: FlowDefinition): Promise<void> {
  const doc = await s.store.snapshot<DelegationDocData>("kiln.delegation", feature);
  if (!doc?.armedAt || doc.endedAt !== undefined) return; // never armed, or already ended
  const def = flow.gates.find((g) => g.key === gateKey);
  if (!def || !coversGate(def.delegable, doc.mergeIncluded === true)) return; // not in this delegation's scope — leave the delegation itself untouched
  if (def.judge) {
    const open = s.work ? openAt((await s.store.snapshot<ObjectionsDocData>("kiln.objections", feature))?.list, gateKey).length > 0 : false; // r63: also without a verdict, and when only one of several objections stays
    if (!lastVerdict && !open) return; // the judge has not (yet) produced a verdict this round — never assumed clean
    if (open || lastVerdict?.verdict === "objection") {
      await s.store.commit(async (tx) => {
        const d = await tx.doc<DelegationDocData>("kiln.delegation", feature, {});
        if (d.endedAt !== undefined) return; // already ended by something else — first commit wins
        const endedAt = s.now();
        d.endedAt = endedAt;
        d.endedReason = "objection";
        d.endedBy = gateKey;
        await appendEvent(tx, { type: "delegation.ended", subject: feature, at: endedAt, actor: "factory", cause: gateId, data: { reason: "objection", by: gateKey } });
      });
      return;
    }
  }
  // clean (or unjudged): submit the auto-approve through the real intake — the gate's decision step may not
  // have registered yet (open() itself calls openGate with awaitRegistered:false); poll briefly rather than
  // invent a second wait mechanism, the same bound gate/open.ts's own registered() already uses.
  const deadline = Date.now() + POLL_DEADLINE_MS;
  for (;;) {
    const g = await s.store.snapshot<GateDocData>("kiln.gate", gateId);
    if (!g) return;
    const version = await stateVersion(s, gateId, g);
    // keyed by the gate id itself (which already names the round) — a later round of the SAME gate key never
    // collides with an earlier round's own auto-approve attempt.
    const outcome = await submitMove(s, gateId, `delegation:${gateId}`, {
      kind: "approve", decidedBy: `delegation:${feature}`, briefRef, stateVersion: version,
    }, doc.armedBy);
    if (outcome.status !== "refused" || outcome.reason === "stale" || outcome.reason === "lost-race" || outcome.reason === "unknown-gate") return; // committed, repeated, or somebody was first
    // the gate waits for a person, and the record says why: in the rehearsal of 2026-12-29 nobody could see that KILN had refused itself
    if (outcome.reason !== "not-ready" || Date.now() > deadline) return await heldBack(s, feature, gateId, gateKey, outcome.detail ?? outcome.reason, flow);
    await new Promise((r) => setTimeout(r, POLL_MS));
  }
}
