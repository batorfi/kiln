// r21 GATE-4 — the row's own acceptance line, end to end: "an armed tail crosses clean gates as delegated,
// and stops at the first objection." A real, role-bound judge unit (code-reviewer's own name stands in for
// BOTH judged gates under the current, flat `script.real.roles` mapping — confirmed real by reading
// fixtures/walk-real-worker.json directly; `verify()`'s own scripted fix-round logic is untouched and
// unconsulted here, since no `verifier` array is supplied, so it always reads "pass" and never runs a round)
// produces the structured verdict `walk.ts`'s `work()` now captures (research.md R1).
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { openFactory, type Factory } from "#durable/factory.ts";
import type { LaneApi, TurnInput, TurnResult, WorkersApi } from "#durable/types.ts";
import type { WalkInput } from "#durable/walk/input.ts";
import type { Refusal } from "#durable/types.ts";
import { walkTo } from "./support.ts";
import type { WalkView } from "#durable/walk/view.ts";

/**
 * `f.walks.next` already WAITS (no polling) until the open gate differs from the one named — and delegation,
 * once armed, settles every clean gate in its own scope within its own bounded retry (gate/delegation.ts,
 * 20ms/3s). So simply calling it in a loop, with no intervention of this test's own, walks through every
 * auto-crossed gate in between and stops exactly at `target` — never racing delegation itself (an earlier,
 * more eager version of this helper did, by submitting its own safety-net move with no delay at all; fixed
 * by removing the safety net entirely rather than tuning its timing).
 */
async function advanceTo(f: Factory, feature: string, start: WalkView, target: string): Promise<WalkView> {
  let v = start;
  while (v.openGate && v.openGate.gateKey !== target) {
    v = await f.walks.next(feature, v.openGate.gateId);
  }
  return v;
}

function fakeLane(): LaneApi {
  const held = new Set<number>();
  return {
    async acquire(step) { held.add(step); return { holder: step, since: Date.now() }; },
    async release(step) { held.delete(step); },
    holds(step) { return held.has(step); },
  };
}
/** `n`th call to the role named `judgeRole` gets `verdicts[n-1]` (1-indexed); every other role is trivially clean. */
function fakeJudgeWorkers(judgeRole: string, verdicts: ("approve" | "objection")[]): WorkersApi {
  let judged = 0;
  return {
    async runTurn(input: TurnInput): Promise<TurnResult> {
      if (input.role === judgeRole) {
        const verdict = verdicts[judged] ?? "approve";
        judged += 1;
        return { kind: "done", result: { label: input.role, results: [verdict], verdict } };
      }
      return { kind: "done", result: { label: input.role, results: ["ok"] } };
    },
  };
}

async function withFactory(verdicts: ("approve" | "objection")[], run: (f: Factory, feature: string) => Promise<void>): Promise<void> {
  const dir = mkdtempSync(join(tmpdir(), "k21-delegation-walk-"));
  const f = await openFactory({ store: join(dir, "s"), lane: fakeLane(), workers: fakeJudgeWorkers("code-reviewer", verdicts) });
  const walk: WalkInput = {
    flow: "v2",
    facts: { paths: ["src/lib/a.ts"], labels: [], journeys: [] },
    // found during implementation: `script.real.roles.judge` is a SINGLE, FLAT mapping — ANY gate's own
    // "judge" unit role (including 2-architecture's critic, long before Specification) resolves to the
    // SAME real role, consuming a verdict from THIS test's own sequence before the intended target gates
    // even begin. Triage-skipping Concept/Architecture avoids that extra, unaccounted-for consumption
    // entirely, rather than threading a fragile extra leading index through every verdicts array below.
    triage: { skip: true, reasoning: "test fixture: no judged pre-work needed before Specification" },
    script: { real: { roles: { author: { role: "worker", model: "fake" }, check: { role: "worker", model: "fake" }, judge: { role: "code-reviewer", model: "fake" } }, workspace: "/tmp/k21-ws" } },
  };
  try {
    await f.ready;
    await f.walks.admit("k1", "f", walk);
    await run(f, "f");
  } finally {
    await f.close().catch(() => {});
    rmSync(dir, { recursive: true, force: true });
  }
}

