// packages/durable/src/gate/evidence.ts (r20 US6, BRIEF-6, data-model.md §4, contracts/more-evidence.md,
// research.md R6): "request more evidence" — additive (a grant is appended, never replaces or hides one
// that came before, FR-017), costed BEFORE it runs (T043's static, named per-gate-kind lookup), and
// policy/budget-bound (T013): the model named must be the one `kiln.config/tiers.yaml`/`models.yaml`
// resolves this gate's own judge role to RIGHT NOW (the `PolicyApi` port — durable cannot import
// workers/config-roster.ts directly, same inversion as lane/workers), and this gate's own grant count must
// stay under a named cap. Granting it reuses the SAME TaskApi.create/lane-acquire/runTurn path an ordinary
// walk step already uses — a new `kiln.unit` of the gate's own judge role, triggered by a person's explicit
// request instead of the walk's own automatic progression.
//
// Egress ("needing egress is a policy stop", BRIEF-6/HITL-3): a judge can run on a model elsewhere since r33 and r45. What it may
// read is given with the unit (the `review` port), and the workers check every request against the factory's own egress rules.
//
// r27 (research.md R5 condition 3, OBS-5): Health's own side of "disallowed-egress" is already generic and
// ready — `server/src/health/broken-guarantee.ts`'s `raiseBrokenGuarantee` already accepts this condition,
// tested (`broken-guarantee.test.ts`). WHEN a future row makes a provider's own egress reachable past the
// `policy` port's check, that call site raises it the SAME way `supervisor.ts` already raises
// `two-store-owners` — no new Health-side work, only a new caller.
import { Refuse, runCommand } from "../commands.ts";
import { appendEvent } from "../record/append.ts";
import type { Services } from "../services.ts";
import { refused, type CommandOutcome, type GateId, type JSON, type Key, type TaskId, type UnitResult } from "../types.ts";
import { gateExists, type EvidenceDocData, type EvidenceGrant, type GateDocData, type MoveDocData } from "./documents.ts";
import { featureOfGateId, pinnedFlowOfGate } from "./flow.ts";
import type { FlowDefinition } from "#contracts/flow/types.ts";

/** A small, visible, policy-named bound (research.md R6: "no arbitrary ceiling... but a real, visible,
 * policy-named bound is still required") — never a silent, unexplained cap. */
export const EVIDENCE_CAP_DEFAULT = 3;

/** The gate kinds with an evidence-gathering unit at all: one with a judge role to re-run. Every other kind
 * has nothing "more evidence" could mean (contracts/more-evidence.md's own "a gate kind with nothing to
 * gather"). */
function evidenceRoleOf(flow: FlowDefinition, gateKey: string): string | null {
  return flow.gates.find((g) => g.key === gateKey)?.judge ?? null;
}

export interface EvidenceCost {
  available: boolean;
  why?: string;
  cost: { model: string; estimatedUnits: number } | null;
}

/** T043 (contracts/more-evidence.md §1): what a grant would cost, shown BEFORE anything commits — read
 * fresh from the SAME policy port a real grant would be checked against, never a live probe. */
export function evidenceCostOf(s: Services, flow: FlowDefinition, gateKey: string): EvidenceCost {
  const role = evidenceRoleOf(flow, gateKey);
  if (!role) return { available: false, why: "no evidence-gathering unit exists for this gate kind", cost: null };
  const model = s.policy?.resolveModelFor(role) ?? null;
  if (!model) return { available: false, why: "the model policy is not configured", cost: null };
  return { available: true, cost: { model, estimatedUnits: 1 } };
}

/** `Factory.evidenceCost`/the `evidence.cost` channel op: the SAME lookup, resolved from a gate id (no such
 * open gate reads honestly, never as "no evidence-gathering unit", which would be a different fact). */
export async function evidenceCostOfGateId(s: Services, gateId: GateId): Promise<EvidenceCost> {
  const g = await s.store.snapshot<GateDocData>("kiln.gate", gateId);
  if (!gateExists(g)) return { available: false, why: "no such open gate", cost: null };
  const flow = await pinnedFlowOfGate(s, g, gateId);
  if (!flow) return { available: false, why: "this gate's own flow no longer resolves", cost: null };
  return evidenceCostOf(s, flow, g.gateKey as string);
}

export interface EvidenceRequestResult {
  requestId: string;
  unit: TaskId;
  /** `false` when the unit was still running at `WAIT_MS` — this call never fails or hangs waiting for it;
   * a later gate brief read shows the grant's own `result` once it lands (data-model.md §4). */
  settledWithin: boolean;
}

const WAIT_MS = 180_000; // the SAME bound `workers/config-roster.ts`'s own `TIER_TIMEOUTS.strongest` uses — duplicated, not imported: durable cannot import workers.

