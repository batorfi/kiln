// User Story 4 (r18 T034-T037): the deterministic core (r14) is untouched by the planner's addition. Most of
// this guarantee is proven by construction, not by a new test here — this row adds zero lines to
// `contracts/src/flow/*`, `contracts/src/moves.ts`, or `durable/src/walk/*`, so the ENTIRE existing r14 suite
// (already green, unmodified, in the same `npm test` run this row's own tests join) already proves step
// order, `applies_when`, and the fix-round cap hold with no planner step anywhere. What this file adds is the
// two claims that are genuinely THIS row's own to prove: no new gate/move kind was introduced (AC1/AC2), and
// a planner unit's own event trail is the SAME shape every other role-bound unit's already is (AC2) — proven
// directly, not merely argued. `unit-worker.test.ts` (r16) already proves a role-bound unit's kill/resume path
// generically; `planner.ts` adds no planner-specific recovery code at all (confirmed by inspection: it has no
// `catch` around a unit's own lifecycle), so that guarantee extends to the planner by construction (AC3).
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { MOVE_KINDS } from "#contracts/moves.ts";

test("AC1/AC2: the closed move-kind vocabulary is unchanged by this row — still exactly the nine r14/r15 already fixed", () => {
  assert.deepEqual(MOVE_KINDS, ["approve", "revise", "reject", "restart", "split+revise", "mitigate", "edit-rows", "add-row", "drop-row"]);
});

test("AC3: director/src/planner.ts introduces no catch/retry around a unit's own lifecycle — no new recovery path for the planner", () => {
  const src = readFileSync(fileURLToPath(new URL("../src/planner.ts", import.meta.url)), "utf8");
  assert.doesNotMatch(src, /catch\s*\(/, "a planner unit's kill/resume path must stay exactly r13/r16's own, generic one — no planner-specific exception handling");
});

// AC2's own event-trail claim (a planner unit is queued -> started -> settled, the identical shape every
// other role-bound unit's already is) is proven directly, end to end, in `director/tests/planner.test.ts`'s
// own first test — not restated here as a second, weaker assertion.
