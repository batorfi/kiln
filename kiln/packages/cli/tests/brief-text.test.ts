// r20 T026 (US2, WEB-6, FR-027): the ten-part brief rendered as plain text — the one renderer `kiln gate brief` uses. Pure formatting: every part appears, labelled 1 through 10, in order.
import { test } from "node:test";
import assert from "node:assert/strict";
import { renderBrief } from "../src/brief-text.ts";

const SAMPLE = {
  headline: { gateId: "gate:demo:gate0:1", gateKey: "gate0", feature: "demo", waitingSince: 0 },
  briefRef: "a".repeat(64),
  stateVersion: "b".repeat(64),
  orientation: { feature: "demo" },
  decision: { question: "Which feature next?" },
  work: { steps: [] },
  yardstick: { judge: null, check: null },
  evidence: { verdicts: null, granted: [] },
  risks: { fixUsed: null, fixCap: null, recross: null },
  provenance: { openedBy: "factory", openedAt: 0, priorDeciders: [] },
  history: { gates: [] },
  options: { available: [{ kind: "approve", note: "optional" }], unavailable: [] },
  otherActions: { requestEvidence: { available: false, why: "not yet available in this row", cost: null } },
};

test("every one of the ten parts is rendered, labelled 1 through 10, in order", () => {
  const text = renderBrief(SAMPLE as never);
  const labels = ["1. Orientation", "2. The decision", "3. The work", "4. The yardstick", "5. The evidence", "6. Risks and open issues", "7. Provenance", "8. History", "9. The options", "10. Other actions"];
  let lastIndex = -1;
  for (const label of labels) {
    const i = text.indexOf(label);
    assert.ok(i > lastIndex, `${label} must appear, after the previous part`);
    lastIndex = i;
  }
});

test("the headline, brief-ref and state-version are printed up front, before any part", () => {
  const text = renderBrief(SAMPLE as never);
  assert.match(text, /^gate0 of demo \(gate:demo:gate0:1\)/);
  assert.match(text, /brief-ref: a{64}/);
  assert.match(text, /state-version: b{64}/);
  assert.ok(text.indexOf("state-version:") < text.indexOf("1. Orientation"));
});
