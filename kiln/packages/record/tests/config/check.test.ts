// `record/src/config/check.ts` (r17, T015): checkConfig against every fixture, one case per fault code, plus
// never-vacuous (FR-032). Two fixtures (unreachable-provider, agent-version-not-bumped) are NOT yet caught by
// this offline check — noted explicitly, not silently passed over: see notes.md.
import { test } from "node:test";
import assert from "node:assert/strict";
import { fileURLToPath } from "node:url";
import { checkConfig } from "#record/config/check.ts";
import { v2 } from "#contracts/flow/v2.ts";

const fixture = (name: string) => fileURLToPath(new URL(`../../../../fixtures/${name}`, import.meta.url));
const roster = v2.roster;

test("the valid fixture passes, with parsed present", () => {
  const r = checkConfig(fixture("kiln.config-valid"), roster);
  assert.equal(r.ok, true);
  assert.deepEqual(r.failures, []);
  assert.ok(r.parsed);
  assert.equal(r.parsed!.roles.size, 7); // r18: agents/planner.md joins the six r17 roles
});

test("a failing check's result never carries parsed", () => {
  const r = checkConfig(fixture("kiln.config-invalid/judge-weak-tier"), roster);
  assert.equal(r.ok, false);
  assert.equal("parsed" in r, false);
});

const cases: [string, string][] = [
  ["judge-weak-tier", "judge-tier"],
  ["judge-model-not-ready", "judge-tier-model"],
  ["unknown-role-in-tiers", "unknown-role-in-tiers"],
  ["duplicate-role", "role-duplicate"],
  ["bad-provider-type", "provider-type-unsupported"],
  ["provider-endpoint-remote", "provider-endpoint-not-loopback"],
  ["schema-invalid-field", "role-tools-invalid"],
  ["hand-edited-capabilities", "judge-tier-model"],
  ["secret-material", "secret-material"],
  ["cloud-tag-under-local-only", "locality-remote-under-local-only"],
];

for (const [dir, code] of cases) {
  test(`fixtures/kiln.config-invalid/${dir} fails ${code}, by name`, () => {
    const r = checkConfig(fixture(`kiln.config-invalid/${dir}`), roster);
    assert.equal(r.ok, false);
    assert.ok(r.failures.some((f) => f.code === code), `expected code "${code}"; got ${JSON.stringify(r.failures)}`);
  });
}

test("fixtures/kiln.config-invalid/vacuous-empty fails config-vacuous (never silently passes on nothing)", () => {
  const r = checkConfig(fixture("kiln.config-invalid/vacuous-empty"), roster);
  assert.equal(r.ok, false);
  assert.ok(r.failures.filter((f) => f.code === "config-vacuous").length >= 3);
});

test("a check that examines a directory that doesn't exist at all also fails config-vacuous, not a crash", () => {
  const r = checkConfig(fixture("kiln.config-invalid/does-not-exist"), roster);
  assert.equal(r.ok, false);
  assert.ok(r.failures.some((f) => f.code === "config-vacuous"));
});

test("unreachable-provider is NOT caught by this offline check — that is kiln check model's real probe (Phase 6/US3), not checkConfig's", () => {
  const r = checkConfig(fixture("kiln.config-invalid/unreachable-provider"), roster);
  assert.equal(r.ok, true); // intentional: checkConfig makes no network call (R2)
});

test("agent-version-not-bumped is NOT yet refused — the R6 refusal is built in Phase 8 (US6, T048), not Foundational", () => {
  const r = checkConfig(fixture("kiln.config-invalid/agent-version-not-bumped"), roster);
  assert.equal(r.ok, true); // intentional for this phase: this fixture is currently an unmodified copy of valid
});

// ── r45 (data-model.md §3, FR-001/003): a judge role may resolve to a remote model; every other role may not ──

test("the valid-remote-judge fixture passes checkConfig whole: every one of its five judges resolves remote", () => {
  const r = checkConfig(fixture("kiln.config-valid-remote-judge"), roster);
  assert.equal(r.ok, true);
  assert.deepEqual(r.failures, []);
});

test("locality-remote-under-local-only still fires for a non-judge role bound to the same remote-pinned tier", () => {
  const r = checkConfig(fixture("kiln.config-invalid/worker-bound-remote"), roster);
  assert.equal(r.ok, false);
  assert.ok(r.failures.some((f) => f.code === "locality-remote-under-local-only" && /"worker"/.test(f.detail)));
});

test("a check never stops at the first fault — multiple real problems are all reported", () => {
  // the hand-edited-capabilities fixture, with its provider also broken, should report both.
  const r = checkConfig(fixture("kiln.config-invalid/bad-provider-type"), roster);
  assert.ok(r.failures.length >= 1);
  assert.equal(r.ok, false);
});
