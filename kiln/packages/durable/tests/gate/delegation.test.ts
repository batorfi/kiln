// r21 GATE-4 (data-model.md §1, contracts/delegation.md): arming/disarming — refusals, scope, and the
// disarm-vs-objection first-commit-wins race. The full end-to-end auto-crossing path (a real judge verdict
// driving the walk) is proven separately in `tests/walk/delegation-walk.test.ts`.
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { openFactory, type Factory } from "#durable/factory.ts";
import { PLAIN, walkTo } from "../walk/support.ts";
import type { Refusal } from "#durable/types.ts";

async function withFactory(run: (f: Factory) => Promise<void>): Promise<void> {
  const dir = mkdtempSync(join(tmpdir(), "k21-delegation-"));
  const f = await openFactory({ store: join(dir, "s") });
  try {
    await f.ready;
    await run(f);
  } finally {
    await f.close().catch(() => {});
    rmSync(dir, { recursive: true, force: true });
  }
}

test("arming requires the SAME actor who just approved the Specification gate, there and nowhere else", () => withFactory(async (f) => {
  await f.walks.admit("k1", "f", PLAIN);
  const at3 = await walkTo(f, "f", "3-spec");
  // not yet approved: refused
  const tooSoon = await f.armDelegation("f", at3.openGate!.gateId, "arm1", "human@a", false);
  assert.equal((tooSoon as Refusal).reason, "invalid-move");
  const shown = await f.brief(at3.openGate!.gateId);
  await f.gates.submit(at3.openGate!.gateId, "approve-spec", { kind: "approve", decidedBy: "human@a", briefRef: at3.openGate!.briefRef, stateVersion: shown!.stateVersion });
  // the wrong actor: refused
  const wrongActor = await f.armDelegation("f", at3.openGate!.gateId, "arm2", "human@b", false);
  assert.equal((wrongActor as Refusal).reason, "invalid-move");
  // the right actor, right gate: succeeds
  const ok = await f.armDelegation("f", at3.openGate!.gateId, "arm3", "human@a", false);
  assert.equal(ok.status, "applied");
  // armed once per feature: a second arm is refused
  const twice = await f.armDelegation("f", at3.openGate!.gateId, "arm4", "human@a", false);
  assert.equal((twice as Refusal).reason, "invalid-move");
}));

test("arming at any gate other than Specification is refused by name", () => withFactory(async (f) => {
  await f.walks.admit("k1", "f", PLAIN);
  const at4 = await walkTo(f, "f", "4-plan");
  const shown = await f.brief(at4.openGate!.gateId);
  await f.gates.submit(at4.openGate!.gateId, "approve-plan", { kind: "approve", decidedBy: "human@a", briefRef: at4.openGate!.briefRef, stateVersion: shown!.stateVersion });
  const out = await f.armDelegation("f", at4.openGate!.gateId, "arm1", "human@a", false);
  assert.equal((out as Refusal).reason, "invalid-move");
  assert.match((out as Refusal).detail ?? "", /not a Specification gate/);
}));

test("the Roadmap gate structurally refuses every arming attempt (constitution VI)", () => withFactory(async (f) => {
  await f.walks.admit("k1", "f", PLAIN);
  const at0 = await f.walks.next("f");
  const g0 = at0.openGate!;
  const shown = await f.brief(g0.gateId);
  await f.gates.submit(g0.gateId, "approve-gate0", { kind: "approve", decidedBy: "human@a", briefRef: g0.briefRef, stateVersion: shown!.stateVersion, admit: {} });
  const out = await f.armDelegation("f", g0.gateId, "arm1", "human@a", false);
  assert.equal((out as Refusal).reason, "invalid-move");
}));

test("disarming requires an active delegation; a second disarm is refused", () => withFactory(async (f) => {
  await f.walks.admit("k1", "f", PLAIN);
  const at3 = await walkTo(f, "f", "3-spec");
  const noneYet = await f.disarmDelegation("f", "d1", "human@a");
  assert.equal((noneYet as Refusal).reason, "invalid-move");
  const shown = await f.brief(at3.openGate!.gateId);
  await f.gates.submit(at3.openGate!.gateId, "approve-spec", { kind: "approve", decidedBy: "human@a", briefRef: at3.openGate!.briefRef, stateVersion: shown!.stateVersion });
  await f.armDelegation("f", at3.openGate!.gateId, "arm1", "human@a", false);
  const first = await f.disarmDelegation("f", "d2", "human@a");
  assert.equal(first.status, "applied");
  const second = await f.disarmDelegation("f", "d3", "human@a");
  assert.equal((second as Refusal).reason, "invalid-move");
  assert.match((second as Refusal).detail ?? "", /already ended/);
}));

test("an armed delegation auto-crosses the unjudged gates (vacuously clean), recorded as delegated, never as a person", () => withFactory(async (f) => {
  await f.walks.admit("k1", "f", PLAIN);
  const at3 = await walkTo(f, "f", "3-spec");
  const shown = await f.brief(at3.openGate!.gateId);
  await f.gates.submit(at3.openGate!.gateId, "approve-spec", { kind: "approve", decidedBy: "human@a", briefRef: at3.openGate!.briefRef, stateVersion: shown!.stateVersion });
  await f.armDelegation("f", at3.openGate!.gateId, "arm1", "human@a", false);
  // Work plan (4-plan) and Implementation (5-checkpoint) are both unjudged — vacuously clean, both in scope.
  // `f.walks.next` already WAITS (no polling) until the open gate changes, and delegation settles every
  // clean gate in its own scope within its own bounded retry (gate/delegation.ts, 20ms/3s) — no intervention
  // of this test's own is needed, or even safe: an EARLIER version submitted its own safety-net move with no
  // delay at all, which unrealistically outraced delegation's own internal retry every time (no real
  // browser/CLI round-trip is ever that fast). Found again while re-running this suite: `next()` only
  // guarantees "different from the gate named", never "exactly one step" — a FIXED number of calls can
  // overshoot (both gates settle within the first wait) and then hang waiting past "6-review", which
  // nothing in this scripted-only test ever decides. Loop to the actual target instead of counting steps.
  let v = await f.walks.next("f", at3.openGate!.gateId);
  while (v.openGate && v.openGate.gateKey !== "6-review") v = await f.walks.next("f", v.openGate.gateId);
  assert.equal(v.openGate!.gateKey, "6-review", "both 4-plan and 5-checkpoint auto-crossed");
  // only THESE two gates' own settlements matter here — earlier gates (1-concept, 2-architecture) were
  // decided by walkTo()'s own "script:r14" actor, before arming ever happened, and that's correct, not a bug.
  const settled = v.history.filter((h) => h.type === "gate.settled");
  for (const key of ["4-plan", "5-checkpoint"]) {
    const entry = settled.find((h) => h.subject.includes(`:${key}:`));
    assert.equal((entry?.data as { decidedBy?: string } | undefined)?.decidedBy, "delegation:f", `${key} settled as the delegation, never a person`);
  }
}));
