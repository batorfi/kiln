// `record/src/config/judge-tier.ts` (r17, T014): the judge-tier guarantee against the real roster, with all
// five judges tested individually (the clarification confirmed during /speckit-clarify: design-critic and
// ui-reviewer are in scope, not just the three always-applicable judges).
import { test } from "node:test";
import assert from "node:assert/strict";
import { fileURLToPath } from "node:url";
import { readConfig } from "#record/config/read.ts";
import { checkJudgeTier } from "#record/config/judge-tier.ts";
import { v2 } from "#contracts/flow/v2.ts";

const fixture = (name: string) => fileURLToPath(new URL(`../../../../fixtures/${name}`, import.meta.url));
const roster = v2.roster;

test("the valid fixture passes for all five judges (SC-001's own negative suite needs this baseline)", () => {
  assert.deepEqual(checkJudgeTier(readConfig(fixture("kiln.config-valid")), roster), []);
});

test("judge-tier: each of the five judges, bound to standard instead of strongest, fails naming that role and tier", () => {
  for (const judge of roster.judges) {
    const parsed = readConfig(fixture("kiln.config-valid"));
    parsed.tiers = { ...parsed.tiers, [judge]: "standard" };
    const faults = checkJudgeTier(parsed, roster);
    assert.ok(
      faults.some((f) => f.code === "judge-tier" && f.detail.includes(judge) && f.detail.includes("standard")),
      `expected a judge-tier fault naming ${judge} and "standard"; got ${JSON.stringify(faults)}`,
    );
  }
});

test("judge-tier-model: a judge bound to strongest, resolved to a model with no trusted capabilities, fails naming the missing capability", () => {
  const faults = checkJudgeTier(readConfig(fixture("kiln.config-invalid/judge-model-not-ready")), roster);
  assert.ok(faults.some((f) => f.code === "judge-tier-model" && /tool-calling/.test(f.detail)));
});

test("a judge with no tiers.yaml entry at all is not faulted by this check (not every roster role is bound this row)", () => {
  const parsed = readConfig(fixture("kiln.config-valid"));
  const { "design-critic": _removed, ...rest } = parsed.tiers;
  parsed.tiers = rest;
  const faults = checkJudgeTier(parsed, roster);
  assert.ok(!faults.some((f) => f.detail.includes("design-critic")));
});