async function untilTerminal(s: Services, unit: TaskId, waitMs: number): Promise<boolean> {
  const deadline = Date.now() + waitMs;
  for (;;) {
    const t = (await s.store.tasks({ kind: "kiln.unit" })).find((x) => x.id === unit);
    if (t?.status === "terminal") return true;
    if (Date.now() > deadline) return false;
    await new Promise((r) => setTimeout(r, 25));
  }
}

/**
 * T013: the policy/budget check runs BEFORE the commit (a failure of either never half-happens, FR-018); on
 * success one `kiln.evidence` grant is appended (additive, FR-017) and a real `kiln.unit` of the gate's own
 * judge role is created in the SAME commit as `gate.evidence-requested`/`gate.evidence-granted` — then this
 * call waits (bounded) for the unit to settle and attaches its result to the SAME grant it just wrote.
 */
export async function requestEvidence(s: Services, gateId: GateId, key: Key, requestedBy: string, model: string, workspace: string): Promise<CommandOutcome<EvidenceRequestResult>> {
  const g = await s.store.snapshot<GateDocData>("kiln.gate", gateId);
  if (!gateExists(g)) return refused("unknown-gate");
  const m = await s.store.snapshot<MoveDocData>("kiln.move", gateId);
  if (m?.record || m?.withdrawn) return refused("stale", { detail: "this gate is no longer open: evidence is only ever requested for a gate still waiting on a decision" });

  const flow = await pinnedFlowOfGate(s, g, gateId);
  const role = flow ? evidenceRoleOf(flow, g.gateKey as string) : null;
  if (!role) return refused("invalid-move", { detail: "no evidence-gathering unit exists for this gate kind" });
  // T013 (contracts/more-evidence.md §2, BRIEF-6 "limited to models the policy allows"): the ONE check — the
  // requested model must be the model the SAME policy would name for this role right now. Covers both "named
  // the wrong model" and "no policy configured at all" (then nothing is ever allowed) with one honest message.
  const allowed = s.policy?.resolveModelFor(role) ?? null;
  if (model !== allowed) return refused("invalid-move", { detail: "model not allowed by policy" });

  const feature = featureOfGateId(gateId);
  // r45 (FR-020): a reached budget also holds a judgement that a person asks for; the walk itself waits in `tasks/row.ts`
  if (feature && s.health?.shouldHold(feature)) return refused("invalid-move", { detail: "this feature is held just now, by a budget that is used up or a rule in health.yaml: `kiln needs` says which" });
  const review = feature && s.review ? await s.review.materialFor(feature, workspace, (await s.store.snapshot<WalkDoc>("kiln.walk", feature))?.beganAt ?? null) : undefined;
  const outcome = await runCommand(
    s,
    key,
    "gate.evidence-requested",
    { gateId, model },
    async (tx) => {
      const doc = await tx.doc<EvidenceDocData>("kiln.evidence", gateId, { grants: [] });
      if (doc.grants.length >= EVIDENCE_CAP_DEFAULT) throw new Refuse(refused("invalid-move", { detail: "budget cap reached" }));
      const requestedAt = s.now();
      const unit = await tx.createTask("kiln.unit", { label: `more evidence: ${role}`, steps: 1, needsLane: true, model, workspace, role, inputs: [], ...(feature ? { feature } : {}), ...(review ? { review } : {}) } as unknown as JSON, { kind: "factory" });
      const grant: EvidenceGrant = { requestId: key, requestedBy, requestedAt, cost: { model, estimatedUnits: 1 } };
      doc.grants.push(grant);
      await appendEvent(tx, { type: "gate.evidence-requested", subject: gateId, at: requestedAt, actor: requestedBy, cause: key, data: { requestId: key, model, estimatedUnits: 1 } });
      await appendEvent(tx, { type: "gate.evidence-granted", subject: gateId, at: requestedAt, actor: requestedBy, cause: key, data: { requestId: key, unit } });
      return { requestId: key, unit };
    },
    requestedBy,
  );
  if (outcome.status === "refused") return outcome;

  const { unit } = outcome.result;
  const settled = await untilTerminal(s, unit, WAIT_MS);
  if (settled) {
    await s.store.commit(async (tx) => {
      const doc = await tx.doc<EvidenceDocData>("kiln.evidence", gateId, { grants: [] });
      const grant = doc.grants.find((gr) => gr.requestId === key);
      const t = await tx.task(unit);
      // code review finding: a failed/aborted unit used to leave `grant.result` unset forever, indistinguishable
      // from "still running" — every terminal status is recorded now, `outcome` only where one exists.
      if (grant && !grant.result && t?.outcome) {
        grant.result = { unit, status: t.outcome.status, ...(t.outcome.status === "completed" ? { outcome: t.outcome.result as unknown as UnitResult } : {}) };
      }
    });
  }
  return { status: outcome.status, result: { requestId: key, unit, settledWithin: settled } };
}
