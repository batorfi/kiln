// r20 T005/T035/T036 (US4, the row's own "Proven when" line, FR-007/008/009/010): a move is bound to the state version its brief carried. A move naming an outdated or missing state version is
// refused `stale`/`invalid-move` — additive to every existing check — and the SAME refusal is distinguishable from the pre-existing "another move already settled this gate" case by shape
// (`winner` present vs. absent), never by `kind` alone (data-model.md §3).
import { test } from "node:test";
import assert from "node:assert/strict";
import { DECIDER, mkMove, walkTo, withFactory } from "../walk/support.ts";
import { PLAIN } from "../walk/support.ts";
import type { Refusal } from "#durable/types.ts";

test("a move naming no state version is refused invalid-move, additive to every existing check", () => withFactory(async (f) => {
  await f.walks.admit("k1", "f", PLAIN);
  const v = await walkTo(f, "f", "gate0" as never, 1);
  const g = v.openGate!;
  const m = await mkMove(f, g, {});
  const { stateVersion: _drop, ...noVersion } = m as unknown as Record<string, unknown>;
  const r = await f.gates.submit(g.gateId, "x", noVersion as never);
  assert.deepEqual([r.status, (r as Refusal).reason], ["refused", "invalid-move"]);
  assert.match((r as Refusal).detail ?? "", /names no state version/);
}));

test("a move naming an outdated state version is refused `stale`, distinctly (no `winner`) from another move already having settled the gate (which DOES carry `winner`)", () => withFactory(async (f) => {
  await f.walks.admit("k1", "f", PLAIN);
  const v = await walkTo(f, "f", "gate0" as never, 1);
  const g = v.openGate!;
  const shown = await f.brief(g.gateId);
  assert.ok(shown);
  // a well-formed but wrong digest — exactly what a cross-gate or merely-outdated value looks like from the intake's own point of view (spec Edge Cases: the two are deliberately the same case)
  const stale = await f.gates.submit(g.gateId, "x", { kind: "approve", decidedBy: DECIDER, briefRef: g.briefRef, stateVersion: "f".repeat(64), admit: {} } as never);
  assert.equal((stale as Refusal).reason, "stale");
  assert.equal((stale as Refusal).winner, undefined, "a facts-changed staleness never carries a winner");
  assert.match((stale as Refusal).detail ?? "", /re-read the brief and move again/);

  // re-reading the CURRENT brief and moving again succeeds (User Story 4 Acceptance Scenario 2: recoverable, not a dead end)
  const refreshed = await f.brief(g.gateId);
  const ok = await f.gates.submit(g.gateId, "x2", { kind: "approve", decidedBy: DECIDER, briefRef: g.briefRef, stateVersion: refreshed!.stateVersion, admit: {} } as never);
  assert.equal(ok.status, "committed");

  // now a SECOND submission on the (already-settled) gate IS the pre-existing "another move already settled it" case — distinguishable by `winner` being PRESENT
  const second = await f.gates.submit(g.gateId, "x3", { kind: "approve", decidedBy: DECIDER, briefRef: g.briefRef, stateVersion: refreshed!.stateVersion, admit: {} } as never);
  assert.equal((second as Refusal).reason, "stale");
  assert.equal((second as Refusal).winner, "x2", "the settled-already case names its winner — the facts-changed case above never did");
}));

test("concurrent moves against a gate whose facts never changed still keep their OWN existing shape (lost-race, naming the winner) — a distinct case from state-version staleness", () => withFactory(async (f) => {
  await f.walks.admit("k1", "f", PLAIN);
  const v = await walkTo(f, "f", "gate0" as never, 1);
  const g = v.openGate!;
  const m1 = await mkMove(f, g, { admit: {} });
  const m2 = await mkMove(f, g, { admit: {}, decidedBy: "human@other" });
  const [r1, r2] = await Promise.all([f.gates.submit(g.gateId, "racer-1", m1), f.gates.submit(g.gateId, "racer-2", m2)]);
  const results = [r1, r2];
  const committed = results.filter((r) => r.status === "committed");
  const refused = results.filter((r) => r.status === "refused") as Refusal[];
  assert.equal(committed.length, 1);
  assert.equal(refused.length, 1);
  assert.ok(["stale", "lost-race"].includes(refused[0].reason));
  assert.ok(refused[0].winner, "the concurrent-settlement case always names its winner");
}));
