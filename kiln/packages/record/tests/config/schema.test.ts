// `record/src/config/schema.ts` (r17, T011): shape validation, one fixture per fault code.
import { test } from "node:test";
import assert from "node:assert/strict";
import { fileURLToPath } from "node:url";
import { readConfig } from "#record/config/read.ts";
import { validateShape, hasTrustedCapabilities } from "#record/config/schema.ts";

const fixture = (name: string) => fileURLToPath(new URL(`../../../../fixtures/${name}`, import.meta.url));

test("the valid fixture has zero shape faults", () => {
  assert.deepEqual(validateShape(readConfig(fixture("kiln.config-valid"))), []);
});

test("unknown-role-in-tiers: a tiers.yaml binding with no matching agents/<role>.md", () => {
  const faults = validateShape(readConfig(fixture("kiln.config-invalid/unknown-role-in-tiers")));
  assert.ok(faults.some((f) => f.code === "unknown-role-in-tiers" && /nonexistent-role/.test(f.detail)));
});

test("role-duplicate: two files declaring the same role name", () => {
  const faults = validateShape(readConfig(fixture("kiln.config-invalid/duplicate-role")));
  assert.ok(faults.some((f) => f.code === "role-duplicate" && /worker/.test(f.detail)));
});

test("provider-type-unsupported: anything but ollama is refused by name", () => {
  const faults = validateShape(readConfig(fixture("kiln.config-invalid/bad-provider-type")));
  assert.ok(faults.some((f) => f.code === "provider-type-unsupported" && /vllm/.test(f.detail)));
});

// R16 (found during implementation, T029): data-model.md §3 and spec.md's own Provider entity both state an
// endpoint "must be loopback ... under local-only policy — refused otherwise" (constitution VIII) — nothing
// enforced this before this row's own checkpoint. A guarantee nobody tried to break proves nothing (SC-007's
// own lesson, carried forward) — this fixture is that attempt.
test("provider-endpoint-not-loopback: a provider endpoint naming a remote host is refused under local-only policy", () => {
  const faults = validateShape(readConfig(fixture("kiln.config-invalid/provider-endpoint-remote")));
  assert.ok(faults.some((f) => f.code === "provider-endpoint-not-loopback" && /example\.com/.test(f.detail)));
});

test("provider-budget-invalid: a residency_budget_bytes that is not a positive integer is refused by name", () => {
  const parsed = readConfig(fixture("kiln.config-valid"));
  const withBadBudget = { ...parsed, providers: new Map(parsed.providers) };
  const provider = withBadBudget.providers.get("ollama-local")!;
  withBadBudget.providers.set("ollama-local", { ...provider, residencyBudgetBytes: -1 });
  const faults = validateShape(withBadBudget);
  assert.ok(faults.some((f) => f.code === "provider-budget-invalid"));
});

test("role-tools-invalid / unknown-tool: a wrong-typed or unknown tools field is refused", () => {
  const faults = validateShape(readConfig(fixture("kiln.config-invalid/schema-invalid-field")));
  assert.ok(faults.some((f) => f.code === "role-tools-invalid"));
});

test("hasTrustedCapabilities: false when checkedVersion doesn't match the entry's own pinned version (FR-004)", () => {
  const parsed = readConfig(fixture("kiln.config-invalid/hand-edited-capabilities"));
  const entry = parsed.models.get("gemma4:12b")!;
  assert.equal(hasTrustedCapabilities(entry), false);
  const trusted = readConfig(fixture("kiln.config-valid")).models.get("gemma4:12b")!;
  assert.equal(hasTrustedCapabilities(trusted), true);
});

test("role-version-missing: a role file with no version field fails by name, never defaulted", () => {
  const parsed = readConfig(fixture("kiln.config-valid"));
  const worker = parsed.roles.get("worker")!;
  const mutated = { ...worker, version: undefined };
  const faults = validateShape({ ...parsed, roles: new Map([["worker", mutated]]) });
  assert.ok(faults.some((f) => f.code === "role-version-missing"));
});
