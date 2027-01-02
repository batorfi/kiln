// `director/src/roadmap/coverage.ts` (r22 US6, FR-050-053): journey coverage parsed from the charter's own
// "Top journeys" text, against a row set — pure, no fs, no model call.
import { test } from "node:test";
import assert from "node:assert/strict";
import { computeCoverage } from "#director/roadmap/coverage.ts";

const CHARTER = `# Experience Charter

## Top journeys

- J1 **Decide at a gate** — build: J1.1 land on what needs me → J1.2 open the brief. Screens: S1.
- J3 **Shape and decide the roadmap** — build: J3.1 give the planner my inputs → J3.2 answer its questions → J3.3 compare and shape versions. Screen: S7.

## Screen map

- S1 something else entirely, never a journey line.
`;

test("a journey with no citing row is reported uncovered", () => {
  const { coverage, faults } = computeCoverage(CHARTER, [{ id: "r1", short: "an unrelated row" }]);
  const j3 = coverage.find((c) => c.journeyId === "J3")!;
  assert.deepEqual(j3.stepIds, ["J3.1", "J3.2", "J3.3"]);
  assert.deepEqual(j3.coveredBy, []);
  assert.deepEqual(j3.uncovered, ["J3.1", "J3.2", "J3.3"]);
  assert.deepEqual(faults, []);
});

test("a row citing a real step id clears it from uncovered", () => {
  const { coverage } = computeCoverage(CHARTER, [{ id: "r1", short: "wires J3.2 answer its questions" }]);
  const j3 = coverage.find((c) => c.journeyId === "J3")!;
  assert.deepEqual(j3.coveredBy, [{ rowId: "r1", stepId: "J3.2" }]);
  assert.deepEqual(j3.uncovered, ["J3.1", "J3.3"]);
});

test("a row citing a fake step id is a separate fault, not folded into uncovered", () => {
  const { coverage, faults } = computeCoverage(CHARTER, [{ id: "r1", short: "cites J3.99 which does not exist" }]);
  const j3 = coverage.find((c) => c.journeyId === "J3")!;
  assert.deepEqual(j3.uncovered, ["J3.1", "J3.2", "J3.3"]); // the fake citation covers nothing real
  assert.deepEqual(faults, [{ code: "unknown-journey-step", detail: 'row "r1" cites journey step "J3.99", which the experience charter\'s own "Top journeys" section does not name' }]);
});

test("a missing charter text yields no journeys and no faults", () => {
  assert.deepEqual(computeCoverage(null, [{ id: "r1", short: "J3.1 anything" }]), { coverage: [], faults: [] });
});

test("computing coverage is pure and deterministic — same inputs, same output", () => {
  const rows = [{ id: "r1", short: "J1.1 and J3.2" }, { id: "r2", short: "J3.1" }];
  assert.deepEqual(computeCoverage(CHARTER, rows), computeCoverage(CHARTER, rows));
});

test("the journeys of a charter with the headings that KILN asks for are counted too", () => {
  const text = "# Charter\n\n## Principles\n\n- None.\n\n## Journeys\n\n- J1 **Book a table**: J1.1 choose a day, J1.2 take a table\n\n## Screen map\n\n- S1\n";
  const { coverage, faults } = computeCoverage(text, [{ id: "r1", short: "Book a table (J1.1)" }]);
  assert.equal(coverage.length, computeCoverage(text.replace("## Journeys", "## Top journeys"), []).coverage.length); assert.ok(coverage.length > 0); assert.deepEqual(faults, []);
});
