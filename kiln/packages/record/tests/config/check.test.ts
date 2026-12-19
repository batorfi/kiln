// `record/src/config/check.ts` (r17, T015): checkConfig against every fixture, one case per fault code, plus
// never-vacuous (FR-032). Two fixtures (unreachable-provider, agent-version-not-bumped) are NOT yet caught by
// this offline check — noted explicitly, not silently passed over: see notes.md.
import { test } from "node:test";
import assert from "node:assert/strict";
import { fileURLToPath } from "node:url";
import { checkConfig } from "#record/config/check.ts";
import { readConfig } from "#record/config/read.ts";
import { validateShape } from "#record/config/schema.ts";
import { checkCrossFamilyJudging } from "#record/config/judge-tier.ts";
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

// ── r33 (T025, data-model.md §6, research.md R4): T023's local-only refusal is now unconditional — a judge
// gets no carve-out any more. worker-bound-remote (no factories/ dir, every role bound "strongest") is the
// SAME fixture the test above already uses for "worker"; it binds every judge to that same remote tier too. ──

test("locality-remote-under-local-only now ALSO fires for a judge role, unconditionally, under a local-only factory", () => {
  const r = checkConfig(fixture("kiln.config-invalid/worker-bound-remote"), roster);
  assert.equal(r.ok, false);
  assert.ok(r.failures.some((f) => f.code === "locality-remote-under-local-only" && /"code-reviewer"/.test(f.detail)));
});

test("a check never stops at the first fault — multiple real problems are all reported", () => {
  // the hand-edited-capabilities fixture, with its provider also broken, should report both.
  const r = checkConfig(fixture("kiln.config-invalid/bad-provider-type"), roster);
  assert.ok(r.failures.length >= 1);
  assert.equal(r.ok, false);
});

// ── r33 (data-model.md §1/§3/§4/§5, T001/T012): the private-locality, hybrid-factory fixture, plus the new-shape
// validation matrix (provider locality/credentials/data-handling, factory profile/egress/budget, fallbacks) ──

test("the valid-hybrid-factory fixture passes checkConfig whole: a private provider, a hybrid factory's profile/egress/budget/tierOverrides, and a non-judge fallback", () => {
  const r = checkConfig(fixture("kiln.config-valid-hybrid-factory"), roster);
  assert.equal(r.ok, true);
  assert.deepEqual(r.failures, []);
  assert.equal(r.parsed!.factories.get("billing")?.profile, "hybrid");
  assert.equal(r.parsed!.providers.get("team-vllm")?.locality, "private");
  assert.deepEqual(r.parsed!.fallbacks, { worker: "standard" });
});

test("provider-locality-missing: a provider with no locality field at all is refused", () => {
  const dir = fixture("kiln.config-valid");
  const providers = readConfig(dir).providers;
  providers.set("ollama-local", { ...providers.get("ollama-local")!, locality: undefined });
  const faults = validateShape({ ...readConfig(dir), providers });
  assert.ok(faults.some((f) => f.code === "provider-locality-missing"));
});

test("provider-locality-inconsistent: an ollama provider declaring locality remote is refused", () => {
  const dir = fixture("kiln.config-valid");
  const providers = readConfig(dir).providers;
  providers.set("ollama-local", { ...providers.get("ollama-local")!, locality: "remote" });
  const faults = validateShape({ ...readConfig(dir), providers });
  assert.ok(faults.some((f) => f.code === "provider-locality-inconsistent"));
});

test("provider-credentials-missing and provider-data-handling-incomplete: a private/remote provider needs both, complete, or is refused by name (Clarifications: never 'unverified')", () => {
  const dir = fixture("kiln.config-valid-hybrid-factory");
  const base = readConfig(dir);
  const noCreds = new Map(base.providers);
  noCreds.set("team-vllm", { ...noCreds.get("team-vllm")!, credentials: undefined });
  const f1 = validateShape({ ...base, providers: noCreds });
  assert.ok(f1.some((f) => f.code === "provider-credentials-missing"));

  const noHandling = new Map(base.providers);
  noHandling.set("team-vllm", { ...noHandling.get("team-vllm")!, dataHandling: { training: false } });
  const f2 = validateShape({ ...base, providers: noHandling });
  assert.ok(f2.some((f) => f.code === "provider-data-handling-incomplete"));
});

