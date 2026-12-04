// `packages/director/src/checks.ts` (r18 T011, FR-010-012): checkDraft against the five fault fixtures and
// three valid fixtures (fixtures/planner-drafts/). Each fault fixture produces EXACTLY its own code and
// nothing else; each valid fixture passes with faults: []. The same draft checked twice against an unchanged
// snapshot reaches the identical result both times (purity, FR-012).
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { checkDraft, type CommittedStateSnapshot } from "#director/checks.ts";
import type { Draft } from "#contracts/director/draft.ts";

const fixture = (name: string) => fileURLToPath(new URL(`../../../fixtures/planner-drafts/${name}`, import.meta.url));

function loadDraft(name: string): Draft {
  return JSON.parse(readFileSync(fixture(`${name}/draft.json`), "utf8")) as Draft;
}

function loadSnapshot(): CommittedStateSnapshot {
  const raw = JSON.parse(readFileSync(fixture("snapshot.json"), "utf8")) as { roles: string[]; rows: string[]; rowOwner: [string, "person" | "planner"][] };
  return { roles: new Set(raw.roles), rows: new Set(raw.rows), rowOwner: new Map(raw.rowOwner) };
}

test("unresolved-role: a draft naming a role with no agents/<role>.md file fails by name, and only that", () => {
  const result = checkDraft(loadDraft("unresolved-role"), loadSnapshot());
  assert.equal(result.result, "fail");
  assert.deepEqual(result.faults.map((f) => f.code), ["unresolved-role"]);
  assert.match(result.faults[0].detail, /ghost-role/);
});

test("unresolved-row: a draft naming a row that does not exist fails by name, and only that", () => {
  const result = checkDraft(loadDraft("unresolved-row"), loadSnapshot());
  assert.equal(result.result, "fail");
  assert.deepEqual(result.faults.map((f) => f.code), ["unresolved-row"]);
  assert.match(result.faults[0].detail, /r-ghost/);
});

test("dependency-cycle: a draft whose dependencies cycle fails by name, naming the cycle", () => {
  const result = checkDraft(loadDraft("dependency-cycle"), loadSnapshot());
  assert.equal(result.result, "fail");
  assert.deepEqual(result.faults.map((f) => f.code), ["dependency-cycle"]);
  assert.match(result.faults[0].detail, /r1.*r2.*r1|r2.*r1.*r2/);
});

test("unattributed-change: a change folded in against a person-attributed row with no matching proposal fails by name", () => {
  const result = checkDraft(loadDraft("unattributed-change"), loadSnapshot());
  assert.equal(result.result, "fail");
  assert.deepEqual(result.faults.map((f) => f.code), ["unattributed-change"]);
  assert.match(result.faults[0].detail, /"r1"/);
});

for (const name of ["valid-work-plan", "valid-roadmap-proposal", "valid-split"]) {
  test(`${name}: a clean draft passes with no faults`, () => {
    const result = checkDraft(loadDraft(name), loadSnapshot());
    assert.deepEqual(result, { result: "pass", faults: [] });
  });
}

test("valid-work-plan's own proposal and applied-change exercise both allowed paths at once: a proposal against a person-row, an applied change against a planner-row", () => {
  const draft = loadDraft("valid-work-plan");
  assert.equal(draft.proposals.length, 1);
  assert.equal(draft.proposals[0].targetRef, "r1"); // person-owned — must be a proposal, never folded in
  assert.equal(draft.appliedChanges[0].targetRef, "r2"); // planner-owned — folding it in directly is fine
  const result = checkDraft(draft, loadSnapshot());
  assert.deepEqual(result, { result: "pass", faults: [] });
});

test("FR-012: the same draft checked twice against an unchanged snapshot reaches the identical outcome both times", () => {
  const draft = loadDraft("unresolved-role");
  const snapshot = loadSnapshot();
  const first = checkDraft(draft, snapshot);
  const second = checkDraft(draft, snapshot);
  assert.deepEqual(first, second);
});