test("an armed tail crosses every clean gate as delegated, including the Code review judge's own real verdict", () => withFactory(["approve", "approve"], async (f, feature) => {
  const at3 = await walkTo(f, feature, "3-spec");
  const shown = await f.brief(at3.openGate!.gateId);
  await f.gates.submit(at3.openGate!.gateId, "approve-spec", { kind: "approve", decidedBy: "human@a", briefRef: at3.openGate!.briefRef, stateVersion: shown!.stateVersion });
  const armed = await f.armDelegation(feature, at3.openGate!.gateId, "arm1", "human@a", false);
  assert.equal(armed.status, "applied");

  // Work plan, Implementation, Code review AND Verification are all clean (both real judge verdicts approve)
  // — every one of them auto-crosses; only Merge (explicit, not included) stops the tail, waiting for a person.
  const atPlan = await f.walks.next(feature, at3.openGate!.gateId);
  const next = await advanceTo(f, feature, atPlan, "9-pr");
  // only the gates AFTER arming matter here — 1-concept/2-architecture were decided by walkTo()'s own
  // "script:r14" actor before arming ever happened, and that is correct, not a bug.
  const settled = next.history.filter((h) => h.type === "gate.settled");
  for (const key of ["4-plan", "5-checkpoint", "6-review", "7-verification", "8-docs"]) {
    const entry = settled.find((h) => h.subject.includes(`:${key}:`));
    assert.equal((entry?.data as { decidedBy?: string } | undefined)?.decidedBy, "delegation:f", `${key} settled as the delegation, never a person`);
  }
  // r21 T013: Merge has no judge of its own — its brief must never leak Verification's own real "approve"
  // verdict (or any other earlier judge's), even though one was JUST produced moments before this gate opened.
  assert.equal(next.openGate!.gateKey, "9-pr", "stopped exactly at Merge, waiting for a person");
  const mergeBrief = await f.brief(next.openGate!.gateId);
  assert.equal((mergeBrief!.evidence as { judgeVerdict?: unknown }).judgeVerdict, null, "an unjudged gate's brief never shows a (possibly stale) verdict from an earlier judged gate");
}));

test("Verification's judge objects: the tail stops there, and Documentation/Merge wait for a person", () => withFactory(["approve", "objection"], async (f, feature) => {
  const at3 = await walkTo(f, feature, "3-spec");
  const shown = await f.brief(at3.openGate!.gateId);
  await f.gates.submit(at3.openGate!.gateId, "approve-spec", { kind: "approve", decidedBy: "human@a", briefRef: at3.openGate!.briefRef, stateVersion: shown!.stateVersion });
  await f.armDelegation(feature, at3.openGate!.gateId, "arm1", "human@a", false);

  const atPlan = await f.walks.next(feature, at3.openGate!.gateId);
  const atVerify = await advanceTo(f, feature, atPlan, "7-verification");
  assert.equal(atVerify.openGate!.gateKey, "7-verification", "Work plan, Implementation and Code review (clean) all auto-crossed");
  // Verification's own real judge objects: it stays open, waiting for a person — never auto-approved.
  const verifyMove = atVerify.history.filter((h) => h.type === "gate.settled").pop();
  assert.ok(!verifyMove || !/7-verification/.test(verifyMove.subject), "7-verification has not settled — it is the CURRENT open gate, waiting");
  // r21 T013: the SAME real verdict that just stopped the tail is also visible on the open gate's own brief —
  // a person deciding Verification by hand can see exactly what the real judge said, not just that it objected.
  const verifyBrief = await f.brief(atVerify.openGate!.gateId);
  assert.equal((verifyBrief!.evidence as { judgeVerdict?: { verdict?: string } }).judgeVerdict?.verdict, "objection", "the brief shows the real judge's own verdict for this round");

  const d = (await f.disarmDelegation(feature, "irrelevant", "human@a")) as Refusal;
  assert.equal(d.reason, "invalid-move", "the delegation already ended (by the objection), not by this disarm");
  assert.match(d.detail ?? "", /already ended \(objection\)/);

  // a person decides Verification normally; Documentation then waits for a person too — the tail never resumes.
  const shownVerify = await f.brief(atVerify.openGate!.gateId);
  await f.gates.submit(atVerify.openGate!.gateId, "approve-verify", { kind: "approve", decidedBy: "human@a", briefRef: atVerify.openGate!.briefRef, stateVersion: shownVerify!.stateVersion });
  const atDocs = await f.walks.next(feature, atVerify.openGate!.gateId);
  assert.equal(atDocs.openGate!.gateKey, "8-docs", "the walk stopped exactly at Documentation, waiting for a person — had the tail wrongly resumed, this would already be 9-pr or beyond");
}));