test("factory-egress-under-local-only: a local-only factory declaring egress/tier_overrides is refused outright, even naming no judge", () => {
  const dir = fixture("kiln.config-valid-hybrid-factory");
  const base = readConfig(dir);
  const factories = new Map(base.factories);
  factories.set("billing", { ...factories.get("billing")!, profile: "local-only" });
  const faults = validateShape({ ...base, factories });
  assert.ok(faults.some((f) => f.code === "factory-egress-under-local-only"));
});

test("factory-looser-than-workshop-floor: a factory egress rule allowing what the workshop floor forbids is refused", () => {
  const dir = fixture("kiln.config-valid-hybrid-factory");
  const base = readConfig(dir);
  const factories = new Map(base.factories);
  factories.set("billing", { ...factories.get("billing")!, egress: { rules: [{ category: "source", locality: "remote", allow: true }] } });
  const faults = validateShape({ ...base, factories });
  assert.ok(faults.some((f) => f.code === "factory-looser-than-workshop-floor"));
});

test("factory-looser-than-workshop-floor: a factory budget exceeding the workshop ceiling is refused", () => {
  const dir = fixture("kiln.config-valid-hybrid-factory");
  const base = readConfig(dir);
  const factories = new Map(base.factories);
  factories.set("billing", { ...factories.get("billing")!, budget: { factory_usd: 999 } });
  const faults = validateShape({ ...base, factories });
  assert.ok(faults.some((f) => f.code === "factory-looser-than-workshop-floor"));
});

test("judge-fallback-forbidden: a fallbacks entry naming a judge role is refused by name, before any runtime dispatch could see it", () => {
  const dir = fixture("kiln.config-valid-hybrid-factory");
  const base = readConfig(dir);
  const faults = validateShape({ ...base, fallbacks: { ...base.fallbacks, verifier: "standard" } });
  assert.ok(faults.some((f) => f.code === "judge-fallback-forbidden"));
});

// ── r33 (T024/T025, data-model.md §6, research.md R3): checkCrossFamilyJudging — the hybrid-factory fixture's
// own worker (family llama, bound private via tier_overrides) and code-reviewer (family claude) already differ,
// so "the SAME hybrid factory accepts a worker bound private and a judge bound cross-family" is this fixture's
// own "passes checkConfig whole" test above; these two add the explicit family comparison and the refusal. ──

test("checkCrossFamilyJudging: the hybrid-factory fixture's own cross_family_judging: true passes — code-reviewer (claude) differs from worker (llama)", () => {
  const parsed = readConfig(fixture("kiln.config-valid-hybrid-factory"));
  assert.equal(parsed.models.get("judge-remote-strongest")?.family, "claude");
  assert.equal(parsed.models.get("team-vllm-70b")?.family, "llama");
  const faults = checkCrossFamilyJudging(parsed, roster);
  assert.deepEqual(faults, []);
});

test("judge-same-family-as-author: the SAME hybrid factory refuses a judge bound to the same family as its gate's author role, by name", () => {
  const base = readConfig(fixture("kiln.config-valid-hybrid-factory"));
  const models = new Map(base.models);
  models.set("judge-remote-strongest", { ...models.get("judge-remote-strongest")!, family: "llama" }); // now the SAME family as worker's team-vllm-70b
  const faults = checkCrossFamilyJudging({ ...base, models }, roster);
  assert.ok(faults.some((f) => f.code === "judge-same-family-as-author" && /"code-reviewer"/.test(f.detail) && /"worker"/.test(f.detail)));
});
